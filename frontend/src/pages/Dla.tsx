import { useMemo } from 'react'
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Atom, CircleAlert, Gauge, Waves } from 'lucide-react'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ModuleScene } from '../spacecraft/MiniScenes'
import { AXIS_COLOR, AXIS_STYLE, GRID_COLOR } from '../components/charts'
import {
  Badge,
  Callout,
  DataTable,
  EvidenceChip,
  FidelityChip,
  KeyValue,
  MetricGrid,
  PageHeader,
  Panel,
  ParamSlider,
  Stat,
} from '../components/ui'

export default function Dla() {
  const { results } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { dla, chain, transport } = results

  const stageData = useMemo(
    () =>
      dla.stages.map((s: any) => ({
        stage: s.stage,
        energy: s.energy_mev,
        gain: s.delta_energy_kev,
        survival: s.survival * 100,
        phase: s.phase_deg,
      })),
    [dla.stages],
  )

  return (
    <>
      <PageHeader
        eyebrow="Acceleration / dielectric laser accelerator"
        title={`DLA-${dla.n_stages} stage line`}
        description="A phase-aware reduced-order stage model. Each stage adds e·E·L·cos(φ) with jitter and transmission, then all gains are scaled globally if the requested bunch energy would exceed the delivered laser pulse energy."
        evidence={PAGE_EVIDENCE.dla}
      >
        {dla.energy_limited ? <Badge tone="amber">Laser-energy limited</Badge> : <Badge tone="mint">Not energy limited</Badge>}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5" title="Stage line" subtitle="Grating stages shown schematically; not an electromagnetic structure">
          <ModuleScene variant="dla" height={270} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Input energy" value={fmt(dla.input_energy_mev, 3)} unit="MeV" tone="cyan" />
            <Stat label="Final energy" value={fmt(dla.final_energy_mev, 2)} unit="MeV" tone="mint" />
            <Stat label="Gain per stage" value={fmt(dla.mean_gain_per_stage_kev, 1)} unit="keV" tone="amber" />
            <Stat label="Beam survival" value={pct(dla.total_transmission, 1)} tone="violet" hint="through all stages" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={dla.fidelity} />
            <EvidenceChip label={dla.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-7">
          <MetricGrid cols={4}>
            <Stat label="Configured stages" value={fmt(dla.n_stages, 0)} tone="cyan" hint={`${fmt(dla.accelerating_field_mv_m, 0)} MV/m`} />
            <Stat label="Energy gain" value={fmt(dla.total_gain_mev, 2)} unit="MeV" tone="mint" hint={`${fmt(dla.interaction_length_um, 0)} µm per stage`} />
            <Stat label="Energy spread" value={fmt(dla.energy_spread_kev, 2)} unit="keV" tone="amber" hint="σ from phase jitter" />
            <Stat label="Per bunch" value={fmt(chain.charge_per_bunch_pc, 2)} unit="pC" tone="violet" hint={`${sci(chain.electrons_per_bunch, 3)} e⁻`} />
          </MetricGrid>

          <Panel
            title="Energy gain along the line"
            subtitle="Random phase error is drawn per stage from the configured synchronization spread."
            actions={<Badge tone={dla.energy_limited ? 'amber' : 'mint'}>{dla.energy_limited ? 'limited' : 'unconstrained'}</Badge>}
          >
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={stageData} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="stage"
                    tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                    stroke={GRID_COLOR}
                    minTickGap={28}
                    label={{ value: 'Stage', position: 'insideBottom', offset: -2, fill: AXIS_COLOR, fontSize: 10 }}
                  />
                  <YAxis
                    tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                    stroke={GRID_COLOR}
                    width={46}
                    tickFormatter={(v) => fmt(v, 0)}
                    label={{ value: 'Energy (MeV)', angle: -90, position: 'insideLeft', fill: AXIS_COLOR, fontSize: 9 }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                    stroke={GRID_COLOR}
                    width={42}
                    domain={[0, 110]}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{ background: '#050c17', border: '1px solid #16283f', borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number, name: string) => [
                      name === 'Beam survival' ? `${fmt(v, 2)}%` : name === 'Energy' ? `${fmt(v, 3)} MeV` : `${fmt(v, 2)} keV`,
                      name,
                    ]}
                    labelFormatter={(v) => `Stage ${v}`}
                  />
                  <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'Cascadia Code, monospace' }} iconType="plainline" iconSize={12} />
                  <ReferenceLine y={1.022} stroke="#ff6b7a" strokeDasharray="4 4" label={{ value: 'pair threshold', fill: '#ff6b7a', fontSize: 9, position: 'insideTopRight' }} />
                  <Line type="monotone" dataKey="energy" name="Energy" stroke="#45e6ff" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line yAxisId="right" type="monotone" dataKey="survival" name="Beam survival" stroke="#b68cff" strokeWidth={1.4} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Stage synchronisation" subtitle="Phase relative to the accelerating bucket; ±180° is decelerating.">
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={stageData} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="stage" tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }} stroke={GRID_COLOR} minTickGap={32} />
                <YAxis
                  tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                  stroke={GRID_COLOR}
                  width={42}
                  domain={[-10, 10]}
                  tickFormatter={(v) => `${v}°`}
                />
                <Tooltip
                  contentStyle={{ background: '#050c17', border: '1px solid #16283f', borderRadius: 8, fontSize: 11 }}
                  formatter={(v: number) => [`${fmt(v, 2)}°`, 'Phase']}
                  labelFormatter={(v) => `Stage ${v}`}
                />
                <ReferenceLine y={0} stroke={GRID_COLOR} />
                <Line type="monotone" dataKey="phase" name="Phase" stroke="#ffb648" strokeWidth={1.2} dot={{ r: 1.5, fill: '#ffb648' }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone="amber">phase offset {fmt(dla.phase_offset_deg, 1)}°</Badge>
            <Badge tone="cyan">sync error σ {fmt(dla.sync_error_deg, 1)}°</Badge>
            <Badge tone="violet">coupling {pct(results.config.dla.coupling_efficiency, 0)}</Badge>
            <Badge tone="neutral">stage transmission {pct(results.config.dla.stage_transmission, 1)}</Badge>
          </div>
        </Panel>

        <Panel className="xl:col-span-5" title="Laser-energy constraint" tone={dla.energy_limited ? 'amber' : 'mint'}>
          <KeyValue
            rows={[
              { label: 'Requested bunch gain', value: `${fmt(dla.requested_bunch_gain_j * 1e3, 4)} mJ` },
              { label: 'Available per bunch', value: `${fmt(dla.available_bunch_energy_j * 1e3, 4)} mJ`, hint: 'pulse energy × transmission × η' },
              { label: 'Gain scale applied', value: pct(dla.gain_scale, 2) },
              { label: 'Drive pulse', value: `${fmt(dla.drive_pulse_energy_j * 1e3, 2)} mJ` },
              { label: 'Optical → beam η', value: pct(dla.optical_to_beam_efficiency, 1) },
              { label: 'Transport transmission', value: pct(transport.transmission, 1), hint: `${fmt(transport.length_m, 1)} m beamline` },
              { label: 'Spot at target', value: `${fmt(transport.spot_radius_at_target_mm, 2)} mm`, hint: `aperture ${fmt(transport.aperture_radius_mm, 1)} mm` },
            ]}
          />
          {dla.energy_limited && (
            <div className="mt-3">
              <Callout tone="warn" title="Stage gains were scaled down">
                The requested kinetic energy exceeds the energy delivered by one drive pulse. The model preserves the
                laser-energy ceiling rather than creating energy; final energy is lower than the nominal gradient implies.
              </Callout>
            </div>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded border border-line/50 bg-void/30 p-2 text-center">
              <p className="font-mono text-[9px] text-muted">η stage</p>
              <p className="font-mono text-xs text-cyan">{pct(results.config.dla.stage_transmission, 2)}</p>
            </div>
            <div className="rounded border border-line/50 bg-void/30 p-2 text-center">
              <p className="font-mono text-[9px] text-muted">η total</p>
              <p className="font-mono text-xs text-violet">{pct(dla.total_transmission, 1)}</p>
            </div>
            <div className="rounded border border-line/50 bg-void/30 p-2 text-center">
              <p className="font-mono text-[9px] text-muted">E spread</p>
              <p className="font-mono text-xs text-amber">{fmt(dla.energy_spread_kev, 2)} keV</p>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Tune the accelerator" subtitle="The full line is re-solved on every change; stage-level results are regenerated.">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <ParamSlider path="dla.stages" label="Stage count" min={1} max={200} step={1} unit="stages" />
            <ParamSlider path="dla.accelerating_field_mv_m" label="Accelerating gradient" min={100} max={2000} step={10} unit="MV/m" />
            <ParamSlider path="dla.interaction_length_um" label="Interaction length" min={20} max={300} step={5} unit="µm" />
            <ParamSlider path="dla.phase_offset_deg" label="Phase offset" min={-180} max={180} step={1} unit="°" />
            <ParamSlider path="dla.sync_error_deg" label="Synchronisation σ" min={0} max={20} step={0.5} unit="°" digits={1} />
            <ParamSlider path="dla.coupling_efficiency" label="Coupling efficiency" min={0.1} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="dla.stage_transmission" label="Stage transmission" min={0.9} max={1} step={0.001} unit="frac" digits={3} />
            <ParamSlider path="dla.optical_to_beam_efficiency" label="Optical-to-beam η" min={0.01} max={0.4} step={0.005} unit="frac" digits={3} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="amber">{fmt(dla.phase_offset_deg, 0)}° offset</Badge>
            <Badge tone="cyan">{fmt(dla.n_stages, 0)} stages</Badge>
            <Badge tone="violet">gain scale {fmt(dla.gain_scale, 4)}</Badge>
            <Badge tone="neutral">input {fmt(dla.input_energy_mev, 3)} MeV</Badge>
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Scaling comparisons" subtitle="The back end re-runs stage counts 1, 10, 50, 100, and the configured value with identical assumptions.">
          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable
              headers={['Stages', 'Final energy (MeV)', 'Gain (MeV)', 'Transmission', 'Spread (keV)', 'Energy limited']}
              rows={dla.comparisons.map((c: any) => [
                fmt(c.stages, 0),
                fmt(c.final_energy_mev, 3),
                fmt(c.gain_mev, 3),
                pct(c.transmission, 1),
                fmt(c.energy_spread_kev, 2),
                c.energy_limited ? 'yes' : 'no',
              ])}
              dense
            />
            <div className="space-y-2">
              <Callout tone="info" title="What the comparison means">
                Final energy grows roughly linearly with stage count while survival falls exponentially. Phase jitter
                broadens the energy distribution slowly. All curves use the same laser-energy ceiling, so sufficiently
                long lines become gain-limited.
              </Callout>
              <Callout tone="danger" title="Not demonstrated hardware">
                A {fmt(dla.n_stages, 0)}-stage integrated dielectric laser accelerator has never been operated as a
                complete machine. Stage-level physics is plausible; system integration, staging, and beam quality are E5
                extrapolations.
              </Callout>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
