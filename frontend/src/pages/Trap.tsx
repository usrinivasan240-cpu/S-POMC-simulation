import { Box, CircleDot, Container, Waves } from 'lucide-react'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ModuleScene } from '../spacecraft/MiniScenes'
import { TimeSeriesChart } from '../components/charts'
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
  ProgressBar,
  Stat,
} from '../components/ui'

export default function Trap() {
  const { results } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { trap, chain, timeseries } = results
  const population = frame?.trap_population ?? trap.final_population
  const fill = population / trap.capacity

  return (
    <>
      <PageHeader
        eyebrow="Positron storage / Penning–Malmberg trap"
        title="Positron trap"
        description="A reduced population balance: injection only while the payload operates, exponential losses with a configured lifetime, and a hard capacity. The ODE is integrated with the same timestep as the power simulation."
        evidence={PAGE_EVIDENCE.trap}
      >
        <Badge tone="violet">{fmt(fill * 100, 2)}% full</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4" title="Penning trap" subtitle="Schematic electrode stack; not a plasma or field solve">
          <ModuleScene variant="trap" height={270} />
          <div className="mt-3">
            <ProgressBar
              value={fill}
              label="Current population"
              right={`${sci(population, 2)} / ${sci(trap.capacity, 1)}`}
              tone={fill > 0.9 ? 'danger' : fill > 0.7 ? 'amber' : 'violet'}
              height={8}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Current" value={sci(population, 2)} unit="e⁺" tone="violet" />
            <Stat label="Equilibrium" value={sci(trap.equilibrium_population, 2)} unit="e⁺" tone="cyan" hint="Rin × τ" />
            <Stat label="Injection" value={sci(trap.r_in_per_s, 2)} unit="e⁺/s" tone="mint" />
            <Stat label="Lifetime" value={fmt(trap.lifetime_s, 0)} unit="s" tone="amber" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={trap.fidelity} />
            <EvidenceChip label={trap.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-8">
          <MetricGrid cols={4}>
            <Stat label="Trap capacity" value={sci(trap.capacity, 1)} tone="violet" hint="hard numerical ceiling" />
            <Stat label="Equilibrium" value={sci(trap.equilibrium_population, 2)} tone="cyan" hint={pct(trap.equilibrium_population / trap.capacity, 1)} />
            <Stat label="Injection while on" value={sci(trap.r_in_per_s, 2)} unit="s⁻¹" tone="mint" hint={`${pct(chain.trap_injection_efficiency, 0)} of moderated`} />
            <Stat label="Trap loss time" value={fmt(trap.lifetime_s, 0)} unit="s" tone="amber" hint={`${fmt(trap.lifetime_s / 60, 1)} min`} />
          </MetricGrid>

          <Panel title="Population evolution" subtitle="Sawtooth behaviour comes from sunlight-only injection and exponential decay during eclipse.">
            <TimeSeriesChart
              ts={timeseries}
              series={[
                { key: 'trap_population', name: 'Stored e⁺', color: '#b68cff', area: true, unit: 'count' },
                { key: 'trap_injection_rate_per_s', name: 'Injection', color: '#4fe3b0', axis: 'right', unit: 's⁻¹' },
                { key: 'trap_loss_rate_per_s', name: 'Loss', color: '#ff6b7a', axis: 'right', unit: 's⁻¹' },
              ]}
              height={290}
              yLabel="Stored e⁺"
              y2Label="Rate (s⁻¹)"
            />
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Population balance" subtitle="Integrated population and cumulative injection/loss bookkeeping.">
          <div className="rounded-lg border border-line/60 bg-void/40 p-3 font-mono text-[11px] text-slate-300">
            dN/dt = R<sub>in</sub>(t) − N/τ &nbsp;·&nbsp; N<sub>eq</sub> = R<sub>in</sub>τ &nbsp;·&nbsp; N ≤ N<sub>capacity</sub>
          </div>
          <div className="mt-3">
            <KeyValue
              rows={[
                { label: 'Cumulative injected', value: sci(trap.cumulative_injected, 3) },
                { label: 'Cumulative lost', value: sci(trap.cumulative_lost, 3) },
                { label: 'Cumulative overflow', value: sci(trap.cumulative_overflow, 3) },
                { label: 'Final population', value: sci(trap.final_population, 3) },
                { label: 'Bookkeeping residual', value: sci(trap.cumulative_injected - trap.cumulative_lost - trap.cumulative_overflow - trap.final_population, 3) },
                { label: 'Equilibrium / capacity', value: pct(trap.equilibrium_population / trap.capacity, 1) },
                { label: 'Peak population in window', value: sci(Math.max(...timeseries.trap_population), 3) },
                { label: 'Fill time to 95% of eq.', value: `${fmt(trap.lifetime_s * 3, 0)} s`, hint: 'ideal constant injection' },
              ]}
            />
          </div>
          <div className="mt-3">
            <Callout tone="info" title="Why the final value can look small">
              The window ends at the start of a sunlit segment after a long eclipse. At that instant the population has
              decayed toward the floor, even though the peak during sunlight reaches near equilibrium. Use the playback
              scrubber or the chart to see the cycle.
            </Callout>
          </div>
        </Panel>

        <Panel className="xl:col-span-5" title="Tune the trap">
          <div className="space-y-2">
            <ParamSlider path="positron.trap.capacity" label="Capacity" min={1e7} max={2e9} step={1e7} unit="e⁺" />
            <ParamSlider path="positron.trap.lifetime_s" label="Effective lifetime" min={50} max={2000} step={10} unit="s" />
            <ParamSlider path="positron.trap.injection_efficiency" label="Injection efficiency" min={0.01} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="positron.trap.b_field_t" label="Confinement field" min={1} max={10} step={0.1} unit="T" digits={1} />
            <ParamSlider path="positron.trap.potential_v" label="Well depth" min={100} max={5000} step={50} unit="V" />
            <ParamSlider path="positron.trap.initial_population" label="Initial population" min={0} max={1e8} step={1e6} unit="e⁺" />
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Trap record and caveats" tone="violet">
          <div className="grid gap-4 md:grid-cols-2">
            <DataTable
              headers={['Step', 'Count']}
              rows={[
                ['Moderated and available', sci(chain.moderated_per_s, 3)],
                ['Injected while payload on', sci(chain.trap_injected_per_s, 3)],
                ['Cumulative injected', sci(trap.cumulative_injected, 3)],
                ['Cumulative lost', sci(trap.cumulative_lost, 3)],
                ['Cumulative overflow', sci(trap.cumulative_overflow, 3)],
                ['Final stored', sci(trap.final_population, 3)],
                ['Peak stored in window', sci(Math.max(...timeseries.trap_population), 3)],
                ['Equilibrium', sci(trap.equilibrium_population, 3)],
                ['Capacity', sci(trap.capacity, 3)],
              ]}
              dense
            />
            <div className="space-y-2">
              <Callout tone="warn" title="Single-species lumped model">
                The trap is not a plasma simulation. It does not model space charge, collective modes, magnetic mirror
                losses, RF manipulation, cooling, or extraction. The lifetime and injection efficiency are scenario
                assumptions (E4) and the integrated trap is E5.
              </Callout>
              <div className="flex flex-wrap gap-2">
                <Badge tone="violet">
                  <Container size={10} /> capacity {sci(trap.capacity, 1)}
                </Badge>
                <Badge tone="amber">
                  <CircleDot size={10} /> τ = {fmt(trap.lifetime_s, 0)} s
                </Badge>
                <Badge tone="cyan">
                  <Waves size={10} /> B = {fmt(results.config.positron.trap.b_field_t, 1)} T
                </Badge>
                <Badge tone="neutral">
                  <Box size={10} /> no extraction model
                </Badge>
              </div>
              <p className="text-[10px] leading-relaxed text-muted">
                Positron storage in a Penning–Malmberg trap is an active research area. The presence of a number here is
                not evidence that the configured lifetime or capacity is achievable in orbit.
              </p>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
