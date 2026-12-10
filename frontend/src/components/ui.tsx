import { useState, type ReactNode } from 'react'
import { ChevronDown, Info, TriangleAlert, CircleCheck, CircleX, Download, Copy } from 'lucide-react'
import { clamp, evidenceColor, fmt } from '../lib/format'
import { useSim } from '../state/SimulationContext'

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
  tone,
  id,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  tone?: 'cyan' | 'amber' | 'violet' | 'mint' | 'danger'
  id?: string
}) {
  const accent =
    tone === 'amber'
      ? 'before:bg-amber/60'
      : tone === 'violet'
        ? 'before:bg-violet/60'
        : tone === 'mint'
          ? 'before:bg-mint/60'
          : tone === 'danger'
            ? 'before:bg-danger/60'
            : 'before:bg-cyan/60'
  return (
    <section
      id={id}
      className={cx(
        'relative overflow-hidden rounded-xl border border-line/80 bg-panel/70 shadow-panel backdrop-blur',
        'before:absolute before:inset-x-0 before:top-0 before:h-px before:content-[""]',
        accent,
        className,
      )}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line/60 px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold tracking-wide text-slate-100">{title}</h2>}
            {subtitle && <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
  evidence,
  fidelity,
}: {
  eyebrow: string
  title: string
  description: ReactNode
  children?: ReactNode
  evidence?: string
  fidelity?: string
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-4xl">
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-cyan/80">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
        {(evidence || fidelity) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {fidelity && <FidelityChip value={fidelity} />}
            {evidence && <EvidenceChip label={evidence} />}
          </div>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function EvidenceChip({ label, compact = false }: { label: string; compact?: boolean }) {
  const code = label.trim().slice(0, 2).toUpperCase()
  const color = evidenceColor(code)
  return (
    <span
      title={label}
      className={cx(
        'inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] tracking-wide',
        compact && 'px-1.5',
      )}
      style={{ borderColor: `${color}55`, backgroundColor: `${color}12`, color }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      {compact ? code : label.length > 52 ? `${label.slice(0, 52)}…` : label}
    </span>
  )
}

export function FidelityChip({ value }: { value: string }) {
  const level = /Level\s*([123])/i.exec(value)?.[1] ?? '?'
  const color = level === '1' ? '#4fe3b0' : level === '2' ? '#45e6ff' : '#ffb648'
  const label = value.replace(/^Level\s*[123]\s*[-–:]?\s*/i, '')
  return (
    <span
      title={value}
      className="inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] tracking-wide"
      style={{ borderColor: `${color}55`, backgroundColor: `${color}12`, color }}
    >
      <span className="font-semibold">L{level}</span>
      <span className="opacity-80">{label.length > 48 ? `${label.slice(0, 48)}…` : label}</span>
    </span>
  )
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: 'neutral' | 'cyan' | 'mint' | 'amber' | 'danger' | 'violet'
  className?: string
}) {
  const tones: Record<string, string> = {
    neutral: 'border-line text-muted bg-white/[0.02]',
    cyan: 'border-cyan/40 text-cyan bg-cyan/10',
    mint: 'border-mint/40 text-mint bg-mint/10',
    amber: 'border-amber/40 text-amber bg-amber/10',
    danger: 'border-danger/40 text-danger bg-danger/10',
    violet: 'border-violet/40 text-violet bg-violet/10',
  }
  return (
    <span className={cx('inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px]', tones[tone], className)}>
      {children}
    </span>
  )
}

export function Stat({
  label,
  value,
  unit,
  hint,
  tone,
  className,
}: {
  label: string
  value: ReactNode
  unit?: string
  hint?: ReactNode
  tone?: 'cyan' | 'mint' | 'amber' | 'violet' | 'danger'
  className?: string
}) {
  const tones: Record<string, string> = {
    cyan: 'text-cyan',
    mint: 'text-mint',
    amber: 'text-amber',
    violet: 'text-violet',
    danger: 'text-danger',
  }
  return (
    <div className={cx('rounded-lg border border-line/60 bg-navy/50 p-3', className)}>
      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">{label}</p>
      <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
        <span className={cx('text-xl font-semibold tabular-nums tracking-tight', tone ? tones[tone] : 'text-slate-100')}>
          {value}
        </span>
        {unit && <span className="text-[11px] text-muted">{unit}</span>}
      </div>
      {hint && <p className="mt-1 text-[11px] leading-snug text-muted/80">{hint}</p>}
    </div>
  )
}

export function MetricGrid({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 3 | 4 | 5 | 6 }) {
  const map = {
    2: 'sm:grid-cols-2',
    3: 'sm:grid-cols-2 lg:grid-cols-3',
    4: 'sm:grid-cols-2 lg:grid-cols-4',
    5: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
    6: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6',
  }
  return <div className={cx('grid grid-cols-1 gap-3', map[cols])}>{children}</div>
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted">{children}</h3>
      {right}
    </div>
  )
}

export function Callout({
  children,
  tone = 'info',
  title,
}: {
  children: ReactNode
  tone?: 'info' | 'warn' | 'success' | 'danger'
  title?: string
}) {
  const map = {
    info: { icon: Info, cls: 'border-cyan/30 bg-cyan/[0.06] text-cyan', body: 'text-slate-300' },
    warn: { icon: TriangleAlert, cls: 'border-amber/30 bg-amber/[0.06] text-amber', body: 'text-slate-300' },
    success: { icon: CircleCheck, cls: 'border-mint/30 bg-mint/[0.06] text-mint', body: 'text-slate-300' },
    danger: { icon: CircleX, cls: 'border-danger/30 bg-danger/[0.06] text-danger', body: 'text-slate-300' },
  }[tone]
  const Icon = map.icon
  return (
    <div className={cx('flex gap-2.5 rounded-lg border p-3', map.cls)}>
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        {title && <p className="text-xs font-semibold text-slate-100">{title}</p>}
        <div className={cx('text-xs leading-relaxed', map.body)}>{children}</div>
      </div>
    </div>
  )
}

export function ProgressBar({
  value,
  label,
  right,
  tone = 'cyan',
  height = 6,
}: {
  value: number
  label?: string
  right?: ReactNode
  tone?: 'cyan' | 'mint' | 'amber' | 'danger' | 'violet'
  height?: number
}) {
  const colors: Record<string, string> = {
    cyan: 'bg-cyan',
    mint: 'bg-mint',
    amber: 'bg-amber',
    danger: 'bg-danger',
    violet: 'bg-violet',
  }
  return (
    <div>
      {(label || right) && (
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="text-muted">{label}</span>
          <span className="font-mono text-slate-300">{right}</span>
        </div>
      )}
      <div className="overflow-hidden rounded-full bg-white/[0.06]" style={{ height }}>
        <div
          className={cx('h-full rounded-full transition-all duration-500', colors[tone])}
          style={{ width: `${clamp(value, 0, 1) * 100}%` }}
        />
      </div>
    </div>
  )
}

export function LiveDot({ active, label }: { active: boolean; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
      <span className={cx('relative flex h-2 w-2', active ? 'text-mint' : 'text-muted')}>
        {active && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-50" />}
        <span className={cx('relative inline-flex h-2 w-2 rounded-full', active ? 'bg-mint' : 'bg-slate-600')} />
      </span>
      {label ?? (active ? 'Active' : 'Idle')}
    </span>
  )
}

function getPath(obj: any, path: string): any {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj)
}

export function ParamSlider({
  path,
  label,
  min,
  max,
  step = 1,
  unit,
  hint,
  digits,
}: {
  path: string
  label: string
  min: number
  max: number
  step?: number
  unit?: string
  hint?: string
  digits?: number
}) {
  const { config, setParam } = useSim()
  const value = Number(getPath(config, path) ?? 0)
  const shown = digits !== undefined ? value.toFixed(digits) : fmt(value)
  return (
    <label className="block rounded-lg border border-line/60 bg-navy/40 p-3">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-slate-200">{label}</span>
        <span className="font-mono text-xs text-cyan">
          {shown}
          {unit ? <span className="ml-1 text-[10px] text-muted">{unit}</span> : null}
        </span>
      </span>
      <input
        className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-cyan [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => setParam(path, Number(e.target.value))}
      />
      <span className="mt-1 flex justify-between gap-3 text-[10px] text-muted/80">
        <span>{hint ?? `${fmt(min)} – ${fmt(max)}`}</span>
      </span>
    </label>
  )
}

export function ParamSelect({
  path,
  label,
  options,
  hint,
}: {
  path: string
  label: string
  options: { value: string; label: string }[]
  hint?: string
}) {
  const { config, setParam } = useSim()
  const value = String(getPath(config, path) ?? '')
  return (
    <label className="block rounded-lg border border-line/60 bg-navy/40 p-3">
      <span className="text-xs font-medium text-slate-200">{label}</span>
      <select
        className="mt-2 w-full rounded border border-line bg-panel2 px-2 py-1.5 font-mono text-xs text-cyan outline-none focus:border-cyan/60"
        value={value}
        onChange={(e) => setParam(path, e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <span className="mt-1 block text-[10px] text-muted/80">{hint}</span>}
    </label>
  )
}

export function ParamToggle({ path, label, hint }: { path: string; label: string; hint?: string }) {
  const { config, setParam } = useSim()
  const value = Boolean(getPath(config, path))
  return (
    <button
      type="button"
      onClick={() => setParam(path, !value)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-line/60 bg-navy/40 p-3 text-left"
    >
      <span>
        <span className="block text-xs font-medium text-slate-200">{label}</span>
        {hint && <span className="mt-0.5 block text-[10px] text-muted/80">{hint}</span>}
      </span>
      <span
        className={cx(
          'relative h-5 w-9 shrink-0 rounded-full border transition-colors',
          value ? 'border-mint/50 bg-mint/25' : 'border-line bg-white/5',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all',
            value ? 'left-[18px] bg-mint' : 'left-0.5 bg-slate-500',
          )}
        />
      </span>
    </button>
  )
}

export function KeyValue({ rows }: { rows: { label: string; value: ReactNode; hint?: string }[] }) {
  return (
    <dl className="divide-y divide-line/50">
      {rows.map((row) => (
        <div key={row.label} className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="text-xs text-muted">{row.label}</dt>
          <dd className="text-right font-mono text-xs text-slate-200">
            {row.value}
            {row.hint && <span className="block font-sans text-[10px] text-muted/70">{row.hint}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function DataTable({
  headers,
  rows,
  dense = false,
}: {
  headers: string[]
  rows: ReactNode[][]
  dense?: boolean
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead>
          <tr className="border-b border-line/70">
            {headers.map((h) => (
              <th key={h} className="whitespace-nowrap px-2 py-2 font-mono text-[10px] font-medium uppercase tracking-wider text-muted">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line/30 last:border-0 hover:bg-white/[0.02]">
              {row.map((cell, j) => (
                <td key={j} className={cx('px-2 text-slate-300', dense ? 'py-1.5' : 'py-2')}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CheckList({ checks }: { checks: { id: string; label: string; passed: boolean; detail?: string }[] }) {
  return (
    <ul className="space-y-1.5">
      {checks.map((c) => (
        <li key={c.id} className="flex items-start gap-2 text-xs">
          {c.passed ? (
            <CircleCheck size={14} className="mt-0.5 shrink-0 text-mint" />
          ) : (
            <CircleX size={14} className="mt-0.5 shrink-0 text-danger" />
          )}
          <span className={c.passed ? 'text-slate-300' : 'text-danger'}>
            {c.label}
            {c.detail && <span className="ml-1 font-mono text-[10px] text-muted">({c.detail})</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function AssumptionList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

export function Accordion({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-lg border border-line/60 bg-navy/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-medium text-slate-200"
      >
        {title}
        <ChevronDown size={14} className={cx('transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="border-t border-line/60 p-3 text-xs text-muted">{children}</div>}
    </div>
  )
}

export function DownloadButton({
  content,
  filename,
  mime,
  label,
  onClick,
}: {
  content?: string
  filename: string
  mime: string
  label: string
  onClick?: () => void | Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const handle = async () => {
    if (onClick) {
      setBusy(true)
      try {
        await onClick()
      } finally {
        setBusy(false)
      }
      return
    }
    if (content === undefined) return
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <button
      type="button"
      onClick={handle}
      disabled={busy}
      className="inline-flex items-center gap-1.5 rounded border border-line bg-panel2 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-cyan/50 hover:text-cyan disabled:opacity-50"
    >
      <Download size={13} />
      {busy ? 'Preparing…' : label}
    </button>
  )
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      }}
      className="inline-flex items-center gap-1.5 rounded border border-line bg-panel2 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-cyan/50 hover:text-cyan"
    >
      <Copy size={13} />
      {copied ? 'Copied' : label}
    </button>
  )
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-[180px] flex-col items-center justify-center rounded-lg border border-dashed border-line/80 p-6 text-center">
      <p className="text-sm font-medium text-slate-300">{title}</p>
      <p className="mt-1 max-w-md text-xs text-muted">{body}</p>
    </div>
  )
}
