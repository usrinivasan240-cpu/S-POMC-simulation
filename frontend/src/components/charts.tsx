import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { TimeSeries } from '../types'
import { fmt } from '../lib/format'

export const AXIS_STYLE = { fontSize: 10, fontFamily: 'Cascadia Code, Consolas, monospace' }
export const AXIS_COLOR = '#7b91ab'
export const GRID_COLOR = 'rgba(22,40,63,0.65)'

export interface SeriesDef {
  key: string
  name: string
  color: string
  unit?: string
  axis?: 'left' | 'right'
  area?: boolean
  dashed?: boolean
  width?: number
}

function tick(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1e9) return `${(value / 1e9).toFixed(1)}G`
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`
  if (abs >= 1e3) return `${(value / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}k`
  if (abs === 0) return '0'
  if (abs < 0.01) return value.toExponential(1)
  return `${Number(value.toFixed(2))}`
}

function timeTick(value: number): string {
  if (value >= 3600) return `${(value / 3600).toFixed(1)}h`
  if (value >= 60) return `${Math.round(value / 60)}m`
  return `${Math.round(value)}s`
}

function eclipseBands(ts: TimeSeries): { start: number; end: number }[] {
  const bands: { start: number; end: number }[] = []
  const sun = ts.sunlit
  const t = ts.t
  let start: number | null = null
  for (let i = 0; i < sun.length; i += 1) {
    if (!sun[i] && start === null) start = t[i]
    if ((sun[i] || i === sun.length - 1) && start !== null) {
      bands.push({ start, end: t[i] })
      start = null
    }
  }
  return bands
}

interface TooltipEntry {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string
}

function ChartTooltip({
  active,
  payload,
  label,
  units,
  labelFormatter,
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: number
  units?: Record<string, string>
  labelFormatter?: (v: number) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-[#050c17]/95 px-3 py-2 shadow-xl backdrop-blur">
      <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted">
        {labelFormatter && typeof label === 'number' ? labelFormatter(label) : label}
      </p>
      <div className="space-y-0.5">
        {payload.map((entry) => (
          <div key={`${entry.dataKey}`} className="flex items-center justify-between gap-4 text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: entry.color }} />
              {entry.name}
            </span>
            <span className="font-mono text-slate-100">
              {typeof entry.value === 'number' ? fmt(entry.value, 3) : entry.value}
              <span className="ml-1 text-[10px] text-muted">{units?.[entry.dataKey ?? ''] ?? ''}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function TimeSeriesChart({
  ts,
  series,
  height = 260,
  syncId,
  yLabel,
  y2Label,
  showEclipse = true,
  yDomain,
}: {
  ts: TimeSeries
  series: SeriesDef[]
  height?: number
  syncId?: string
  yLabel?: string
  y2Label?: string
  showEclipse?: boolean
  yDomain?: [number | 'auto', number | 'auto']
}) {
  const hasRight = series.some((s) => s.axis === 'right')
  const data = ts.t.map((t, i) => {
    const row: Record<string, number> = { t }
    for (const s of series) row[s.key] = ts[s.key]?.[i] ?? 0
    return row
  })
  const units = Object.fromEntries(series.map((s) => [s.key, s.unit ?? '']))
  const bands = showEclipse ? eclipseBands(ts) : []

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} syncId={syncId} margin={{ top: 8, right: hasRight ? 12 : 18, bottom: 4, left: 0 }}>
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="t"
            tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
            stroke={GRID_COLOR}
            tickFormatter={timeTick}
            minTickGap={36}
          />
          <YAxis
            tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
            stroke={GRID_COLOR}
            tickFormatter={tick}
            width={48}
            domain={yDomain}
            label={yLabel ? { value: yLabel, angle: -90, position: 'insideLeft', fill: AXIS_COLOR, fontSize: 9 } : undefined}
          />
          {hasRight && (
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
              stroke={GRID_COLOR}
              tickFormatter={tick}
              width={48}
              label={
                y2Label ? { value: y2Label, angle: 90, position: 'insideRight', fill: AXIS_COLOR, fontSize: 9 } : undefined
              }
            />
          )}
          <Tooltip content={<ChartTooltip units={units} labelFormatter={(v) => `T+ ${fmt(v, 1)} s`} />} />
          <Legend
            wrapperStyle={{ fontSize: 10, fontFamily: 'Cascadia Code, monospace', color: AXIS_COLOR }}
            iconType="plainline"
            iconSize={12}
          />
          {bands.map((b, i) => (
            <ReferenceArea key={i} x1={b.start} x2={b.end} fill="#000000" fillOpacity={0.28} strokeOpacity={0} />
          ))}
          {series.map((s) =>
            s.area ? (
              <Area
                key={s.key}
                yAxisId={s.axis === 'right' ? 'right' : undefined}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                fill={s.color}
                fillOpacity={0.12}
                strokeWidth={s.width ?? 1.8}
                isAnimationActive={false}
              />
            ) : (
              <Line
                key={s.key}
                yAxisId={s.axis === 'right' ? 'right' : undefined}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                strokeDasharray={s.dashed ? '4 3' : undefined}
                strokeWidth={s.width ?? 1.8}
                dot={false}
                isAnimationActive={false}
              />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function Sparkline({
  values,
  color = '#45e6ff',
  height = 42,
}: {
  values: number[]
  color?: string
  height?: number
}) {
  if (!values.length) return <div style={{ height }} />
  const step = Math.max(1, Math.floor(values.length / 80))
  const data = values.filter((_, i) => i % step === 0).map((v, i) => ({ i, v }))
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <YAxis hide domain={['auto', 'auto']} />
          <Area type="monotone" dataKey="v" stroke={color} fill={color} fillOpacity={0.14} strokeWidth={1.5} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ThresholdSpectrum({
  spectrum,
  threshold,
  color = '#ffb648',
  height = 280,
}: {
  spectrum: { energy_mev: number; dn_de: number }[]
  threshold: number
  color?: string
  height?: number
}) {
  const data = spectrum.map((b) => ({
    energy: b.energy_mev,
    all: b.dn_de,
    above: b.energy_mev >= threshold ? b.dn_de : 0,
  }))
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="energy"
            tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
            stroke={GRID_COLOR}
            tickFormatter={(v) => `${fmt(v, 1)}`}
            minTickGap={30}
            label={{ value: 'Photon energy (MeV)', position: 'insideBottom', offset: -2, fill: AXIS_COLOR, fontSize: 10 }}
          />
          <YAxis
            tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
            stroke={GRID_COLOR}
            tickFormatter={tick}
            width={48}
            label={{ value: 'dN/dE (1/MeV/e⁻)', angle: -90, position: 'insideLeft', fill: AXIS_COLOR, fontSize: 9 }}
          />
          <Tooltip
            content={
              <ChartTooltip
                units={{ all: '1/MeV/e⁻', above: '1/MeV/e⁻' }}
                labelFormatter={(v) => `${fmt(v, 2)} MeV`}
              />
            }
          />
          <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'Cascadia Code, monospace' }} iconType="plainline" iconSize={12} />
          <ReferenceLine
            x={threshold}
            stroke="#ff6b7a"
            strokeDasharray="5 4"
            label={{ value: '2mₑc² threshold', fill: '#ff6b7a', fontSize: 9, position: 'insideTopRight' }}
          />
          <Area
            type="monotone"
            dataKey="all"
            name="Full spectrum"
            stroke={color}
            fill={color}
            fillOpacity={0.12}
            strokeWidth={1.6}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="above"
            name="Above pair threshold"
            stroke="#4fe3b0"
            fill="#4fe3b0"
            fillOpacity={0.2}
            strokeWidth={1.6}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
