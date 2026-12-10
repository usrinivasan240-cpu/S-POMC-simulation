import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'

export type MiniVariant =
  | 'orbit'
  | 'solar'
  | 'laser'
  | 'dla'
  | 'target'
  | 'collection'
  | 'moderation'
  | 'trap'

function Flow({
  start,
  end,
  color,
  count = 5,
  speed = 1,
  radius = 0.045,
}: {
  start: [number, number, number]
  end: [number, number, number]
  color: string
  count?: number
  speed?: number
  radius?: number
}) {
  const group = useRef<THREE.Group>(null)
  const offsets = useMemo(() => Array.from({ length: count }, (_, i) => i / count), [count])
  useFrame(({ clock }) => {
    if (!group.current) return
    group.current.children.forEach((child, i) => {
      const u = (clock.elapsedTime * speed * 0.25 + offsets[i]) % 1
      child.position.set(
        THREE.MathUtils.lerp(start[0], end[0], u),
        THREE.MathUtils.lerp(start[1], end[1], u),
        THREE.MathUtils.lerp(start[2], end[2], u),
      )
    })
  })
  return (
    <group ref={group}>
      {offsets.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[radius, 10, 10]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

function Grid() {
  return <gridHelper args={[14, 28, '#12304a', '#0a1b2b']} position={[0, -1.7, 0]} />
}

function OrbitMini() {
  const craft = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const a = clock.elapsedTime * 0.35
    if (craft.current) {
      craft.current.position.set(Math.cos(a) * 3, 0, Math.sin(a) * 3)
      craft.current.rotation.y = -a
    }
  })
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[6, 6, 6]} intensity={2} />
      <mesh>
        <sphereGeometry args={[1.45, 48, 32]} />
        <meshStandardMaterial color="#0b2c47" roughness={0.8} emissive="#06182a" emissiveIntensity={0.5} />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.48, 32, 20]} />
        <meshBasicMaterial color="#3fa9ff" transparent opacity={0.07} side={THREE.BackSide} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3, 0.012, 8, 120]} />
        <meshBasicMaterial color="#2a7da8" transparent opacity={0.7} />
      </mesh>
      <group ref={craft} scale={0.32}>
        <mesh>
          <boxGeometry args={[0.6, 0.4, 1.3]} />
          <meshStandardMaterial color="#9aa7b7" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[1.05, 0, 0]}>
          <boxGeometry args={[1.5, 0.04, 0.7]} />
          <meshStandardMaterial color="#1c5c96" emissive="#2c8ed6" emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[-1.05, 0, 0]}>
          <boxGeometry args={[1.5, 0.04, 0.7]} />
          <meshStandardMaterial color="#1c5c96" emissive="#2c8ed6" emissiveIntensity={0.6} />
        </mesh>
      </group>
      <mesh position={[6, 3, 2]}>
        <sphereGeometry args={[0.7, 20, 20]} />
        <meshBasicMaterial color="#ffe0a3" toneMapped={false} />
      </mesh>
      <pointLight position={[6, 3, 2]} intensity={80} distance={30} />
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.4} />
    </>
  )
}

