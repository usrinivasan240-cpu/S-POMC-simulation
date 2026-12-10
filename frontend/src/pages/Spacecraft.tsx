import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Crosshair, Layers, Satellite, Tag, Thermometer, Zap } from 'lucide-react'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { SpacecraftView } from '../spacecraft/SpacecraftScene'
import { Badge, EvidenceChip, FidelityChip, KeyValue, LiveDot, PageHeader, Panel, ProgressBar, Stat, cx } from '../components/ui'

const MODULES = [
  { id: 'solar', label: 'Solar wings', to: '/solar', icon: Layers, color: '#ffb648' },
  { id: 'laser', label: 'Laser & heat', to: '/laser', icon: Zap, color: '#ff9b6b' },
  { id: 'dla', label: 'DLA-130', to: '/dla', icon: Satellite, color: '#45e6ff' },
  { id: 'target', label: 'Tungsten target', to: '/target', icon: Crosshair, color: '#ffb648' },
  { id: 'trap', label: 'Positron trap', to: '/trap', icon: Tag, color: '#b68cff' },
  { id: 'thermal', label: 'Radiator', to: '/solar', icon: Thermometer, color: '#4fe3b0' },
]

export default function Spacecraft() {
  const { results } = useSim()
  const frame = useFrame()
  const [labels, setLabels] = useState(true)
  if (!results) return null
  const { chain, thermal, evidence } = results
  const t = frame ?? results.timeseries
  const get = (key: string, fallback = 0) =>
    typeof (t as any)[key] === 'number' ? (t as any)[key] : fallback

  const operating = Boolean((t as any).payload_operating ?? true)
  const sunlit = Boolean((t as any).sunlit ?? true)

  const subsystems = Object.fromEntries(evidence.subsystems.map((s) => [s.id, s]))

  return (
    <>
      <PageHeader
        eyebrow="Digital twin / conceptual geometry"
        title="Spacecraft anatomy"
        description="A schematic, not an engineering model. The scene shows the functional chain and its live state; dimensions are illustrative and do not represent a mechanical design."
        evidence={PAGE_EVIDENCE.spacecraft}
      >
        <label className="flex cursor-pointer items-center gap-2 rounded border border-line bg-panel px-2.5 py-1.5 text-[11px] text-muted">
          <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} className="accent-cyan" />
          Module labels
        </label>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-9"
          title={
            <span className="flex items-center gap-2">
              <Satellite size={14} className="text-cyan" /> Orbiting digital twin
            </span>
          }
          subtitle="Drag to rotate · scroll to zoom · auto-orbit enabled · particle streams follow payload state"
          actions={
            <div className="flex items-center gap-2">
              <LiveDot active={operating} label={operating ? 'Payload on' : 'Payload idle'} />
              <Badge tone={sunlit ? 'amber' : 'cyan'}>{sunlit ? 'Sunlit' : 'Eclipse'}</Badge>
            </div>
          }
        >
          <div className="h-[540px] overflow-hidden rounded-lg border border-line/50 bg-[#02050c]">
            <SpacecraftView labels={labels} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Solar bus" value={fmt(get('p_solar_bus_w'), 0)} unit="W" tone="amber" />
            <Stat label="Served load" value={fmt(get('p_served_w'), 0)} unit="W" tone="mint" />
            <Stat label="Battery SOC" value={pct(get('soc', 0.75), 1)} tone="cyan" />
            <Stat label="Trap stored" value={sci(get('trap_population'), 2)} unit="e⁺" tone="violet" />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-3">
          <Panel title="Live subsystem state">
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted">Photovoltaic bus</span>
                  <span className="font-mono text-slate-200">{fmt(get('p_solar_bus_w'), 0)} W</span>
                </div>
                <ProgressBar value={get('p_solar_bus_w') / mean(results.timeseries.p_solar_bus_w, 1)} tone="amber" />
              </div>
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted">Battery state</span>
                  <span className="font-mono text-slate-200">{pct(get('soc'), 1)}</span>
                </div>
                <ProgressBar value={get('soc')} tone="cyan" />
              </div>
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted">Trap fill fraction</span>
                  <span className="font-mono text-slate-200">{pct(get('trap_population') / chain.trap_capacity, 2)}</span>
                </div>
                <ProgressBar value={get('trap_population') / chain.trap_capacity} tone="violet" />
              </div>
              <div className="flex items-center justify-between border-t border-line/50 pt-2 text-[11px]">
                <span className="text-muted">Payload operating</span>
                <LiveDot active={operating} />
              </div>
            </div>
          </Panel>

          <Panel title="Orbit & attitude">
            <KeyValue
              rows={[
                { label: 'Altitude', value: `${fmt(results.config.orbit.altitude_km, 0)} km` },
                { label: 'Orbital period', value: `${fmt(results.meta.orbit_period_s / 60, 1)} min` },
                { label: 'Beta angle', value: `${fmt(results.config.orbit.beta_deg, 0)}°` },
                { label: 'Attitude', value: 'Sun-tracking' },
                { label: 'Sunlight', value: pct(results.meta.sunlight_fraction, 1) },
                { label: 'Eclipse', value: pct(results.meta.eclipse_fraction, 1) },
              ]}
            />
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              Eclipse uses a cylindrical-shadow fraction. Attitude is a bookkeeping angle, not an ADCS simulation.
            </p>
          </Panel>

          <Panel title="Thermal snapshot" tone="mint">
            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between">
                <span className="text-muted">Radiator</span>
                <span className="font-mono text-slate-200">{fmt(thermal.radiator_temperature_c, 1)} °C</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Panel</span>
                <span className="font-mono text-slate-200">{fmt(get('panel_temp_c'), 1)} °C</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Target</span>
                <span className="font-mono text-slate-200">{fmt(get('target_temp_c'), 1)} °C</span>
              </div>
              <div className="flex justify-between border-t border-line/50 pt-1.5">
                <span className="text-muted">Heat load</span>
                <span className="font-mono text-amber">{fmt(thermal.total_heat_load_w, 0)} W</span>
              </div>
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-12" title="Functional modules" subtitle="Click a module to open its model page.">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {MODULES.map((m) => {
              const sub = subsystems[m.id] ?? subsystems[m.id === 'thermal' ? 'thermal' : 'solar']
              const Icon = m.icon
              return (
                <Link
                  key={m.id}
                  to={m.to}
                  className="group rounded-lg border border-line/60 bg-navy/40 p-3 transition hover:border-cyan/40 hover:bg-cyan/[0.03]"
                >
                  <div className="flex items-center justify-between">
                    <Icon size={15} style={{ color: m.color }} />
                    <FidelityChip value={sub?.fidelity ?? 'Level 2'} />
                  </div>
                  <p className="mt-2 text-xs font-medium text-slate-200 group-hover:text-cyan">{m.label}</p>
                  <p className="mt-0.5 line-clamp-2 text-[10px] text-muted">{sub?.name}</p>
                  <div className="mt-2">
                    <EvidenceChip label={sub?.evidence ?? 'E4'} compact />
                  </div>
                </Link>
              )
            })}
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Evidence summary by subsystem">
          <div className="grid gap-2 md:grid-cols-2">
            {evidence.subsystems.map((s) => (
              <div key={s.id} className="rounded-lg border border-line/50 bg-void/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-200">{s.name}</p>
                  <FidelityChip value={s.fidelity} />
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-muted">{s.evidence}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  )
}

function mean(values: number[], fallback = 1): number {
  if (!values.length) return fallback
  const sum = values.reduce((a, b) => a + b, 0)
  const m = sum / values.length
  return m > 0 ? m : fallback
}
