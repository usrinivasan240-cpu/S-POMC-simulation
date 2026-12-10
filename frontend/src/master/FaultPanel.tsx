import { useState } from 'react'
import { AlertTriangle, ChevronDown, ChevronRight, OctagonAlert, ShieldCheck } from 'lucide-react'
import type { FaultBundle, FaultSeverity } from '../types'
import { Badge, Panel, cx } from '../components/ui'
import { fmt } from '../lib/format'

const SEVERITY_STYLE: Record<FaultSeverity, { badge: 'neutral' | 'mint' | 'amber' | 'danger'; text: string; dot: string }> = {
  INFO: { badge: 'neutral', text: 'text-slate-400', dot: 'bg-slate-500' },
  WARNING: { badge: 'amber', text: 'text-amber', dot: 'bg-amber' },
  HIGH: { badge: 'danger', text: 'text-danger', dot: 'bg-danger' },
  CRITICAL: { badge: 'danger', text: 'text-danger', dot: 'bg-danger' },
}

const SEVERITIES: FaultSeverity[] = ['CRITICAL', 'HIGH', 'WARNING', 'INFO']

export function FaultPanel({ faults }: { faults: FaultBundle }) {
  const [expanded, setExpanded] = useState<string | null>(faults.items[0]?.id ?? null)
  const actionable = faults.items.filter((f) => f.severity !== 'INFO')

  return (
    <Panel
      title="Engineering diagnostics"
      subtitle="Rule-based fault prediction with explicit trigger, threshold, downstream effect, mitigation and advisory response."
      actions={
        <div className="flex items-center gap-1.5">
          {SEVERITIES.map((severity) => (
            <span
              key={severity}
              className={cx(
                'rounded border px-1.5 py-0.5 font-mono text-[9px]',
                faults.counts[severity] > 0
                  ? severity === 'CRITICAL' || severity === 'HIGH'
                    ? 'border-danger/40 bg-danger/10 text-danger'
                    : severity === 'WARNING'
                      ? 'border-amber/40 bg-amber/10 text-amber'
                      : 'border-line text-muted'
                  : 'border-line/50 text-muted/40',
              )}
            >
              {severity} {faults.counts[severity]}
            </span>
          ))}
        </div>
      }
    >
      {actionable.length === 0 ? (
        <div className="flex items-center gap-2 rounded border border-mint/30 bg-mint/[0.05] px-3 py-2 text-[11px] text-mint">
          <ShieldCheck size={14} /> No actionable faults in this run.
        </div>
      ) : (
        <div className="space-y-1.5">
          {actionable.map((fault) => {
            const style = SEVERITY_STYLE[fault.severity]
            const open = expanded === fault.id
            return (
              <div key={`${fault.id}-${fault.variable}`} className="rounded-lg border border-line/60 bg-void/30">
                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : fault.id)}
                  className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
                >
                  {open ? <ChevronDown size={12} className="text-muted" /> : <ChevronRight size={12} className="text-muted" />}
                  <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', style.dot)} />
                  <span className="font-mono text-[9px] text-muted">{fault.id}</span>
                  <span className="text-[11px] font-medium text-slate-200">{fault.name}</span>
                  <span className={cx('ml-auto font-mono text-[9px]', style.text)}>{fault.severity}</span>
                  <Badge tone={style.badge === 'mint' ? 'mint' : style.badge}>{fault.response}</Badge>
                </button>
                {open && (
                  <div className="grid gap-2 border-t border-line/50 px-3 py-2 text-[10px] md:grid-cols-2">
                    <div className="space-y-1">
                      <p className="text-muted">
                        trigger <span className="font-mono text-slate-300">{fault.variable}</span>
                      </p>
                      <p className="text-muted">
                        actual <span className="font-mono text-amber">{fmt(fault.actual, 4)} {fault.unit}</span>
                      </p>
                      <p className="text-muted">
                        threshold <span className="font-mono text-slate-300">{fmt(fault.threshold, 4)} {fault.unit}</span>
                      </p>
                      <p className="text-muted">
                        subsystem <span className="font-mono text-cyan">{fault.subsystem}</span>
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="flex gap-1 text-muted">
                        <AlertTriangle size={11} className="mt-0.5 shrink-0 text-amber" />
                        <span>{fault.downstream}</span>
                      </p>
                      <p className="flex gap-1 text-muted">
                        <OctagonAlert size={11} className="mt-0.5 shrink-0 text-cyan" />
                        <span>{fault.mitigation}</span>
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      <p className="mt-2 text-[9px] leading-relaxed text-muted/70">{faults.note}</p>
    </Panel>
  )
}
