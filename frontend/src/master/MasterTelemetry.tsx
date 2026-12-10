import {
  Activity,
  Atom,
  BatteryCharging,
  Crosshair,
  Container,
  Magnet,
  Sparkles,
  Waves,
  Zap,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { SimResult } from '../types'
import { useFrame } from '../state/SimulationContext'
import { Panel } from '../components/ui'
import { Sparkline, TimeSeriesChart } from '../components/charts'
import { fmt, pct, sci } from '../lib/format'

function Row({ label, value, unit, tone = 'default' }: { label: string; value: ReactNode; unit?: string; tone?: 'default' | 'cyan' | 'amber' | 'mint' | 'violet' | 'danger' }) {
  const toneClass =
    tone === 'cyan'
      ? 'text-cyan'
      : tone === 'amber'
        ? 'text-amber'
        : tone === 'mint'
          ? 'text-mint'
          : tone === 'violet'
            ? 'text-violet'
            : tone === 'danger'
              ? 'text-danger'
              : 'text-slate-200'
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-line/30 py-1 last:border-0">
      <span className="text-[10px] text-muted">{label}</span>
      <span className={`font-mono text-[10px] tabular-nums ${toneClass}`}>
        {value}
        {unit && <span className="ml-1 text-[8px] text-muted">{unit}</span>}
      </span>
    </div>
  )
}

function Group({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line/50 bg-void/25 p-2.5">
      <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
        {icon} {title}
      </p>
      {children}
    </div>
  )
}

