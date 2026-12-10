import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import type { SimResult } from '../types'
import { fmt, sci } from '../lib/format'

export type CutawayMode = 'external' | 'cutaway' | 'exploded' | 'thermal' | 'particle' | 'energy' | 'radiation'
type V3 = [number, number, number]

interface ModuleDef {
  id: string
  code: string
  label: string
  position: V3
  color: string
  labelOffset: V3
  subsystem: string
}

/** Stable IDs are retained for synchronisation with the 2D architecture. */
export const CUTAWAY_MODULES: ModuleDef[] = [
  { id: 'solar', code: '101', label: 'Deployable solar wings', position: [3.15, 0.08, -3.65], color: '#1d6fb8', labelOffset: [0, 1.1, 0], subsystem: 'solar' },
  { id: 'power', code: '102', label: 'Power management', position: [-0.35, 0.15, -3.2], color: '#4d9bd4', labelOffset: [-1.05, 0.85, 0], subsystem: 'power' },
  { id: 'battery', code: '102B', label: 'Battery assembly', position: [0.4, -0.3, -2.7], color: '#3976a8', labelOffset: [1.0, -0.85, 0], subsystem: 'power' },
  { id: 'laser', code: '103', label: 'Ultrafast laser', position: [0, 0.18, -2.12], color: '#45e6ff', labelOffset: [-1.05, 0.9, 0], subsystem: 'laser' },
  { id: 'cathode', code: '104', label: 'Photocathode source', position: [0, 0.08, -1.3], color: '#ff9a48', labelOffset: [-1.05, 0.65, 0], subsystem: 'electron_source' },
  { id: 'gun', code: '104G', label: 'Extraction and injector', position: [0, 0.08, -0.78], color: '#ff8a3d', labelOffset: [1.05, -0.8, 0], subsystem: 'gun' },
  { id: 'dla', code: '105', label: 'DLA-130 accelerator', position: [0, 0.08, 0.2], color: '#45e6ff', labelOffset: [0, 1.15, 0], subsystem: 'dla' },
  { id: 'transport', code: '105T', label: 'Beam transport', position: [0, 0.08, 1.35], color: '#8ba2bb', labelOffset: [-1.05, -0.8, 0], subsystem: 'transport' },
  { id: 'target', code: '106', label: 'Tungsten target chamber', position: [0, 0.08, 1.98], color: '#ffb648', labelOffset: [0, 1.05, 0], subsystem: 'target' },
  { id: 'shielding', code: '106S', label: 'Radiation shielding', position: [0, -0.58, 1.98], color: '#71849c', labelOffset: [1.1, -0.7, 0], subsystem: 'target' },
  { id: 'collection', code: '107', label: 'Positron collection magnets', position: [0, 0.08, 2.65], color: '#ff5ce1', labelOffset: [1.15, 0.9, 0], subsystem: 'positron' },
  { id: 'moderator', code: '107M', label: 'Positron moderator', position: [0, 0.08, 3.3], color: '#c09aff', labelOffset: [-1.05, 0.85, 0], subsystem: 'positron' },
  { id: 'trap', code: '108', label: 'Positron confinement trap', position: [0, 0.08, 4.05], color: '#b68cff', labelOffset: [1.05, -0.85, 0], subsystem: 'trap' },
  { id: 'thermal', code: 'TCS', label: 'Thermal control radiators', position: [1.1, 0.95, 0.65], color: '#4fe3b0', labelOffset: [1.1, 0.45, 0], subsystem: 'thermal' },
  { id: 'avionics', code: 'AVN', label: 'Avionics and flight computer', position: [-0.48, 0.45, -0.15], color: '#a8b5c5', labelOffset: [-1.2, 0.8, 0], subsystem: 'avionics' },
  { id: 'antenna', code: '109', label: 'High-gain antenna', position: [0, 1.0, -4.25], color: '#c5d2df', labelOffset: [0.95, 0.75, 0], subsystem: 'comms' },
]

function thermalColor(t: number | null): string {
  if (t === null || !Number.isFinite(t)) return '#52677e'
  if (t < -40) return '#2869c7'
  if (t < 20) return '#36b7db'
  if (t < 70) return '#4fe3b0'
  if (t < 130) return '#f0c35a'
  if (t < 250) return '#ff8a45'
  return '#ff405d'
}

