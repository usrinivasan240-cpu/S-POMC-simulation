import { useEffect, useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FlaskConical, Play, RotateCcw } from 'lucide-react'
import { runLab } from '../lib/api'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import type { LabResponse } from '../types'
import { AXIS_COLOR, AXIS_STYLE, GRID_COLOR } from '../components/charts'
import {
  Badge,
  Callout,
  DataTable,
  EmptyState,
  EvidenceChip,
  FidelityChip,
  KeyValue,
  PageHeader,
  Panel,
  cx,
} from '../components/ui'

interface Field {
  key: string
  label: string
  min: number
  max: number
  step: number
  unit?: string
  digits?: number
}

interface ToolDef {
  id: string
  name: string
  blurb: string
  fields: Field[]
  defaults: Record<string, number>
}

const TOOLS: ToolDef[] = [
  {
    id: 'relativity',
    name: 'Relativity & gyroradius',
    blurb: 'Exact relativistic kinematics and gyroradius for a charged particle.',
    fields: [
      { key: 'kinetic_mev', label: 'Kinetic energy', min: 0.1, max: 1000, step: 0.1, unit: 'MeV', digits: 1 },
      { key: 'b_field_t', label: 'Magnetic field', min: 0, max: 5, step: 0.05, unit: 'T', digits: 2 },
    ],
    defaults: { kinetic_mev: 14.0, b_field_t: 1.0 },
  },
  {
    id: 'photoemission',
    name: 'Photoemission',
    blurb: 'Einstein threshold, maximum photoelectron energy, bunch charge and peak current.',
    fields: [
      { key: 'wavelength_nm', label: 'Wavelength', min: 100, max: 400, step: 1, unit: 'nm' },
      { key: 'work_function_ev', label: 'Work function', min: 0.5, max: 6, step: 0.05, unit: 'eV', digits: 2 },
      { key: 'pulse_energy_nj', label: 'Pulse energy', min: 0.01, max: 1000, step: 0.01, unit: 'nJ', digits: 2 },
      { key: 'quantum_efficiency', label: 'Quantum efficiency', min: 0.0001, max: 0.5, step: 0.0001, unit: 'frac', digits: 4 },
      { key: 'bunch_duration_ps', label: 'Bunch duration', min: 0.05, max: 100, step: 0.05, unit: 'ps', digits: 2 },
    ],
    defaults: { wavelength_nm: 266, work_function_ev: 2.0, pulse_energy_nj: 5.0, quantum_efficiency: 0.01, bunch_duration_ps: 2.0 },
  },
  {
    id: 'dla',
    name: 'DLA stage energy',
    blurb: 'Phase-aware stage gain with per-bunch laser-energy ceiling.',
    fields: [
      { key: 'stages', label: 'Stages', min: 1, max: 200, step: 1 },
      { key: 'accelerating_field_mv_m', label: 'Accelerating field', min: 100, max: 2000, step: 10, unit: 'MV/m' },
      { key: 'interaction_length_um', label: 'Interaction length', min: 10, max: 500, step: 5, unit: 'µm' },
      { key: 'phase_offset_deg', label: 'Phase offset', min: -180, max: 180, step: 1, unit: '°' },
      { key: 'sync_error_deg', label: 'Sync error', min: 0, max: 90, step: 1, unit: '°' },
      { key: 'coupling_efficiency', label: 'Coupling', min: 0.1, max: 1, step: 0.01, unit: 'frac', digits: 2 },
      { key: 'stage_transmission', label: 'Stage transmission', min: 0.5, max: 1, step: 0.001, unit: 'frac', digits: 3 },
      { key: 'input_energy_mev', label: 'Input energy', min: 0.05, max: 50, step: 0.05, unit: 'MeV', digits: 2 },
      { key: 'charge_pc', label: 'Bunch charge', min: 0.1, max: 100, step: 0.1, unit: 'pC', digits: 1 },
      { key: 'pulse_energy_mj', label: 'Drive pulse energy', min: 0.01, max: 100, step: 0.01, unit: 'mJ', digits: 2 },
      { key: 'optical_to_beam_efficiency', label: 'Optical → beam', min: 0.01, max: 0.9, step: 0.01, unit: 'frac', digits: 2 },
    ],
    defaults: {
      stages: 130,
      accelerating_field_mv_m: 1200,
      interaction_length_um: 150,
      phase_offset_deg: 0,
      sync_error_deg: 2,
      coupling_efficiency: 0.9,
      stage_transmission: 0.995,
      input_energy_mev: 0.2,
      charge_pc: 10,
      pulse_energy_mj: 1.6,
      optical_to_beam_efficiency: 0.12,
    },
  },
  {
    id: 'bremsstrahlung',
    name: 'Bremsstrahlung',
    blurb: 'Kramers photon spectrum from an electron beam in a tungsten target.',
    fields: [
      { key: 'electron_energy_mev', label: 'Electron energy', min: 1, max: 200, step: 1, unit: 'MeV' },
      { key: 'thickness_mm', label: 'Target thickness', min: 0.05, max: 20, step: 0.05, unit: 'mm', digits: 2 },
      { key: 'density_g_cm3', label: 'Density', min: 1, max: 25, step: 0.25, unit: 'g/cm³', digits: 2 },
      { key: 'radiation_length_g_cm2', label: 'Radiation length', min: 1, max: 50, step: 0.01, unit: 'g/cm²', digits: 2 },
      { key: 'radiative_share', label: 'Radiative share', min: 0.05, max: 0.95, step: 0.01, unit: 'frac', digits: 2 },
    ],
    defaults: { electron_energy_mev: 14, thickness_mm: 2.0, density_g_cm3: 19.25, radiation_length_g_cm2: 6.76, radiative_share: 0.6 },
  },
  {
    id: 'pair',
    name: 'Pair production',
    blurb: 'Threshold turn-on and asymptotic pair probability in a target.',
    fields: [
      { key: 'photon_energy_mev', label: 'Photon energy', min: 0.1, max: 100, step: 0.1, unit: 'MeV', digits: 1 },
      { key: 't_over_x0', label: 'Target thickness', min: 0.001, max: 5, step: 0.001, unit: 'X₀', digits: 3 },
      { key: 'rise_scale_mev', label: 'Turn-on scale', min: 0.1, max: 10, step: 0.1, unit: 'MeV', digits: 1 },
    ],
    defaults: { photon_energy_mev: 5.0, t_over_x0: 0.2, rise_scale_mev: 1.0 },
  },
  {
    id: 'efficiency',
    name: 'Cascade efficiency',
    blurb: 'Multiply interface efficiencies and see the cumulative yield.',
    fields: [
      { key: 'injection', label: 'Injection', min: 0.01, max: 1, step: 0.01, unit: 'frac', digits: 2 },
      { key: 'dla_transmission', label: 'DLA transmission', min: 0.01, max: 1, step: 0.01, unit: 'frac', digits: 2 },
      { key: 'transport', label: 'Transport', min: 0.01, max: 1, step: 0.01, unit: 'frac', digits: 2 },
      { key: 'collection', label: 'Collection', min: 0.01, max: 1, step: 0.01, unit: 'frac', digits: 2 },
      { key: 'moderation', label: 'Moderation', min: 0.00001, max: 0.1, step: 0.00001, unit: 'frac', digits: 5 },
      { key: 'trap_injection', label: 'Trap injection', min: 0.01, max: 1, step: 0.01, unit: 'frac', digits: 2 },
    ],
    defaults: { injection: 0.95, dla_transmission: 0.5, transport: 0.85, collection: 0.2, moderation: 0.0002, trap_injection: 0.5 },
  },
  {
    id: 'trap',
    name: 'Trap population',
    blurb: 'Analytic lumped population after a time t, with capacity cap.',
    fields: [
      { key: 'r_in_per_s', label: 'Injection rate', min: 1, max: 1e9, step: 1000, unit: 's⁻¹' },
      { key: 'lifetime_s', label: 'Lifetime', min: 1, max: 5000, step: 1, unit: 's' },
      { key: 'initial_population', label: 'Initial population', min: 0, max: 1e9, step: 1e6 },
      { key: 'time_s', label: 'Elapsed time', min: 0, max: 5000, step: 1, unit: 's' },
      { key: 'capacity', label: 'Capacity', min: 1, max: 1e10, step: 1e6 },
    ],
    defaults: { r_in_per_s: 315763, lifetime_s: 500, initial_population: 0, time_s: 1200, capacity: 5e8 },
  },
  {
    id: 'solar',
    name: 'Solar array',
    blurb: 'Temperature-corrected PV power and energy at an incidence angle.',
    fields: [
      { key: 'irradiance_w_m2', label: 'Irradiance', min: 0, max: 2000, step: 1, unit: 'W/m²' },
      { key: 'area_m2', label: 'Array area', min: 0.1, max: 100, step: 0.1, unit: 'm²', digits: 1 },
      { key: 'efficiency', label: 'Efficiency', min: 0.01, max: 0.5, step: 0.005, unit: 'frac', digits: 3 },
      { key: 'incidence_deg', label: 'Incidence angle', min: 0, max: 89, step: 1, unit: '°' },
      { key: 'panel_temp_k', label: 'Panel temperature', min: 200, max: 400, step: 1, unit: 'K' },
      { key: 'degradation', label: 'Degradation', min: 0.5, max: 1, step: 0.01, unit: 'frac', digits: 2 },
      { key: 'temp_coeff_per_k', label: 'Temp coefficient', min: -0.01, max: 0, step: 0.0001, unit: '1/K', digits: 4 },
      { key: 'sunlight_hours', label: 'Energy period', min: 0, max: 24, step: 0.1, unit: 'h', digits: 1 },
    ],
    defaults: {
      irradiance_w_m2: 1361,
      area_m2: 12,
      efficiency: 0.3,
      incidence_deg: 0,
      panel_temp_k: 300,
      degradation: 0.95,
      temp_coeff_per_k: -0.0025,
      sunlight_hours: 1,
    },
  },
  {
    id: 'budget',
    name: 'Energy budget',
    blurb: 'Steady-state generation, load, battery usable energy, and eclipse endurance.',
    fields: [
      { key: 'generation_w', label: 'Generation', min: 0, max: 10000, step: 10, unit: 'W' },
      { key: 'load_w', label: 'Load', min: 0, max: 10000, step: 10, unit: 'W' },
      { key: 'battery_wh', label: 'Battery capacity', min: 0, max: 20000, step: 50, unit: 'Wh' },
      { key: 'soc', label: 'State of charge', min: 0, max: 1, step: 0.01, unit: 'frac', digits: 2 },
      { key: 'eclipse_min', label: 'Eclipse duration', min: 0, max: 120, step: 1, unit: 'min' },
    ],
    defaults: { generation_w: 2298, load_w: 800, battery_wh: 2500, soc: 0.75, eclipse_min: 32.8 },
  },
]