export function TelemetryGrid({ results }: { results: SimResult }) {
  const frame = useFrame()
  const cfg = results.config
  const chain = results.chain
  const busV = cfg.power.bus_voltage_v || 120
  const servedW = Number(frame?.p_served_w ?? 0)
  const payloadW = Number(frame?.p_payload_w ?? 0)
  const marginW = Number(frame?.p_margin_w ?? 0)

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <Group title="Power" icon={<BatteryCharging size={11} className="text-amber" />}>
        <Row label="Solar irradiance" value={fmt(frame?.irradiance_effective_w_m2 ?? cfg.solar.irradiance_w_m2, 1)} unit="W/m²" tone="amber" />
        <Row label="Solar array output" value={fmt(frame?.p_solar_bus_w ?? 0, 0)} unit="W" tone="amber" />
        <Row label="Battery energy" value={fmt(frame?.battery_energy_wh ?? 0, 0)} unit="Wh" />
        <Row label="Bus voltage" value={fmt(busV, 0)} unit="V" />
        <Row label="Bus current" value={fmt(servedW / busV, 2)} unit="A" tone="cyan" />
        <Row label="Distribution loss" value={fmt(servedW * (1 - cfg.power.distribution_efficiency), 1)} unit="W" tone="danger" />
        <Row label="Available payload" value={fmt(payloadW, 0)} unit="W" tone="mint" />
        <Row label="Bus margin" value={fmt(marginW, 0)} unit="W" tone={marginW < 0 ? 'danger' : 'mint'} />
      </Group>

      <Group title="Laser" icon={<Zap size={11} className="text-cyan" />}>
        <Row label="Pulse energy" value={fmt(cfg.laser.dla_drive.pulse_energy_mj, 2)} unit="mJ" tone="cyan" />
        <Row label="Pulse duration" value={fmt(cfg.laser.dla_drive.pulse_duration_ps, 2)} unit="ps" />
        <Row label="Repetition frequency" value={fmt(cfg.laser.dla_drive.rep_rate_hz, 0)} unit="Hz" />
        <Row label="Optical power" value={fmt(chain.laser_optical_w, 2)} unit="W" tone="cyan" />
        <Row label="Electrical demand" value={fmt(chain.laser_electrical_w, 0)} unit="W" tone="danger" />
        <Row label="Wall-plug efficiency" value={pct(cfg.laser.dla_drive.wall_plug_efficiency, 1)} />
      </Group>

      <Group title="Electron source" icon={<Atom size={11} className="text-orange-400" />}>
        <Row label="Emitted per second" value={sci(chain.emitted_per_s, 2)} unit="e⁻/s" />
        <Row label="Emitted per bunch" value={sci(chain.electrons_per_bunch, 2)} unit="e⁻" />
        <Row label="Bunch charge" value={fmt(chain.charge_per_bunch_pc, 2)} unit="pC" tone="amber" />
        <Row label="Initial kinetic energy" value={fmt(results.gun.initial_energy_mev * 1000, 1)} unit="keV" />
        <Row label="Extraction energy" value={fmt(cfg.photocathode.extraction_voltage_kv, 0)} unit="keV" tone="cyan" />
        <Row label="Bunch duration" value={fmt(cfg.photocathode.bunch_duration_ps, 1)} unit="ps" />
      </Group>

      <Group title="DLA-130" icon={<Waves size={11} className="text-cyan" />}>
        <Row label="Active stage" value={`${frame?.payload_operating ? results.dla.n_stages : 0} / ${results.dla.n_stages}`} tone="cyan" />
        <Row label="Input energy" value={fmt(results.gun.initial_energy_mev, 3)} unit="MeV" />
        <Row label="Stage gain (mean)" value={fmt((results.dla.total_gain_mev / Math.max(1, results.dla.n_stages)) * 1000, 1)} unit="keV" />
        <Row label="Final energy" value={fmt(results.dla.final_energy_mev, 2)} unit="MeV" tone="mint" />
        <Row label="Particle transmission" value={pct(results.dla.total_transmission, 1)} />
        <Row label="Phase sync error" value={fmt(cfg.dla.sync_error_deg, 1)} unit="°" tone={cfg.dla.sync_error_deg > 10 ? 'danger' : 'default'} />
      </Group>

      <Group title="Target" icon={<Crosshair size={11} className="text-amber" />}>
        <Row label="Incident electron energy" value={fmt(chain.target_energy_mev, 2)} unit="MeV" />
        <Row label="Beam power" value={fmt(chain.target_beam_power_w, 3)} unit="W" tone="cyan" />
        <Row label="Target temperature" value={fmt(frame?.target_temp_c ?? 0, 1)} unit="°C" tone="amber" />
        <Row label="Deposited heat" value={fmt(chain.target_deposited_w, 2)} unit="W" tone="danger" />
        <Row label="Bremsstrahlung photons" value={sci(chain.photons_per_s, 2)} unit="s⁻¹" tone="violet" />
      </Group>

      <Group title="Pair production" icon={<Sparkles size={11} className="text-violet" />}>
        <Row label="Mean photon energy" value={fmt(results.bremsstrahlung.mean_photon_energy_mev, 2)} unit="MeV" />
        <Row label="Threshold photons / e⁻" value={fmt(results.pair_production.threshold_photons_per_electron, 3)} />
        <Row label="Pair events" value={sci(chain.pairs_per_s, 2)} unit="s⁻¹" tone="violet" />
        <Row label="Generated e⁺ rate" value={sci(chain.pairs_per_s, 2)} unit="e⁺/s" tone="violet" />
        <Row label="Pairs per electron" value={pct(chain.pairs_per_electron, 2)} />
      </Group>

      <Group title="Positron processing" icon={<Magnet size={11} className="text-violet" />}>
        <Row label="Captured" value={sci(chain.captured_per_s, 2)} unit="e⁺/s" />
        <Row label="Transported" value={sci(chain.transported_per_s, 2)} unit="e⁺/s" />
        <Row label="Moderated" value={sci(chain.moderated_per_s, 2)} unit="e⁺/s" tone="mint" />
        <Row label="Trapped (rate)" value={sci(chain.trap_injected_per_s, 2)} unit="e⁺/s" tone="violet" />
        <Row label="Confined population" value={sci(frame?.trap_population ?? chain.trap_final_population, 2)} unit="e⁺" tone="violet" />
        <Row label="Confinement lifetime" value={fmt(chain.trap_lifetime_s, 0)} unit="s" />
      </Group>

      <Group title="Mission" icon={<Activity size={11} className="text-mint" />}>
        <Row label="Operating state" value={frame?.safe_mode ? 'Safe mode' : frame?.payload_operating ? 'Payload active' : 'Standby'} tone="mint" />
        <Row label="Sunlit" value={frame?.sunlit ? 'yes' : 'eclipse'} tone={frame?.sunlit ? 'amber' : 'cyan'} />
        <Row label="SOC" value={pct(frame?.soc ?? 0, 1)} />
        <Row label="Samples" value={results.meta.n_samples} />
        <Row label="Solve time" value={fmt(results.meta.compute_time_ms, 0)} unit="ms" />
        <Row label="Worst fault" value={results.faults.worst_severity} tone={results.faults.worst_severity === 'CRITICAL' ? 'danger' : results.faults.worst_severity === 'HIGH' ? 'danger' : 'amber'} />
      </Group>
    </div>
  )
}

