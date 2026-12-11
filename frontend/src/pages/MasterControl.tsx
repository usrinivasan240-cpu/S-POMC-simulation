import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Box,
  Gauge,
  Maximize2,
  Minimize2,
  OctagonX,
  Pause,
  Play,
  Radiation,
  RotateCcw,
  SkipForward,
  Thermometer,
  Zap,
} from 'lucide-react'
import { useFrame, usePlayback, useSim } from '../state/SimulationContext'
import { clock, fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import {
  Badge,
  CheckList,
  KeyValue,
  LiveDot,
  MetricGrid,
  PageHeader,
  Panel,
  Stat,
  cx,
} from '../components/ui'
import { ArchitectureDiagram, NODES, type ArchitectureView } from '../master/ArchitectureDiagram'
import { CUTAWAY_MODULES, MasterCutaway, type CutawayMode } from '../master/MasterCutaway'
import { ComponentDetail } from '../master/ComponentDetail'
import { EnvironmentPanel } from '../master/EnvironmentPanel'
import { FaultPanel } from '../master/FaultPanel'
import { MasterCharts, TelemetryGrid } from '../master/MasterTelemetry'
import { ScenarioPanel } from '../master/ScenarioPanel'
import { ScientificStatus } from '../master/ScientificStatus'
import { to2D, to3D } from '../master/selection'

const SPEEDS = [30, 120, 600, 2400]

const CUTAWAY_MODES: { id: CutawayMode; label: string }[] = [
  { id: 'external', label: 'External' },
  { id: 'cutaway', label: 'Cutaway' },
  { id: 'exploded', label: 'Exploded' },
  { id: 'thermal', label: 'Thermal map' },
  { id: 'particle', label: 'Particle flow' },
  { id: 'energy', label: 'Energy flow' },
  { id: 'positron', label: 'Positron flow' },
  { id: 'radiation', label: 'Radiation' },
  { id: 'inspection', label: 'Inspection' },
]

function liveOperatingState(results: ReturnType<typeof useSim>['results'], frame: ReturnType<typeof useFrame>): string {
  if (!results) return 'Initialised'
  if (!frame) return results.operating_state.state
  if (frame.safe_mode) return 'Safe mode'
  if (!frame.payload_operating) return frame.sunlit ? 'Standby' : 'Power preparation'
  if (Number(frame.trap_injection_rate_per_s) > 0) return 'Positron confinement'
  return 'Particle production'
}

function ControlButton({
  onClick,
  icon,
  label,
  tone = 'default',
  disabled,
}: {
  onClick: () => void
  icon: ReactNode
  label: string
  tone?: 'default' | 'primary' | 'danger' | 'warn'
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[10px] font-medium tracking-wide transition disabled:opacity-40',
        tone === 'primary'
          ? 'border-mint/50 bg-mint/10 text-mint hover:bg-mint/20'
          : tone === 'danger'
            ? 'border-danger/50 bg-danger/10 text-danger hover:bg-danger/20'
            : tone === 'warn'
              ? 'border-amber/50 bg-amber/10 text-amber hover:bg-amber/20'
              : 'border-line bg-white/[0.02] text-slate-300 hover:border-cyan/40 hover:text-cyan',
      )}
    >
      {icon}
      {label}
    </button>
  )
}

