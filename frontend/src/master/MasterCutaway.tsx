import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { AdaptiveDpr, Html, Line, OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import type { SimResult } from '../types'
import { fmt } from '../lib/format'

export type CutawayMode =
  | 'external'
  | 'cutaway'
  | 'exploded'
  | 'thermal'
  | 'particle'
  | 'energy'
  | 'radiation'
  | 'positron'
  | 'inspection'

interface ModuleDef {
  id: string
  code: string
  label: string
  position: [number, number, number]
  extent: [number, number, number]
  subsystem: string
}

export const CUTAWAY_MODULES: ModuleDef[] = [
  { id: 'solar', code: '101', label: 'Solar power system', position: [0, 0.6, -3.7], extent: [7.2, 0.5, 1.8], subsystem: 'power' },
  { id: 'power', code: '102', label: 'Power management', position: [-0.85, -0.55, -3.6], extent: [1.0, 0.8, 1.2], subsystem: 'power' },
  { id: 'battery', code: '102B', label: 'Battery assembly', position: [-0.85, -0.55, -2.65], extent: [0.9, 0.7, 0.9], subsystem: 'power' },
  { id: 'laser', code: '103', label: 'Ultrafast laser', position: [-0.7, 0.68, -2.9], extent: [1.0, 0.6, 1.1], subsystem: 'laser' },
  { id: 'cathode', code: '104', label: 'Photocathode', position: [-0.35, 0, -2.15], extent: [0.45, 0.45, 0.4], subsystem: 'electron_source' },
  { id: 'gun', code: '104G', label: 'Extraction gun', position: [-0.1, 0, -1.75], extent: [0.55, 0.55, 0.8], subsystem: 'electron_source' },
  { id: 'dla', code: '105', label: 'DLA-130', position: [0, 0, 0], extent: [0.9, 0.7, 3.1], subsystem: 'dla' },
  { id: 'transport', code: '105T', label: 'Beam transport', position: [0, 0, 1.9], extent: [0.6, 0.6, 0.8], subsystem: 'dla' },
  { id: 'target', code: '106', label: 'Tungsten target', position: [0, 0, 2.55], extent: [1.2, 1.2, 1.1], subsystem: 'target' },
  { id: 'shielding', code: '106S', label: 'Radiation shielding', position: [0, -0.78, 2.55], extent: [1.2, 0.45, 1.0], subsystem: 'target' },
  { id: 'collection', code: '107', label: 'Positron collection', position: [0, 0, 3.15], extent: [0.9, 0.9, 0.8], subsystem: 'positron_collection' },
  { id: 'moderator', code: '107M', label: 'Positron moderator', position: [0, 0, 3.65], extent: [0.6, 0.6, 0.4], subsystem: 'positron_moderation' },
  { id: 'trap', code: '108', label: 'Positron trap', position: [0, 0, 4.45], extent: [0.9, 0.9, 1.2], subsystem: 'positron_trap' },
  { id: 'thermal', code: 'TCS', label: 'Thermal radiators', position: [0, 0, 1.2], extent: [3.4, 1.4, 2.5], subsystem: 'thermal' },
  { id: 'avionics', code: 'AVN', label: 'Avionics & flight computer', position: [-1.0, 0.78, -0.8], extent: [0.8, 0.5, 1.0], subsystem: 'power' },
  { id: 'antenna', code: '109', label: 'Communication antenna', position: [0, 0.8, -5.45], extent: [0.8, 0.8, 0.5], subsystem: 'environment' },
]

type Tone = 'none' | 'warn' | 'crit'

const WARNING_COLOR: Record<Tone, string> = {
  none: 'rgba(22,40,63,0.9)',
  warn: '#ffb648',
  crit: '#ff6b7a',
}

function tempColor(tempC: number | null): string {
  if (tempC === null) return '#3a4a5e'
  const stops: [number, [number, number, number]][] = [
    [-100, [40, 90, 200]],
    [0, [69, 230, 255]],
    [60, [255, 196, 90]],
    [180, [255, 140, 60]],
    [500, [255, 80, 95]],
  ]
  if (tempC <= stops[0][0]) return `rgb(${stops[0][1].join(',')})`
  for (let i = 1; i < stops.length; i += 1) {
    const [t1, c1] = stops[i - 1]
    const [t2, c2] = stops[i]
    if (tempC <= t2) {
      const f = (tempC - t1) / (t2 - t1)
      return `rgb(${c1.map((v, j) => Math.round(v + (c2[j] - v) * f)).join(',')})`
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(',')})`
}

function moduleTemperature(id: string, results: SimResult): { value: number | null; source: string } {
  const bus = Number(results.config.thermal?.bus_temperature_c ?? 20)
  const targetMax = Math.max(...(results.timeseries.target_temp_c ?? [0]))
  const panelMax = Math.max(...(results.timeseries.panel_temp_c ?? [0]))
  const radiator = Number(results.thermal?.radiator_temperature_c ?? 0)
  switch (id) {
    case 'target':
    case 'shielding':
      return { value: targetMax, source: 'solved target node' }
    case 'solar':
      return { value: panelMax, source: 'solved panel node' }
    case 'thermal':
      return { value: radiator, source: 'solved radiator' }
    case 'power':
    case 'battery':
    case 'laser':
    case 'avionics':
      return { value: bus, source: 'configured bus setpoint' }
    default:
      return { value: null, source: 'not separately modelled' }
  }
}

function faultTone(results: SimResult, subsystem: string): Tone {
  const items = results.faults?.items ?? []
  const relevant = items.filter((f) => f.subsystem === subsystem)
  if (relevant.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH')) return 'crit'
  if (relevant.some((f) => f.severity === 'WARNING')) return 'warn'
  return 'none'
}

function usePanelTexture(): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#08233d'
    ctx.fillRect(0, 0, 256, 128)
    const cols = 8
    const rows = 4
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 3 === 0 ? '#0f3f66' : '#0b2f4f'
        ctx.fillRect(c * 32 + 1, r * 32 + 1, 30, 30)
      }
    }
    ctx.strokeStyle = 'rgba(140,200,255,0.35)'
    ctx.lineWidth = 1
    for (let c = 0; c <= cols; c += 1) {
      ctx.beginPath()
      ctx.moveTo(c * 32, 0)
      ctx.lineTo(c * 32, 128)
      ctx.stroke()
    }
    for (let r = 0; r <= rows; r += 1) {
      ctx.beginPath()
      ctx.moveTo(0, r * 32)
      ctx.lineTo(256, r * 32)
      ctx.stroke()
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(2, 1)
    return texture
  }, [])
}

function Frame({ z }: { z: number }) {
  return (
    <mesh position={[0, 0, z]} castShadow>
      <torusGeometry args={[1.5, 0.032, 8, 48]} />
      <meshStandardMaterial color="#7b8ea6" metalness={0.9} roughness={0.24} />
    </mesh>
  )
}

function Rail({ angle }: { angle: number }) {
  return (
    <mesh position={[Math.cos(angle) * 1.48, Math.sin(angle) * 1.48, -0.4]} castShadow>
      <boxGeometry args={[0.045, 0.045, 9.4]} />
      <meshStandardMaterial color="#6f8299" metalness={0.9} roughness={0.28} />
    </mesh>
  )
}

function EquipmentBay({
  position,
  size,
  color = '#33465e',
  thermal,
}: {
  position: [number, number, number]
  size: [number, number, number]
  color?: string
  thermal?: string
}) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={thermal ?? color} metalness={0.7} roughness={0.32} />
      </mesh>
      <mesh position={[0, size[1] / 2 + 0.012, 0]}>
        <boxGeometry args={[size[0] * 1.04, 0.02, size[2] * 1.04]} />
        <meshStandardMaterial color="#9aa7b7" metalness={0.85} roughness={0.22} />
      </mesh>
      {[-0.3, 0.3].map((f) => (
        <mesh key={f} position={[f * size[0], -size[1] / 2 - 0.03, 0]}>
          <boxGeometry args={[0.05, 0.06, size[2] * 0.8]} />
          <meshStandardMaterial color="#8a97a8" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

function HeatSink({ position, fins = 6, width = 0.4, depth = 0.28, thermal }: {
  position: [number, number, number]
  fins?: number
  width?: number
  depth?: number
  thermal?: string
}) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[width, 0.03, depth]} />
        <meshStandardMaterial color="#8a97a8" metalness={0.85} roughness={0.25} />
      </mesh>
      {Array.from({ length: fins }, (_, i) => (
        <mesh key={i} position={[-width / 2 + (i / (fins - 1)) * width, 0.03, 0]}>
          <boxGeometry args={[0.012, 0.06, depth]} />
          <meshStandardMaterial color={thermal ?? '#b9c6d6'} metalness={0.8} roughness={0.28} />
        </mesh>
      ))}
    </group>
  )
}

function SolarAssembly({ thermal, active }: { thermal?: string; active: boolean }) {
  const texture = usePanelTexture()
  const panelColor = thermal ?? '#12335c'
  const segments = 4
  return (
    <group>
      {([1, -1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * 1.72, 0, 0]} castShadow>
            <boxGeometry args={[0.2, 0.16, 0.34]} />
            <meshStandardMaterial color="#8a97a8" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[side * 2.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.032, 0.032, 1.6, 10]} />
            <meshStandardMaterial color="#9aa7b7" metalness={0.9} roughness={0.2} />
          </mesh>
          {Array.from({ length: segments }, (_, i) => (
            <group key={i} position={[side * (3.45 + i * 0.78), 0, 0]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.74, 0.025, 1.42]} />
                <meshStandardMaterial
                  map={texture}
                  color={panelColor}
                  metalness={0.45}
                  roughness={0.38}
                  emissive="#1d6fb8"
                  emissiveIntensity={active ? 0.35 : 0.06}
                />
              </mesh>
              <mesh position={[0, 0.018, 0]}>
                <boxGeometry args={[0.76, 0.004, 1.44]} />
                <meshStandardMaterial color="#7fd6ff" transparent opacity={0.16} metalness={0.3} roughness={0.5} />
              </mesh>
              {i < segments - 1 && (
                <mesh position={[side * 0.39, 0, 0]}>
                  <cylinderGeometry args={[0.028, 0.028, 0.12, 8]} />
                  <meshStandardMaterial color="#b9c6d6" metalness={0.9} roughness={0.2} />
                </mesh>
              )}
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

function PowerAssembly({ thermal }: { thermal?: string }) {
  return (
    <group>
      <EquipmentBay position={[-0.15, 0.18, 0.25]} size={[0.62, 0.42, 0.5]} color="#2f7fbf" thermal={thermal} />
      <HeatSink position={[-0.15, 0.42, 0.25]} thermal={thermal} />
      {[-0.18, 0, 0.18].map((x, i) => (
        <EquipmentBay key={x} position={[x, -0.22, -0.25]} size={[0.14, 0.2, 0.32]} color={i === 1 ? '#3d5f86' : '#33465e'} thermal={thermal} />
      ))}
      <group position={[0.28, -0.15, 0.2]}>
        <mesh>
          <boxGeometry args={[0.18, 0.16, 0.28]} />
          <meshStandardMaterial color="#445b78" metalness={0.7} roughness={0.3} />
        </mesh>
        {[-0.05, 0, 0.05].map((y) => (
          <mesh key={y} position={[0.1, y, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.06, 8]} />
            <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.2} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function BatteryAssembly({ thermal }: { thermal?: string }) {
  return (
    <group>
      {[-0.2, 0.2].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.3, 0.42, 0.55]} />
            <meshStandardMaterial color={thermal ?? '#2f5f8f'} metalness={0.55} roughness={0.4} />
          </mesh>
          {[-0.12, 0, 0.12].map((z) => (
            <mesh key={z} position={[0, 0.23, z]}>
              <boxGeometry args={[0.26, 0.03, 0.04]} />
              <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.26, 0]}>
        <boxGeometry args={[0.55, 0.03, 0.4]} />
        <meshStandardMaterial color="#8a97a8" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function LaserAssembly({ thermal, active }: { thermal?: string; active: boolean }) {
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[0.68, 0.34, 0.82]} />
        <meshStandardMaterial color={thermal ?? '#1f3d5c'} metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.19, 0]}>
        <boxGeometry args={[0.72, 0.02, 0.86]} />
        <meshStandardMaterial color="#9aa7b7" metalness={0.85} roughness={0.22} />
      </mesh>
      {[-0.2, 0.2].map((x) => (
        <mesh key={x} position={[x, 0.02, 0.18]} rotation={[0, Math.PI / 4, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.012, 16]} />
          <meshStandardMaterial color="#cfe6ff" metalness={0.4} roughness={0.1} emissive="#45e6ff" emissiveIntensity={active ? 0.8 : 0.1} />
        </mesh>
      ))}
      <Line points={[[-0.2, 0.02, 0.18], [-0.2, 0.02, -0.3], [0.15, 0.02, -0.3]]} color="#45e6ff" lineWidth={1.2} transparent opacity={active ? 0.85 : 0.15} />
      <mesh position={[0.15, 0.02, -0.32]}>
        <boxGeometry args={[0.06, 0.06, 0.04]} />
        <meshStandardMaterial color="#45e6ff" emissive="#45e6ff" emissiveIntensity={active ? 1.2 : 0.1} />
      </mesh>
    </group>
  )
}

function ElectronSourceAssembly({ thermal, active }: { thermal?: string; active: boolean }) {
  return (
    <group>
      <mesh position={[0, 0, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.03, 20]} />
        <meshStandardMaterial color={thermal ?? '#c9a227'} metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0, 0.11]}>
        <sphereGeometry args={[0.035, 12, 12]} />
        <meshBasicMaterial color="#ffe6a6" toneMapped={false} transparent opacity={active ? 0.95 : 0.2} />
      </mesh>
      {[0.22, 0.32, 0.44].map((z, i) => (
        <mesh key={z} position={[0, 0, z]}>
          <torusGeometry args={[0.085 + i * 0.012, 0.011, 8, 24]} />
          <meshStandardMaterial color="#c0ccda" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      {[0.15, 0.5].map((z) => (
        <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.12, 0.022, 8, 24]} />
          <meshStandardMaterial color="#e8eef7" metalness={0.2} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.62]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.08, 0.16, 0.42, 20, 1, true]} />
        <meshStandardMaterial color="#8a97a8" metalness={0.75} roughness={0.3} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function DlaStages({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const stages = Math.max(1, Math.min(200, count))
  useLayoutEffect(() => {
    if (!ref.current) return
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    for (let i = 0; i < stages; i += 1) {
      const z = -1.28 + (i / Math.max(1, stages - 1)) * 2.56
      matrix.makeTranslation(0, 0, z)
      ref.current.setMatrixAt(i, matrix)
      color.set(i % 2 === 0 ? '#45e6ff' : '#b68cff')
      ref.current.setColorAt(i, color)
    }
    ref.current.instanceMatrix.needsUpdate = true
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [stages])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, stages] as any} castShadow={false}>
      <boxGeometry args={[0.5, 0.25, 0.008]} />
      <meshStandardMaterial metalness={0.7} roughness={0.24} emissive="#45e6ff" emissiveIntensity={0.22} />
    </instancedMesh>
  )
}

function DlaAssembly({ thermal, active, stages }: { thermal?: string; active: boolean; stages: number }) {
  return (
    <group>
      {[-0.32, 0.32].map((x) =>
        [-0.22, 0.22].map((y) => (
          <mesh key={`${x}-${y}`} position={[x, y, 0]}>
            <boxGeometry args={[0.04, 0.04, 2.8]} />
            <meshStandardMaterial color="#7b8ea6" metalness={0.9} roughness={0.25} />
          </mesh>
        )),
      )}
      {[-1.42, 1.42].map((z) => (
        <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.34, 0.34, 0.08, 24]} />
          <meshStandardMaterial color={thermal ?? '#4d5c70'} metalness={0.85} roughness={0.28} />
        </mesh>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.34, 0.34, 2.7, 24, 1, true]} />
        <meshStandardMaterial color={thermal ?? '#22364d'} metalness={0.7} roughness={0.32} transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
      <DlaStages count={stages} />
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 2.9, 16, 1, true]} />
        <meshStandardMaterial color="#45e6ff" metalness={0.3} roughness={0.2} transparent opacity={active ? 0.28 : 0.08} emissive="#45e6ff" emissiveIntensity={active ? 0.6 : 0.1} />
      </mesh>
      <Line points={[[-0.4, 0.28, -1.3], [-0.4, 0.28, 1.3]]} color="#45e6ff" lineWidth={1.3} transparent opacity={active ? 0.9 : 0.2} />
      {[-1, -0.5, 0, 0.5, 1].map((z) => (
        <mesh key={z} position={[-0.34, 0.28, z]} rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.06, 0.06, 0.02]} />
          <meshStandardMaterial color="#cfe6ff" metalness={0.5} roughness={0.15} emissive="#45e6ff" emissiveIntensity={active ? 0.7 : 0.1} />
        </mesh>
      ))}
    </group>
  )
}

function TransportAssembly({ thermal, active }: { thermal?: string; active: boolean }) {
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, 0.7, 20, 1, true]} />
        <meshStandardMaterial color={thermal ?? '#4d5c70'} metalness={0.85} roughness={0.28} side={THREE.DoubleSide} />
      </mesh>
      {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0]}>
          <boxGeometry args={[0.11, 0.11, 0.16]} />
          <meshStandardMaterial color="#8a97a8" metalness={0.9} roughness={0.22} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.2]}>
        <torusGeometry args={[0.11, 0.02, 8, 24]} />
        <meshStandardMaterial color="#45e6ff" metalness={0.6} roughness={0.3} emissive="#45e6ff" emissiveIntensity={active ? 0.5 : 0.1} />
      </mesh>
      <mesh position={[0, 0, -0.26]}>
        <torusGeometry args={[0.1, 0.028, 8, 24]} />
        <meshStandardMaterial color="#6f8299" metalness={0.85} roughness={0.28} />
      </mesh>
    </group>
  )
}

function TargetAssembly({ thermal, active, mode }: { thermal?: string; active: boolean; mode: CutawayMode }) {
  const radiation = mode === 'radiation' || mode === 'particle'
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.7, 28, 1, true]} />
        <meshStandardMaterial color={thermal ?? '#3d4f66'} metalness={0.8} roughness={0.3} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      {[-0.36, 0.36].map((z) => (
        <mesh key={z} position={[0, 0, z]}>
          <torusGeometry args={[0.5, 0.03, 8, 32]} />
          <meshStandardMaterial color="#8a97a8" metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
      <mesh position={[0, 0, -0.1]} rotation={[Math.PI / 2.6, 0.35, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.035, 24]} />
        <meshStandardMaterial color="#b08d57" metalness={0.95} roughness={0.2} emissive="#ffb648" emissiveIntensity={active ? 0.5 : 0.08} />
      </mesh>
      <mesh position={[0, 0, -0.22]}>
        <boxGeometry args={[0.3, 0.3, 0.12]} />
        <meshStandardMaterial color="#6f8299" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, -0.1]}>
        <torusGeometry args={[0.18, 0.025, 8, 24]} />
        <meshStandardMaterial color="#b87333" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0, -0.1]}>
        <sphereGeometry args={[0.045, 12, 12]} />
        <meshBasicMaterial color="#fff1c9" toneMapped={false} transparent opacity={active ? 0.95 : 0.2} />
      </mesh>
      <mesh position={[0, 0, 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.44, 1.05, 24, 1, true]} />
        <meshBasicMaterial color="#e6e6ff" transparent opacity={radiation ? 0.22 : 0.05} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Line points={[[0, 0, 0.1], [0, 0.24, 0.6], [0, 0.32, 1.0]]} color="#ff8a3d" lineWidth={1.2} transparent opacity={active ? 0.8 : 0.15} />
      <Line points={[[0, 0, 0.1], [0, -0.24, 0.6], [0, -0.32, 1.0]]} color="#ff5ce1" lineWidth={1.2} transparent opacity={active ? 0.8 : 0.15} />
      <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.45, 10]} />
        <meshStandardMaterial color="#b87333" metalness={0.9} roughness={0.25} />
      </mesh>
    </group>
  )
}

function ShieldingAssembly({ thermal }: { thermal?: string }) {
  return (
    <group>
      {[-0.35, 0, 0.35].map((z) => (
        <mesh key={z} position={[0, 0, z]}>
          <boxGeometry args={[0.9, 0.22, 0.24]} />
          <meshStandardMaterial color={thermal ?? '#5a6270'} metalness={0.85} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 0.16, 0]}>
        <boxGeometry args={[0.7, 0.06, 0.7]} />
        <meshStandardMaterial color="#6f8299" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function CollectionAssembly({ thermal, active }: { thermal?: string; active: boolean }) {
  return (
    <group>
      {[-0.24, -0.12, 0, 0.12, 0.24].map((z) => (
        <mesh key={z} position={[0, 0, z]} castShadow>
          <torusGeometry args={[0.26, 0.045, 10, 28]} />
          <meshStandardMaterial color={thermal ?? '#8a5a3d'} metalness={0.9} roughness={0.25} emissive="#ff5ce1" emissiveIntensity={active ? 0.25 : 0.05} />
        </mesh>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.62, 16, 1, true]} />
        <meshStandardMaterial color="#45e6ff" metalness={0.4} roughness={0.25} transparent opacity={active ? 0.25 : 0.08} side={THREE.DoubleSide} />
      </mesh>
      {[-0.25, 0, 0.25].map((x) => (
        <Line
          key={x}
          points={[
            [x, 0.05, -0.3],
            [x * 0.6, 0.22, -0.1],
            [x * 0.6, 0.22, 0.1],
            [x, 0.05, 0.3],
          ]}
          color="#ff5ce1"
          lineWidth={0.8}
          transparent
          opacity={active ? 0.45 : 0.1}
        />
      ))}
    </group>
  )
}

function ModeratorAssembly({ thermal, active }: { thermal?: string; active: boolean }) {
  return (
    <group>
      {[-0.12, -0.04, 0.04, 0.12].map((z, i) => (
        <mesh key={z} position={[0, 0, z]} castShadow>
          <cylinderGeometry args={[0.16 - i * 0.012, 0.16 - i * 0.012, 0.035, 20]} />
          <meshStandardMaterial color={thermal ?? (i % 2 === 0 ? '#b68cff' : '#7a6a9f')} metalness={0.65} roughness={0.35} />
        </mesh>
      ))}
      {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0]}>
          <boxGeometry args={[0.05, 0.05, 0.3]} />
          <meshStandardMaterial color="#8a97a8" metalness={0.85} roughness={0.28} />
        </mesh>
      ))}
      <Line points={[[0, 0, 0.16], [0, 0, 0.5]]} color="#b68cff" lineWidth={1.1} transparent opacity={active ? 0.8 : 0.15} />
    </group>
  )
}

function TrapAssembly({ thermal, active, population, capacity }: { thermal?: string; active: boolean; population: number; capacity: number }) {
  const fraction = capacity > 0 ? Math.max(0, Math.min(1, population / capacity)) : 0
  const shown = Math.max(0, Math.min(18, Math.round(fraction * 18)))
  const positions = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (i * 2.399963) % (Math.PI * 2)
        const r = 0.04 + ((i * 0.017) % 0.12)
        const z = -0.32 + ((i * 0.061) % 0.64)
        return [Math.cos(a) * r, Math.sin(a) * r, z] as [number, number, number]
      }),
    [],
  )
  return (
    <group>
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[0, 0, -0.36 + i * 0.12]}>
          <torusGeometry args={[0.22, 0.018, 8, 28]} />
          <meshStandardMaterial color={thermal ?? (i % 2 === 0 ? '#8a97a8' : '#b68cff')} metalness={0.85} roughness={0.25} emissive="#b68cff" emissiveIntensity={active ? 0.18 : 0.04} />
        </mesh>
      ))}
      {[-0.44, 0.44].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh>
            <torusGeometry args={[0.24, 0.025, 8, 28]} />
            <meshStandardMaterial color="#9aa7b7" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh>
            <circleGeometry args={[0.24, 28]} />
            <meshStandardMaterial color="#2a3d55" metalness={0.7} roughness={0.35} transparent opacity={0.4} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.8, 20, 1, true]} />
        <meshStandardMaterial color="#b68cff" metalness={0.3} roughness={0.2} transparent opacity={active ? 0.12 : 0.04} side={THREE.DoubleSide} />
      </mesh>
      {[-0.14, 0, 0.14].map((x) => (
        <Line key={x} points={[[x, 0.02, -0.5], [x * 0.5, 0.16, 0], [x, 0.02, 0.5]]} color="#b68cff" lineWidth={0.8} transparent opacity={active ? 0.35 : 0.08} />
      ))}
      {positions.slice(0, shown).map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.014, 8, 8]} />
          <meshBasicMaterial color="#ff5ce1" toneMapped={false} />
        </mesh>
      ))}
      {[Math.PI / 2, -Math.PI / 2].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.035, 0.035, 0.14, 10]} />
          <meshStandardMaterial color="#6f8299" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

function ThermalAssembly({ thermal }: { thermal?: string }) {
  return (
    <group>
      {[1, -1].map((side) => (
        <group key={side} position={[side * 1.62, 0, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.035, 1.1, 2.2]} />
            <meshStandardMaterial color={thermal ?? '#d7e1ea'} metalness={0.35} roughness={0.55} />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} position={[side * 0.025, -0.45 + i * 0.15, 0]}>
              <boxGeometry args={[0.012, 0.05, 2.1]} />
              <meshStandardMaterial color="#9aa7b7" metalness={0.6} roughness={0.4} />
            </mesh>
          ))}
          {[-0.7, 0, 0.7].map((z) => (
            <mesh key={z} position={[side * 0.02, 0, z]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.015, 0.015, 1.0, 8]} />
              <meshStandardMaterial color="#b87333" metalness={0.9} roughness={0.25} />
            </mesh>
          ))}
        </group>
      ))}
      <Line points={[[1.6, 0.2, 2.4], [1.6, 0.2, 1.2], [1.6, 0.2, 0]]} color="#ff6b5c" lineWidth={1.1} transparent opacity={0.6} />
      <Line points={[[-1.6, -0.2, 2.4], [-1.6, -0.2, 1.2], [-1.6, -0.2, 0]]} color="#ff6b5c" lineWidth={1.1} transparent opacity={0.6} />
    </group>
  )
}

function AvionicsAssembly({ thermal }: { thermal?: string }) {
  return (
    <group>
      <EquipmentBay position={[-0.1, 0, 0.15]} size={[0.4, 0.2, 0.34]} color="#33465e" thermal={thermal} />
      <EquipmentBay position={[0.18, 0, -0.18]} size={[0.3, 0.16, 0.24]} color="#3d4f66" thermal={thermal} />
      <mesh position={[-0.1, 0.12, 0.15]}>
        <boxGeometry args={[0.34, 0.025, 0.28]} />
        <meshStandardMaterial color="#8a97a8" metalness={0.8} roughness={0.3} />
      </mesh>
      {[-0.14, 0, 0.14].map((z) => (
        <mesh key={z} position={[0.31, 0, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 0.05, 8]} />
          <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      <mesh position={[0, -0.13, 0]}>
        <boxGeometry args={[0.55, 0.03, 0.55]} />
        <meshStandardMaterial color="#4d5c70" metalness={0.7} roughness={0.35} />
      </mesh>
    </group>
  )
}

function AntennaAssembly({ thermal }: { thermal?: string }) {
  return (
    <group>
      <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.5, 8]} />
        <meshStandardMaterial color="#8a97a8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0, -0.28]} rotation={[-Math.PI / 2, 0, 0]}>
        <sphereGeometry args={[0.3, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={thermal ?? '#b9c6d6'} metalness={0.55} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0, -0.12]}>
        <cylinderGeometry args={[0.02, 0.04, 0.22, 10]} />
        <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  )
}

function Selectable({
  def,
  selected,
  onSelect,
  hidden,
  showLabels,
  temperature,
  warning,
  inspection,
  thermalMode,
  children,
}: {
  def: ModuleDef
  selected: boolean
  onSelect: (id: string) => void
  hidden: boolean
  showLabels: boolean
  temperature: { value: number | null; source: string }
  warning: Tone
  inspection: boolean
  thermalMode: boolean
  children: ReactNode
}) {
  if (hidden) return null
  const ghost = inspection && !selected
  return (
    <group
      position={def.position}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(def.id)
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto'
      }}
    >
      {ghost ? (
        <mesh>
          <boxGeometry args={def.extent} />
          <meshBasicMaterial color="#33506b" wireframe transparent opacity={0.2} />
        </mesh>
      ) : (
        children
      )}
      {selected && (
        <mesh>
          <boxGeometry args={def.extent} />
          <meshBasicMaterial color="#45e6ff" wireframe transparent opacity={0.45} />
        </mesh>
      )}
      {showLabels && (inspection ? selected : true) && (
        <Html position={[0, def.extent[1] / 2 + 0.12, 0]} center distanceFactor={8}>
          <span
            className="whitespace-nowrap rounded border bg-[#02060f]/90 px-1.5 py-0.5 font-mono text-[8px] text-slate-200"
            style={{ borderColor: WARNING_COLOR[warning] }}
          >
            {def.code} {def.label}
            {temperature.value !== null ? ` · ${fmt(temperature.value, 0)}°C` : thermalMode ? ' · N/C' : ''}
          </span>
        </Html>
      )}
    </group>
  )
}

function BeamParticles({ active, mode }: { active: boolean; mode: CutawayMode }) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!group.current) return
    const children = group.current.children
    children.forEach((child, i) => {
      const u = (clock.elapsedTime * 0.2 + i / children.length) % 1
      const z = -2.3 + u * 6.9
      child.position.set(0, 0, z)
      const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial
      let color = '#ff8a3d'
      if (z > 2.5) color = '#ff5ce1'
      else if (z > 1.9) color = '#e6e6ff'
      else if (z > 1.0) color = '#ff8a3d'
      if (mode === 'positron' && z < 2.5) {
        material.opacity = 0.03
      } else {
        material.opacity = active ? (mode === 'particle' || mode === 'positron' ? 0.85 : 0.4) : 0.06
      }
      material.color.set(color)
    })
  })
  return (
    <group ref={group}>
      {Array.from({ length: 20 }, (_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.028, 8, 8]} />
          <meshBasicMaterial color="#ff8a3d" transparent opacity={0.5} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

function FlowLines({ mode, active }: { mode: CutawayMode; active: boolean }) {
  const energy = mode === 'energy'
  const positron = mode === 'positron' || mode === 'particle'
  return (
    <>
      <Line
        points={[
          [-3.4, 0.45, -3.6],
          [-3.4, 0.45, -1.9],
          [-1.6, 0.25, -1.9],
        ]}
        color="#45a8ff"
        lineWidth={1.3}
        transparent
        opacity={energy ? 0.85 : 0.1}
      />
      <Line
        points={[
          [-2.7, 0.75, -2.9],
          [-2.7, 0.75, -1.4],
          [0, 0.3, -1.4],
          [0, 0.3, 2.5],
        ]}
        color="#45e6ff"
        lineWidth={1.3}
        transparent
        opacity={energy ? 0.85 : 0.1}
      />
      <Line
        points={[
          [0, 0, 2.65],
          [0, 0, 3.15],
          [0, 0, 3.65],
          [0, 0, 4.45],
        ]}
        color="#ff5ce1"
        lineWidth={1.5}
        transparent
        opacity={positron && active ? 0.8 : 0.08}
      />
      <Line
        points={[
          [0, 0, 3.7],
          [0, 0.16, 4.05],
          [0, 0.16, 4.45],
        ]}
        color="#b68cff"
        lineWidth={1.1}
        transparent
        opacity={positron && active ? 0.8 : 0.08}
      />
    </>
  )
}

function Shell({ mode }: { mode: CutawayMode }) {
  const cutaway = mode === 'cutaway' || mode === 'exploded' || mode === 'inspection'
  const opacity = mode === 'external' ? 0.9 : 0.2
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.53, 1.53, 10.4, 48, 1, true, cutaway ? Math.PI : 0, cutaway ? Math.PI : Math.PI * 2]} />
        <meshStandardMaterial
          color="#33465e"
          metalness={0.88}
          roughness={0.3}
          transparent
          opacity={opacity}
          side={THREE.DoubleSide}
        />
      </mesh>
      {[-5.6, 4.8].map((z) => (
        <mesh key={z} position={[0, 0, z]}>
          <torusGeometry args={[1.53, 0.035, 8, 48]} />
          <meshStandardMaterial color="#7b8ea6" metalness={0.9} roughness={0.24} />
        </mesh>
      ))}
      <mesh position={[1.2, 0.9, -4.4]} rotation={[0, 0.2, 0.15]}>
        <boxGeometry args={[0.7, 0.02, 1.1]} />
        <meshStandardMaterial color="#b08d57" metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh position={[-1.2, -0.9, -1.4]} rotation={[0, -0.15, -0.12]}>
        <boxGeometry args={[0.55, 0.02, 1.4]} />
        <meshStandardMaterial color="#b08d57" metalness={0.85} roughness={0.35} />
      </mesh>
    </group>
  )
}

function Structure() {
  return (
    <group>
      {[-4.6, -3.2, -1.8, -0.4, 1.0, 2.4, 3.8, 4.7].map((z) => (
        <Frame key={z} z={z} />
      ))}
      {[Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4].map((a) => (
        <Rail key={a} angle={a} />
      ))}
      <mesh position={[0, -0.4, -0.4]} receiveShadow>
        <boxGeometry args={[1.1, 0.05, 9.2]} />
        <meshStandardMaterial color="#4d5c70" metalness={0.75} roughness={0.35} />
      </mesh>
      <Line points={[[1.25, 0.55, -5.2], [1.25, 0.55, 4.2]]} color="#45a8ff" lineWidth={1.1} transparent opacity={0.45} />
      <Line points={[[-1.25, 0.55, -5.2], [-1.25, 0.55, 4.2]]} color="#ffb648" lineWidth={1.1} transparent opacity={0.45} />
      <Line points={[[0.9, -0.55, -5.2], [0.9, -0.55, 4.2]]} color="#7b91ab" lineWidth={0.8} transparent opacity={0.35} />
    </group>
  )
}

function ResponsiveCamera() {
  const { camera, size } = useThree()
  const lastCompact = useRef<boolean | null>(null)
  useEffect(() => {
    const compact = size.width < 640
    if (lastCompact.current === compact) return
    lastCompact.current = compact
    const perspective = camera as THREE.PerspectiveCamera
    perspective.fov = compact ? 54 : size.width < 1024 ? 47 : 42
    perspective.updateProjectionMatrix()
    camera.position.set(compact ? 9.5 : 7.5, compact ? 6.5 : 5.2, compact ? 11.5 : 9.5)
  }, [camera, size.width])
  return null
}

function FocusControls({ selected, inspection }: { selected: string | null; inspection: boolean }) {
  const controls = useRef<any>(null)
  const { camera } = useThree()
  useEffect(() => {
    if (!inspection || !selected || !controls.current) return
    const def = CUTAWAY_MODULES.find((m) => m.id === selected)
    if (!def) return
    const target = new THREE.Vector3(...def.position)
    controls.current.target.copy(target)
    camera.position.copy(target.clone().add(new THREE.Vector3(2.6, 1.9, 3.4)))
    controls.current.update()
  }, [selected, inspection, camera])
  return (
    <OrbitControls
      ref={controls}
      enablePan
      minDistance={2.2}
      maxDistance={22}
      autoRotate={!inspection}
      autoRotateSpeed={0.25}
      target={[0, 0, 0.2]}
    />
  )
}

function Scene({
  results,
  selected,
  onSelect,
  mode,
  hidden,
  showLabels,
}: {
  results: SimResult
  selected: string | null
  onSelect: (id: string) => void
  mode: CutawayMode
  hidden: Set<string>
  showLabels: boolean
}) {
  const active = results.chain.electrons_target_per_s > 0
  const inspection = mode === 'inspection'
  const temperatures = useMemo(() => {
    const map: Record<string, { value: number | null; source: string }> = {}
    for (const m of CUTAWAY_MODULES) map[m.id] = moduleTemperature(m.id, results)
    return map
  }, [results])

  const common = (def: ModuleDef) => ({
    def,
    selected: selected === def.id,
    onSelect,
    hidden: hidden.has(def.id),
    showLabels,
    temperature: temperatures[def.id],
    warning: faultTone(results, def.subsystem),
    inspection,
    thermalMode: mode === 'thermal',
  })

  return (
    <>
      <color attach="background" args={['#02050c']} />
      <fog attach="fog" args={['#02050c', 24, 60]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[9, 11, 7]} intensity={2.3} color="#fff2dc" castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-8, -5, -7]} intensity={0.4} color="#3a6ea8" />
      <pointLight position={[0, 1.4, -0.5]} intensity={4} distance={9} color="#45e6ff" />
      <pointLight position={[0, 0.4, 2.6]} intensity={3} distance={6} color="#ffb648" />
      <Stars radius={70} depth={35} count={2600} factor={3.2} saturation={0.1} fade speed={0.3} />
      <AdaptiveDpr pixelated />

      <Shell mode={mode} />
      <Structure />

      <Selectable {...common(CUTAWAY_MODULES[0])}>
        <SolarAssembly thermal={mode === 'thermal' ? tempColor(temperatures.solar.value) : undefined} active={active} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[1])}>
        <PowerAssembly thermal={mode === 'thermal' ? tempColor(temperatures.power.value) : undefined} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[2])}>
        <BatteryAssembly thermal={mode === 'thermal' ? tempColor(temperatures.battery.value) : undefined} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[3])}>
        <LaserAssembly thermal={mode === 'thermal' ? tempColor(temperatures.laser.value) : undefined} active={active} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[4])}>
        <ElectronSourceAssembly thermal={mode === 'thermal' ? tempColor(temperatures.cathode.value) : undefined} active={active} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[5])}>
        <ElectronSourceAssembly active={active} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[6])}>
        <DlaAssembly thermal={mode === 'thermal' ? tempColor(temperatures.dla.value) : undefined} active={active} stages={results.dla.n_stages} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[7])}>
        <TransportAssembly thermal={mode === 'thermal' ? tempColor(temperatures.transport.value) : undefined} active={active} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[8])}>
        <TargetAssembly thermal={mode === 'thermal' ? tempColor(temperatures.target.value) : undefined} active={active} mode={mode} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[9])}>
        <ShieldingAssembly thermal={mode === 'thermal' ? tempColor(temperatures.shielding.value) : undefined} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[10])}>
        <CollectionAssembly thermal={mode === 'thermal' ? tempColor(temperatures.collection.value) : undefined} active={active} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[11])}>
        <ModeratorAssembly thermal={mode === 'thermal' ? tempColor(temperatures.moderator.value) : undefined} active={active} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[12])}>
        <TrapAssembly
          thermal={mode === 'thermal' ? tempColor(temperatures.trap.value) : undefined}
          active={active}
          population={results.chain.trap_final_population}
          capacity={results.chain.trap_capacity}
        />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[13])}>
        <ThermalAssembly thermal={mode === 'thermal' ? tempColor(temperatures.thermal.value) : undefined} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[14])}>
        <AvionicsAssembly thermal={mode === 'thermal' ? tempColor(temperatures.avionics.value) : undefined} />
      </Selectable>
      <Selectable {...common(CUTAWAY_MODULES[15])}>
        <AntennaAssembly thermal={mode === 'thermal' ? tempColor(temperatures.antenna.value) : undefined} />
      </Selectable>

      <BeamParticles active={active} mode={mode} />
      <FlowLines mode={mode} active={active} />
      <ResponsiveCamera />
      <FocusControls selected={selected} inspection={inspection} />
    </>
  )
}

export function MasterCutaway({
  results,
  selected,
  onSelect,
  mode,
  hidden,
  showLabels,
  fullscreen = false,
}: {
  results: SimResult
  selected: string | null
  onSelect: (id: string) => void
  mode: CutawayMode
  hidden: Set<string>
  showLabels: boolean
  fullscreen?: boolean
}) {
  return (
    <div className={`${fullscreen ? 'min-h-0 flex-1' : 'h-[440px] sm:h-[520px] xl:h-[600px]'} overflow-hidden rounded-lg border border-line/50 bg-[#02050c]`}>
      <Canvas shadows camera={{ position: [7.5, 5.2, 9.5], fov: 42 }} dpr={[1, 1.75]} gl={{ antialias: true }} performance={{ min: 0.5 }}>
        <Scene results={results} selected={selected} onSelect={onSelect} mode={mode} hidden={hidden} showLabels={showLabels} />
      </Canvas>
    </div>
  )
}
