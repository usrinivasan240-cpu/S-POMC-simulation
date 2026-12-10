import { useState } from 'react'
import { ClipboardCheck, Download, FileJson, FileSpreadsheet, FileText, ShieldAlert } from 'lucide-react'
import { useSim } from '../state/SimulationContext'
import { fetchReport } from '../lib/api'
import { fmt, kwh, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import {
  Accordion,
  AssumptionList,
  Badge,
  Callout,
  DataTable,
  DownloadButton,
  EvidenceChip,
  FidelityChip,
  KeyValue,
  MetricGrid,
  PageHeader,
  Panel,
  Stat,
} from '../components/ui'

function buildCsv(results: ReturnType<typeof useSim>['results']): string {
  if (!results) return ''
  const ts = results.timeseries
  const keys = Object.keys(ts)
  const lines = [keys.join(',')]
  const n = ts.t.length
  for (let i = 0; i < n; i += 1) {
    lines.push(
      keys
        .map((k) => {
          const value = ts[k][i]
          if (typeof value === 'boolean') return value ? '1' : '0'
          if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
          return ''
        })
        .join(','),
    )
  }
  return lines.join('\n')
}

export default function Results() {
  const { results, config } = useSim()
  const [reportBusy, setReportBusy] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)
  if (!results || !config) return null

  const { meta, chain, ledgers, evidence } = results
  const energyOk = ledgers.energy.all_checks_passed
  const particlesOk = ledgers.particle.all_checks_passed

  const downloadReport = async () => {
    setReportBusy(true)
    setReportError(null)
    try {
      const markdown = await fetchReport(config)
      const blob = new Blob([markdown], { type: 'text/markdown' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `spomc-report-${meta.scenario_id}-${meta.simulation_id}.md`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setReportError((err as Error).message)
    } finally {
      setReportBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Analysis / reproducible outputs"
        title="Results & export"
        description="This page is the run manifest: configuration identity, closed ledgers, headline outputs, evidence, assumptions, and downloadable CSV, JSON, and Markdown artifacts. Every export carries the same numbers displayed here."
        evidence={PAGE_EVIDENCE.results}
      >
        <Badge tone={energyOk && particlesOk ? 'mint' : 'danger'}>
          <ClipboardCheck size={11} /> {energyOk && particlesOk ? 'ledgers closed' : 'ledger check failed'}
        </Badge>
        <Badge tone="neutral">{meta.simulation_id}</Badge>
      </PageHeader>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <DownloadButton
          content={buildCsv(results)}
          filename={`spomc-timeseries-${meta.scenario_id}-${meta.simulation_id}.csv`}
          mime="text/csv"
          label="Time series CSV"
        />
        <DownloadButton
          content={JSON.stringify(results, null, 2)}
          filename={`spomc-results-${meta.scenario_id}-${meta.simulation_id}.json`}
          mime="application/json"
          label="Full results JSON"
        />
        <button
          type="button"
          onClick={downloadReport}
          disabled={reportBusy}
          className="inline-flex items-center gap-1.5 rounded border border-cyan/40 bg-cyan/10 px-2.5 py-1.5 text-[11px] text-cyan transition hover:bg-cyan/15 disabled:opacity-50"
        >
          <FileText size={13} /> {reportBusy ? 'Building report…' : 'Markdown report'}
        </button>
        <DownloadButton
          content={JSON.stringify(config, null, 2)}
          filename={`spomc-config-${meta.scenario_id}.json`}
          mime="application/json"
          label="Configuration JSON"
        />
      </div>
      {reportError && (
        <div className="mt-2 rounded border border-danger/40 bg-danger/10 p-2 text-[11px] text-danger">
          Report export failed: {reportError}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-7" title="Run manifest">
          <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            <KeyValue
              rows={[
                { label: 'Simulation ID', value: meta.simulation_id },
                { label: 'Scenario', value: meta.scenario },
                { label: 'Scenario ID', value: meta.scenario_id },
                { label: 'Model revision', value: meta.revision },
                { label: 'Generated (UTC)', value: meta.generated_at.replace('T', ' ').slice(0, 19) },
                { label: 'Compute time', value: `${fmt(meta.compute_time_ms, 1)} ms` },
              ]}
            />
            <KeyValue
              rows={[
                { label: 'Duration', value: `${fmt(meta.duration_s, 0)} s` },
                { label: 'Timestep', value: `${fmt(meta.dt_s, 0)} s` },
                { label: 'Samples', value: fmt(meta.n_samples, 0) },
                { label: 'Orbit period', value: `${fmt(meta.orbit_period_s, 0)} s` },
                { label: 'Payload active', value: pct(meta.payload_active_fraction, 2), hint: `${fmt(meta.payload_operating_time_s, 0)} s` },
                { label: 'Seed', value: config.simulation.seed },
              ]}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="cyan">{meta.classification}</Badge>
            <Badge tone={energyOk ? 'mint' : 'danger'}>energy ledger {energyOk ? 'closed' : 'open'}</Badge>
            <Badge tone={particlesOk ? 'mint' : 'danger'}>particle ledger {particlesOk ? 'closed' : 'open'}</Badge>
          </div>
          {meta.warnings.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {meta.warnings.map((w) => (
                <div key={w} className="flex gap-2 rounded border border-amber/25 bg-amber/[0.05] p-2 text-[10px] leading-relaxed text-amber/90">
                  <ShieldAlert size={13} className="mt-0.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="xl:col-span-5" title="Headline outputs">
          <MetricGrid cols={2}>
            <Stat label="Electrons per bunch" value={sci(chain.electrons_per_bunch, 2)} tone="cyan" />
            <Stat label="Bunch charge" value={fmt(chain.charge_per_bunch_pc, 2)} unit="pC" tone="cyan" />
            <Stat label="Final electron energy" value={fmt(chain.final_electron_energy_mev, 2)} unit="MeV" tone="mint" />
            <Stat label="DLA gain" value={fmt(chain.total_dla_gain_mev, 2)} unit="MeV" tone="mint" />
            <Stat label="Pairs per second" value={sci(chain.pairs_per_s, 2)} unit="s⁻¹" tone="violet" />
            <Stat label="Positrons moderated" value={sci(chain.moderated_per_s, 2)} unit="s⁻¹" tone="violet" />
            <Stat label="Trap equilibrium" value={sci(chain.trap_equilibrium, 2)} tone="amber" />
            <Stat label="Peak stored" value={sci(Math.max(...results.timeseries.trap_population), 2)} tone="amber" />
          </MetricGrid>
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">Generated pairs / electron</span>
              <span className="font-mono text-slate-300">{fmt(chain.pairs_per_electron, 4)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">Photons / electron</span>
              <span className="font-mono text-slate-300">{fmt(chain.photons_per_electron, 3)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">Trap injection / moderated</span>
              <span className="font-mono text-slate-300">{pct(chain.trap_injected_per_s / Math.max(1, chain.moderated_per_s), 1)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">Total source energy</span>
              <span className="font-mono text-slate-300">{kwh(ledgers.energy.totals.source_j)} kWh</span>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Artifact contents">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-cyan">
                <FileSpreadsheet size={12} /> CSV
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                One row per timestep, all {Object.keys(results.timeseries).length} time-series channels, booleans encoded
                as 1/0. Suitable for external plotting.
              </p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-violet">
                <FileJson size={12} /> JSON
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Complete result object: subsystem summaries, spectra, stage history, chain, power, thermal, ledgers,
                evidence, assumptions, and embedded configuration.
              </p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-mint">
                <FileText size={12} /> Markdown
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Human-readable report generated by the backend from the same configuration and run. Includes caveats and
                does not upgrade the evidence level.
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <EvidenceChip label={PAGE_EVIDENCE.results} />
            <FidelityChip value="Level 2 - reduced-order integral model" />
            <Badge tone="neutral">revision {meta.revision}</Badge>
          </div>
        </Panel>

        <Panel className="xl:col-span-6" title="Evidence map">
          <DataTable
            headers={['Subsystem', 'Fidelity', 'Evidence']}
            rows={evidence.subsystems.map((s) => [
              s.name,
              <span key="f">
                <FidelityChip value={`Level ${s.level} - ${s.fidelity}`} />
              </span>,
              <EvidenceChip key="e" label={s.evidence} compact />,
            ])}
            dense
          />
        </Panel>

        <Panel className="xl:col-span-6" title="Key evidence parameters">
          <DataTable
            headers={['Parameter', 'Value', 'Evidence']}
            rows={evidence.parameters.map((p) => [
              <span key="p" className="text-[11px] text-slate-300">{p.parameter}</span>,
              <span key="v" className="font-mono text-[10px] text-slate-400">{p.value}</span>,
              <EvidenceChip key="e" label={p.evidence} compact />,
            ])}
            dense
          />
        </Panel>

        <Panel className="xl:col-span-6" title="Assumptions used by the integrated run">
          <AssumptionList items={Object.values(results.assumptions)} />
        </Panel>

        <Panel className="xl:col-span-6" title="Limitations" tone="amber">
          <ul className="list-disc space-y-1.5 pl-4 text-[11px] leading-relaxed text-muted">
            {evidence.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <div className="mt-3">
            <Callout tone="warn" title="No feasibility claim">
              Results are conditional outputs of a conceptual reduced-order model. Export and citation must preserve the
              evidence labels, assumptions, and limitations.
            </Callout>
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="References">
          <div className="grid gap-2 md:grid-cols-2">
            {evidence.references.map((r) => (
              <div key={r.id} className="rounded border border-line/40 bg-void/20 p-2.5">
                <p className="font-mono text-[9px] uppercase tracking-wider text-cyan/70">{r.id}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-300">{r.citation}</p>
                <p className="mt-0.5 text-[10px] text-muted">Used for: {r.used_for}</p>
              </div>
            ))}
          </div>
          <Accordion title="How to cite this model" defaultOpen>
            <p className="text-[11px] leading-relaxed">
              Identify this as a conceptual research digital twin (revision {meta.revision}), include the simulation ID{' '}
              <span className="font-mono text-cyan">{meta.simulation_id}</span>, state the scenario and configuration, and
              reproduce the evidence labels. Do not present outputs as measured or flight-qualified performance.
            </p>
          </Accordion>
        </Panel>
      </div>
    </>
  )
}