function SolarMini() {
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[5, 4, 4]} intensity={2.4} color="#fff1d6" />
      <group rotation={[0.15, -0.4, 0]}>
        <mesh>
          <boxGeometry args={[3.6, 0.06, 2]} />
          <meshStandardMaterial color="#12345e" metalness={0.5} roughness={0.35} emissive="#1b6aa8" emissiveIntensity={0.4} />
        </mesh>
        {[-1.2, -0.4, 0.4, 1.2].map((x) => (
          <mesh key={x} position={[x, 0.035, 0]}>
            <boxGeometry args={[0.02, 0.012, 1.9]} />
            <meshBasicMaterial color="#54c8ff" />
          </mesh>
        ))}
        {[-0.6, 0, 0.6].map((z) => (
          <mesh key={z} position={[0, 0.035, z]}>
            <boxGeometry args={[3.5, 0.012, 0.02]} />
            <meshBasicMaterial color="#54c8ff" />
          </mesh>
        ))}
        <mesh position={[0, -0.05, 0]}>
          <boxGeometry args={[3.7, 0.05, 0.08]} />
          <meshStandardMaterial color="#8e9cab" metalness={0.85} roughness={0.25} />
        </mesh>
      </group>
      <mesh position={[3.6, 2.2, -1.6]}>
        <sphereGeometry args={[0.75, 24, 24]} />
        <meshBasicMaterial color="#ffd783" toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <Line
          key={i}
          points={[
            [3.6, 2.2, -1.6],
            [2.2, 1.2 - i * 0.35, -0.8],
            [0.8, 0.25, 0],
          ]}
          color="#ffcf73"
          lineWidth={1.2}
          dashed
          dashSize={0.16}
          gapSize={0.1}
          transparent
          opacity={0.75}
        />
      ))}
      <Flow start={[3.2, 2, -1.4]} end={[0.6, 0.2, 0]} color="#ffd166" count={4} speed={1.6} radius={0.035} />
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.5} />
    </>
  )
}

function LaserMini() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 5, 5]} intensity={1.8} />
      <group position={[-1.9, 0, 0]}>
        <mesh>
          <boxGeometry args={[1.4, 0.85, 0.9]} />
          <meshStandardMaterial color="#1c2b42" metalness={0.7} roughness={0.35} />
        </mesh>
        {[-0.28, 0, 0.28].map((z) => (
          <mesh key={z} position={[-0.45, 0.55, z]}>
            <boxGeometry args={[0.18, 0.35, 0.16]} />
            <meshStandardMaterial color="#34475f" metalness={0.8} roughness={0.25} />
          </mesh>
        ))}
        <mesh position={[0.35, 0.1, 0.46]}>
          <circleGeometry args={[0.09, 16]} />
          <meshBasicMaterial color="#45ffdc" toneMapped={false} />
        </mesh>
      </group>
      <mesh position={[-0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.11, 2.6, 20, 1, true]} />
        <meshBasicMaterial color="#2cffc8" transparent opacity={0.22} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <Flow start={[-1.1, 0.1, 0]} end={[0.75, 0.1, 0]} color="#45ffdc" count={6} speed={2.2} radius={0.04} />
      <mesh position={[1.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.28, 0.28, 0.08, 24]} />
        <meshStandardMaterial color="#c8b272" metalness={0.85} roughness={0.3} emissive="#ffb648" emissiveIntensity={0.5} />
      </mesh>
      <Flow start={[1.2, 0, 0]} end={[4, 0, 0]} color="#45e6ff" count={5} speed={1.4} radius={0.05} />
      <Line points={[[1.15, 0, 0], [4.2, 0, 0]]} color="#45e6ff" lineWidth={1} transparent opacity={0.35} />
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.4} />
    </>
  )
}

function DlaMini() {
  const particles = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!particles.current) return
    particles.current.children.forEach((child, i) => {
      const u = (clock.elapsedTime * 0.4 + i / particles.current!.children.length) % 1
      child.position.x = -2 + u * 4
      child.position.y = Math.sin(u * Math.PI * 3) * 0.06
    })
  })
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 6, 4]} intensity={1.8} />
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[5, 0.08, 0.3]} />
        <meshStandardMaterial color="#1a2b42" metalness={0.7} roughness={0.4} />
      </mesh>
      {Array.from({ length: 11 }, (_, i) => (
        <group key={i} position={[-2 + i * 0.4, 0, 0]}>
          <mesh position={[0, 0.38, 0]}>
            <boxGeometry args={[0.1, 0.25, 0.34]} />
            <meshStandardMaterial color="#284a66" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.2, 0]} rotation={[0, 0, 0.35]}>
            <boxGeometry args={[0.18, 0.03, 0.4]} />
            <meshStandardMaterial color="#45e6ff" emissive="#45e6ff" emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.2, 0]}>
            <boxGeometry args={[0.03, 0.12, 0.28]} />
            <meshStandardMaterial color="#45e6ff" emissive="#45e6ff" emissiveIntensity={1.2} />
          </mesh>
        </group>
      ))}
      <group ref={particles}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} position={[-2 + i * 0.4, 0, 0]}>
            <sphereGeometry args={[0.055, 10, 10]} />
            <meshBasicMaterial color="#7ef0ff" toneMapped={false} />
          </mesh>
        ))}
      </group>
      <Line points={[[-2.3, 0, 0], [2.3, 0, 0]]} color="#2b6f8e" lineWidth={1} transparent opacity={0.6} />
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.3} />
    </>
  )
}

