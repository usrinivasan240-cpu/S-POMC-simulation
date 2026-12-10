import { Atom, GitBranch, ShieldCheck, Sparkles } from 'lucide-react'
import {
  Area,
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
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ModuleScene } from '../spacecraft/MiniScenes'
import { AXIS_COLOR, AXIS_STYLE, GRID_COLOR } from '../components/charts'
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

export default function PairProduction() {
  const { results } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { pair_production: p, chain, collection } = results
  const spectrum = p.pair_spectrum.map((b: any) => ({
    energy: b.photon_energy_mev,
    yield: b.pairs_per_electron_per_mev,
    probability: b.pair_probability,
  }))

  return (
    <>
      <PageHeader
        eyebrow="Conversion / electron–positron pair production"
        title="Pair production"
        description="Photons above 2mₑc² = 1.021998 MeV can create pairs in the tungsten target. The model applies an asymptotic 7/9·t/X₀ probability with a smooth threshold turn-on, then derives a positron kinetic spectrum."
        evidence={PAGE_EVIDENCE.pair}
      >
        <Badge tone="mint">threshold {fmt(p.threshold_mev, 4)} MeV</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4" title="Pair conversion" subtitle="Schematic shower; not a particle-transport simulation">
          <ModuleScene variant="target" height={280} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Pairs / e⁻" value={pct(p.pairs_per_electron, 2)} tone="amber" />
            <Stat label="Pairs / s" value={sci(chain.pairs_per_s, 2)} tone="cyan" />
            <Stat label="Captured / e⁻" value={fmt(p.captured_per_electron, 4)} tone="violet" />
            <Stat label="Mean e⁺ K" value={fmt(p.mean_positron_kinetic_mev, 2)} unit="MeV" tone="mint" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={p.fidelity} />
            <EvidenceChip label={p.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-8">
          <MetricGrid cols={4}>
            <Stat label="Threshold photons / e⁻" value={fmt(p.threshold_photons_per_electron, 3)} tone="amber" hint="γ above 2mₑc²" />
            <Stat label="Mean contributing γ" value={fmt(p.mean_contributing_photon_mev, 2)} unit="MeV" tone="cyan" hint="yield-weighted" />
            <Stat label="Collection efficiency" value={pct(p.collection_efficiency, 1)} tone="violet" hint="captured / generated" />
            <Stat label="Collection transport" value={pct(collection.transport_efficiency, 1)} tone="mint" hint="solenoid to moderator" />
          </MetricGrid>

          <Panel title="Positron source spectrum" subtitle="Pairs per electron per MeV of photon energy; the yield is weighted by the bremsstrahlung spectrum.">
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={spectrum} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="energy"
                    tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                    stroke={GRID_COLOR}
                    tickFormatter={(v) => fmt(v, 1)}
                    label={{ value: 'Photon energy (MeV)', position: 'insideBottom', offset: -2, fill: AXIS_COLOR, fontSize: 10 }}
                  />
                  <YAxis
                    tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                    stroke={GRID_COLOR}
                    width={48}
                    tickFormatter={(v) => fmt(v, 4)}
                    label={{ value: 'Pairs / e⁻ / MeV', angle: -90, position: 'insideLeft', fill: AXIS_COLOR, fontSize: 9 }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                    stroke={GRID_COLOR}
                    width={42}
                    domain={[0, 1]}
                    tickFormatter={(v) => `${Math.round(v * 100)}%`}
                  />
                  <Tooltip
                    contentStyle={{ background: '#050c17', border: '1px solid #16283f', borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number, name: string) => [
                      name === 'Pair probability' ? `${pct(v, 1)}` : fmt(v, 5),
                      name,
                    ]}
                    labelFormatter={(v) => `${fmt(v, 2)} MeV`}
                  />
                  <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'Cascadia Code, monospace' }} />
                  <ReferenceLine x={p.threshold_mev} stroke="#ff6b7a" strokeDasharray="4 4" label={{ value: '2mₑc²', fill: '#ff6b7a', fontSize: 9, position: 'insideTopLeft' }} />
                  <Area type="monotone" dataKey="yield" name="Positron yield" stroke="#ffb648" fill="#ffb648" fillOpacity={0.15} strokeWidth={1.8} isAnimationActive={false} />
                  <Line yAxisId="right" type="monotone" dataKey="probability" name="Pair probability" stroke="#45e6ff" strokeWidth={1.4} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Threshold arithmetic" tone="mint">
          <div className="rounded-lg border border-line/60 bg-void/40 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
            <p>E<sub>threshold</sub> = 2 mₑc² = 2 × 0.510998950 MeV = 1.0219979 MeV</p>
            <p className="mt-1">P<sub>pair</sub> = [1 − exp(−(7/9) · t/X₀)] · f<sub>turn-on</sub>(E<sub>γ</sub>)</p>
            <p className="mt-1">f<sub>turn-on</sub> = 1 − exp[−(E<sub>γ</sub> − E<sub>threshold</sub>)/ΔE] for E<sub>γ</sub> ≥ threshold</p>
          </div>
          <div className="mt-3">
            <KeyValue
              rows={[
                { label: 'Asymptotic probability', value: pct(1 - Math.exp(-(7 / 9) * (results.bremsstrahlung.t_over_x0)), 2), hint: `t/X₀ = ${fmt(results.bremsstrahlung.t_over_x0, 3)}` },
                { label: 'Turn-on scale', value: `${fmt(p.turn_on_scale_mev, 2)} MeV`, hint: 'E4 approximation' },
                { label: 'Mean e⁺ total energy', value: `${fmt(p.mean_positron_total_mev, 3)} MeV` },
                { label: 'Mean e⁺ kinetic energy', value: `${fmt(p.mean_positron_kinetic_mev, 3)} MeV` },
                { label: 'Pairs per 100 e⁻', value: fmt(p.pairs_per_100_electrons, 2) },
                { label: 'Generated per second', value: sci(chain.pairs_per_s, 3) },
                { label: 'Captured per second', value: sci(chain.captured_per_s, 3) },
              ]}
            />
          </div>
          <div className="mt-3">
            <Callout tone="warn" title="Approximation, not a cross-section table">
              The smooth turn-on and 7/9 asymptote are simplified. Angular distributions, positron energy sharing,
              in-flight annihilation, and target geometry are not simulated. Absolute yields should be treated as
              order-of-magnitude only.
            </Callout>
          </div>
        </Panel>

        <Panel className="xl:col-span-5" title="Tune pair production">
          <div className="space-y-2">
            <ParamSlider path="pair_production.rise_scale_mev" label="Threshold turn-on scale" min={0.1} max={4} step={0.1} unit="MeV" digits={1} />
            <ParamSlider path="pair_production.collection_efficiency" label="Collection efficiency" min={0.01} max={0.9} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="positron.collection.transport_efficiency" label="Collection transport" min={0.1} max={1} step={0.01} unit="frac" digits={2} />
          </div>
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between rounded border border-line/50 bg-void/30 p-2">
              <span className="flex items-center gap-1.5 text-[10px] text-muted">
                <Sparkles size={11} className="text-amber" /> Generated
              </span>
              <span className="font-mono text-xs text-amber">{sci(chain.pairs_per_s, 2)} s⁻¹</span>
            </div>
            <div className="flex items-center justify-between rounded border border-line/50 bg-void/30 p-2">
              <span className="flex items-center gap-1.5 text-[10px] text-muted">
                <ShieldCheck size={11} className="text-mint" /> Captured
              </span>
              <span className="font-mono text-xs text-mint">{sci(chain.captured_per_s, 2)} s⁻¹</span>
            </div>
            <div className="flex items-center justify-between rounded border border-line/50 bg-void/30 p-2">
              <span className="flex items-center gap-1.5 text-[10px] text-muted">
                <GitBranch size={11} className="text-violet" /> Transported
              </span>
              <span className="font-mono text-xs text-violet">{sci(chain.transported_per_s, 2)} s⁻¹</span>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Cascade position" tone="amber">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <Atom size={14} className="text-cyan" />
            <span>Pair conversion is the steepest loss in the chain: only</span>
            <span className="font-mono text-amber">{pct(p.pairs_per_electron, 2)}</span>
            <span>of target electrons produce a pair, and only</span>
            <span className="font-mono text-violet">{pct(p.collection_efficiency * collection.transport_efficiency, 2)}</span>
            <span>of those pairs reach the moderator. The next pages trace that small survivor population.</span>
            <span className="ml-auto font-mono text-[10px] text-muted/60">live frame: {frame ? 'updating' : 'static'}</span>
          </div>
        </Panel>
      </div>
    </>
  )
}
