import { useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  Atom,
  BatteryCharging,
  Container,
  Crosshair,
  FileBarChart2,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  Magnet,
  Menu,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Satellite,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  SunMedium,
  Waves,
  X,
  Zap,
} from 'lucide-react'
import { clock, fmt } from '../lib/format'
import { useFrame, usePlayback, useSim } from '../state/SimulationContext'
import { cx, LiveDot } from './ui'

const NAV: {
  group: string
  items: { to: string; label: string; icon: typeof Gauge; end?: boolean }[]
}[] = [
  {
    group: 'Mission',
    items: [
      { to: '/master-control', label: 'Master Control', icon: Gauge },
      { to: '/overview', label: 'Overview', icon: LayoutDashboard },
      { to: '/spacecraft', label: '3D Spacecraft', icon: Satellite },
      { to: '/controls', label: 'Simulation Controls', icon: Settings2 },
    ],
  },
  {
    group: 'Power & Laser',
    items: [
      { to: '/solar', label: 'Solar Array', icon: SunMedium },
      { to: '/laser', label: 'Laser System', icon: Zap },
    ],
  },
  {
    group: 'Particle Chain',
    items: [
      { to: '/electron-source', label: 'Electron Source', icon: Atom },
      { to: '/dla', label: 'DLA-130', icon: Waves },
      { to: '/target', label: 'Tungsten Target', icon: Crosshair },
      { to: '/pair-production', label: 'Pair Production', icon: Sparkles },
      { to: '/collection', label: 'Positron Collection', icon: Magnet },
      { to: '/moderation', label: 'Moderation', icon: SlidersHorizontal },
      { to: '/trap', label: 'Positron Trap', icon: Container },
    ],
  },
  {
    group: 'Analysis',
    items: [
      { to: '/lab', label: 'Physics Lab', icon: FlaskConical },
      { to: '/budget', label: 'Resource Budget', icon: BatteryCharging },
      { to: '/results', label: 'Results & Export', icon: FileBarChart2 },
    ],
  },
]

