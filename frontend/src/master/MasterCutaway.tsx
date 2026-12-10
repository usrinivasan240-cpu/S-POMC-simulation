import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import type { SimResult } from '../types'
import { fmt } from '../lib/format'

export type CutawayMode = 'external' | 'cutaway' | 'exploded' | 'thermal' | 'particle' | 'energy' | 'radiation'

interface ModuleDef {
  id: string
  code: string
  label: string
  position: [number, number, number]
  size: [number, number, number]
  shape: 'box' | 'cylinder'
  color: string
  subsystem: string
}

export const CUTAWAY_MODULES: ModuleDef[] = [
  { id: 'solar', code: '101', label: 'Solar wings', position: [0, 0.55, -2.6], size: [4.6, 0.06, 1.3], shape: 'box', color: '#1d6fb8', subsystem: 'solar' },
  { id: 'power', code: '102', label: 'Power management', position: [-1.35, -0.75, -3.15], size: [0.7, 0.5, 0.7], shape: 'box', color: '#2f7fbf', subsystem: 'power' },
  { id: 'battery', code: '102B', label: 'Battery assembly', position: [-1.35, -0.75, -2.2], size: [0.55, 0.4, 0.6], shape: 'box', color: '#2f7fbf', subsystem: 'power' },
  { id: 'laser', code: '103', label: 'Ultrafast laser', position: [-1.15, 0.75, -3.35], size: [0.6, 0.35, 0.8], shape: 'box', color: '#45e6ff', subsystem: 'laser' },
  { id: 'cathode', code: '104', label: 'Photocathode', position: [-0.65, 0, -2.6], size: [0.25, 0.25, 0.25], shape: 'cylinder', color: '#ff8a3d', subsystem: 'electron_source' },
  { id: 'gun', code: '104G', label: 'Extraction gun', position: [-0.4, 0, -2.05], size: [0.3, 0.3, 0.4], shape: 'cylinder', color: '#ff8a3d', subsystem: 'gun' },
  { id: 'dla', code: '105', label: 'DLA-130', position: [0, 0, -0.4], size: [0.42, 0.42, 2.6], shape: 'cylinder', color: '#45e6ff', subsystem: 'dla' },
  { id: 'transport', code: '105T', label: 'Beam transport', position: [0, 0, 1.0], size: [0.22, 0.22, 0.5], shape: 'cylinder', color: '#7b91ab', subsystem: 'transport' },
  { id: 'target', code: '106', label: 'Tungsten target', position: [0, 0, 1.85], size: [0.34, 0.34, 0.12], shape: 'cylinder', color: '#ffb648', subsystem: 'target' },
  { id: 'shielding', code: '106S', label: 'Radiation shielding', position: [0, -0.72, 1.85], size: [1.0, 0.22, 0.8], shape: 'box', color: '#6c7f99', subsystem: 'target' },
  { id: 'collection', code: '107', label: 'Collection magnets', position: [0, 0, 2.6], size: [0.4, 0.4, 0.5], shape: 'cylinder', color: '#ff5ce1', subsystem: 'positron' },
  { id: 'moderator', code: '107M', label: 'Moderator', position: [0, 0, 3.2], size: [0.26, 0.26, 0.22], shape: 'cylinder', color: '#b68cff', subsystem: 'positron' },
  { id: 'trap', code: '108', label: 'Magnetic trap', position: [0, 0, 4.05], size: [0.45, 0.45, 0.8], shape: 'cylinder', color: '#b68cff', subsystem: 'trap' },
  { id: 'thermal', code: 'TCS', label: 'Thermal control', position: [0.55, 0.95, 1.15], size: [0.9, 0.1, 0.9], shape: 'box', color: '#4fe3b0', subsystem: 'thermal' },
  { id: 'avionics', code: 'AVN', label: 'Avionics', position: [-1.05, 0.6, -0.7], size: [0.5, 0.35, 0.5], shape: 'box', color: '#9aa7b7', subsystem: 'avionics' },
  { id: 'antenna', code: '109', label: 'Communication antenna', position: [0, 0.85, -3.95], size: [0.5, 0.5, 0.12], shape: 'cylinder', color: '#b9c6d6', subsystem: 'comms' },
]

function temperatureColor(tempC: number | null): string {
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
      const c = c1.map((v, j) => Math.round(v + (c2[j] - v) * f))
      return `rgb(${c.join(',')})`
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

function BeamParticles({ active, mode }: { active: boolean; mode: CutawayMode }) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!group.current) return
    group.current.children.forEach((child, i) => {
      const u = (clock.elapsedTime * 0.22 + i / group.current!.children.length) % 1
      const z = -2.5 + u * 6.8
      child.position.set(0, 0, z)
      const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial
      material.opacity = active ? (mode === 'particle' ? 0.9 : 0.5) : 0.08
      if (z < 1.85) material.color.set('#ff8a3d')
      else if (z < 2.55) material.color.set('#e6e6ff')
      else material.color.set('#ff5ce1')
    })
  })
  return (
    <group ref={group}>
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.035, 8, 8]} />
          <meshBasicMaterial color="#ff8a3d" transparent opacity={0.6} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

