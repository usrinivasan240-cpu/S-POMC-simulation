import { Activity, Cpu, Download, Orbit as OrbitIcon, RotateCcw, SlidersHorizontal, Zap } from 'lucide-react'
import { useSim } from '../state/SimulationContext'
import { fmt, pct } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ScenarioSwitch } from '../components/ScenarioSwitch'
import {
  Accordion,
  Badge,
  Callout,
  DownloadButton,
  EvidenceChip,
  KeyValue,
  LiveDot,
  MetricGrid,
  PageHeader,
  Panel,
  ParamSelect,
  ParamSlider,
  ParamToggle,
  Stat,
} from '../components/ui'

const LOADS = [
  { index: 0, name: 'Avionics', path: 'power.loads.0.enabled' },
  { index: 1, name: 'Thermal control', path: 'power.loads.1.enabled' },
  { index: 2, name: 'Target cooling', path: 'power.loads.2.enabled' },
  { index: 3, name: 'Positron magnets', path: 'power.loads.3.enabled' },
  { index: 4, name: 'Communications', path: 'power.loads.4.enabled' },
  { index: 5, name: 'Instruments', path: 'power.loads.5.enabled' },
  { index: 6, name: 'Laser support', path: 'power.loads.6.enabled' },
  { index: 7, name: 'Source electronics', path: 'power.loads.7.enabled' },
]