function readTemperature(id: string, result: SimResult): number | null {
  const panel = result.timeseries.panel_temp_c ?? []
  const target = result.timeseries.target_temp_c ?? []
  if (id === 'solar') return panel.length ? panel[panel.length - 1] : null
  if (id === 'target' || id === 'shielding') return target.length ? target[target.length - 1] : null
  if (id === 'thermal') return result.thermal?.radiator_temperature_c ?? null
  if (['power', 'battery', 'laser', 'avionics'].includes(id)) return Number(result.config.thermal?.bus_temperature_c ?? 20)
  return null
}

function Part({ id, selected, onSelect, children }: {
  id: string
  selected: boolean
  onSelect: (id: string) => void
  children: React.ReactNode
}) {
  return (
    <group
      onClick={(e) => { e.stopPropagation(); onSelect(id) }}
      onPointerOver={() => { document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = 'auto' }}
    >
      {children}
      {selected && <mesh><sphereGeometry args={[0.028, 8, 8]} /><meshBasicMaterial color="#baf6ff" toneMapped={false} /></mesh>}
    </group>
  )
}

function Ring({ z, radius, color = '#9eafc0', tube = 0.035 }: { z: number; radius: number; color?: string; tube?: number }) {
  return (
    <mesh position={[0, 0, z]}>
      <torusGeometry args={[radius, tube, 10, 48]} />
      <meshStandardMaterial color={color} metalness={0.88} roughness={0.25} />
    </mesh>
  )
}