function TargetMini() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 5, 5]} intensity={1.8} />
      <mesh position={[0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.75, 0.75, 0.35, 32]} />
        <meshStandardMaterial color="#5f6c7c" metalness={0.9} roughness={0.35} emissive="#3a2a12" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0.58, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.45, 0.45, 0.02, 32]} />
        <meshStandardMaterial color="#c9a25a" metalness={0.9} roughness={0.25} emissive="#ffb648" emissiveIntensity={0.8} />
      </mesh>
      <Flow start={[-3.4, 0, 0]} end={[0.45, 0, 0]} color="#45e6ff" count={6} speed={1.9} radius={0.035} />
      <Line points={[[-3.4, 0, 0], [0.45, 0, 0]]} color="#2b8fae" lineWidth={1.4} transparent opacity={0.5} />
      {[-0.35, -0.12, 0.1, 0.3].map((y, i) => (
        <Line
          key={i}
          points={[
            [0.6, 0, 0],
            [2.1, y, 0.35 - i * 0.18],
            [3.3, y * 1.6, 0.8 - i * 0.4],
          ]}
          color="#ffd166"
          lineWidth={1.2}
          dashed
          dashSize={0.18}
          gapSize={0.12}
          transparent
          opacity={0.75}
        />
      ))}
      <Flow start={[0.7, 0, 0]} end={[3, 0.2, 0.4]} color="#ffd166" count={5} speed={1.1} radius={0.035} />
      <mesh position={[3.5, 0.4, 0.7]}>
        <torusGeometry args={[0.38, 0.04, 12, 36]} />
        <meshStandardMaterial color="#b68cff" emissive="#b68cff" emissiveIntensity={0.8} />
      </mesh>
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.3} />
    </>
  )
}

function CollectionMini() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.8} />
      <group position={[-1.6, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.32, 0.4, 0.2, 24]} />
          <meshStandardMaterial color="#c9a25a" metalness={0.9} roughness={0.3} />
        </mesh>
      </group>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[-0.4 + i * 0.75, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.55, 0.07, 12, 36]} />
          <meshStandardMaterial color="#3b6c9d" metalness={0.85} roughness={0.3} emissive="#1f6f9e" emissiveIntensity={0.4} />
        </mesh>
      ))}
      <Line
        points={[
          [-1.2, 0, 0],
          [-0.5, 0.35, 0.2],
          [0.3, 0.45, 0.3],
          [1.4, 0.15, 0.1],
          [2.4, 0, 0],
        ]}
        color="#b68cff"
        lineWidth={1.4}
        dashed
        dashSize={0.14}
        gapSize={0.1}
        transparent
        opacity={0.7}
      />
      <Flow start={[-1.2, 0, 0]} end={[2.4, 0, 0]} color="#c7a3ff" count={5} speed={1.2} radius={0.045} />
      <mesh position={[2.6, 0, 0]}>
        <boxGeometry args={[0.5, 0.8, 0.8]} />
        <meshStandardMaterial color="#2e4058" metalness={0.6} roughness={0.4} />
      </mesh>
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.35} />
    </>
  )
}

