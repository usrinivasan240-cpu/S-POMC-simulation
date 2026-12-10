import { useEffect, useMemo, useState } from 'react'
import { Globe2, Microscope, Mountain, Orbit } from 'lucide-react'
import { fetchEnvironments } from '../lib/api'
import type { EnvironmentCatalogue, EnvironmentField, SimConfig } from '../types'
import { useSim } from '../state/SimulationContext'
import { Badge, Callout, Panel, cx } from '../components/ui'

function getPath(root: any, path: string): any {
  return path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), root)
}

const MODE_ICON: Record<string, typeof Orbit> = {
  ground: Microscope,
  orbital: Orbit,
  custom: Globe2,
}

function FieldInput({
  field,
  config,
  onChange,
}: {
  field: EnvironmentField
  config: SimConfig
  onChange: (field: EnvironmentField, value: any) => void
}) {
  const value = getPath(config, field.paths[0])
  if (field.kind === 'select') {
    return (
      <select
        value={String(value ?? '')}
        onChange={(e) => onChange(field, e.target.value)}
        className="w-full rounded border border-line bg-void/60 px-2 py-1 font-mono text-[10px] text-slate-200 outline-none focus:border-cyan/50"
      >
        {(field.options ?? []).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    )
  }
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        value={typeof value === 'number' ? value : ''}
        min={field.min}
        max={field.max}
        step={field.step}
        onChange={(e) => {
          const next = Number(e.target.value)
          if (Number.isFinite(next)) onChange(field, next)
        }}
        className="w-full rounded border border-line bg-void/60 px-2 py-1 font-mono text-[10px] text-slate-200 outline-none focus:border-cyan/50"
      />
      <span className="w-10 shrink-0 font-mono text-[9px] text-muted">{field.unit}</span>
    </div>
  )
}

export function EnvironmentPanel() {
  const { config, applyPatch, setParam } = useSim()
  const [catalogue, setCatalogue] = useState<EnvironmentCatalogue | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchEnvironments()
      .then((data) => {
        if (!cancelled) setCatalogue(data)
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const mode = config?.environment?.mode ?? 'orbital'
  const preset = useMemo(() => catalogue?.modes.find((m) => m.id === mode), [catalogue, mode])

  if (!config) return null

  const setField = (field: EnvironmentField, value: any) => {
    for (const path of field.paths) setParam(path, value)
  }

  return (
    <Panel
      title="Environment configuration"
      subtitle="Ground-test, orbital or fully custom boundary conditions. Presets only remap existing configuration fields."
      actions={<Badge tone="cyan">{mode}</Badge>}
    >
      <div className="flex flex-wrap gap-1.5">
        {(catalogue?.modes ?? []).map((m) => {
          const Icon = MODE_ICON[m.id] ?? Mountain
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => applyPatch(m.patch)}
              className={cx(
                'flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] transition',
                mode === m.id
                  ? 'border-cyan/60 bg-cyan/10 text-cyan'
                  : 'border-line bg-white/[0.02] text-slate-400 hover:border-cyan/40 hover:text-slate-200',
              )}
            >
              <Icon size={12} />
              {m.label}
            </button>
          )
        })}
        {!catalogue && !error && <span className="font-mono text-[10px] text-muted">loading environment catalogue…</span>}
        {error && <span className="font-mono text-[10px] text-danger">environment catalogue unavailable: {error}</span>}
      </div>

      {preset && (
        <>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">{preset.description}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {preset.fields.map((field) => (
              <div key={field.id} className="rounded border border-line/50 bg-void/30 p-2">
                <p className="mb-1 text-[9px] uppercase tracking-wider text-muted">{field.label}</p>
                <FieldInput field={field} config={config} onChange={setField} />
                <p className="mt-1 truncate font-mono text-[8px] text-muted/50">{field.paths.join(', ')}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            <Callout tone="info" title="Recorded environment">
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tone="neutral">gravity: {config.environment?.gravity ? 'yes' : 'microgravity'}</Badge>
                <Badge tone="neutral">vacuum: {config.environment?.vacuum ? 'yes' : 'chamber / lab'}</Badge>
                <Badge tone="neutral">chamber: {config.environment?.chamber_pressure_pa ?? 0} Pa</Badge>
                <Badge tone="neutral">external supply: {config.power?.external_supply_w ?? 0} W</Badge>
              </div>
            </Callout>
            <Callout tone="warn" title="Boundary of the model">
              Ground mode disables orbital eclipse and allows an external bus supply. Gravity, pressure and
              radiation-background entries are metadata unless a mapped field consumes them; atmospheric
              convection and mechanical loads are not simulated.
            </Callout>
          </div>
        </>
      )}
    </Panel>
  )
}
