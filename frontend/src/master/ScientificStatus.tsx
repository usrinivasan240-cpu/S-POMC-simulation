import { useState, type ReactNode } from 'react'
import { Activity, FlaskConical, Gauge, ShieldCheck } from 'lucide-react'
import type { SimResult } from '../types'
import { useSim } from '../state/SimulationContext'
import { fetchValidation, runSensitivity } from '../lib/api'
import { Badge, Callout, KeyValue, Panel, cx } from '../components/ui'
import { fmt, pct, sci } from '../lib/format'

const SENSITIVITY_PARAMETERS = [
  'solar.area_m2',
  'dla.sync_error_deg',
  'target.thickness_mm',
  'positron.collection.efficiency',
  'positron.trap.lifetime_s',
]

function StatusRow({ label, value, tone = 'default' }: { label: string; value: ReactNode; tone?: 'default' | 'mint' | 'amber' | 'danger' }) {
  const toneClass = tone === 'mint' ? 'text-mint' : tone === 'amber' ? 'text-amber' : tone === 'danger' ? 'text-danger' : 'text-slate-200'
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-line/30 py-1 last:border-0">
      <span className="text-[10px] text-muted">{label}</span>
      <span className={cx('font-mono text-[10px] tabular-nums', toneClass)}>{value}</span>
    </div>
  )
}