function BusStructure({ mode, selected, onSelect }: { mode: CutawayMode; selected: string | null; onSelect: (id: string) => void }) {
  const isCut = mode !== 'external'
  return (
    <group>
      <Part id="avionics" selected={selected === 'avionics'} onSelect={onSelect}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.9, 0.9, 9.25, 64, 1, true, 0, isCut ? Math.PI * 1.08 : Math.PI * 2]} />
          <meshStandardMaterial color="#263e56" metalness={0.78} roughness={0.34} transparent opacity={isCut ? 0.16 : 0.92} side={THREE.DoubleSide} />
        </mesh>
      </Part>
      {[-4.55, 4.55].map(z => <Ring key={z} z={z} radius={0.9} color="#b5c3d0" tube={0.075} />)}
      {[-3.9, -2.65, -1.35, 0, 1.35, 2.7, 3.9].map(z => <Ring key={z} z={z} radius={0.86} color="#71869b" tube={0.035} />)}
      {[-0.74, 0.74].flatMap(x => [-0.74, 0.74].map(y => (
        <mesh key={x + ':' + y} position={[x, y, 0]}>
          <boxGeometry args={[0.075, 0.075, 8.85]} />
          <meshStandardMaterial color="#9eafbe" metalness={0.9} roughness={0.28} />
        </mesh>
      )))}
      {[-1, 1].map(x => (
        <mesh key={x} position={[x * 1.0, 0, 0]}>
          <boxGeometry args={[0.055, 0.07, 8.85]} />
          <meshStandardMaterial color="#647b91" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

function SolarWing({ side, selected, onSelect, sunlit }: { side: 1 | -1; selected: boolean; onSelect: (id: string) => void; sunlit: boolean }) {
  return (
    <Part id="solar" selected={selected} onSelect={onSelect}>
      <group position={[side * 2.3, 0.06, -3.45]}>
        <mesh position={[side * 0.72, 0, 0]}>
          <boxGeometry args={[1.75, 0.08, 0.12]} />
          <meshStandardMaterial color="#aab8c6" metalness={0.92} roughness={0.23} />
        </mesh>
        <mesh position={[side * 0.12, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.3, 24]} />
          <meshStandardMaterial color="#d0d9e2" metalness={0.92} roughness={0.2} />
        </mesh>
        {Array.from({ length: 4 }, (_, i) => (
          <group key={i} position={[side * (1.45 + i * 0.95), 0, 0]}>
            <mesh>
              <boxGeometry args={[0.88, 0.045, 2.4]} />
              <meshStandardMaterial color="#92a7bb" metalness={0.82} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[0.81, 0.016, 2.32]} />
              <meshStandardMaterial color={sunlit ? '#164f85' : '#102943'} metalness={0.38} roughness={0.28} emissive="#0a4776" emissiveIntensity={sunlit ? 0.45 : 0.04} />
            </mesh>
            {Array.from({ length: 8 }, (_, row) => (
              <mesh key={row} position={[0, 0.042, -1.0 + row * 0.285]}>
                <boxGeometry args={[0.78, 0.006, 0.012]} />
                <meshBasicMaterial color="#71b4e3" />
              </mesh>
            ))}
            {[-0.25, 0, 0.25].map(x => (
              <mesh key={x} position={[x, 0.042, 0]}>
                <boxGeometry args={[0.008, 0.006, 2.22]} />
                <meshBasicMaterial color="#71b4e3" />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </Part>
  )
}

function PowerAndAvionics({ selected, onSelect, mode, temps, hidden }: {
  selected: string | null; onSelect: (id: string) => void; mode: CutawayMode; temps: Record<string, number | null>; hidden: Set<string>
}) {
  return (
    <>
      {!hidden.has('power') && <Part id="power" selected={selected === 'power'} onSelect={onSelect}>
        <group position={[-0.38, -0.22, -3.2]}>
          <mesh><boxGeometry args={[0.94, 0.68, 0.78]} /><meshStandardMaterial color={mode === 'thermal' ? thermalColor(temps.power) : '#536d85'} metalness={0.75} roughness={0.32} /></mesh>
          {[-0.28, 0, 0.28].map(x => <mesh key={x} position={[x, 0, 0.41]}><boxGeometry args={[0.16, 0.43, 0.045]} /><meshStandardMaterial color="#14283d" metalness={0.5} /></mesh>)}
          <mesh position={[0.25, 0.14, 0.44]}><sphereGeometry args={[0.045, 12, 12]} /><meshBasicMaterial color="#4fe3b0" toneMapped={false} /></mesh>
        </group>
      </Part>}
      {!hidden.has('battery') && <Part id="battery" selected={selected === 'battery'} onSelect={onSelect}>
        <group position={[0.46, -0.36, -2.72]}>
          {[-0.22, 0.22].map(x => (
            <group key={x} position={[x, 0, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.19, 0.19, 0.62, 28]} /><meshStandardMaterial color={mode === 'thermal' ? thermalColor(temps.battery) : '#3e709d'} metalness={0.82} roughness={0.28} /></mesh>
              {[-0.33, 0.33].map(z => <Ring key={z} z={z} radius={0.17} color="#becbd6" tube={0.022} />)}
            </group>
          ))}
        </group>
      </Part>}
      {!hidden.has('avionics') && <Part id="avionics" selected={selected === 'avionics'} onSelect={onSelect}>
        <group position={[-0.45, 0.46, -0.12]}>
          <mesh><boxGeometry args={[0.78, 0.34, 0.72]} /><meshStandardMaterial color={mode === 'thermal' ? thermalColor(temps.avionics) : '#91a2b5'} metalness={0.62} roughness={0.38} /></mesh>
          {[-0.22, 0, 0.22].map(x => <mesh key={x} position={[x, 0.19, 0]}><boxGeometry args={[0.12, 0.055, 0.53]} /><meshStandardMaterial color="#293f56" metalness={0.75} /></mesh>)}
        </group>
      </Part>}
    </>
  )
}

function LaserElectronSource({ selected, onSelect, operating, mode, temps, hidden }: {
  selected: string | null; onSelect: (id: string) => void; operating: boolean; mode: CutawayMode; temps: Record<string, number | null>; hidden: Set<string>
}) {
  return (
    <>
      {!hidden.has('laser') && <Part id="laser" selected={selected === 'laser'} onSelect={onSelect}>
        <group position={[0, 0.18, -2.12]}>
          <mesh><boxGeometry args={[0.88, 0.46, 0.86]} /><meshStandardMaterial color={mode === 'thermal' ? thermalColor(temps.laser) : '#294a65'} metalness={0.78} roughness={0.27} /></mesh>
          <mesh position={[0, 0, 0.47]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.17, 0.17, 0.68, 28]} /><meshStandardMaterial color="#b7c7d5" metalness={0.92} roughness={0.2} /></mesh>
          <mesh position={[0, 0, 0.83]}><sphereGeometry args={[0.09, 16, 16]} /><meshBasicMaterial color={operating ? '#45e6ff' : '#315062'} toneMapped={false} /></mesh>
          <mesh position={[0, 0.28, -0.08]}><boxGeometry args={[0.55, 0.07, 0.52]} /><meshStandardMaterial color="#8299ad" metalness={0.87} /></mesh>
        </group>
      </Part>}
      {!hidden.has('cathode') && <Part id="cathode" selected={selected === 'cathode'} onSelect={onSelect}>
        <group position={[0, 0.08, -1.28]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.24, 0.28, 0.46, 32]} /><meshStandardMaterial color="#d3a46e" metalness={0.75} roughness={0.28} /></mesh>
          <mesh position={[0, 0, 0.25]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.19, 0.19, 0.055, 32]} /><meshStandardMaterial color="#ebc58d" metalness={0.5} /></mesh>
        </group>
      </Part>}
      {!hidden.has('gun') && <Part id="gun" selected={selected === 'gun'} onSelect={onSelect}>
        <group position={[0, 0.08, -0.78]}>
          {[-0.23, -0.04, 0.15].map((z, i) => (
            <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.27 - i * 0.045, 0.27 - i * 0.045, 0.07, 32]} />
              <meshStandardMaterial color="#d99a56" metalness={0.85} roughness={0.25} />
            </mesh>
          ))}
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.105, 0.105, 0.58, 24]} /><meshStandardMaterial color="#71869a" metalness={0.92} /></mesh>
        </group>
      </Part>}
    </>
  )
}

function Dla130({ selected, onSelect, operating }: { selected: boolean; onSelect: (id: string) => void; operating: boolean }) {
  const stageZ = useMemo(() => Array.from({ length: 130 }, (_, i) => -0.74 + (i / 129) * 1.94), [])
  return (
    <Part id="dla" selected={selected} onSelect={onSelect}>
      <group>
        {[-0.3, 0.3].map(x => <mesh key={x} position={[x, 0.08, 0.22]}><boxGeometry args={[0.045, 0.045, 2.2]} /><meshStandardMaterial color="#9eb4c6" metalness={0.85} /></mesh>)}
        <mesh position={[0, 0.08, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 2.26, 40, 1, true]} />
          <meshStandardMaterial color="#28516a" metalness={0.65} roughness={0.28} transparent opacity={0.13} side={THREE.DoubleSide} />
        </mesh>
        {stageZ.map((z, i) => (
          <group key={i} position={[0, 0.08, z]}>
            <mesh><torusGeometry args={[0.238, 0.012, 6, 20]} /><meshStandardMaterial color={operating ? (i % 2 ? '#75eaff' : '#c6f4ff') : '#688da3'} metalness={0.4} roughness={0.32} emissive={operating ? '#177f9f' : '#0d2535'} emissiveIntensity={operating ? 0.4 : 0.04} /></mesh>
            {[-1, 1].map(side => <mesh key={side} position={[side * 0.23, 0, 0]}><boxGeometry args={[0.035, 0.075, 0.025]} /><meshStandardMaterial color="#a8d0dc" metalness={0.35} /></mesh>)}
          </group>
        ))}
        {[-0.9, 1.34].map(z => <Ring key={z} z={z} radius={0.34} color="#c2cfda" tube={0.04} />)}
      </group>
    </Part>
  )
}

function TargetAssembly({ selected, onSelect, mode, temp, hidden }: { selected: string | null; onSelect: (id: string) => void; mode: CutawayMode; temp: number | null; hidden: Set<string> }) {
  return (
    <>
      {!hidden.has('transport') && <Part id="transport" selected={selected === 'transport'} onSelect={onSelect}>
        <mesh position={[0, 0.08, 1.42]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.52, 32, 1, true]} />
          <meshStandardMaterial color="#8298ac" metalness={0.88} roughness={0.25} side={THREE.DoubleSide} />
        </mesh>
      </Part>}
      {!hidden.has('target') && <Part id="target" selected={selected === 'target'} onSelect={onSelect}>
        <group position={[0, 0.08, 1.98]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.47, 0.47, 0.68, 40, 1, true]} /><meshStandardMaterial color="#8a9cad" metalness={0.78} roughness={0.3} transparent opacity={0.3} side={THREE.DoubleSide} /></mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.32, 0.32, 0.075, 40]} /><meshStandardMaterial color={mode === 'thermal' ? thermalColor(temp) : '#c2a16a'} metalness={0.9} roughness={0.28} emissive={mode === 'thermal' ? thermalColor(temp) : '#815020'} emissiveIntensity={mode === 'thermal' ? 0.45 : 0.12} /></mesh>
          {[-0.38, 0.38].map(z => <Ring key={z} z={z} radius={0.48} color="#b5c3d0" tube={0.05} />)}
        </group>
      </Part>}
      {!hidden.has('shielding') && <Part id="shielding" selected={selected === 'shielding'} onSelect={onSelect}>
        <group position={[0, -0.62, 1.98]}>
          {[-0.52, 0.52].map(x => <mesh key={x} position={[x, 0, 0]}><boxGeometry args={[0.18, 0.58, 0.86]} /><meshStandardMaterial color={mode === 'thermal' ? thermalColor(temp) : '#637b92'} metalness={0.66} roughness={0.42} /></mesh>)}
          {[-0.35, 0.35].map(z => <mesh key={z} position={[0, 0, z]}><boxGeometry args={[0.9, 0.58, 0.16]} /><meshStandardMaterial color="#526b83" metalness={0.68} roughness={0.42} /></mesh>)}
        </group>
      </Part>}
    </>
  )
}