export default function Controls() {
  const { config, results, status, error, rerun, scenarioId } = useSim()
  if (!config) return null

  const eco = results?.meta
  const power = results?.power
  const orbits = results ? results.meta.duration_s / Math.max(1, results.meta.orbit_period_s) : 0

  return (
    <>
      <PageHeader
        eyebrow="Configuration / run control"
        title="Simulation controls"
        description="Change any parameter and the backend re-solves automatically. Every edit marks the configuration as custom; switching scenario reloads that scenario's full parameter set."
        evidence={PAGE_EVIDENCE.controls}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status === 'ready' ? 'mint' : status === 'error' ? 'danger' : 'cyan'}>
            <LiveDot active={status === 'ready'} label={status === 'running' ? 'solving' : status} />
          </Badge>
          <button
            type="button"
            onClick={rerun}
            className="inline-flex items-center gap-1.5 rounded border border-cyan/40 bg-cyan/10 px-2.5 py-1.5 text-[11px] text-cyan transition hover:bg-cyan/15"
          >
            <RotateCcw size={13} /> Re-solve
          </button>
        </div>
      </PageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          Solve failed: {error}. Values on other pages show the last successful run. If this is a validation error, bring
          the parameter back within bounds.
        </div>
      )}

      <MetricGrid cols={4}>
        <Stat label="Scenario" value={scenarioId === 'custom' ? 'Custom' : scenarioId} tone="violet" hint={config.meta.name} />
        <Stat label="Solver" value={status === 'ready' ? 'converged' : status} tone={status === 'ready' ? 'mint' : 'amber'} hint={`dt = ${fmt(config.simulation.dt_s, 0)} s`} />
        <Stat label="Window" value={fmt(results?.meta.duration_s ?? 0, 0)} unit="s" tone="cyan" hint={`${fmt(config.simulation.duration_orbits, 1)} orbits`} />
        <Stat label="Payload duty" value={pct(results?.chain.payload_active_fraction ?? 0, 1)} tone="amber" hint="fraction of window in payload mode" />
      </MetricGrid>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4" title={<span className="flex items-center gap-2"><SlidersHorizontal size={14} className="text-cyan" /> Scenario presets</span>}>
          <ScenarioSwitch />
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Presets are complete parameter sets loaded from the backend. Editing any value marks the configuration as
            custom; nothing is saved to the server.
          </p>
          <div className="mt-3">
            <DownloadButton
              content={JSON.stringify(config, null, 2)}
              filename={`spomc-config-${scenarioId}.json`}
              mime="application/json"
              label="Download config JSON"
            />
          </div>
          <div className="mt-3">
            <KeyValue
              rows={[
                { label: 'Config revision', value: config.meta.revision ?? '—' },
                { label: 'Seed', value: config.simulation.seed },
                { label: 'Payload mode', value: config.simulation.payload_mode },
                { label: 'Min SOC for payload', value: pct(config.simulation.payload_min_soc, 0) },
              ]}
            />
          </div>
        </Panel>

        <Panel className="xl:col-span-4" title={<span className="flex items-center gap-2"><OrbitIcon size={14} className="text-cyan" /> Orbit & environment</span>}>
          <div className="space-y-2">
            <ParamSlider path="orbit.altitude_km" label="Altitude" min={300} max={1200} step={10} unit="km" />
            <ParamSlider path="orbit.period_s" label="Orbital period" min={5400} max={6300} step={10} unit="s" />
            <ParamSlider path="orbit.beta_deg" label="Solar beta angle" min={0} max={75} step={1} unit="°" />
            <ParamSelect
              path="orbit.attitude"
              label="Attitude"
              options={[
                { value: 'sun_tracking', label: 'Sun-tracking' },
                { value: 'inertial', label: 'Inertial' },
              ]}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Eclipse fraction" value={pct(eco?.eclipse_fraction ?? 0, 1)} tone="violet" />
            <Stat label="Sunlight fraction" value={pct(eco?.sunlight_fraction ?? 0, 1)} tone="amber" />
            <Stat label="Eclipse length" value={fmt(((eco?.eclipse_fraction ?? 0) * (eco?.orbit_period_s ?? 0)) / 60, 1)} unit="min" />
            <Stat label="Orbits in window" value={fmt(orbits, 2)} tone="cyan" />
          </div>
        </Panel>

        <Panel className="xl:col-span-4" title={<span className="flex items-center gap-2"><Activity size={14} className="text-cyan" /> Simulation window & policy</span>}>
          <div className="space-y-2">
            <ParamSlider path="simulation.duration_orbits" label="Duration" min={0.5} max={6} step={0.5} unit="orbits" digits={1} />
            <ParamSlider path="simulation.dt_s" label="Timestep" min={1} max={60} step={1} unit="s" />
            <ParamSelect
              path="simulation.payload_mode"
              label="Payload availability"
              options={[
                { value: 'sunlight_only', label: 'Sunlight only' },
                { value: 'always', label: 'Always allowed' },
                { value: 'soc_gated', label: 'SOC-gated' },
              ]}
              hint="Payload operation drives DLA, target thermal load, and trap injection."
            />
            <ParamSlider path="simulation.payload_min_soc" label="Minimum SOC to operate" min={0.1} max={0.9} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="simulation.seed" label="Random seed" min={1} max={9999} step={1} />
          </div>
          <Callout tone="info" title="Deterministic by default">
            The reduced-order model is mostly deterministic; the seed affects stochastic dispersion terms. Repeated runs
            with the same configuration produce the same results.
          </Callout>
        </Panel>

        <Panel className="xl:col-span-6" title={<span className="flex items-center gap-2"><Zap size={14} className="text-amber" /> Power system</span>}>
          <div className="grid gap-2 sm:grid-cols-2">
            <ParamSlider path="solar.area_m2" label="Array area" min={2} max={40} step={0.5} unit="m²" digits={1} />
            <ParamSlider path="solar.efficiency" label="Array efficiency" min={0.1} max={0.45} step={0.005} unit="frac" digits={3} />
            <ParamSlider path="solar.degradation" label="Degradation factor" min={0.7} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="battery.capacity_wh" label="Battery capacity" min={500} max={10000} step={100} unit="Wh" />
            <ParamSlider path="battery.initial_soc" label="Initial SOC" min={0.1} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="battery.max_discharge_w" label="Max discharge" min={200} max={5000} step={50} unit="W" />
            <ParamSlider path="power.mppt_efficiency" label="MPPT efficiency" min={0.8} max={1} step={0.005} unit="frac" digits={3} />
            <ParamSlider path="power.distribution_efficiency" label="Distribution efficiency" min={0.8} max={1} step={0.005} unit="frac" digits={3} />
          </div>
          <div className="mt-3">
            <KeyValue
              rows={[
                { label: 'Payload design power', value: `${fmt(power?.payload_power_w ?? 0, 1)} W` },
                { label: 'Battery capacity', value: `${fmt(power?.capacity_wh ?? 0, 0)} Wh` },
                { label: 'Minimum SOC reached', value: pct(power?.min_soc_seen ?? 0, 1) },
                { label: 'Payload shed steps', value: power?.payload_shed_steps ?? 0, hint: `${power?.safe_mode_steps ?? 0} safe-mode steps` },
              ]}
            />
          </div>
        </Panel>

        <Panel className="xl:col-span-6" title={<span className="flex items-center gap-2"><Cpu size={14} className="text-violet" /> Loads & thermal</span>}>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {LOADS.map((l) => (
              <ParamToggle key={l.path} path={l.path} label={l.name} />
            ))}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <ParamSlider path="thermal.radiator_area_m2" label="Radiator area" min={1} max={12} step={0.25} unit="m²" digits={2} />
            <ParamSlider path="target.thickness_mm" label="Target thickness" min={0.2} max={6} step={0.1} unit="mm" digits={1} />
            <ParamSlider path="target.conductance_w_k" label="Target conductance" min={1} max={120} step={1} unit="W/K" />
            <ParamSlider path="target.radiative_share" label="Bremsstrahlung share" min={0.1} max={0.95} step={0.01} unit="frac" digits={2} />
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            Loads aggregate into bus and payload groups. Toggles take effect only for subsequent solves; the current
            chart shows the last completed run.
          </p>
        </Panel>

        <Panel className="xl:col-span-12" title="Full configuration" subtitle="Read-only snapshot used for the current results; downloads are byte-for-byte the JSON sent to /api/simulate.">
          <Accordion title={`Show ${Object.keys(config).length} top-level sections`}>
            <pre className="max-h-[420px] overflow-auto rounded bg-void/70 p-3 font-mono text-[10px] leading-relaxed text-slate-400">
              {JSON.stringify(config, null, 2)}
            </pre>
          </Accordion>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <EvidenceChip label={PAGE_EVIDENCE.controls} />
            <Badge tone="neutral">{config.simulation.payload_mode}</Badge>
            <Badge tone="cyan">dt {fmt(config.simulation.dt_s, 0)} s</Badge>
            <Badge tone="violet">seed {config.simulation.seed}</Badge>
          </div>
        </Panel>
      </div>
    </>
  )
}
