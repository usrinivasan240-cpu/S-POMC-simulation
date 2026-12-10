import { Suspense, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, Line, OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { usePlayback, useSim } from '../state/SimulationContext'

function useEarthTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 512
    const ctx = canvas.getContext('2d')!
    const grad = ctx.createLinearGradient(0, 0, 0, 512)
    grad.addColorStop(0, '#071b30')
    grad.addColorStop(0.5, '#0a2b47')
    grad.addColorStop(1, '#061524')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 512)

    let seed = 7
    const random = () => {
      seed = (seed * 9301 + 49297) % 233280
      return seed / 233280
    }
    for (let i = 0; i < 90; i += 1) {
      const x = random() * 1024
      const y = 50 + random() * 412
      const rx = 12 + random() * 70
      const ry = 8 + random() * 42
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, random() * Math.PI, 0, Math.PI * 2)
      const tone = random()
      ctx.fillStyle =
        tone > 0.82 ? 'rgba(48,110,78,0.75)' : tone > 0.58 ? 'rgba(22,84,72,0.6)' : 'rgba(16,52,74,0.65)'
      ctx.fill()
    }
    for (let i = 0; i < 28; i += 1) {
      ctx.beginPath()
      ctx.ellipse(random() * 1024, random() * 512, 40 + random() * 120, 4 + random() * 10, 0, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(180,220,255,0.045)'
      ctx.fill()
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }, [])
}

function Earth({ sunlit }: { sunlit: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const texture = useEarthTexture()
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.02
  })
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[3, 64, 48]} />
        <meshStandardMaterial map={texture} roughness={0.82} metalness={0.08} emissive="#06121f" emissiveIntensity={0.35} />
      </mesh>
      <mesh>
        <sphereGeometry args={[3.05, 48, 32]} />
        <meshBasicMaterial color="#2f8cff" transparent opacity={sunlit ? 0.09 : 0.05} side={THREE.BackSide} />
      </mesh>
      <mesh>
        <sphereGeometry args={[3.28, 32, 20]} />
        <meshBasicMaterial color="#3fa9ff" transparent opacity={0.035} side={THREE.BackSide} />
      </mesh>
    </group>
  )
}

