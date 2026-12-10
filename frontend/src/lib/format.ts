export function fmt(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  const abs = Math.abs(value)
  if (abs === 0) return '0'
  if (abs >= 1e15 || abs < 1e-4) return value.toExponential(digits)
  return value.toLocaleString('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: abs < 10 && abs % 1 !== 0 ? Math.min(2, digits) : 0,
  })
}

export function sci(value: number | null | undefined, digits = 3): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return value.toExponential(digits)
}

export function pct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export function kwh(joules: number): string {
  return fmt(joules / 3.6e6, 3)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function categoryColor(category: string): string {
  switch (category) {
    case 'source':
      return '#45e6ff'
    case 'load':
      return '#ffb648'
    case 'loss':
      return '#ff6b7a'
    case 'store':
      return '#4fe3b0'
    default:
      return '#b68cff'
  }
}

export function evidenceColor(label: string): string {
  if (label.startsWith('E1')) return '#4fe3b0'
  if (label.startsWith('E2')) return '#45e6ff'
  if (label.startsWith('E3')) return '#5b8cff'
  if (label.startsWith('E4')) return '#ffb648'
  return '#ff6b7a'
}