export function ScientificStatus({ results }: { results: SimResult }) {
  const { config } = useSim()
  const [validation, setValidation] = useState<any>(null)
  const [sensitivity, setSensitivity] = useState<any>(null)
  const [busy, setBusy] = useState<'validation' | 'sensitivity' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const network = results.thermal_network
  const energyChecks = results.ledgers.energy.checks
  const maxEnergyError = Math.max(0, ...energyChecks.map((c) => c.relative_error ?? 0))
  const worstThermal = network
    ? Object.entries(network.nodes as Record<string, any>).filter(([, node]) => node.status !== 'nominal')
    : []

  const handleValidation = async () => {
    setBusy('validation')
    setError(null)
    try {
      setValidation(await fetchValidation(false))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const handleSensitivity = async () => {
    if (!config) return
    setBusy('sensitivity')
    setError(null)
    try {
      setSensitivity(await runSensitivity(config, SENSITIVITY_PARAMETERS, 0.1))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Panel
      title="Scientific status"
      subtitle="Fidelity, conservation residuals, model uncertainty, thermal-network warnings and on-demand validation/sensitivity."
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleValidation()}
            disabled={busy !== null}
            className="flex items-center gap-1 rounded border border-cyan/40 bg-cyan/10 px-2 py-0.5 font-mono text-[9px] text-cyan hover:bg-cyan/20 disabled:opacity-40"
          >
            <ShieldCheck size={10} /> {busy === 'validation' ? 'VALIDATING…' : 'RUN VALIDATION'}
          </button>
          <button
            type="button"
            onClick={() => void handleSensitivity()}
            disabled={busy !== null}
            className="flex items-center gap-1 rounded border border-violet/40 bg-violet/10 px-2 py-0.5 font-mono text-[9px] text-violet hover:bg-violet/20 disabled:opacity-40"
          >
            <Activity size={10} /> {busy === 'sensitivity' ? 'SAMPLING…' : 'RUN SENSITIVITY'}
          </button>
        </div>
      }
    >
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-line/50 bg-void/30 p-2.5">
          <p className="mb-1 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
            <Gauge size={11} className="text-cyan" /> Conservation
          </p>
          <StatusRow label="Energy ledger" value={results.ledgers.energy.all_checks_passed ? 'PASS' : 'FAIL'} tone={results.ledgers.energy.all_checks_passed ? 'mint' : 'danger'} />
          <StatusRow label="Particle ledger" value={results.ledgers.particle.all_checks_passed ? 'PASS' : 'FAIL'} tone={results.ledgers.particle.all_checks_passed ? 'mint' : 'danger'} />
          <StatusRow label="Max energy residual" value={maxEnergyError.toExponential(2)} tone={maxEnergyError < 1e-6 ? 'mint' : 'amber'} />
          <StatusRow label="Trap balance residual" value={sci(results.trap.balance_residual ?? 0, 2)} />
        </div>

        <div className="rounded-lg border border-line/50 bg-void/30 p-2.5">
          <p className="mb-1 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
            <FlaskConical size={11} className="text-amber" /> Model uncertainty
          </p>
          <StatusRow label="DLA phase σ(K)" value={`${fmt(results.dla.energy_gain_phase_uncertainty_mev ?? 0, 4)} MeV`} />
          <StatusRow label="DLA divergence" value={`${fmt(results.dla.transverse_divergence_mrad ?? 0, 3)} mrad`} />
          <StatusRow label="DLA efficiency" value={pct(results.dla.accelerator_efficiency ?? 0, 2)} />
          <StatusRow label="Pair sharing" value="screened asym." />
          <StatusRow label="Median e⁺ K" value={`${fmt(results.pair_production.median_positron_kinetic_mev ?? 0, 3)} MeV`} />
          <StatusRow label="Nuclear recoil residual" value={(results.pair_production.energy_conservation_relative_residual ?? 0).toExponential(2)} />
        </div>

        <div className="rounded-lg border border-line/50 bg-void/30 p-2.5">
          <p className="mb-1 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
            <Activity size={11} className="text-mint" /> Thermal network
          </p>
          {network ? (
            <>
              <StatusRow label="Nodes" value={Object.keys(network.nodes).length} />
              <StatusRow label="Radiator" value={`${fmt(network.nodes.radiator?.final_c ?? 0, 1)} °C`} />
              <StatusRow label="Target" value={`${fmt(network.nodes.target?.final_c ?? 0, 1)} °C`} tone="amber" />
              <StatusRow label="Battery" value={`${fmt(network.nodes.battery?.final_c ?? 0, 1)} °C`} />
              <StatusRow label="Warnings" value={worstThermal.length} tone={worstThermal.length ? 'danger' : 'mint'} />
              <StatusRow label="Max substeps" value={network.max_substeps} />
            </>
          ) : (
            <p className="text-[10px] text-muted">Thermal network output not present in this result.</p>
          )}
        </div>

        <div className="rounded-lg border border-line/50 bg-void/30 p-2.5">
          <p className="mb-1 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
            <ShieldCheck size={11} className="text-violet" /> Evidence &amp; fidelity
          </p>
          {results.evidence.subsystems.slice(0, 5).map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 border-b border-line/30 py-1 last:border-0">
              <span className="truncate text-[10px] text-muted">{s.name}</span>
              <Badge tone="neutral">{s.fidelity.split(' ')[0]} L{s.level}</Badge>
            </div>
          ))}
          <p className="mt-1 font-mono text-[9px] text-muted/70">E1–E5 labels: {results.evidence.classification}</p>
        </div>
      </div>

      {worstThermal.length > 0 && (
        <Callout tone="warn" title="Thermal-network warnings">
          <ul className="mt-1 space-y-0.5">
            {worstThermal.slice(0, 4).map(([id, node]) => (
              <li key={id}>
                {id}: {node.status} (min {fmt(node.min_c, 1)} °C, max {fmt(node.max_c, 1)} °C)
              </li>
            ))}
          </ul>
        </Callout>
      )}

      {error && <p className="mt-2 font-mono text-[9px] text-danger">Request failed: {error}</p>}

      {validation && (
        <div className="mt-3 rounded-lg border border-line/50 bg-void/25 p-2.5">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[9px] uppercase tracking-wider text-muted">Validation center</span>
            <Badge tone={validation.summary.all_available_passed ? 'mint' : 'danger'}>
              {validation.summary.passed} passed · {validation.summary.failed} failed · {validation.summary.not_available} n/a
            </Badge>
          </div>
          <div className="grid gap-1 md:grid-cols-2">
            {validation.checks.map((check: any) => (
              <div key={check.id} className="flex items-start gap-1.5 text-[9px]">
                <span
                  className={cx(
                    'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                    check.status === 'pass' ? 'bg-mint' : check.status === 'fail' ? 'bg-danger' : 'bg-muted',
                  )}
                />
                <span className="text-muted">
                  <span className="font-mono text-slate-300">{check.id}</span> {check.name}
                  <span className="ml-1 text-muted/60">{check.detail}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sensitivity && (
        <div className="mt-3 rounded-lg border border-line/50 bg-void/25 p-2.5">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[9px] uppercase tracking-wider text-muted">Local sensitivity · pairs/s ranking</span>
            <Badge tone="neutral">central difference ±{(sensitivity.relative_step * 100).toFixed(0)}%</Badge>
          </div>
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-5">
            {(sensitivity.ranking?.pairs_per_s ?? []).map((row: any) => (
              <div key={row.parameter} className="rounded border border-line/40 bg-void/40 p-1.5">
                <p className="truncate font-mono text-[8px] text-muted">{row.parameter}</p>
                <p className={cx('font-mono text-[11px]', row.elasticity >= 0 ? 'text-mint' : 'text-danger')}>
                  {row.elasticity.toFixed(4)}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-1 text-[8px] leading-relaxed text-muted/60">{sensitivity.limitations?.[0]}</p>
        </div>
      )}

      <div className="mt-3">
        <KeyValue
          rows={[
            { label: 'Pair energy-sharing model', value: results.pair_production.energy_sharing_model ?? 'n/a' },
            { label: 'Positron spectrum bins', value: results.pair_production.positron_spectrum?.length ?? 0 },
            { label: 'Moderated spectrum mean', value: `${fmt(results.moderation.spectrum_mean_energy_ev ?? 0, 3)} eV` },
            { label: 'Trap equilibrium uncertainty', value: `±${sci(results.trap.statistical_uncertainty ?? 0, 2)} e⁺` },
          ]}
        />
      </div>
    </Panel>
  )
}
