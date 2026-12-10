import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, FolderOpen, RotateCcw, Save, Trash2, Upload } from 'lucide-react'
import type { EnvironmentCatalogue, SimConfig } from '../types'
import { fetchEnvironments } from '../lib/api'
import { useSim } from '../state/SimulationContext'
import { Badge, Panel } from '../components/ui'
import { fmt } from '../lib/format'

interface ResearchTemplate {
  name: string
  environment?: 'ground' | 'orbital'
  patch?: Record<string, any>
}

const TEMPLATES: ResearchTemplate[] = [
  { name: 'Ground-level baseline', environment: 'ground' },
  { name: 'Orbital baseline', environment: 'orbital' },
  { name: 'Low solar irradiance', patch: { solar: { irradiance_w_m2: 600 } } },
  { name: 'Eclipse operation', patch: { orbit: { beta_deg: 0 }, simulation: { payload_mode: 'continuous' } } },
  {
    name: 'High thermal load',
    patch: { target: { thickness_mm: 5.0, radiative_share: 0.8 }, thermal: { radiator_area_m2: 2.0 } },
  },
  { name: 'DLA phase instability', patch: { dla: { sync_error_deg: 15 } } },
  {
    name: 'Electron beam loss',
    patch: { dla: { stage_transmission: 0.9 }, transport: { transmission_efficiency: 0.3 } },
  },
  {
    name: 'Tungsten target overheating',
    patch: { target: { thermal_mass_j_k: 100, conductance_w_k: 0.2, emissivity: 0.1 } },
  },
  {
    name: 'Low positron collection',
    patch: { positron: { collection: { efficiency: 0.02, transport_efficiency: 0.2 } } },
  },
  {
    name: 'Trap confinement failure',
    patch: { positron: { trap: { lifetime_s: 20, capacity: 1e6 } } },
  },
  { name: 'Custom research scenario' },
]

interface SavedScenario {
  id: string
  name: string
  savedAt: string
  config: SimConfig
}

const STORAGE_KEY = 'spomc.master.scenarios.v1'

function readSaved(): SavedScenario[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((s) => s && s.config) : []
  } catch {
    return []
  }
}

function summarise(config: SimConfig) {
  return {
    environment: config.environment?.mode ?? 'orbital',
    stages: config.dla?.stages,
    field: config.dla?.accelerating_field_mv_m,
    area: config.solar?.area_m2,
    duration: config.simulation?.duration_orbits,
    payloadMode: config.simulation?.payload_mode,
    altitude: config.orbit?.altitude_km,
  }
}

