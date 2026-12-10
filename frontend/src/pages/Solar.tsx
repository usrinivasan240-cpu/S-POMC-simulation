import { BatteryCharging, SunMedium, ThermometerSun } from 'lucide-react'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, kwh, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ModuleScene } from '../spacecraft/MiniScenes'
import { TimeSeriesChart } from '../components/charts'
import {
  Badge,
  Callout,
  EvidenceChip,
  FidelityChip,
  KeyValue,
  MetricGrid,
  PageHeader,
  Panel,
  ParamSlider,
  Stat,
} from '../components/ui'

function item(result: any, id: string) {
  return result.ledgers.energy.items.find((i: any) => i.id === id)
}

export default function Solar() {
  const { results } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { meta, timeseries, thermal } = results
  const solar = results.config.solar
  const avgSolar = mean(timeseries.p_solar_bus_w)
  const peakSolar = Math.max(...timeseries.p_solar_bus_w)
  const avgRequested = mean(timeseries.p_requested_w)
  const curtailed = item(results, 'curtailed')?.value_j ?? 0
  const incident = item(results, 'solar_incident')?.value_j ?? 0
  const pv = item(results, 'pv_electrical')?.value_j ?? 0
  const batteryLoss = item(results, 'battery_round_trip_loss')?.value_j ?? 0
  const solarLedger = results.ledgers.energy.items.filter((i) => ['solar_incident', 'pv_electrical', 'curtailed'].includes(i.id))

  return (
    <>
      <PageHeader
        eyebrow="Power subsystem / photovoltaic generation"
        title="Solar array"
        description="The array is modelled as a temperature-corrected photovoltaic surface with cosine incidence. Eclipse fraction comes from a cylindrical shadow model, not a high-fidelity orbital propagator."
        evidence={PAGE_EVIDENCE.solar}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4" title="Array geometry" subtitle="Illustrative sunlight-to-array geometry">
          <ModuleScene variant="solar" height={250} />
          <div className="mt-3">
            <KeyValue
              rows={[
                { label: 'Array area', value: `${fmt(solar.area_m2, 1)} m²` },
                { label: 'Reference efficiency', value: pct(solar.efficiency, 1) },
                { label: 'Degradation', value: pct(solar.degradation, 0) },
                { label: 'Temperature coefficient', value: `${fmt(solar.temp_coeff_per_k * 100, 2)} %/K` },
                { label: 'Attitude', value: 'Sun-tracking' },
                { label: 'Eclipse model', value: 'Cylindrical shadow' },
              ]}
            />
          </div>
          <div className="mt-3">
            <FidelityChip value={results.evidence.subsystems.find((s) => s.id === 'environment')?.fidelity ?? 'Level 2'} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-8">
          <MetricGrid cols={4}>
            <Stat label="Peak bus generation" value={fmt(peakSolar, 0)} unit="W" tone="amber" hint="temperature-corrected, at normal incidence" />
            <Stat label="Average generation" value={fmt(avgSolar, 0)} unit="W" tone="amber" hint={`includes ${pct(meta.eclipse_fraction, 1)} eclipse`} />
            <Stat label="Average requested load" value={fmt(avgRequested, 0)} unit="W" tone="cyan" hint={`payload on ${pct(meta.payload_active_fraction, 1)} of samples`} />
            <Stat
              label="Panel temperature"
              value={fmt(frame?.panel_temp_c ?? timeseries.panel_temp_c[0], 1)}
              unit="°C"
              tone="mint"
              hint={`mean ${fmt(mean(timeseries.panel_temp_c), 1)} °C`}
            />
          </MetricGrid>

          <Panel title="Generation, load, and storage" subtitle="Eclipse bands are shaded. Battery is limited by charge/discharge power and SOC.">
            <TimeSeriesChart
              ts={timeseries}
              series={[
                { key: 'p_solar_bus_w', name: 'Solar bus', color: '#ffb648', area: true, unit: 'W' },
                { key: 'p_requested_w', name: 'Requested', color: '#5b8cff', dashed: true, unit: 'W' },
                { key: 'p_served_w', name: 'Served', color: '#4fe3b0', unit: 'W' },
                { key: 'p_battery_charge_w', name: 'Battery charge', color: '#b68cff', unit: 'W' },
                { key: 'p_battery_discharge_w', name: 'Battery discharge', color: '#ff9b6b', axis: 'right', unit: 'W' },
              ]}
              height={280}
              yLabel="Bus power (W)"
              y2Label="Battery (W)"
            />
          </Panel>
        </div>

        <Panel className="xl:col-span-8" title="Panel temperature & state of charge" subtitle="Lumped thermal mass with radiative cooling; not a transient thermal-control solution.">
          <TimeSeriesChart
            ts={timeseries}
            series={[
              { key: 'panel_temp_c', name: 'Panel temperature', color: '#ffb648', unit: '°C' },
              { key: 'soc', name: 'Battery SOC', color: '#45e6ff', axis: 'right', unit: 'frac' },
            ]}
            height={240}
            yLabel="°C"
            y2Label="SOC"
          />
        </Panel>

        <Panel className="xl:col-span-4" title="Array energy over the window" tone="mint">
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted">Incident on aperture</span>
                <span className="font-mono text-slate-200">{kwh(incident)} kWh</span>
              </div>
              <div className="flex justify-between text-[10px] text-muted/70">
                <span>cosine + eclipse + temperature</span>
                <span>{fmt(incident / 3.6e6, 2)} kWh</span>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted">PV electrical output</span>
                <span className="font-mono text-mint">{kwh(pv)} kWh</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full bg-mint" style={{ width: `${incident ? (pv / incident) * 100 : 0}%` }} />
              </div>
              <p className="mt-1 text-[10px] text-muted/70">mean conversion {pct(incident ? pv / incident : 0, 1)} of intercepted sunlight</p>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted">Curtailed (battery full / no load)</span>
              <span className="font-mono text-amber">{kwh(curtailed)} kWh</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted">Battery round-trip loss</span>
              <span className="font-mono text-danger">{kwh(batteryLoss)} kWh</span>
            </div>
            <div className="border-t border-line/50 pt-2">
              <Badge tone="cyan">
                <SunMedium size={10} /> {fmt(solar.irradiance_w_m2, 0)} W/m² reference
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {solarLedger.map((i) => (
                <div key={i.id} className="rounded border border-line/50 bg-void/30 p-2">
                  <p className="text-[9px] text-muted">{i.label}</p>
                  <p className="font-mono text-xs text-slate-200">{kwh(i.value_j)} kWh</p>
                  <EvidenceChip label={i.evidence} compact />
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-5" title="Tune the array">
          <div className="space-y-2">
            <ParamSlider path="solar.area_m2" label="Array area" min={4} max={30} step={0.5} unit="m²" digits={1} />
            <ParamSlider path="solar.efficiency" label="Reference efficiency" min={0.12} max={0.42} step={0.005} unit="frac" digits={3} />
            <ParamSlider path="solar.degradation" label="Degradation factor" min={0.7} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="solar.irradiance_w_m2" label="Reference irradiance" min={1000} max={1450} step={5} unit="W/m²" />
          </div>
        </Panel>

        <Panel className="xl:col-span-7" title="Battery & thermal constraints" tone="mint">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <BatteryCharging size={12} /> Storage
              </p>
              <KeyValue
                rows={[
                  { label: 'Capacity', value: `${fmt(results.config.battery.capacity_wh, 0)} Wh` },
                  { label: 'Initial SOC', value: pct(results.config.battery.initial_soc, 0) },
                  { label: 'Minimum SOC seen', value: pct(results.power.min_soc_seen, 1) },
                  { label: 'Payload shedding events', value: fmt(results.power.payload_shed_steps, 0) },
                  { label: 'Safe-mode events', value: fmt(results.power.safe_mode_steps, 0) },
                ]}
              />
              <ParamSlider path="battery.capacity_wh" label="Battery capacity" min={1000} max={6000} step={100} unit="Wh" />
              <ParamSlider path="battery.initial_soc" label="Initial state of charge" min={0.2} max={1} step={0.01} unit="frac" digits={2} />
            </div>
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <ThermometerSun size={12} /> Lumped heat balance
              </p>
              <KeyValue
                rows={[
                  { label: 'Total heat load', value: `${fmt(thermal.total_heat_load_w, 0)} W` },
                  { label: 'Radiator temperature', value: `${fmt(thermal.radiator_temperature_c, 1)} °C` },
                  { label: 'Laser waste', value: `${fmt(thermal.components.laser_waste_w, 0)} W` },
                  { label: 'Electronics', value: `${fmt(thermal.components.electronics_w, 0)} W` },
                  { label: 'Target deposited', value: `${fmt(thermal.components.target_deposited_w, 2)} W` },
                ]}
              />
              <ParamSlider path="thermal.radiator_area_m2" label="Radiator area" min={2} max={14} step={0.5} unit="m²" digits={1} />
            </div>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Fidelity: {thermal.fidelity}. {thermal.limitations[0]}
          </p>
        </Panel>

        <Panel className="xl:col-span-12" title="Assumptions & sanity checks" tone="amber">
          <div className="grid gap-3 md:grid-cols-3">
            <Callout tone="info" title="What is modelled">
              Cosine incidence, a {pct(solar.temp_coeff_per_k * 100, 2)}/K efficiency slope, degradation, MPPT/DC-DC
              conversion, battery power/SOC limits, priority-ordered load shedding, and a lumped radiator balance.
            </Callout>
            <Callout tone="warn" title="What is not">
              No orbital perturbation model, no cell-level mismatch, no partial shadowing, no thermal gradients or view
              factors, and no launch/deployment geometry.
            </Callout>
            <Callout tone="success" title="Ledger status">
              Solar, battery, distribution, and load terms are included in the energy ledger. Source-to-load closure is{' '}
              {results.ledgers.energy.all_checks_passed ? 'verified for this timestep' : 'not closed — inspect the Budget page'}.
              Numerical closure is not an experimental validation.
            </Callout>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="amber">{fmt(meta.dt_s, 0)} s timestep</Badge>
            <Badge tone="cyan">{fmt(meta.n_samples, 0)} samples</Badge>
            <Badge tone="violet">avg irradiance factor {fmt(mean(timeseries.cos_incidence), 3)}</Badge>
            <Badge tone="neutral">{sci(incident / Math.max(1, results.meta.duration_s), 2)} W mean intercepted</Badge>
          </div>
        </Panel>
      </div>
    </>
  )
}

function mean(values: number[]): number {
  if (!values.length) return 0
  return values.reduce((a, b) => a + b, 0) / values.length
}