function ParticleStream({
  from,
  to,
  color,
  active,
  count = 6,
  speed = 0.35,
}: {
  from: [number, number, number]
  to: [number, number, number]
  color: string
  active: boolean
  count?: number
  speed?: number
}) {
  const group = useRef<THREE.Group>(null)
  const particles = useMemo(
    () => Array.from({ length: count }, (_, i) => ({ offset: i / count, mesh: null as THREE.Mesh | null })),
    [count],
  )
  useFrame(({ clock }) => {
    if (!group.current) return
    group.current.children.forEach((child, i) => {
      const p = particles[i]
      if (!p) return
      const u = (clock.elapsedTime * speed + p.offset) % 1
      child.position.set(
        THREE.MathUtils.lerp(from[0], to[0], u),
        THREE.MathUtils.lerp(from[1], to[1], u),
        THREE.MathUtils.lerp(from[2], to[2], u),
      )
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial
      mat.opacity = active ? 0.45 + 0.55 * Math.sin(u * Math.PI) : 0.08
    })
  })
  return (
    <group ref={group}>
      {particles.map((p, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.035, 10, 10]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

function SolarWing({ side, sunlit }: { side: 1 | -1; sunlit: boolean }) {
  const x = side * 2.05
  return (
    <group position={[x, 0, 0]}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[side * (0.52 + i * 0.5), 0, 0]}>
          <boxGeometry args={[0.46, 0.035, 2.2]} />
          <meshStandardMaterial
            color="#12335c"
            metalness={0.55}
            roughness={0.35}
            emissive="#1d6fb8"
            emissiveIntensity={sunlit ? 0.55 : 0.08}
          />
        </mesh>
      ))}
      <mesh position={[side * 1.03, 0, 0]}>
        <boxGeometry args={[2.02, 0.02, 0.04]} />
        <meshStandardMaterial color="#3da9e8" emissive="#3da9e8" emissiveIntensity={sunlit ? 0.8 : 0.1} />
      </mesh>
      <mesh position={[side * 0.06, 0, 0]}>
        <boxGeometry args={[0.18, 0.12, 0.12]} />
        <meshStandardMaterial color="#8a97a8" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function SpacecraftModel({
  sunlit,
  operating,
  labels,
}: {
  sunlit: boolean
  operating: boolean
  labels: boolean
}) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.z = Math.sin(clock.elapsedTime * 0.15) * 0.025
  })
  return (
    <group ref={group} scale={0.62}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.11, 0.11, 3.4, 16]} />
        <meshStandardMaterial color="#8b98a8" metalness={0.85} roughness={0.3} />
      </mesh>

      <SolarWing side={1} sunlit={sunlit} />
      <SolarWing side={-1} sunlit={sunlit} />

      <group position={[0, 0.42, 0]}>
        <mesh>
          <boxGeometry args={[1.6, 0.05, 1.1]} />
          <meshStandardMaterial color="#cdd6e2" metalness={0.3} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[1.5, 0.02, 1.0]} />
          <meshStandardMaterial color="#e4ebf4" emissive="#24435f" emissiveIntensity={0.15} />
        </mesh>
      </group>

      <group position={[0, 0, -1.45]}>
        <mesh>
          <boxGeometry args={[0.9, 0.55, 0.8]} />
          <meshStandardMaterial color="#1b2c44" metalness={0.6} roughness={0.4} />
        </mesh>
        {[-0.3, 0, 0.3].map((x) => (
          <mesh key={x} position={[x, 0.42, 0]}>
            <boxGeometry args={[0.16, 0.3, 0.7]} />
            <meshStandardMaterial color="#33465e" metalness={0.7} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0.5, 0, 0.2]}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshStandardMaterial color={operating ? '#45e6ff' : '#3a4d63'} emissive={operating ? '#45e6ff' : '#000000'} emissiveIntensity={2} />
        </mesh>
      </group>

      <mesh position={[0, 0, -0.85]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.28, 0.35, 20]} />
        <meshStandardMaterial color="#aab6c6" metalness={0.9} roughness={0.25} />
      </mesh>

      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i} position={[0, i % 2 === 0 ? 0.03 : -0.03, -0.4 + i * 0.118]}>
          <boxGeometry args={[0.3, 0.14, 0.07]} />
          <meshStandardMaterial
            color="#2b4b68"
            metalness={0.65}
            roughness={0.3}
            emissive={operating ? '#45e6ff' : '#0d2436'}
            emissiveIntensity={operating ? 1.5 : 0.15}
          />
        </mesh>
      ))}

      <group position={[0, 0, 1.28]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 0.07, 28]} />
          <meshStandardMaterial
            color="#7a6a4f"
            metalness={0.9}
            roughness={0.35}
            emissive={operating ? '#ffb648' : '#1d1a10'}
            emissiveIntensity={operating ? 1.1 : 0.08}
          />
        </mesh>
        <mesh position={[0, 0, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.26, 0.035, 12, 32]} />
          <meshStandardMaterial color="#4d5c70" metalness={0.85} roughness={0.3} />
        </mesh>
      </group>

      <group position={[0, 0, 1.85]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.3, 16]} />
          <meshStandardMaterial color="#9aa7b7" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.2, 0.03, 12, 32]} />
          <meshStandardMaterial color="#b68cff" emissive="#b68cff" emissiveIntensity={operating ? 1.1 : 0.1} />
        </mesh>
        <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, 1.2]}>
          <torusGeometry args={[0.2, 0.03, 12, 32]} />
          <meshStandardMaterial color="#b68cff" emissive="#b68cff" emissiveIntensity={operating ? 1.1 : 0.1} />
        </mesh>
      </group>

      <mesh position={[0, 0, 2.25]}>
        <cylinderGeometry args={[0.24, 0.24, 0.5, 24, 1, true]} />
        <meshStandardMaterial color="#40335c" metalness={0.5} roughness={0.4} side={THREE.DoubleSide} transparent opacity={0.85} />
      </mesh>

      <group position={[0, 0, -2.05]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.5, 10]} />
          <meshStandardMaterial color="#9aa7b7" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, -0.32]} rotation={[Math.PI / 2.4, 0, 0]}>
          <sphereGeometry args={[0.36, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#b9c6d6" metalness={0.6} roughness={0.35} side={THREE.DoubleSide} />
        </mesh>
      </group>

      <ParticleStream from={[0, 0, -0.55]} to={[0, 0, 1.32]} color="#45e6ff" active={operating} count={7} speed={0.45} />
      <ParticleStream from={[0, 0.08, 1.4]} to={[0, 0.02, 2.35]} color="#b68cff" active={operating} count={4} speed={0.22} />

      {labels && (
        <>
          <Html position={[0, 0.85, -1.5]} center distanceFactor={8}>
            <span className="whitespace-nowrap rounded border border-cyan/30 bg-[#02060f]/80 px-1.5 py-0.5 font-mono text-[9px] text-cyan">
              LASER + GUN
            </span>
          </Html>
          <Html position={[0, -0.65, 0.4]} center distanceFactor={8}>
            <span className="whitespace-nowrap rounded border border-cyan/30 bg-[#02060f]/80 px-1.5 py-0.5 font-mono text-[9px] text-cyan">
              DLA-130
            </span>
          </Html>
          <Html position={[0, 0.62, 1.35]} center distanceFactor={8}>
            <span className="whitespace-nowrap rounded border border-amber/30 bg-[#02060f]/80 px-1.5 py-0.5 font-mono text-[9px] text-amber">
              W TARGET
            </span>
          </Html>
          <Html position={[0, -0.62, 2.2]} center distanceFactor={8}>
            <span className="whitespace-nowrap rounded border border-violet/30 bg-[#02060f]/80 px-1.5 py-0.5 font-mono text-[9px] text-violet">
              POSITRON TRAP
            </span>
          </Html>
        </>
      )}
    </group>
  )
}

