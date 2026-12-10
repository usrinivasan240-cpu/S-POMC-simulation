import { BatteryCharging, CircleCheck, CircleX, Activity, Layers } from 'lucide-react'
import { useSim } from '../state/SimulationContext'
import { categoryColor, fmt, kwh, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import {
  Badge,
  Callout,
  CheckList,
  DataTable,
  EvidenceChip,
  FidelityChip,
  MetricGrid,
  PageHeader,
  Panel,
  Stat,
  cx,
} from '../components/ui'

const CATEGORY_LABEL: Record<string, string> = {
  source: 'Sources',
  load: 'Loads',
  loss: 'Losses',
  store: 'Storage',
  intermediate: 'Intermediate',
}

export default function Budget() {
  const { results } = useSim()
  if (!results) return null
  const { energy, particle } = results.ledgers
  const totals = energy.totals
  const maxItem = Math.max(...energy.items.map((i) => i.value_j), 1)
  const operational = energy.items.filter((i) => i.category !== 'intermediate')

  return (
    <>
      <PageHeader
        eyebrow="Analysis / conservation ledgers"
        title="Energy & particle budgets"
        description="Every input, conversion, loss, storage term, and particle interface is written to a ledger and checked. Closure proves the arithmetic is consistent — not that the model is physically validated."
        evidence={PAGE_EVIDENCE.budget}
      >
        <div className="flex flex-wrap gap-2">
          <Badge tone={energy.all_checks_passed ? 'mint' : 'danger'}>
            {energy.all_checks_passed ? <CircleCheck size={10} /> : <CircleX size={10} />} energy {energy.all_checks_passed ? 'closed' : 'open'}
          </Badge>
          <Badge tone={particle.all_checks_passed ? 'mint' : 'danger'}>
            {particle.all_checks_passed ? <CircleCheck size={10} /> : <CircleX size={10} />} particles {particle.all_checks_passed ? 'balanced' : 'unbalanced'}
          </Badge>
        </div>
      </PageHeader>

      <MetricGrid cols={4}>
        <Stat label="Source energy" value={kwh(totals.source_j)} unit="kWh" tone="amber" hint="solar + battery discharge" />
        <Stat label="Delivered loads" value={kwh(totals.load_j)} unit="kWh" tone="mint" hint="after distribution" />
        <Stat label="Total losses" value={kwh(totals.loss_j)} unit="kWh" tone="danger" hint="all conversion + storage + curtailed" />
        <Stat label="Net stored change" value={kwh(totals.store_j)} unit="kWh" tone="cyan" hint="battery energy change" />
      </MetricGrid>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title={
            <span className="flex items-center gap-2">
              <BatteryCharging size={14} className="text-amber" /> Energy ledger
            </span>
          }
          subtitle={`Operating window ${fmt(results.meta.duration_s, 0)} s · all values are integrated energy, not averages.`}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-line/70">
                  {['Term', 'Category', 'Energy (J)', 'Energy (kWh)', 'Evidence'].map((h) => (
                    <th key={h} className="px-2 py-2 font-mono text-[9px] uppercase tracking-wider text-muted">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {energy.items.map((item) => (
                  <tr key={item.id} className="border-b border-line/30 last:border-0 hover:bg-white/[0.02]">
                    <td className="px-2 py-2">
                      <p className="text-slate-200">{item.label}</p>
                      <div className="mt-1 h-1 w-40 overflow-hidden rounded bg-white/[0.05]">
                        <div
                          className="h-full rounded"
                          style={{ width: `${Math.max(1, (item.value_j / maxItem) * 100)}%`, backgroundColor: categoryColor(item.category) }}
                        />
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <span
                        className="rounded border px-1.5 py-0.5 font-mono text-[9px]"
                        style={{ borderColor: `${categoryColor(item.category)}44`, color: categoryColor(item.category) }}
                      >
                        {CATEGORY_LABEL[item.category]}
                      </span>
                    </td>
                    <td className="px-2 py-2 font-mono text-slate-300">{fmt(item.value_j, 3)}</td>
                    <td className="px-2 py-2 font-mono text-slate-300">{kwh(item.value_j)}</td>
                    <td className="px-2 py-2">
                      <EvidenceChip label={item.evidence} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">{energy.note}</p>
        </Panel>

        <div className="space-y-4 xl:col-span-4">
          <Panel title="Energy checks" tone={energy.all_checks_passed ? 'mint' : 'danger'}>
            <CheckList checks={energy.checks} />
            <div className="mt-3 space-y-1.5">
              {energy.checks.map((c) => (
                <div key={c.id} className="flex items-center justify-between text-[10px]">
                  <span className="text-muted">{c.label}</span>
                  <span className={cx('font-mono', c.passed ? 'text-mint' : 'text-danger')}>
                    {c.relative_error !== undefined ? sci(c.relative_error, 2) : c.residual_j !== undefined ? `${sci(c.residual_j, 2)} J` : c.passed ? 'ok' : 'fail'}
                  </span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Operational split" subtitle="Intermediate beam energy is excluded to avoid double counting.">
            <div className="space-y-2">
              {(['source', 'load', 'loss', 'store'] as const).map((cat) => {
                const value = operational.filter((i) => i.category === cat).reduce((a, b) => a + b.value_j, 0)
                const denom = totals.source_j + totals.store_j || 1
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-[10px]">
                      <span className="text-muted">{CATEGORY_LABEL[cat]}</span>
                      <span className="font-mono text-slate-300">{kwh(value)} kWh</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                      <div className="h-full rounded" style={{ width: `${Math.min(100, (value / denom) * 100)}%`, backgroundColor: categoryColor(cat) }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>

          <Callout tone="info" title="Reading closure">
            The energy ledger checks electrical bus closure, battery storage, the DLA laser-energy ceiling, and the beam
            energy chain. A green check means residuals are below numerical tolerance; it does not validate the assumed
            efficiencies.
          </Callout>
        </div>

        <Panel
          className="xl:col-span-8"
          title={
            <span className="flex items-center gap-2">
              <Activity size={14} className="text-violet" /> Particle ledger
            </span>
          }
          subtitle={`Integrated over ${fmt(particle.operating_time_s, 0)} s of payload operation. Rates shown per second; counts are totals.`}
        >
          <DataTable
            headers={['Interface', 'Upstream (s⁻¹)', 'Downstream (s⁻¹)', 'Loss (s⁻¹)', 'Efficiency', 'Evidence']}
            rows={particle.steps.map((s) => [
              <div key={s.from}>
                <p className="text-slate-200">
                  {s.from} <span className="text-muted">→</span> {s.to}
                </p>
                {s.note && <p className="mt-0.5 max-w-[320px] text-[9px] leading-snug text-muted/70">{s.note}</p>}
              </div>,
              <span key="u" className="font-mono">{sci(s.upstream_per_s, 2)}</span>,
              <span key="d" className="font-mono">{sci(s.downstream_per_s, 2)}</span>,
              <span key="l" className="font-mono text-danger/80">{sci(s.loss_per_s, 2)}</span>,
              <span key="e" className="font-mono text-cyan">{s.efficiency === null ? 'species change' : pct(s.efficiency, 3)}</span>,
              <EvidenceChip key="ev" label={s.evidence} compact />,
            ])}
            dense
          />
        </Panel>

        <div className="space-y-4 xl:col-span-4">
          <Panel title="Particle checks" tone={particle.all_checks_passed ? 'mint' : 'danger'}>
            <CheckList checks={particle.checks} />
          </Panel>

          <Panel title="Cumulative counts" subtitle="Operating-period totals">
            <div className="space-y-1.5">
              {Object.entries(particle.counts)
                .filter(([key]) => !key.startsWith('trap_'))
                .map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-muted">{key.replaceAll('_', ' ')}</span>
                    <span className="font-mono text-slate-300">{sci(value as number, 2)}</span>
                  </div>
                ))}
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-12" title="Evidence and interpretation" tone="amber">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <Layers size={12} /> What closure proves
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                The integrator did not create or discard energy or particles beyond the explicitly listed terms. It
                proves internal consistency of the reduced-order model.
              </p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted">What it does not prove</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                It does not prove that the assumed efficiencies, cross-sections, lifetimes, or architecture are
                achievable. Those remain E4/E5 and would require experiments and higher-fidelity simulations.
              </p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Fidelity</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <FidelityChip value="Level 2 - reduced-order integral model" />
                <Badge tone="cyan">{energy.checks.length} energy checks</Badge>
                <Badge tone="violet">{particle.checks.length} particle checks</Badge>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