function ModerationMini() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 5, 4]} intensity={1.6} />
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[1.6, 1.2, 1.2]} />
        <meshStandardMaterial color="#5a6474" metalness={0.5} roughness={0.5} transparent opacity={0.55} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[-0.6 + i * 0.3, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.2, 0.025, 8, 24]} />
          <meshBasicMaterial color="#4fe3b0" transparent opacity={0.45} />
        </mesh>
      ))}
      <Flow start={[-2.2, 0.3, 0]} end={[-0.4, 0.1, 0]} color="#b68cff" count={4} speed={1.1} radius={0.04} />
      <Flow start={[0.6, 0.05, 0]} end={[2.2, 0, 0]} color="#4fe3b0" count={4} speed={0.35} radius={0.04} />
      <mesh position={[2.4, 0, 0]}>
        <boxGeometry args={[0.3, 0.3, 0.3]} />
        <meshStandardMaterial color="#4fe3b0" emissive="#4fe3b0" emissiveIntensity={0.6} />
      </mesh>
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.35} />
    </>
  )
}

function TrapMini() {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = clock.elapsedTime * 0.35
  })
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 5, 4]} intensity={1.7} />
      {[-0.5, 0.5].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.85, 0.06, 12, 40]} />
          <meshStandardMaterial color="#6d55a0" metalness={0.8} roughness={0.3} emissive="#b68cff" emissiveIntensity={0.5} />
        </mesh>
      ))}
      {[-0.5, 0.5].map((x) => (
        <mesh key={`cap${x}`} position={[x * 1.9, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.7, 0.7, 0.08, 32]} />
          <meshStandardMaterial color="#3b3352" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      <group ref={group}>
        {Array.from({ length: 26 }, (_, i) => {
          const a = (i / 26) * Math.PI * 2
          const r = 0.35 + (i % 5) * 0.07
          return (
            <mesh key={i} position={[Math.cos(a) * r, Math.sin(a) * r * 0.8, Math.sin(a * 1.7) * 0.35]}>
              <sphereGeometry args={[0.035, 8, 8]} />
              <meshBasicMaterial color="#d4b8ff" toneMapped={false} />
            </mesh>
          )
        })}
      </group>
      <Flow start={[2.4, 0, 0]} end={[0.5, 0, 0]} color="#c7a3ff" count={4} speed={0.8} radius={0.04} />
      <Grid />
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.35} />
    </>
  )
}

const CAMERAS: Record<MiniVariant, [number, number, number]> = {
  orbit: [7, 5, 7],
  solar: [5, 4, 6],
  laser: [5, 3.5, 5.5],
  dla: [4.5, 3.5, 5],
  target: [5, 3.5, 5],
  collection: [5.5, 3.5, 5],
  moderation: [4.5, 3.5, 5],
  trap: [4.5, 3.5, 4.5],
}

export function ModuleScene({
  variant,
  height = 260,
  className,
  labels = false,
}: {
  variant: MiniVariant
  height?: number
  className?: string
  labels?: boolean
}) {
  const map: Record<MiniVariant, JSX.Element> = {
    orbit: <OrbitMini />,
    solar: <SolarMini />,
    laser: <LaserMini />,
    dla: <DlaMini />,
    target: <TargetMini />,
    collection: <CollectionMini />,
    moderation: <ModerationMini />,
    trap: <TrapMini />,
  }
  return (
    <div
      className={className ?? 'w-full overflow-hidden rounded-lg border border-line/60 bg-[#02050c]'}
      style={{ height }}
    >
      <Canvas camera={{ position: CAMERAS[variant], fov: 42 }} dpr={[1, 1.5]} gl={{ antialias: true }}>
        <Suspense fallback={null}>{map[variant]}</Suspense>
      </Canvas>
    </div>
  )
}