export default function MasterControl() {
  const { results, config, scenarioId, status } = useSim()
  const { time, playing, speed, duration, setPlaying, setSpeed, restart, seekFraction, seekTime, step } = usePlayback()
  const frame = useFrame()

  const [selected, setSelected] = useState<string>('dla')
  const [architectureView, setArchitectureView] = useState<ArchitectureView>('flow')
  const [cutawayMode, setCutawayMode] = useState<CutawayMode>('cutaway')
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [showLabels, setShowLabels] = useState(true)
  const [emergency, setEmergency] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [timeEntry, setTimeEntry] = useState('')
  const viewRef = useRef<HTMLDivElement>(null)
  const immersive = isFullscreen || expanded

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === viewRef.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggleImmersive = async () => {
    if (expanded) {
      setExpanded(false)
      return
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
        return
      }
      if (!viewRef.current?.requestFullscreen) {
        setExpanded(true)
        return
      }
      await viewRef.current.requestFullscreen()
    } catch {
      setExpanded(true)
    }
  }

  const manualTime = Number(timeEntry)
  const hasManualTime = timeEntry.trim() !== '' && Number.isFinite(manualTime) && manualTime >= 0
  const jumpToTime = () => {
    if (hasManualTime) seekTime(manualTime)
  }
  const forwardTime = () => {
    if (hasManualTime) seekTime(time + manualTime)
  }

  const operatingState = liveOperatingState(results, frame)
  const node = useMemo(() => NODES.find((n) => n.id === selected), [selected])

  if (!results || !config) return null

  const critical = results.faults.counts.CRITICAL
  const high = results.faults.counts.HIGH
  const warnings = results.faults.counts.WARNING
  const thermalTone = results.faults.items.some((f) => f.subsystem === 'thermal' && (f.severity === 'HIGH' || f.severity === 'CRITICAL'))
    ? 'danger'
    : 'mint'

  return (
    <>
      <PageHeader
        eyebrow="Master control / integrated mission"
        title="S-POMC Master Control Panel"
        description="One connected solar-to-positron workflow: environment, power, laser, electron source, DLA-130, tungsten conversion, pair production, positron processing, thermal state, faults and accounting share a single simulation clock."
        evidence={PAGE_EVIDENCE.master}
      >
        <Badge tone="cyan">{scenarioId}</Badge>
        <Badge tone={status === 'running' ? 'amber' : status === 'error' ? 'danger' : 'mint'}>{status}</Badge>
      </PageHeader>

      <div className="space-y-4">
        <Panel
          title="Mission status"
          subtitle="Operating state, environment, power, thermal condition and alert summary for the current frame."
          actions={
            <div className="flex items-center gap-1.5">
              <LiveDot active={status === 'ready' && playing} label={playing ? 'Clock running' : 'Clock paused'} />
              <Badge tone={config.environment?.mode === 'ground' ? 'amber' : 'cyan'}>{config.environment?.mode ?? 'orbital'}</Badge>
            </div>
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone="mint">{operatingState}</Badge>
            <span className="font-mono text-[10px] text-muted">
              T+ {clock(time)} / {clock(duration)}
            </span>
            <span className="h-3 w-px bg-line" />
            <span className="font-mono text-[10px] text-muted">
              payload {frame?.payload_operating ? 'ACTIVE' : 'IDLE'} · {frame?.sunlit ? 'SUNLIT' : 'ECLIPSE'}
            </span>
            {emergency && <Badge tone="danger">EMERGENCY STOP LATCHED</Badge>}
          </div>
          <MetricGrid cols={5}>
            <Stat label="Solar bus power" value={fmt(frame?.p_solar_bus_w ?? 0, 0)} unit="W" tone="amber" hint={`${fmt(results.power.sun_fraction * 100, 0)}% sunlit`} />
            <Stat label="Payload power" value={fmt(frame?.p_payload_w ?? 0, 0)} unit="W" tone="cyan" hint={`margin ${fmt(frame?.p_margin_w ?? 0, 0)} W`} />
            <Stat label="Battery SOC" value={pct(frame?.soc ?? 0, 1)} tone="mint" hint={`min ${pct(results.power.min_soc_seen, 1)}`} />
            <Stat label="Target temperature" value={fmt(frame?.target_temp_c ?? 0, 1)} unit="°C" tone="danger" hint={`radiator ${fmt(results.thermal.radiator_temperature_c, 0)} °C`} />
            <Stat label="Trapped e⁺" value={sci(frame?.trap_population ?? results.chain.trap_final_population, 2)} tone="violet" hint={`eq ${sci(results.chain.trap_equilibrium, 2)}`} />
          </MetricGrid>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={critical ? 'danger' : 'neutral'}>
              <AlertTriangle size={10} className="mr-1 inline" /> {critical} critical
            </Badge>
            <Badge tone={high ? 'danger' : 'neutral'}>{high} high</Badge>
            <Badge tone={warnings ? 'amber' : 'neutral'}>{warnings} warning</Badge>
            <Badge tone={results.faults.worst_severity === 'INFO' ? 'mint' : 'amber'}>worst {results.faults.worst_severity}</Badge>
            <Badge tone={thermalTone === 'danger' ? 'danger' : 'mint'}>
              <Thermometer size={10} className="mr-1 inline" /> thermal {thermalTone === 'danger' ? 'attention' : 'nominal'}
            </Badge>
          </div>
        </Panel>

        <Panel title="Mission control" subtitle="One control bar for the shared clock; every subsystem is driven by the same solved timeline.">
          <div className="flex flex-wrap items-center gap-1.5">
            <ControlButton
              icon={<Play size={11} />}
              label="START S-POMC"
              tone="primary"
              onClick={() => {
                setEmergency(false)
                restart()
              }}
            />
            <ControlButton icon={<Pause size={11} />} label="PAUSE" onClick={() => setPlaying(false)} disabled={!playing} />
            <ControlButton icon={<Play size={11} />} label="RESUME" onClick={() => setPlaying(true)} disabled={playing} />
            <ControlButton
              icon={<RotateCcw size={11} />}
              label="RESET"
              onClick={() => {
                setEmergency(false)
                setPlaying(false)
                seekFraction(0)
              }}
            />
            <ControlButton icon={<SkipForward size={11} />} label="SINGLE STEP" onClick={() => step()} />
            <ControlButton
              icon={<OctagonX size={11} />}
              label="EMERGENCY STOP"
              tone="danger"
              onClick={() => {
                setEmergency(true)
                setPlaying(false)
                seekFraction(0)
              }}
            />
            <div className="flex items-center gap-1 rounded border border-line bg-void/60 px-1.5 py-1">
              <span className="font-mono text-[9px] text-muted">T+</span>
              <input
                type="number"
                min={0}
                max={duration}
                step={1}
                value={timeEntry}
                onChange={(e) => setTimeEntry(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') jumpToTime()
                }}
                placeholder="seconds"
                aria-label="Manual mission time in seconds"
                className="w-20 bg-transparent font-mono text-[10px] text-cyan outline-none placeholder:text-muted/50"
              />
              <button
                type="button"
                onClick={jumpToTime}
                disabled={!hasManualTime}
                className="rounded border border-cyan/40 px-1.5 py-0.5 font-mono text-[9px] text-cyan hover:bg-cyan/10 disabled:opacity-30"
              >
                GO
              </button>
              <button
                type="button"
                onClick={forwardTime}
                disabled={!hasManualTime}
                className="rounded border border-line px-1.5 py-0.5 font-mono text-[9px] text-slate-300 hover:text-cyan disabled:opacity-30"
              >
                + FORWARD
              </button>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <Gauge size={11} className="text-muted" />
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="rounded border border-line bg-void/60 px-2 py-1 font-mono text-[10px] text-cyan outline-none"
              >
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}× speed
                  </option>
                ))}
              </select>
            </div>
          </div>
          {emergency && (
            <p className="mt-2 rounded border border-danger/40 bg-danger/[0.06] px-2 py-1.5 text-[10px] text-danger">
              Emergency stop latched: the clock is paused at the start of the timeline. Press START S-POMC to resume
              after reviewing the fault list.
            </p>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel
            title="System architecture"
            subtitle="Interactive engineering block diagram. Select any block to open its configuration and diagnostics below."
            actions={
              <div className="flex items-center gap-1">
                {(['architecture', 'flow'] as ArchitectureView[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setArchitectureView(v)}
                    className={cx(
                      'rounded border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider',
                      architectureView === v ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-muted hover:text-slate-200',
                    )}
                  >
                    {v === 'architecture' ? 'System' : 'Energy / particle flow'}
                  </button>
                ))}
              </div>
            }
          >
            <ArchitectureDiagram
              results={results}
              selected={selected}
              onSelect={setSelected}
              view={architectureView}
              hidden={hidden}
            />
          </Panel>

          <div
            ref={viewRef}
            className={cx(
              'rounded-xl border border-line/70 bg-panel/60 p-3',
              immersive && 'flex h-screen w-screen flex-col overflow-hidden bg-void',
              expanded && 'fixed inset-0 z-[100]',
            )}
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-300">
                <Box size={12} className="text-cyan" /> 3D spacecraft cutaway
              </p>
              <span className="hidden text-[10px] text-muted sm:inline">
                Selection is synchronised with the 2D diagram · illustrative geometry, not a mechanical design
              </span>
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowLabels((v) => !v)}
                  className="rounded border border-line px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted hover:text-cyan"
                >
                  {showLabels ? 'Labels on' : 'Labels off'}
                </button>
                <button
                  type="button"
                  onClick={() => void toggleImmersive()}
                  className="flex items-center gap-1 rounded border border-line px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted hover:text-cyan"
                >
                  {immersive ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
                  {immersive ? 'Exit full screen' : 'Full screen'}
                </button>
              </div>
            </div>
            <MasterCutaway
              results={results}
              selected={to3D(selected)}
              onSelect={(id) => setSelected(to2D(id))}
              mode={cutawayMode}
              hidden={hidden}
              showLabels={showLabels}
              fullscreen={immersive}
            />
            <div className="mt-2 flex flex-wrap gap-1">
              {CUTAWAY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCutawayMode(m.id)}
                  className={cx(
                    'rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wide',
                    cutawayMode === m.id ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-muted hover:text-slate-200',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="mt-2">
              <p className="mb-1 font-mono text-[8px] uppercase tracking-wider text-muted">Hide / show components</p>
              <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                {CUTAWAY_MODULES.map((m) => {
                  const isHidden = hidden.has(m.id)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setHidden((prev) => {
                          const next = new Set(prev)
                          if (next.has(m.id)) next.delete(m.id)
                          else next.add(m.id)
                          return next
                        })
                      }
                      className={cx(
                        'rounded border px-1 py-0.5 font-mono text-[8px]',
                        isHidden ? 'border-line/40 text-muted/40 line-through' : 'border-line text-slate-300',
                      )}
                    >
                      {m.code}
                    </button>
                  )
                })}
              </div>
            </div>
            <p className="mt-2 text-[9px] leading-relaxed text-muted/70">
              Animated particles are illustrative and weighted; numerical rates and populations come from the physics
              engine and are shown in telemetry. Geometry, dimensions and clearances are conceptual. In thermal view,
              N/C marks a subsystem without a separately solved temperature node.
            </p>
          </div>
        </div>

        {node && <ComponentDetail selected={selected} results={results} />}

        <Panel title="Live telemetry" subtitle="Every value originates from the shared simulation engine and the current frame of the solved timeline.">
          <TelemetryGrid results={results} />
        </Panel>

        <MasterCharts results={results} />

        <EnvironmentPanel />

        <FaultPanel faults={results.faults} />

        <ScientificStatus results={results} />

        <Panel title="Unified energy and particle accounting" subtitle="Closure checks are explicit; a failed check is reported as a critical fault, not hidden.">
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
                <Zap size={11} className="text-amber" /> Energy ledger
              </p>
              <CheckList
                checks={results.ledgers.energy.checks.map((c) => ({
                  id: c.id,
                  label: c.label,
                  passed: c.passed,
                  detail: c.detail,
                }))}
              />
              <div className="mt-2">
                <KeyValue
                  rows={Object.entries(results.ledgers.energy.totals).map(([key, value]) => ({
                    label: key.replace(/_/g, ' '),
                    value: `${fmt(value, 2)} J`,
                  }))}
                />
              </div>
            </div>
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
                <Radiation size={11} className="text-violet" /> Particle ledger
              </p>
              <CheckList
                checks={results.ledgers.particle.checks.map((c) => ({
                  id: c.id,
                  label: c.label,
                  passed: c.passed,
                  detail: c.detail,
                }))}
              />
              <p className="mt-2 font-mono text-[9px] text-muted">
                operating time {fmt(results.ledgers.particle.operating_time_s, 1)} s · steps {results.ledgers.particle.steps.length}
              </p>
            </div>
          </div>
        </Panel>

        <ScenarioPanel />
      </div>
    </>
  )
}