export function MasterCharts({ results }: { results: SimResult }) {
  const ts = results.timeseries
  const stageEnergies = (results.dla.stages ?? []).map((s: any) => s.energy_mev)
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Power and state of charge" subtitle="Solar bus, served load and battery SOC across the configured period.">
        <TimeSeriesChart
          ts={ts}
          height={220}
          series={[
            { key: 'p_solar_bus_w', name: 'Solar bus', color: '#ffb648', area: true, unit: 'W' },
            { key: 'p_served_w', name: 'Served load', color: '#4fe3b0', unit: 'W' },
            { key: 'soc', name: 'SOC', color: '#45e6ff', axis: 'right', dashed: true, unit: 'frac' },
          ]}
          yLabel="Power (W)"
          y2Label="SOC"
        />
      </Panel>
      <Panel title="Positron population" subtitle="Trap population and injection rate; injection stops when the payload is off.">
        <TimeSeriesChart
          ts={ts}
          height={220}
          series={[
            { key: 'trap_population', name: 'Confined e⁺', color: '#b68cff', area: true, unit: 'e⁺' },
            { key: 'trap_injection_rate_per_s', name: 'Injection', color: '#ff5ce1', axis: 'right', dashed: true, unit: 'e⁺/s' },
          ]}
          yLabel="Population"
          y2Label="Rate (1/s)"
        />
      </Panel>
      <Panel title="Thermal nodes" subtitle="Target and radiator temperatures from the lumped thermal network.">
        <TimeSeriesChart
          ts={ts}
          height={220}
          series={[
            { key: 'target_temp_c', name: 'Target', color: '#ffb648', area: true, unit: '°C' },
            { key: 'radiator_temp_c', name: 'Radiator', color: '#4fe3b0', unit: '°C' },
            { key: 'panel_temp_c', name: 'Panel', color: '#45e6ff', dashed: true, unit: '°C' },
          ]}
          yLabel="Temperature (°C)"
        />
      </Panel>
      <Panel title="DLA stage energy" subtitle="Cumulative electron energy across the active stage line.">
        <Sparkline values={stageEnergies} color="#45e6ff" height={140} />
        <div className="mt-2 grid grid-cols-3 gap-2">
          <div className="rounded border border-line/50 bg-void/30 p-2">
            <p className="text-[8px] uppercase tracking-wider text-muted">Injected</p>
            <p className="font-mono text-xs text-slate-200">{fmt(stageEnergies[0] ?? 0, 2)} MeV</p>
          </div>
          <div className="rounded border border-line/50 bg-void/30 p-2">
            <p className="text-[8px] uppercase tracking-wider text-muted">Final</p>
            <p className="font-mono text-xs text-mint">{fmt(results.dla.final_energy_mev, 2)} MeV</p>
          </div>
          <div className="rounded border border-line/50 bg-void/30 p-2">
            <p className="text-[8px] uppercase tracking-wider text-muted">Stages</p>
            <p className="font-mono text-xs text-cyan">{results.dla.n_stages}</p>
          </div>
        </div>
        <p className="mt-2 flex items-center gap-1 text-[9px] text-muted">
          <Container size={10} className="text-violet" /> trap equilibrium {sci(results.chain.trap_equilibrium, 2)} e⁺
        </p>
      </Panel>
    </div>
  )
}