const SPEEDS = [30, 120, 600, 2400]

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative grid h-9 w-9 place-items-center rounded-lg border border-cyan/30 bg-cyan/[0.07]">
        <Orbit size={19} className="text-cyan" />
        <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-amber shadow-[0_0_8px_#ffb648]" />
      </div>
      <div>
        <p className="font-mono text-sm font-semibold tracking-[0.18em] text-slate-100">S-POMC</p>
        <p className="text-[9px] uppercase tracking-[0.22em] text-muted">Orbiting micro-collider</p>
      </div>
    </div>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 py-4">
        <Logo />
      </div>
      <div className="mx-3 mb-3 rounded-lg border border-amber/25 bg-amber/[0.05] px-3 py-2">
        <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-amber">
          <ShieldAlert size={11} /> Conceptual research
        </p>
        <p className="mt-0.5 text-[10px] leading-snug text-muted">Not a flight design or performance claim.</p>
      </div>
      <nav className="flex-1 space-y-4 overflow-y-auto px-2 pb-4">
        {NAV.map((group) => (
          <div key={group.group}>
            <p className="px-2 pb-1.5 font-mono text-[9px] uppercase tracking-[0.22em] text-muted/60">{group.group}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cx(
                          'group relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12px] transition-colors',
                          isActive
                            ? 'bg-cyan/[0.09] text-cyan'
                            : 'text-slate-400 hover:bg-white/[0.03] hover:text-slate-200',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="absolute inset-y-1 left-0 w-px rounded bg-cyan" />}
                          <Icon size={14} className={isActive ? 'text-cyan' : 'text-slate-500 group-hover:text-slate-300'} />
                          <span>{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-line/60 px-4 py-3">
        <p className="font-mono text-[9px] uppercase tracking-wider text-muted/60">Evidence framework</p>
        <div className="mt-1 flex gap-1">
          {['E1', 'E2', 'E3', 'E4', 'E5'].map((e) => (
            <span key={e} className="rounded border border-line px-1 py-0.5 font-mono text-[8px] text-muted">
              {e}
            </span>
          ))}
        </div>
        <p className="mt-2 font-mono text-[9px] text-muted/50">rev 0.1 · CPU local</p>
      </div>
    </div>
  )
}

function Header({ onMenu }: { onMenu: () => void }) {
  const { results, status, scenarioId, error } = useSim()
  const { time, playing, speed, duration, setPlaying, setSpeed, restart, seekFraction } = usePlayback()
  const frame = useFrame()
  const location = useLocation()
  const title = NAV.flatMap((g) => g.items).find((i) => (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to)))?.label ?? 'Mission'

  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-[#040b16]/85 backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 lg:px-6">
        <button
          type="button"
          onClick={onMenu}
          className="grid h-8 w-8 place-items-center rounded border border-line text-muted lg:hidden"
        >
          <Menu size={16} />
        </button>
        <div className="hidden items-center gap-2 sm:flex">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">{title}</span>
          <span className="h-3 w-px bg-line" />
          <span className="rounded border border-line bg-white/[0.02] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-slate-400">
            {scenarioId}
          </span>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {frame && (
            <div className="hidden items-center gap-3 rounded border border-line/70 bg-panel/60 px-2.5 py-1 md:flex">
              <span className={cx('font-mono text-[10px]', frame.sunlit ? 'text-amber' : 'text-blue')}>
                {frame.sunlit ? '☀ SUNLIT' : '◐ ECLIPSE'}
              </span>
              <span className="h-3 w-px bg-line" />
              <span className="font-mono text-[10px] text-muted">
                SOC <span className="text-slate-200">{fmt((frame.soc ?? 0) * 100, 1)}%</span>
              </span>
              <span className="h-3 w-px bg-line" />
              <span className="font-mono text-[10px] text-muted">
                TRAP <span className="text-violet">{fmt(frame.trap_population, 2)}</span>
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 rounded border border-line/70 bg-panel/60 px-1 py-0.5">
            <button
              type="button"
              onClick={() => setPlaying(!playing)}
              className="grid h-7 w-7 place-items-center rounded text-slate-300 hover:bg-white/[0.05] hover:text-cyan"
              title={playing ? 'Pause playback' : 'Play playback'}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              type="button"
              onClick={restart}
              className="grid h-7 w-7 place-items-center rounded text-slate-300 hover:bg-white/[0.05] hover:text-cyan"
              title="Restart playback"
            >
              <RotateCcw size={13} />
            </button>
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="rounded bg-transparent py-1 font-mono text-[10px] text-cyan outline-none"
              title="Playback speed"
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s} className="bg-panel text-slate-200">
                  {s}×
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[132px] rounded border border-line/70 bg-panel/60 px-2.5 py-1 text-center">
            <p className="font-mono text-[9px] uppercase tracking-wider text-muted">Mission time</p>
            <p className="font-mono text-xs tabular-nums text-cyan">T+ {clock(time)}</p>
          </div>

          <div className="hidden sm:block">
            <LiveDot
              active={status === 'ready'}
              label={status === 'running' ? 'Solving' : status === 'error' ? 'Error' : 'Live'}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 pb-2 lg:px-6">
        <input
          type="range"
          min={0}
          max={1}
          step={0.0005}
          value={duration ? time / duration : 0}
          onChange={(e) => seekFraction(Number(e.target.value))}
          className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-cyan [&::-webkit-slider-thumb]:h-2.5 [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan"
        />
        <span className="w-24 shrink-0 text-right font-mono text-[9px] text-muted">
          {clock(time)} / {clock(duration)}
        </span>
      </div>

      {error && results && (
        <div className="border-t border-danger/30 bg-danger/[0.07] px-4 py-1.5 text-[11px] text-danger lg:px-6">
          <Activity size={12} className="mr-1 inline" /> Last simulation update failed: {error}. Showing the previous
          valid result.
        </div>
      )}
    </header>
  )
}

function BootScreen({ error, status }: { error: string | null; status: string }) {
  return (
    <div className="grid min-h-[70vh] place-items-center p-6">
      <div className="max-w-lg rounded-xl border border-line bg-panel/70 p-6 text-center shadow-panel">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-lg border border-cyan/30 bg-cyan/[0.07]">
          <Orbit size={24} className={cx('text-cyan', status !== 'error' && 'animate-pulse')} />
        </div>
        {error ? (
          <>
            <h1 className="text-lg font-semibold text-slate-100">Simulation service unavailable</h1>
            <p className="mt-2 text-xs leading-relaxed text-muted">{error}</p>
            <div className="mt-4 rounded-lg border border-line/70 bg-void/60 p-3 text-left font-mono text-[10px] text-slate-400">
              <p className="text-muted"># from the project root</p>
              <p>python -m uvicorn backend.api.app:app --port 8000</p>
              <p className="mt-2 text-muted"># in a second terminal</p>
              <p>cd frontend</p>
              <p>npm run dev</p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded border border-cyan/40 bg-cyan/10 px-3 py-1.5 text-xs text-cyan hover:bg-cyan/20"
            >
              Retry connection
            </button>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold text-slate-100">Initialising digital twin</h1>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Loading baseline parameters, solving the first orbit, and preparing ledgers…
            </p>
            <div className="mx-auto mt-4 h-1 w-48 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-1/2 animate-[pulse_1.4s_ease-in-out_infinite] rounded-full bg-cyan" />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { results, error, status } = useSim()

  return (
    <div className="flex min-h-screen bg-void text-slate-200">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-line/60 bg-[#040b16]/95 lg:block">
        <Sidebar />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setMenuOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[268px] border-r border-line bg-[#040b16]">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded border border-line text-muted"
            >
              <X size={14} />
            </button>
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[248px]">
        <Header onMenu={() => setMenuOpen(true)} />
        <main className="flex-1 px-4 py-5 lg:px-6">
          <div className="mx-auto max-w-[1480px]">
            {results ? children : <BootScreen error={error} status={status} />}
          </div>
        </main>
        <footer className="border-t border-line/50 px-4 py-4 lg:px-6">
          <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2 text-[10px] text-muted/70">
            <p>
              S-POMC conceptual digital twin · Development Baseline 0.1 · Results are conditional on model assumptions.
            </p>
            <p className="font-mono">E1 fact · E2 validated · E3 derived · E4 assumption · E5 speculative</p>
          </div>
        </footer>
      </div>
    </div>
  )
}