export function ScenarioPanel() {
  const { config, applyPatch, replaceConfig, resetBaseline } = useSim()
  const [saved, setSaved] = useState<SavedScenario[]>(() => readSaved())
  const [environments, setEnvironments] = useState<EnvironmentCatalogue | null>(null)
  const [name, setName] = useState('')
  const [compare, setCompare] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let cancelled = false
    fetchEnvironments()
      .then((data) => {
        if (!cancelled) setEnvironments(data)
      })
      .catch(() => {
        /* templates fall back to their explicit patch */
      })
    return () => {
      cancelled = true
    }
  }, [])

  const applyTemplate = (template: ResearchTemplate) => {
    if (template.environment && environments) {
      const preset = environments.modes.find((m) => m.id === template.environment)
      if (preset) applyPatch(preset.patch)
    }
    if (template.patch) applyPatch(template.patch)
    setMessage(`Template applied: ${template.name}.`)
  }

  const persist = (next: SavedScenario[]) => {
    setSaved(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }

  const currentSummary = useMemo(() => (config ? summarise(config) : null), [config])

  const save = () => {
    if (!config) return
    const label = name.trim() || `Research scenario ${saved.length + 1}`
    const next: SavedScenario[] = [
      ...saved,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: label, savedAt: new Date().toISOString(), config },
    ]
    persist(next)
    setName('')
    setMessage(`Saved "${label}".`)
  }

  const duplicate = (s: SavedScenario) => {
    const next = [
      ...saved,
      { ...s, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: `${s.name} copy`, savedAt: new Date().toISOString() },
    ]
    persist(next)
    setMessage(`Duplicated "${s.name}".`)
  }

  const remove = (s: SavedScenario) => {
    persist(saved.filter((x) => x.id !== s.id))
    setMessage(`Deleted "${s.name}".`)
  }

  const exportJson = (payload: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const importFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text())
      const imported: SimConfig = parsed?.config ?? parsed
      if (!imported || typeof imported !== 'object' || !imported.dla || !imported.solar) {
        setMessage('Import rejected: the file does not contain an S-POMC configuration.')
        return
      }
      replaceConfig(imported)
      setMessage(`Imported ${file.name}.`)
    } catch (err) {
      setMessage(`Import failed: ${(err as Error).message}`)
    }
  }

  const rows = [
    ...(config
      ? [{ id: 'current', name: 'Current configuration', savedAt: '', config, current: true }]
      : []),
    ...saved.map((s) => ({ ...s, current: false })),
  ]

  return (
    <Panel
      title="Scenario management"
      subtitle="Configurations are stored locally in the browser. Nothing is uploaded or published."
      actions={
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setCompare((v) => !v)} className="rounded border border-line px-2 py-1 font-mono text-[9px] text-muted hover:text-cyan">
            {compare ? 'HIDE COMPARE' : 'COMPARE'}
          </button>
          <Badge tone="neutral">{saved.length} saved</Badge>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Scenario name"
          className="min-w-[180px] flex-1 rounded border border-line bg-void/60 px-2 py-1.5 text-[11px] text-slate-200 outline-none placeholder:text-muted/60 focus:border-cyan/50"
        />
        <button type="button" onClick={save} className="flex items-center gap-1 rounded border border-cyan/40 bg-cyan/10 px-2.5 py-1.5 text-[10px] text-cyan hover:bg-cyan/20">
          <Save size={11} /> Save
        </button>
        <button type="button" onClick={resetBaseline} className="flex items-center gap-1 rounded border border-line px-2.5 py-1.5 text-[10px] text-muted hover:text-cyan">
          <RotateCcw size={11} /> Reset
        </button>
        <button type="button" onClick={() => config && exportJson(config, 'spomc-config.json')} className="flex items-center gap-1 rounded border border-line px-2.5 py-1.5 text-[10px] text-muted hover:text-cyan">
          <Download size={11} /> Export
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-1 rounded border border-line px-2.5 py-1.5 text-[10px] text-muted hover:text-cyan">
          <Upload size={11} /> Import
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void importFile(file)
            e.target.value = ''
          }}
        />
      </div>

      {message && <p className="mt-2 font-mono text-[9px] text-cyan/80">{message}</p>}

      <div className="mt-3">
        <p className="mb-1 font-mono text-[8px] uppercase tracking-wider text-muted">Research templates</p>
        <div className="flex flex-wrap gap-1">
          {TEMPLATES.map((template) => (
            <button
              key={template.name}
              type="button"
              onClick={() => applyTemplate(template)}
              className="rounded border border-line px-1.5 py-0.5 font-mono text-[9px] text-slate-300 hover:border-cyan/40 hover:text-cyan"
            >
              {template.name}
            </button>
          ))}
        </div>
      </div>

      {saved.length > 0 && (
        <div className="mt-3 space-y-1">
          {saved.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-1.5 rounded border border-line/50 bg-void/30 px-2 py-1.5">
              <FolderOpen size={11} className="text-muted" />
              <span className="text-[10px] text-slate-200">{s.name}</span>
              <span className="font-mono text-[8px] text-muted/60">{s.savedAt.slice(0, 16).replace('T', ' ')}</span>
              <div className="ml-auto flex items-center gap-1">
                <button type="button" onClick={() => replaceConfig(s.config)} className="rounded border border-line px-1.5 py-0.5 text-[9px] text-muted hover:text-cyan">
                  Load
                </button>
                <button type="button" onClick={() => duplicate(s)} className="rounded border border-line p-0.5 text-muted hover:text-cyan" title="Duplicate">
                  <Copy size={10} />
                </button>
                <button type="button" onClick={() => exportJson(s.config, `${s.name.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.json`)} className="rounded border border-line p-0.5 text-muted hover:text-cyan" title="Export">
                  <Download size={10} />
                </button>
                <button type="button" onClick={() => remove(s)} className="rounded border border-line p-0.5 text-muted hover:text-danger" title="Delete">
                  <Trash2 size={10} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {compare && currentSummary && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-line/60 font-mono text-[8px] uppercase tracking-wider text-muted">
                <th className="py-1 pr-2">Configuration</th>
                <th className="py-1 pr-2">Environment</th>
                <th className="py-1 pr-2">DLA stages</th>
                <th className="py-1 pr-2">Gradient (MV/m)</th>
                <th className="py-1 pr-2">Array (m²)</th>
                <th className="py-1 pr-2">Duration (orbits)</th>
                <th className="py-1 pr-2">Payload mode</th>
                <th className="py-1">Altitude (km)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const s = summarise(row.config)
                return (
                  <tr key={row.id} className={`border-b border-line/30 text-[10px] ${row.current ? 'text-cyan' : 'text-slate-300'}`}>
                    <td className="py-1 pr-2">{row.name}</td>
                    <td className="py-1 pr-2 font-mono">{s.environment}</td>
                    <td className="py-1 pr-2 font-mono">{s.stages}</td>
                    <td className="py-1 pr-2 font-mono">{fmt(s.field ?? 0, 0)}</td>
                    <td className="py-1 pr-2 font-mono">{fmt(s.area ?? 0, 1)}</td>
                    <td className="py-1 pr-2 font-mono">{fmt(s.duration ?? 0, 2)}</td>
                    <td className="py-1 pr-2 font-mono">{s.payloadMode}</td>
                    <td className="py-1 font-mono">{fmt(s.altitude ?? 0, 0)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