function OrbitSystem({
  labels,
  time,
  period,
  sunlit,
  operating,
}: {
  labels: boolean
  time: number
  period: number
  sunlit: boolean
  operating: boolean
}) {
  const phase = (time / period) % 1
  const angle = phase * Math.PI * 2 + 0.6
  const radius = 7.4
  const inclination = THREE.MathUtils.degToRad(35)

  const ringPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 160; i += 1) {
      const a = (i / 160) * Math.PI * 2
      pts.push([Math.cos(a) * radius, Math.sin(a) * radius, 0])
    }
    return pts
  }, [])

  return (
    <group rotation={[0, 0, inclination]}>
      <Line points={ringPoints} color="#1d5f88" lineWidth={1} transparent opacity={0.55} />
      <Line
        points={ringPoints.slice(0, Math.max(2, Math.floor(phase * 160) + 1))}
        color="#45e6ff"
        lineWidth={1.6}
        transparent
        opacity={0.65}
      />
      <group position={[Math.cos(angle) * radius, Math.sin(angle) * radius, 0]} rotation={[0, 0, angle - Math.PI / 2]}>
        <SpacecraftModel sunlit={sunlit} operating={operating} labels={labels} />
      </group>
    </group>
  )
}

function SceneContents({
  labels,
  showEarth = true,
  time,
  period,
  sunlit,
  operating,
}: {
  labels: boolean
  showEarth?: boolean
  time: number
  period: number
  sunlit: boolean
  operating: boolean
}) {
  return (
    <>
      <color attach="background" args={['#02050c']} />
      <fog attach="fog" args={['#02050c', 26, 70]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[18, 10, 14]} intensity={2.6} color="#fff2dc" />
      <directionalLight position={[-10, -6, -12]} intensity={0.22} color="#3a6ea8" />
      <pointLight position={[0, 0, 4]} intensity={1.6} color="#45e6ff" distance={14} />
      <Stars radius={90} depth={45} count={4200} factor={3.6} saturation={0.1} fade speed={0.4} />
      {showEarth && <Earth sunlit={sunlit} />}
      <OrbitSystem labels={labels} time={time} period={period} sunlit={sunlit} operating={operating} />
      <mesh position={[26, 13, 20]}>
        <sphereGeometry args={[2.2, 24, 24]} />
        <meshBasicMaterial color="#ffe6b0" toneMapped={false} />
      </mesh>
      <pointLight position={[26, 13, 20]} intensity={1800} distance={80} color="#fff0d0" />
      <OrbitControls enablePan={false} minDistance={4.5} maxDistance={26} autoRotate autoRotateSpeed={0.25} target={[2.5, 0, 0]} />
    </>
  )
}

function useLiveSceneState() {
  const { results } = useSim()
  const { time } = usePlayback()
  const period = results?.meta.orbit_period_s || 5760
  const ts = results?.timeseries
  const idx = ts ? Math.min(ts.t.length - 1, Math.max(0, Math.round(time / (results!.meta.dt_s || 1)))) : 0
  return {
    time,
    period,
    sunlit: ts?.sunlit[idx] ?? true,
    operating: ts?.payload_operating[idx] ?? true,
  }
}

export function SpacecraftView({ labels = true }: { labels?: boolean }) {
  const live = useLiveSceneState()
  return (
    <div className="h-full w-full">
      <Canvas camera={{ position: [10, 7, 12], fov: 42 }} dpr={[1, 1.75]} gl={{ antialias: true }}>
        <Suspense fallback={null}>
          <SceneContents labels={labels} {...live} />
        </Suspense>
      </Canvas>
    </div>
  )
}

export function SpacecraftThumb({ labels = false }: { labels?: boolean }) {
  const [mounted, setMounted] = useState(true)
  const live = useLiveSceneState()
  return (
    <div className="relative h-[300px] w-full overflow-hidden rounded-lg border border-line/60 bg-[#02050c]">
      {mounted && (
        <Canvas camera={{ position: [9, 6, 13], fov: 45 }} dpr={[1, 1.5]}>
          <Suspense fallback={null}>
            <SceneContents labels={labels} {...live} />
          </Suspense>
        </Canvas>
      )}
      <button
        type="button"
        onClick={() => setMounted((v) => !v)}
        className="absolute bottom-2 right-2 rounded border border-line/70 bg-panel/80 px-2 py-1 font-mono text-[9px] text-muted hover:text-cyan"
      >
        {mounted ? 'PAUSE 3D' : 'RESUME 3D'}
      </button>
    </div>
  )
}