function Module({
  def,
  selected,
  onSelect,
  mode,
  hidden,
  exploded,
  temperature,
}: {
  def: ModuleDef
  selected: boolean
  onSelect: (id: string) => void
  mode: CutawayMode
  hidden: boolean
  exploded: boolean
  temperature: { value: number | null; source: string }
}) {
  if (hidden) return null
  const scale = exploded ? 1.5 : 1
  const position: [number, number, number] = [
    def.position[0] * scale,
    def.position[1] * scale,
    def.position[2] * (exploded ? 1.28 : 1),
  ]
  const thermal = mode === 'thermal'
  const color = thermal ? temperatureColor(temperature.value) : def.color
  const emissive = selected ? '#45e6ff' : thermal ? color : def.color
  const emissiveIntensity = selected ? 1.4 : thermal ? 0.5 : 0.18
  const opacity = mode === 'external' && def.id !== 'solar' ? 0.55 : 1

  return (
    <group position={position}>
      <mesh
        rotation={def.shape === 'cylinder' ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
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
        {def.shape === 'cylinder' ? (
          <cylinderGeometry args={[def.size[0], def.size[0], def.size[2], 20]} />
        ) : (
          <boxGeometry args={def.size} />
        )}
        <meshStandardMaterial
          color={color}
          metalness={0.6}
          roughness={0.35}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
          transparent={opacity < 1}
          opacity={opacity}
        />
      </mesh>
      {selected && (
        <mesh rotation={def.shape === 'cylinder' ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
          {def.shape === 'cylinder' ? (
            <cylinderGeometry args={[def.size[0] * 1.25, def.size[0] * 1.25, def.size[2] * 1.08, 20]} />
          ) : (
            <boxGeometry args={[def.size[0] * 1.18, def.size[1] * 1.6, def.size[2] * 1.15]} />
          )}
          <meshBasicMaterial color="#45e6ff" wireframe transparent opacity={0.7} />
        </mesh>
      )}
      {selected && (
        <Html position={[0, 0.45, 0]} center distanceFactor={7}>
          <span className="whitespace-nowrap rounded border border-cyan/40 bg-[#02060f]/90 px-1.5 py-0.5 font-mono text-[9px] text-cyan">
            {def.code} {def.label}
            {thermal && temperature.value !== null ? ` · ${fmt(temperature.value, 1)} °C` : ''}
          </span>
        </Html>
      )}
    </group>
  )
}

function Shell({ mode }: { mode: CutawayMode }) {
  if (mode === 'cutaway' || mode === 'exploded') {
    return (
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.5, 1.5, 8.8, 32, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color="#22364d" metalness={0.7} roughness={0.35} transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
    )
  }
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[1.5, 1.5, 8.8, 32, 1, true]} />
      <meshStandardMaterial color="#1b2c44" metalness={0.75} roughness={0.3} transparent opacity={0.16} side={THREE.DoubleSide} />
    </mesh>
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
  const temperatures = useMemo(() => {
    const map: Record<string, { value: number | null; source: string }> = {}
    for (const m of CUTAWAY_MODULES) map[m.id] = moduleTemperature(m.id, results)
    return map
  }, [results])

  return (
    <>
      <color attach="background" args={['#02050c']} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[8, 10, 6]} intensity={2.2} color="#fff2dc" />
      <directionalLight position={[-8, -4, -6]} intensity={0.35} color="#3a6ea8" />
      <pointLight position={[0, 2.5, 0]} intensity={4} distance={10} color="#45e6ff" />
      <Stars radius={60} depth={30} count={2200} factor={3} saturation={0.1} fade speed={0.3} />
      <group rotation={[0, 0, 0]}>
        <Shell mode={mode} />
        {CUTAWAY_MODULES.map((def) => (
          <Module
            key={def.id}
            def={def}
            selected={selected === def.id}
            onSelect={onSelect}
            mode={mode}
            hidden={hidden.has(def.id)}
            exploded={mode === 'exploded'}
            temperature={temperatures[def.id]}
          />
        ))}
        <BeamParticles active={active} mode={mode} />
        {showLabels &&
          CUTAWAY_MODULES.filter((m) => !hidden.has(m.id)).map((m) => (
            <Html
              key={`label-${m.id}`}
              position={[m.position[0], m.position[1] + 0.32, m.position[2]]}
              center
              distanceFactor={9}
            >
              <span className="whitespace-nowrap rounded border border-line/70 bg-[#02060f]/85 px-1 py-0.5 font-mono text-[8px] text-slate-300">
                {m.code} {m.label}
              </span>
            </Html>
          ))}
      </group>
      <OrbitControls enablePan minDistance={3.5} maxDistance={20} autoRotate autoRotateSpeed={0.3} target={[0, 0, 0.3]} />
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
}: {
  results: SimResult
  selected: string | null
  onSelect: (id: string) => void
  mode: CutawayMode
  hidden: Set<string>
  showLabels: boolean
}) {
  return (
    <div className="h-[360px] overflow-hidden rounded-lg border border-line/50 bg-[#02050c]">
      <Canvas camera={{ position: [6.5, 4.5, 8.5], fov: 42 }} dpr={[1, 1.6]} gl={{ antialias: true }}>
        <Scene results={results} selected={selected} onSelect={onSelect} mode={mode} hidden={hidden} showLabels={showLabels} />
      </Canvas>
    </div>
  )
}