function PositronSystem({ selected, onSelect, hidden }: { selected: string | null; onSelect: (id: string) => void; hidden: Set<string> }) {
  return (
    <>
      {!hidden.has('collection') && <Part id="collection" selected={selected === 'collection'} onSelect={onSelect}>
        <group>
          {[2.4, 2.64, 2.88].map(z => <Ring key={z} z={z} radius={0.52} color="#e879df" tube={0.065} />)}
          <mesh position={[0, 0.08, 2.64]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.36, 0.36, 0.82, 32, 1, true]} /><meshStandardMaterial color="#97699f" transparent opacity={0.15} side={THREE.DoubleSide} /></mesh>
        </group>
      </Part>}
      {!hidden.has('moderator') && <Part id="moderator" selected={selected === 'moderator'} onSelect={onSelect}>
        <group position={[0, 0.08, 3.3]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.33, 0.33, 0.34, 32]} /><meshStandardMaterial color="#c5a8e8" metalness={0.55} roughness={0.3} /></mesh>
          <Ring z={0} radius={0.35} color="#e0c9ff" tube={0.04} />
        </group>
      </Part>}
      {!hidden.has('trap') && <Part id="trap" selected={selected === 'trap'} onSelect={onSelect}>
        <group position={[0, 0.08, 4.02]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.44, 0.44, 0.98, 40, 1, true]} /><meshStandardMaterial color="#594c79" metalness={0.66} roughness={0.3} transparent opacity={0.28} side={THREE.DoubleSide} /></mesh>
          {[-0.42, -0.22, 0.22, 0.42].map(z => <Ring key={z} z={z} radius={0.48} color="#c09aff" tube={0.06} />)}
          {[-0.48, 0.48].map(z => <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.37, 0.37, 0.08, 32]} /><meshStandardMaterial color="#b7a4d7" metalness={0.82} /></mesh>)}
        </group>
      </Part>}
    </>
  )
}