const HIDDEN_RESULT_KEYS = new Set(['model', 'fidelity', 'evidence', 'limitations'])

function label(key: string): string {
  return key.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatResult(value: any, unit?: string): string {
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') return value
  if (typeof value === 'number') {
    const abs = Math.abs(value)
    const shown = abs !== 0 && (abs < 0.001 || abs >= 1e6) ? sci(value, 3) : fmt(value, abs < 1 ? 4 : 2)
    return unit ? `${shown} ${unit}` : shown
  }
  return String(value)
}

export default function Lab() {
  const [active, setActive] = useState(TOOLS[0].id)
  const tool = useMemo(() => TOOLS.find((t) => t.id === active) ?? TOOLS[0], [active])
  const [params, setParams] = useState<Record<string, Record<string, number>>>(() =>
    Object.fromEntries(TOOLS.map((t) => [t.id, { ...t.defaults }])),
  )
  const [result, setResult] = useState<LabResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [nonce, setNonce] = useState(0)

  const current = params[tool.id]

  useEffect(() => {
    let cancelled = false
    const handle = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      runLab(tool.id, current)
        .then((data) => {
          if (!cancelled) setResult(data)
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message)
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 220)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [tool.id, current, nonce])

  const setField = (key: string, value: number) => {
    setParams((prev) => ({ ...prev, [tool.id]: { ...prev[tool.id], [key]: value } }))
  }

  const resetTool = () => setParams((prev) => ({ ...prev, [tool.id]: { ...tool.defaults } }))

  const spectrum = tool.id === 'bremsstrahlung' ? (result?.results?.spectrum as any[] | undefined) : undefined
  const stages = tool.id === 'efficiency' ? (result?.results?.stages as any[] | undefined) : undefined
  const scalarEntries = result
    ? Object.entries(result.results).filter(
        ([key, value]) =>
          !HIDDEN_RESULT_KEYS.has(key) &&
          !Array.isArray(value) &&
          typeof value !== 'object' &&
          !(tool.id === 'bremsstrahlung' && key === 'spectrum'),
      )
    : []

  return (
    <>
      <PageHeader
        eyebrow="Analysis / interactive physics"
        title="Physics laboratory"
        description="Standalone calculators use the same backend physics modules as the mission simulation. Change inputs to explore equations directly; nothing here feeds back into the spacecraft run."
        evidence={PAGE_EVIDENCE.lab}
      >
        <Badge tone="violet">
          <FlaskConical size={11} /> {TOOLS.length} tools
        </Badge>
        <Badge tone={error ? 'danger' : loading ? 'amber' : 'mint'}>{error ? 'error' : loading ? 'computing' : 'ready'}</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-3" title="Tools">
          <nav className="space-y-1">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActive(t.id)}
                className={cx(
                  'block w-full rounded-lg border px-3 py-2 text-left transition-colors',
                  active === t.id
                    ? 'border-cyan/50 bg-cyan/10'
                    : 'border-transparent hover:border-line hover:bg-white/[0.02]',
                )}
              >
                <p className={cx('text-xs font-medium', active === t.id ? 'text-cyan' : 'text-slate-200')}>{t.name}</p>
                <p className="mt-0.5 text-[10px] leading-snug text-muted">{t.blurb}</p>
              </button>
            ))}
          </nav>
        </Panel>

        <div className="space-y-4 xl:col-span-9">
          <Panel
            title={tool.name}
            subtitle={tool.blurb}
            actions={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetTool}
                  className="inline-flex items-center gap-1 rounded border border-line bg-panel2 px-2 py-1 text-[10px] text-muted transition hover:text-slate-200"
                >
                  <RotateCcw size={11} /> Defaults
                </button>
                <button
                  type="button"
                  onClick={() => setNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded border border-cyan/40 bg-cyan/10 px-2 py-1 text-[10px] text-cyan transition hover:bg-cyan/15"
                >
                  <Play size={11} /> Run
                </button>
              </div>
            }
          >
            {result && (
              <div className="mb-4 rounded-lg border border-line/60 bg-void/40 p-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-cyan/70">Equation used</p>
                <pre className="mt-1 overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-300">{result.equation}</pre>
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {tool.fields.map((f) => (
                <label key={f.key} className="block rounded-lg border border-line/60 bg-navy/40 p-2.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] text-slate-300">{f.label}</span>
                    <span className="text-[9px] text-muted">{f.unit ?? ''}</span>
                  </span>
                  <input
                    type="number"
                    className="mt-1.5 w-full rounded border border-line bg-void/60 px-2 py-1.5 font-mono text-xs text-cyan outline-none focus:border-cyan/60"
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    value={current[f.key]}
                    onChange={(e) => setField(f.key, Number(e.target.value))}
                  />
                  <span className="mt-1 block text-[9px] text-muted/70">
                    {fmt(f.min)} – {fmt(f.max)}
                  </span>
                </label>
              ))}
            </div>
          </Panel>

          {error && (
            <Callout tone="danger" title="Calculator error">
              {error}
            </Callout>
          )}

          {!result ? (
            <Panel title="Result">
              <EmptyState title="No result yet" body="The calculator runs automatically against the backend; check that the API is running." />
            </Panel>
          ) : (
            <Panel title={result.title} subtitle="Results returned by the backend with the same units and evidence labels used elsewhere.">
              <div className="flex flex-wrap items-center gap-2 pb-3">
                <EvidenceChip label={result.evidence} />
                <FidelityChip value={result.fidelity} />
                {tool.id === 'pair' && typeof result.results.above_threshold === 'boolean' && (
                  <Badge tone={result.results.above_threshold ? 'mint' : 'danger'}>
                    {result.results.above_threshold ? 'above pair threshold' : 'below threshold'}
                  </Badge>
                )}
                {tool.id === 'bremsstrahlung' && typeof result.results.photons_per_electron === 'number' && (
                  <Badge tone="cyan">{fmt(result.results.photons_per_electron, 3)} photons per electron</Badge>
                )}
                {tool.id === 'dla' && typeof result.results.energy_limited === 'boolean' && (
                  <Badge tone={result.results.energy_limited ? 'amber' : 'mint'}>
                    {result.results.energy_limited ? 'laser-energy limited' : 'not energy limited'}
                  </Badge>
                )}
              </div>

              {stages && (
                <div className="mb-4 space-y-1.5">
                  {stages.map((s) => (
                    <div key={s.stage} className="flex items-center gap-3">
                      <span className="w-32 shrink-0 text-[10px] capitalize text-muted">{label(s.stage).replaceAll('_', ' ')}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                        <div className="h-full rounded bg-violet/80" style={{ width: `${Math.max(0.5, s.efficiency * 100)}%` }} />
                      </div>
                      <span className="w-16 text-right font-mono text-[10px] text-slate-300">{pct(s.efficiency, 3)}</span>
                      <span className="w-20 text-right font-mono text-[9px] text-muted">Σ {sci(s.cumulative, 2)}</span>
                    </div>
                  ))}
                </div>
              )}

              {spectrum && (
                <div className="mb-4 h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={spectrum} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                      <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
                      <XAxis
                        dataKey="energy_mev"
                        type="number"
                        domain={['dataMin', 'dataMax']}
                        tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }}
                        stroke={GRID_COLOR}
                        tickFormatter={(v) => fmt(v, 1)}
                        label={{ value: 'Photon energy (MeV)', position: 'insideBottom', offset: -4, fill: AXIS_COLOR, fontSize: 10 }}
                      />
                      <YAxis tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }} stroke={GRID_COLOR} width={46} tickFormatter={(v) => fmt(v, 2)} />
                      <Tooltip
                        contentStyle={{ background: '#050c17', border: '1px solid #16283f', borderRadius: 8, fontSize: 11 }}
                        formatter={(v: number) => [fmt(v, 3), 'dN/dE']}
                        labelFormatter={(v) => `${fmt(v, 2)} MeV`}
                      />
                      <ReferenceLine
                        x={result.results.pair_threshold_mev}
                        stroke="#4fe3b0"
                        strokeDasharray="4 4"
                        label={{ value: 'pair threshold', fill: '#4fe3b0', fontSize: 9, position: 'insideTopRight' }}
                      />
                      <Area type="monotone" dataKey="dn_de" stroke="#45e6ff" fill="#45e6ff" fillOpacity={0.15} strokeWidth={1.8} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}

              {scalarEntries.length > 0 && (
                <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  {scalarEntries.map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-3 border-b border-line/30 py-1.5">
                      <span className="text-[11px] text-muted">{label(key)}</span>
                      <span className="text-right font-mono text-[11px] text-slate-200">{formatResult(value, result.units[key])}</span>
                    </div>
                  ))}
                </div>
              )}

              {Array.isArray(result.results.limitations) && (
                <div className="mt-4">
                  <p className="mb-1 font-mono text-[9px] uppercase tracking-wider text-amber">Limitations</p>
                  <ul className="list-disc space-y-1 pl-4 text-[10px] leading-relaxed text-muted">
                    {result.results.limitations.map((l: string) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div>
                  <p className="mb-1 font-mono text-[9px] uppercase tracking-wider text-muted">Variables</p>
                  <KeyValue
                    rows={Object.entries(result.variables).map(([k, v]) => ({ label: k, value: <span className="font-sans text-[10px]">{v}</span> }))}
                  />
                </div>
                <div>
                  <p className="mb-1 font-mono text-[9px] uppercase tracking-wider text-muted">Model note</p>
                  <p className="text-[11px] leading-relaxed text-muted">{result.note}</p>
                </div>
              </div>
            </Panel>
          )}

          <Panel title="Lab guidance" tone="amber">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-line/50 bg-void/30 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Independent of the mission run</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  Changing lab inputs does not modify the spacecraft configuration or trigger a mission re-solve.
                </p>
              </div>
              <div className="rounded-lg border border-line/50 bg-void/30 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Same equations</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  Each calculator calls the same Python module used by the integrated simulation, so results are
                  consistent with the subsystem pages at matching inputs.
                </p>
              </div>
              <div className="rounded-lg border border-line/50 bg-void/30 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Conceptual scope</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  None of these tools constitute a design code. See the evidence labels and limitations on each result.
                </p>
              </div>
            </div>
            <div className="mt-3">
              <DataTable
                headers={['Tool', 'Backend function', 'Evidence']}
                rows={TOOLS.map((t) => [t.name, `lab.${t.id}_calc`, <EvidenceChip key={t.id} label={t.id === 'dla' ? 'E3 formula; E4/E5 parameters' : 'E3/E4'} compact />])}
                dense
              />
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
}
