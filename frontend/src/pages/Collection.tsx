import { Magnet, MoveRight, ShieldCheck } from 'lucide-react'
import { useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ModuleScene } from '../spacecraft/MiniScenes'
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

export default function Collection() {
  const { results } = useSim()
  if (!results) return null
  const { collection: c, chain } = results
  const funnel = [
    { label: 'Pairs generated', value: c.generated_per_s, color: '#ffb648' },
    { label: 'Captured in solenoid', value: c.captured_per_s, color: '#b68cff' },
    { label: 'Transported to moderator', value: c.transported_to_moderator_per_s, color: '#4fe3b0' },
  ]
  const maxLog = Math.log10(Math.max(1, funnel[0].value))

  return (
    <>
      <PageHeader
        eyebrow="Positron transport / magnetic collection"
        title="Positron collection"
        description="A solenoid captures a fraction of the pair positrons and transports them toward the moderator. Capture and transport efficiencies are configurable engineering assumptions; gyroradius is computed from special relativity."
        evidence={PAGE_EVIDENCE.collection}
      >
        <Badge tone={c.fits_aperture ? 'mint' : 'danger'}>{c.fits_aperture ? 'Aperture matched' : 'Aperture too small'}</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5" title="Solenoid capture" subtitle="Conceptual field geometry; not a magnetostatic or tracking solution">
          <ModuleScene variant="collection" height={280} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Field" value={fmt(c.b_field_t, 1)} unit="T" tone="cyan" />
            <Stat label="Gyroradius" value={fmt(c.gyroradius_mm, 2)} unit="mm" tone="violet" />
            <Stat label="Aperture radius" value={fmt(c.aperture_radius_mm, 1)} unit="mm" tone="mint" />
            <Stat label="Capture" value={pct(c.collection_efficiency, 1)} tone="amber" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={c.fidelity} />
            <EvidenceChip label={c.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-7">
          <MetricGrid cols={4}>
            <Stat label="Generated" value={sci(c.generated_per_s, 2)} unit="s⁻¹" tone="amber" />
            <Stat label="Captured" value={sci(c.captured_per_s, 2)} unit="s⁻¹" tone="violet" hint={pct(c.collection_efficiency, 1)} />
            <Stat label="To moderator" value={sci(c.transported_to_moderator_per_s, 2)} unit="s⁻¹" tone="mint" hint={pct(c.transport_efficiency, 1)} />
            <Stat label="Lost in collection" value={sci(c.lost_in_collection_per_s, 2)} unit="s⁻¹" tone="danger" hint="not re-used" />
          </MetricGrid>

          <Panel title="Capture funnel" subtitle="Bar width is logarithmic; values are instantaneous while the payload operates.">
            <div className="space-y-3 py-2">
              {funnel.map((f, i) => {
                const width = Math.max(4, (Math.log10(Math.max(1, f.value)) / maxLog) * 100)
                return (
                  <div key={f.label}>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-muted">{f.label}</span>
                      <span className="font-mono text-slate-200">
                        {sci(f.value, 2)} s⁻¹ <span className="text-[10px] text-muted">({pct(f.value / funnel[0].value, 2)} of pairs)</span>
                      </span>
                    </div>
                    <div className="h-3 overflow-hidden rounded bg-white/[0.04]">
                      <div className="h-full rounded transition-all" style={{ width: `${width}%`, backgroundColor: f.color, opacity: 0.8 }} />
                    </div>
                    {i < funnel.length - 1 && (
                      <div className="mt-1 flex items-center gap-1 font-mono text-[9px] text-muted/60">
                        <MoveRight size={10} /> {pct(funnel[i + 1].value / f.value, 1)} survive this interface
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Acceptance checks" subtitle="These are heuristic compatibility checks, not a lattice or plasma calculation.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11px] text-muted">Gyroradius vs aperture</p>
              <ProgressBar
                value={c.gyroradius_mm / c.aperture_radius_mm}
                label={`ρg = ${fmt(c.gyroradius_mm, 2)} mm`}
                right={`${fmt(c.aperture_radius_mm, 1)} mm`}
                tone={c.gyroradius_mm < c.aperture_radius_mm ? 'mint' : 'danger'}
              />
              <p className="mt-1 text-[10px] text-muted">A smaller gyroradius relative to the aperture is favourable.</p>
            </div>
            <div>
              <p className="mb-1 text-[11px] text-muted">Energy acceptance</p>
              <ProgressBar
                value={c.mean_positron_kinetic_mev / c.energy_acceptance_mev}
                label={`mean K = ${fmt(c.mean_positron_kinetic_mev, 2)} MeV`}
                right={`${fmt(c.energy_acceptance_mev, 1)} MeV`}
                tone={c.energy_acceptance_met ? 'mint' : 'danger'}
              />
              <p className="mt-1 text-[10px] text-muted">Mean kinetic energy must fit the configured acceptance.</p>
            </div>
            <div>
              <p className="mb-1 text-[11px] text-muted">Angular acceptance</p>
              <ProgressBar value={Math.min(1, c.acceptance_angle_deg / 90)} label="Half-angle" right={`${fmt(c.acceptance_angle_deg, 0)}°`} tone="cyan" />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-muted">Transport survival</p>
              <ProgressBar value={c.transport_efficiency} label="Captured → moderator" right={pct(c.transport_efficiency, 1)} tone="violet" />
            </div>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Fields below are evaluated from the configured mean positron kinetic energy; no trajectory tracking, space
            charge, magnetic mirror, or fringing-field effects are included.
          </p>
        </Panel>

        <Panel className="xl:col-span-5" title="Tune collection">
          <div className="space-y-2">
            <ParamSlider path="positron.collection.b_field_t" label="Solenoid field" min={0.2} max={8} step={0.1} unit="T" digits={1} />
            <ParamSlider path="positron.collection.aperture_radius_mm" label="Aperture radius" min={2} max={50} step={1} unit="mm" />
            <ParamSlider path="positron.collection.efficiency" label="Collection efficiency" min={0.01} max={0.9} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="positron.collection.transport_efficiency" label="Transport efficiency" min={0.1} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="positron.collection.acceptance_angle_deg" label="Acceptance half-angle" min={5} max={90} step={1} unit="°" />
            <ParamSlider path="positron.collection.energy_acceptance_mev" label="Energy acceptance" min={1} max={50} step={1} unit="MeV" />
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Collection ledger" tone="mint">
          <div className="grid gap-4 md:grid-cols-2">
            <DataTable
              headers={['Quantity', 'Value']}
              rows={[
                ['Generated per second', `${sci(c.generated_per_s, 3)}`],
                ['Captured per second', `${sci(c.captured_per_s, 3)}`],
                ['Transported per second', `${sci(c.transported_to_moderator_per_s, 3)}`],
                ['Lost in collection', `${sci(c.lost_in_collection_per_s, 3)}`],
                ['Lost in transport', `${sci(c.lost_in_transport_per_s, 3)}`],
                ['Collection efficiency', pct(c.collection_efficiency, 2)],
                ['Transport efficiency', pct(c.transport_efficiency, 2)],
                ['End-to-end survival', pct(c.collection_efficiency * c.transport_efficiency, 2)],
                ['Mean positron kinetic energy', `${fmt(c.mean_positron_kinetic_mev, 2)} MeV`],
              ]}
              dense
            />
            <div className="space-y-2">
              <div className="rounded-lg border border-line/50 bg-void/30 p-3">
                <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                  <ShieldCheck size={12} /> Conserved bookkeeping
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  Generated = captured + lost in collection. Transmitted = captured × transport efficiency. The particle
                  ledger checks these identities against the same operating-time integral used by the trap.
                </p>
              </div>
              <Callout tone="warn" title="Key limitation">
                {c.limitations?.[0] ?? 'Collection efficiency is a single number, not derived from a positron trajectory distribution.'}
              </Callout>
              <div className="flex flex-wrap gap-2">
                <Badge tone="cyan">{fmt(c.gyroradius_mm, 2)} mm gyroradius</Badge>
                <Badge tone={c.fits_aperture ? 'mint' : 'danger'}>{c.fits_aperture ? 'fits' : 'does not fit'} aperture</Badge>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