function ThermalAntenna({ selected, onSelect, mode, temp, hidden }: { selected: string | null; onSelect: (id: string) => void; mode: CutawayMode; temp: number | null; hidden: Set<string> }) {
  return (
    <>
      {!hidden.has('thermal') && <Part id="thermal" selected={selected === 'thermal'} onSelect={onSelect}>
        <group position={[1.12, 0.98, 0.62]}>
          <mesh><boxGeometry args={[1.4, 0.045, 1.9]} /><meshStandardMaterial color={mode === 'thermal' ? thermalColor(temp) : '#399b84'} metalness={0.72} roughness={0.32} /></mesh>
          {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[-0.62 + i * 0.112, 0.055, 0]}><boxGeometry args={[0.035, 0.035, 1.82]} /><meshStandardMaterial color="#a6b9c8" metalness={0.82} /></mesh>)}
        </group>
      </Part>}
      {!hidden.has('antenna') && <Part id="antenna" selected={selected === 'antenna'} onSelect={onSelect}>
        <group position={[0, 1.0, -4.22]}>
          <mesh position={[0, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.68, 0.025, 8, 48]} /><meshStandardMaterial color="#c7d3df" metalness={0.88} /></mesh>
          <mesh position={[0, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]}><circleGeometry args={[0.65, 48]} /><meshStandardMaterial color="#93a8bd" metalness={0.4} roughness={0.52} side={THREE.DoubleSide} transparent opacity={0.2} /></mesh>
          <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.025, 0.025, 0.64, 10]} /><meshStandardMaterial color="#c5d1dc" metalness={0.9} /></mesh>
          <mesh position={[0, 0.83, 0]}><sphereGeometry args={[0.085, 12, 12]} /><meshStandardMaterial color="#e0e8ef" metalness={0.8} /></mesh>
          {[-0.42, 0.42].map(x => <mesh key={x} position={[x, 0.34, 0]} rotation={[0, 0, x]}><boxGeometry args={[0.035, 0.65, 0.035]} /><meshStandardMaterial color="#aebdca" metalness={0.85} /></mesh>)}
        </group>
      </Part>}
    </>
  )
}

