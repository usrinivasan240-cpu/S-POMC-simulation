import { Area, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Snowflake, Thermometer, Waves } from 'lucide-react'
import { useSim } from '../state/SimulationContext'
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

export default function Moderation() {
  const { results } = useSim()
  if (!results) return null
  const { moderation: m, chain } = results
  const spectrum = m.output_spectrum.map((p: any) => ({ energy: p.energy_ev, weight: p.weight }))
  const eTotal = m.incident_per_s

  return (
    <>
      <PageHeader
        eyebrow="Positron handling / moderation"
        title="Moderation"
        description="Fast positrons are slowed in a tungsten moderator. A single reduced efficiency multiplies transmission and acceptance; the re-emitted spectrum is a narrow Gaussian around the configured output energy."
        evidence={PAGE_EVIDENCE.moderation}
      >
        <Badge tone="mint">η = {fmt(m.moderator_efficiency * 100, 3)}%</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5" title="Moderator" subtitle="Schematic lattice; the real moderation process is material- and defect-dependent">
          <ModuleScene variant="moderation" height={280} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Incident" value={sci(m.incident_per_s, 2)} unit="e⁺/s" tone="amber" />
            <Stat label="Moderated" value={sci(m.moderated_per_s, 2)} unit="e⁺/s" tone="mint" />
            <Stat label="Output energy" value={fmt(m.output_energy_ev, 2)} unit="eV" tone="cyan" />
            <Stat label="Cascade η" value={fmt(chain.moderation_efficiency * 100, 5)} unit="%" tone="violet" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={m.fidelity} />
            <EvidenceChip label={m.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-7">
          <MetricGrid cols={4}>
            <Stat label="Moderator efficiency" value={pct(m.moderator_efficiency, 4)} tone="amber" hint="configured, not derived" />
            <Stat label="Transmission" value={pct(m.transmission, 1)} tone="cyan" hint="moderator → trap line" />
            <Stat label="Acceptance fraction" value={pct(m.acceptance_fraction, 1)} tone="violet" />
            <Stat label="Combined" value={pct(m.moderator_efficiency * m.transmission * m.acceptance_fraction, 5)} tone="mint" hint="moderated / incident" />
          </MetricGrid>

          <Panel title="Re-emitted positron spectrum" subtitle="Normalized weight versus kinetic energy; the peak is the configured output energy.">
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={spectrum} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="energy"
                    tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                    stroke={GRID_COLOR}
                    tickFormatter={(v) => `${fmt(v, 1)}`}
                    label={{ value: 'Kinetic energy (eV)', position: 'insideBottom', offset: -2, fill: AXIS_COLOR, fontSize: 10 }}
                  />
                  <YAxis tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }} stroke={GRID_COLOR} width={46} tickFormatter={(v) => fmt(v, 2)} />
                  <Tooltip
                    contentStyle={{ background: '#050c17', border: '1px solid #16283f', borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number) => [fmt(v, 4), 'Weight']}
                    labelFormatter={(v) => `${fmt(v, 2)} eV`}
                  />
                  <ReferenceLine x={m.output_energy_ev} stroke="#4fe3b0" strokeDasharray="4 4" label={{ value: 'design', fill: '#4fe3b0', fontSize: 9, position: 'insideTopRight' }} />
                  <Area type="monotone" dataKey="weight" name="Weight" stroke="#b68cff" fill="#b68cff" fillOpacity={0.18} strokeWidth={1.8} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone="violet">ΔE = {fmt(m.output_energy_spread_ev, 2)} eV</Badge>
              <Badge tone="cyan">mean output {fmt(m.output_energy_ev, 2)} eV</Badge>
              <Badge tone="neutral">Gaussian approximation</Badge>
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Loss accounting">
          <KeyValue
            rows={[
              { label: 'Incident rate', value: `${sci(m.incident_per_s, 3)} s⁻¹` },
              { label: 'Rate lost in moderation', value: `${sci(m.lost_per_s, 3)} s⁻¹` },
              { label: 'Rate moderated and accepted', value: `${sci(m.moderated_per_s, 3)} s⁻¹` },
              { label: 'Fraction surviving', value: pct(m.moderated_per_s / Math.max(1, m.incident_per_s), 5) },
              { label: 'One in N incident positrons', value: sci(m.incident_per_s / Math.max(1, m.moderated_per_s), 2) },
              { label: 'Energy deposited by moderation', value: `${sci(chain.moderated_positron_energy_w, 3)} W`, hint: 'slow-positron kinetic power' },
              { label: 'Time constant to fill trap', value: `${fmt(results.chain.trap_equilibrium / Math.max(1, chain.trap_injected_per_s), 1)} s`, hint: 'ideal, no decay' },
            ]}
          />
          <div className="mt-3">
            <p className="mb-1 text-[11px] text-muted">Survival through each interface</p>
            <div className="space-y-1.5">
              {[
                { label: 'Moderation efficiency', value: m.moderator_efficiency, color: '#ffb648' },
                { label: 'Transmission', value: m.transmission, color: '#45e6ff' },
                { label: 'Acceptance', value: m.acceptance_fraction, color: '#b68cff' },
                { label: 'Combined', value: m.moderator_efficiency * m.transmission * m.acceptance_fraction, color: '#4fe3b0' },
              ].map((r) => (
                <div key={r.label} className="flex items-center gap-3">
                  <span className="w-36 shrink-0 text-[10px] text-muted">{r.label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full rounded" style={{ width: `${Math.max(1, r.value * 100)}%`, backgroundColor: r.color }} />
                  </div>
                  <span className="w-20 text-right font-mono text-[10px] text-slate-300">{pct(r.value, 4)}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              The cascade survival is {fmt(chain.moderation_efficiency * 100, 5)}% from target pair to trap-ready positron.
              This is dominated by the moderator efficiency and is an E4 assumption, not a material measurement.
            </p>
          </div>
        </Panel>

        <Panel className="xl:col-span-5" title="Tune the moderator">
          <div className="space-y-2">
            <ParamSlider path="positron.moderation.efficiency" label="Moderator efficiency" min={0.00001} max={0.002} step={0.00001} unit="frac" digits={5} />
            <ParamSlider path="positron.moderation.transmission" label="Transmission" min={0.1} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="positron.moderation.acceptance_fraction" label="Acceptance fraction" min={0.1} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="positron.moderation.output_energy_ev" label="Output energy" min={0.2} max={5} step={0.1} unit="eV" digits={1} />
            <ParamSlider path="positron.moderation.output_energy_spread_ev" label="Energy spread" min={0.05} max={2} step={0.05} unit="eV" digits={2} />
          </div>
          <div className="mt-3 space-y-2">
            <Callout tone="warn" title="Material unknown">
              The default is a tungsten moderator with a single effective efficiency. Real moderator performance depends
              on surface condition, defect density, temperature, and geometry; no material-specific model is used.
            </Callout>
            <div className="flex flex-wrap gap-2">
              <Badge tone="cyan">
                <Snowflake size={10} /> {m.transmission > 0 ? 'cryogenic-compatible path' : '—'}
              </Badge>
              <Badge tone="violet">
                <Waves size={10} /> spread {fmt(m.output_energy_spread_ev, 2)} eV
              </Badge>
              <Badge tone="neutral">
                <Thermometer size={10} /> no thermal model
              </Badge>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Downstream consequence" tone="amber">
          <div className="grid gap-3 md:grid-cols-3">
            <Callout tone="info" title="Particle ledger">
              Moderation is checked as an interface: moderated = incident × efficiency × transmission × acceptance, within
              numerical tolerance. This verifies bookkeeping, not physical fidelity.
            </Callout>
            <Callout tone="warn" title="Yield sensitivity">
              A factor-of-two change in moderator efficiency changes trap injection rate and equilibrium population by the
              same factor. Use the slider to see the response; the default is not an optimum.
            </Callout>
            <Callout tone="success" title="What survives">
              {sci(m.moderated_per_s, 2)} slow positrons per second reach the trap line, of which{' '}
              {pct(results.config.positron.trap.injection_efficiency, 0)} are assumed to be injected. That population then
              competes with a {fmt(results.chain.trap_lifetime_s, 0)} s lifetime.
            </Callout>
          </div>
        </Panel>
      </div>
    </>
  )
}