function ParticleFlow({ results, mode }: { results: SimResult; mode: CutawayMode }) {
  const group = useRef<THREE.Group>(null)
  const electronRate = results.chain.electrons_target_per_s
  const positronRate = results.chain.captured_per_s
  useFrame(({ clock }) => {
    if (!group.current) return
    group.current.children.forEach((child, i) => {
      const u = (clock.elapsedTime * 0.2 + i / group.current!.children.length) % 1
      const electron = i < 10
      const z = electron ? -0.8 + u * 2.7 : 1.95 + u * 1.9
      child.position.set(electron ? 0 : 0.2 * Math.sin(u * Math.PI * 2), electron ? 0.08 : 0.18, z)
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial
      const rate = electron ? electronRate : positronRate
      mat.opacity = rate > 0 ? (mode === 'particle' ? 0.98 : 0.5) : 0.035
      mat.color.set(electron ? '#ff9a48' : '#ff5ce1')
    })
  })
  return <group ref={group}>{Array.from({ length: 20 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.045, 10, 10]} /><meshBasicMaterial color="#ff9a48" transparent opacity={0.65} toneMapped={false} /></mesh>)}</group>
}

function Scene({ results, selected, onSelect, mode, hidden, showLabels }: {
  results: SimResult; selected: string | null; onSelect: (id: string) => void; mode: CutawayMode; hidden: Set<string>; showLabels: boolean
}) {
  const n = results.timeseries.sunlit?.length ?? 0
  const sunlit = n ? results.timeseries.sunlit[n - 1] : true
  const operating = results.chain.electrons_target_per_s > 0
  const temps = useMemo(() => Object.fromEntries(CUTAWAY_MODULES.map(m => [m.id, readTemperature(m.id, results)])) as Record<string, number | null>, [results])
  const visible = (id: string) => !hidden.has(id)
  return (
    <>
      <color attach="background" args={['#030811']} />
      <fog attach="fog" args={['#030811', 22, 48]} />
      <ambientLight intensity={0.72} />
      <directionalLight position={[8, 12, 9]} intensity={2.5} color="#edf6ff" />
      <directionalLight position={[-10, -5, -8]} intensity={0.65} color="#3a7cb6" />
      <pointLight position={[0, 3, 0]} intensity={3} distance={18} color="#45e6ff" />
      <Stars radius={65} depth={32} count={1600} factor={2.7} saturation={0.08} fade speed={0.16} />

      <BusStructure mode={mode} selected={selected} onSelect={onSelect} />
      {visible('solar') && <><SolarWing side={-1} selected={selected === 'solar'} onSelect={onSelect} sunlit={Boolean(sunlit)} /><SolarWing side={1} selected={selected === 'solar'} onSelect={onSelect} sunlit={Boolean(sunlit)} /></>}
      {(visible('power') || visible('battery') || visible('avionics')) && <PowerAndAvionics selected={selected} onSelect={onSelect} mode={mode} temps={temps} hidden={hidden} />}
      {(visible('laser') || visible('cathode') || visible('gun')) && <LaserElectronSource selected={selected} onSelect={onSelect} operating={operating} mode={mode} temps={temps} hidden={hidden} />}
      {visible('dla') && <Dla130 selected={selected === 'dla'} onSelect={onSelect} operating={operating} />}
      {(visible('transport') || visible('target') || visible('shielding')) && <TargetAssembly selected={selected} onSelect={onSelect} mode={mode} temp={temps.target ?? null} hidden={hidden} />}
      {(visible('collection') || visible('moderator') || visible('trap')) && <PositronSystem selected={selected} onSelect={onSelect} hidden={hidden} />}
      {(visible('thermal') || visible('antenna')) && <ThermalAntenna selected={selected} onSelect={onSelect} mode={mode} temp={temps.thermal ?? null} hidden={hidden} />}
      <ParticleFlow results={results} mode={mode} />

      {mode === 'radiation' && (
        <mesh position={[0, 0, 1.95]}>
          <sphereGeometry args={[1.15, 28, 20]} />
          <meshBasicMaterial color="#a56bff" transparent opacity={0.09} wireframe />
        </mesh>
      )}

      {showLabels && CUTAWAY_MODULES.filter(m => visible(m.id)).map(m => (
        <Html key={m.id} position={[m.position[0] + m.labelOffset[0], m.position[1] + m.labelOffset[1], m.position[2] + m.labelOffset[2]]} center distanceFactor={13}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onSelect(m.id) }}
            className={\`whitespace-nowrap rounded-md border px-2 py-1 font-mono text-[10px] shadow-lg backdrop-blur-sm \${selected === m.id ? 'border-cyan-300 bg-[#06263a]/95 text-cyan-100' : 'border-slate-600/70 bg-[#071321]/90 text-slate-200 hover:border-cyan-400'}\`}
          >
            {m.code} · {m.label}
            {mode === 'thermal' && temps[m.id] !== null ? \` · \${fmt(temps[m.id] as number, 1)} °C\` : ''}
          </button>
        </Html>
      ))}

      <OrbitControls makeDefault enableDamping dampingFactor={0.08} enablePan minDistance={5} maxDistance={27} target={[0, 0, 0]} autoRotate={false} />
    </>
  )
}

export function MasterCutaway({
  results, selected, onSelect, mode, hidden, showLabels,
}: {
  results: SimResult; selected: string | null; onSelect: (id: string) => void; mode: CutawayMode; hidden: Set<string>; showLabels: boolean
}) {
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    if (!fullscreen) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setFullscreen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])

  const container = fullscreen
    ? 'fixed inset-2 z-[100] h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)]'
    : 'relative h-[min(76vh,850px)] min-h-[580px] w-full'

  return (
    <div className={\`\${container} overflow-hidden rounded-xl border border-cyan/20 bg-[#030811] shadow-2xl\`}>
      <Canvas
        camera={{ position: [10.8, 7.6, 12.4], fov: 38, near: 0.1, far: 120 }}
        dpr={[1, 1.6]}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      >
        <Scene results={results} selected={selected} onSelect={onSelect} mode={mode} hidden={hidden} showLabels={showLabels} />
      </Canvas>
      <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-slate-600/60 bg-[#061321]/88 px-3 py-2 font-mono text-[10px] text-slate-300 backdrop-blur">
        <div className="text-[11px] font-semibold tracking-[0.16em] text-cyan-200">S-POMC · SPACECRAFT CUTAWAY</div>
        <div className="mt-1 text-slate-400">Concept geometry · longitudinal payload arrangement</div>
        <div className="mt-1">Electrons at target: {sci(results.chain.electrons_target_per_s, 2)} /s</div>
        <div>Confined positrons: {sci(results.chain.trap_final_population, 2)}</div>
      </div>
      <button
        type="button"
        onClick={() => setFullscreen(v => !v)}
        className="absolute right-3 top-3 z-20 rounded-lg border border-cyan/40 bg-[#071a2b]/95 px-3 py-2 font-mono text-[10px] tracking-wider text-cyan-100 shadow-lg backdrop-blur hover:bg-cyan/15"
      >
        {fullscreen ? 'EXIT FULL SCREEN · ESC' : 'EXPAND 3D VIEW ↗'}
      </button>
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border border-slate-700/60 bg-[#061321]/85 px-2 py-1 font-mono text-[9px] text-slate-400 backdrop-blur">
        DRAG · ROTATE &nbsp; SCROLL · ZOOM &nbsp; RIGHT-DRAG · PAN
      </div>
    </div>
  )
}
