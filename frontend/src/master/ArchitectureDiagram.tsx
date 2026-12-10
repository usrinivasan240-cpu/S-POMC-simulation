import { useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { SimResult } from '../types'
import { fmt, pct, sci } from '../lib/format'
import { cx } from '../components/ui'
import { useFrame } from '../state/SimulationContext'

export type ArchitectureView = 'architecture' | 'flow'

type FlowKind = 'solar' | 'electrical' | 'optical' | 'electron' | 'gamma' | 'positron' | 'thermal' | 'control'
type Tone = 'ok' | 'warn' | 'crit' | 'idle'

interface NodeDef {
  id: string
  code: string
  name: string
  x: number
  y: number
  w: number
  h: number
  group: 'space' | 'ground' | 'internal'
}

interface EdgeDef {
  from: string
  to: string
  kind: FlowKind
  curve?: number
}

export interface NodeInfo {
  state: string
  tone: Tone
  metrics: [string, string][]
}

export const FLOW_COLORS: Record<FlowKind, string> = {
  solar: '#ffb648',
  electrical: '#45a8ff',
  optical: '#45e6ff',
  electron: '#ff8a3d',
  gamma: '#e6e6ff',
  positron: '#ff5ce1',
  thermal: '#ff6b5c',
  control: '#7b91ab',
}

export const FLOW_LABELS: Record<FlowKind, string> = {
  solar: 'Solar radiation',
  electrical: 'Electrical',
  optical: 'Optical laser',
  electron: 'Electron',
  gamma: 'Gamma / photon',
  positron: 'Positron',
  thermal: 'Thermal',
  control: 'Control / telemetry',
}

const W = 1500
const H = 620
const MAIN_Y = 64
const MAIN_H = 118
const NODE_W = 142

function mainNode(id: string, code: string, name: string, index: number): NodeDef {
  return { id, code, name, x: 18 + index * 160, y: MAIN_Y, w: NODE_W, h: MAIN_H, group: 'space' }
}

const MAIN: NodeDef[] = [
  mainNode('sun', '100', 'Sun / solar source', 0),
  mainNode('solar', '101', 'Deployable solar array', 1),
  mainNode('power', '102', 'Power management', 2),
  mainNode('laser', '103', 'Ultrafast laser', 3),
  mainNode('source', '104', 'Electron source', 4),
  mainNode('dla', '105', 'DLA-130', 5),
  mainNode('target', '106', 'Tungsten target', 6),
  mainNode('positron', '107', 'Positron capture', 7),
  mainNode('trap', '108', 'Antimatter storage', 8),
]

const GROUND_Y = 322
const GROUND_H = 96

const GROUND: NodeDef[] = [
  { id: 'earth', code: '113', name: 'Earth / orbit', x: 18, y: GROUND_Y, w: NODE_W, h: GROUND_H, group: 'ground' },
  { id: 'uplink', code: '114', name: 'Uplink commands', x: 178, y: GROUND_Y, w: NODE_W, h: GROUND_H, group: 'ground' },
  { id: 'station', code: '112', name: 'Ground station', x: 338, y: GROUND_Y, w: NODE_W, h: GROUND_H, group: 'ground' },
  { id: 'downlink', code: '111', name: 'Ground downlink', x: 498, y: GROUND_Y, w: NODE_W, h: GROUND_H, group: 'ground' },
  { id: 'data', code: '110', name: 'Mission data', x: 658, y: GROUND_Y, w: NODE_W, h: GROUND_H, group: 'ground' },
  { id: 'antenna', code: '109', name: 'Comm antenna', x: 818, y: GROUND_Y, w: NODE_W, h: GROUND_H, group: 'ground' },
]

const INTERNAL_Y = 500
const INTERNAL_H = 64
const INTERNAL_W = 168

const INTERNAL: NodeDef[] = [
  { id: 'thermal', code: 'TCS', name: 'Thermal control', x: 18, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
  { id: 'radiation', code: 'RPS', name: 'Radiation protection', x: 202, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
  { id: 'vacuum', code: 'VAC', name: 'Vacuum subsystem', x: 386, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
  { id: 'diagnostics', code: 'BDX', name: 'Beam diagnostics', x: 570, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
  { id: 'avionics', code: 'AVN', name: 'Avionics', x: 754, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
  { id: 'attitude', code: 'ACS', name: 'Attitude control', x: 938, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
  { id: 'distribution', code: 'PDS', name: 'Power distribution', x: 1122, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
  { id: 'interlocks', code: 'SIL', name: 'Safety interlocks', x: 1306, y: INTERNAL_Y, w: INTERNAL_W, h: INTERNAL_H, group: 'internal' },
]

export const NODES: NodeDef[] = [...MAIN, ...GROUND, ...INTERNAL]

const EDGES: EdgeDef[] = [
  { from: 'sun', to: 'solar', kind: 'solar' },
  { from: 'solar', to: 'power', kind: 'electrical' },
  { from: 'power', to: 'laser', kind: 'electrical' },
  { from: 'laser', to: 'source', kind: 'optical' },
  { from: 'laser', to: 'dla', kind: 'optical', curve: 0.25 },
  { from: 'source', to: 'dla', kind: 'electron' },
  { from: 'dla', to: 'target', kind: 'electron' },
  { from: 'target', to: 'positron', kind: 'gamma' },
  { from: 'positron', to: 'trap', kind: 'positron' },
  { from: 'trap', to: 'power', kind: 'electrical', curve: 0.4 },
  { from: 'target', to: 'thermal', kind: 'thermal' },
  { from: 'dla', to: 'thermal', kind: 'thermal', curve: 0.2 },
  { from: 'target', to: 'radiation', kind: 'gamma', curve: 0.15 },
  { from: 'antenna', to: 'data', kind: 'control' },
  { from: 'data', to: 'downlink', kind: 'control' },
  { from: 'downlink', to: 'station', kind: 'control' },
  { from: 'station', to: 'uplink', kind: 'control' },
  { from: 'uplink', to: 'earth', kind: 'control' },
  { from: 'antenna', to: 'power', kind: 'control', curve: 0.55 },
  { from: 'power', to: 'distribution', kind: 'electrical' },
  { from: 'distribution', to: 'interlocks', kind: 'control' },
  { from: 'attitude', to: 'solar', kind: 'control', curve: 0.3 },
]

function nodeById(id: string): NodeDef {
  const node = NODES.find((n) => n.id === id)
  if (!node) throw new Error(`Unknown architecture node '${id}'`)
  return node
}

function anchor(node: NodeDef, toward: NodeDef, end: 'from' | 'to'): { x: number; y: number } {
  const cx = node.x + node.w / 2
  const cy = node.y + node.h / 2
  const tx = toward.x + toward.w / 2
  const ty = toward.y + toward.h / 2
  const dx = tx - cx
  const dy = ty - cy
  if (Math.abs(dx) >= Math.abs(dy)) {
    const x = end === 'from' ? (dx >= 0 ? node.x + node.w : node.x) : (dx >= 0 ? node.x : node.x + node.w)
    return { x, y: cy }
  }
  const y = end === 'from' ? (dy >= 0 ? node.y + node.h : node.y) : (dy >= 0 ? node.y : node.y + node.h)
  return { x: cx, y }
}

function edgePath(a: NodeDef, b: NodeDef, curve = 0.5): string {
  const p1 = anchor(a, b, 'from')
  const p2 = anchor(b, a, 'to')
  const dx = (p2.x - p1.x) * curve
  const dy = (p2.y - p1.y) * curve
  if (Math.abs(p2.y - p1.y) < 6) return `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`
  if (Math.abs(p2.x - p1.x) < 6) return `M ${p1.x} ${p1.y} C ${p1.x} ${p1.y + dy}, ${p2.x} ${p2.y - dy}, ${p2.x} ${p2.y}`
  return `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`
}

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
}

function maxOf(values: number[]): number {
  return values.length ? Math.max(...values) : 0
}

function minOf(values: number[]): number {
  return values.length ? Math.min(...values) : 0
}

function isActive(kind: FlowKind, r: SimResult): boolean {
  switch (kind) {
    case 'solar':
      return r.meta.sunlight_fraction > 0
    case 'electrical':
      return mean(r.timeseries.p_served_w) > 0
    case 'optical':
      return r.meta.payload_active_fraction > 0 && r.chain.laser_optical_w > 0
    case 'electron':
      return r.chain.electrons_target_per_s > 0
    case 'gamma':
      return r.chain.photons_per_s > 0
    case 'positron':
      return r.chain.pairs_per_s > 0
    case 'thermal':
      return r.chain.target_deposited_w > 0
    default:
      return true
  }
}

export const SUBSYSTEM_BY_NODE: Record<string, string> = {
  solar: 'power',
  power: 'power',
  laser: 'laser',
  source: 'electron_source',
  dla: 'dla',
  target: 'target',
  positron: 'pair_production',
  trap: 'positron_trap',
  thermal: 'thermal',
  interlocks: 'accounting',
}

function faultTone(r: SimResult, nodeId: string): Tone {
  const subsystem = SUBSYSTEM_BY_NODE[nodeId]
  if (!subsystem) return 'ok'
  const items = r.faults?.items ?? []
  const relevant = items.filter((f) => f.subsystem === subsystem || (nodeId === 'positron' && f.subsystem.startsWith('positron')))
  if (relevant.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH')) return 'crit'
  if (relevant.some((f) => f.severity === 'WARNING')) return 'warn'
  return 'ok'
}

const TONE_COLOR: Record<Tone, string> = {
  ok: '#4fe3b0',
  warn: '#ffb648',
  crit: '#ff6b7a',
  idle: '#7b91ab',
}

export function buildInfo(r: SimResult, frame: Record<string, any> | null): Record<string, NodeInfo> {
  const cfg = r.config
  const ts = r.timeseries
  const chain = r.chain
  const operating = frame ? Boolean(frame.payload_operating) : r.meta.payload_active_fraction > 0
  const trapNow = frame && typeof frame.trap_population === 'number' ? frame.trap_population : chain.trap_final_population

  return {
    sun: {
      state: r.meta.eclipse_fraction > 0 ? 'Sunlight with eclipse' : 'Continuous sunlight',
      tone: 'ok',
      metrics: [
        ['Irradiance', `${fmt(cfg.solar.irradiance_w_m2, 0)} W/m²`],
        ['Sunlit', pct(r.meta.sunlight_fraction, 1)],
        ['Eclipse', pct(r.meta.eclipse_fraction, 1)],
        ['Period', `${fmt(r.meta.orbit_period_s / 60, 0)} min`],
      ],
    },
    solar: {
      state: `${fmt(mean(ts.p_solar_bus_w), 0)} W average bus`,
      tone: 'ok',
      metrics: [
        ['Array', `${fmt(cfg.solar.area_m2, 1)} m²`],
        ['Efficiency', pct(cfg.solar.efficiency, 0)],
        ['Panel max', `${fmt(maxOf(ts.panel_temp_c), 0)} °C`],
        ['Degradation', pct(cfg.solar.degradation, 0)],
      ],
    },
    power: {
      state: `SOC ${pct(frame?.soc ?? r.power.min_soc_seen, 1)} · min ${pct(r.power.min_soc_seen, 1)}`,
      tone: faultTone(r, 'power'),
      metrics: [
        ['Battery', `${fmt(cfg.battery.capacity_wh, 0)} Wh`],
        ['Margin min', `${fmt(minOf(ts.p_margin_w), 0)} W`],
        ['Shed steps', `${r.power.payload_shed_steps}`],
        ['External', `${fmt(cfg.power?.external_supply_w ?? 0, 0)} W`],
      ],
    },
    laser: {
      state: operating ? 'Firing' : 'Idle',
      tone: faultTone(r, 'laser'),
      metrics: [
        ['Optical', `${fmt(r.laser.dla_drive.delivered_optical_power_w + r.laser.cathode.delivered_optical_power_w, 1)} W`],
        ['Electrical', `${fmt(chain.laser_electrical_w, 0)} W`],
        ['Wall plug', pct(cfg.laser.dla_drive.wall_plug_efficiency, 1)],
        ['Rep rate', `${fmt(cfg.laser.dla_drive.rep_rate_hz, 0)} Hz`],
      ],
    },
    source: {
      state: chain.charge_per_bunch_pc > 0 ? 'Emitting' : 'No emission',
      tone: faultTone(r, 'source'),
      metrics: [
        ['Charge', `${fmt(chain.charge_per_bunch_pc, 2)} pC`],
        ['e⁻/bunch', sci(chain.electrons_per_bunch, 2)],
        ['Extraction', `${fmt(cfg.photocathode.extraction_voltage_kv, 0)} kV`],
        ['QE', pct(cfg.photocathode.quantum_efficiency, 2)],
      ],
    },
    dla: {
      state: `${r.dla.n_stages} stages`,
      tone: faultTone(r, 'dla'),
      metrics: [
        ['Final', `${fmt(r.dla.final_energy_mev, 2)} MeV`],
        ['Gain', `${fmt(r.dla.total_gain_mev, 2)} MeV`],
        ['Transmission', pct(r.dla.total_transmission, 1)],
        ['Phase err', `${fmt(cfg.dla.sync_error_deg, 1)}°`],
      ],
    },
    target: {
      state: `${fmt(maxOf(ts.target_temp_c), 0)} °C max`,
      tone: faultTone(r, 'target'),
      metrics: [
        ['Incident', `${fmt(chain.target_energy_mev, 2)} MeV`],
        ['Beam', `${fmt(chain.target_beam_power_w, 3)} W`],
        ['Photons', `${sci(chain.photons_per_s, 2)} s⁻¹`],
        ['Deposited', `${fmt(chain.target_deposited_w, 2)} W`],
      ],
    },
    positron: {
      state: `${sci(chain.pairs_per_s, 2)} pairs/s`,
      tone: faultTone(r, 'positron'),
      metrics: [
        ['Pairs/e⁻', pct(chain.pairs_per_electron, 1)],
        ['Captured', `${sci(chain.captured_per_s, 2)} s⁻¹`],
        ['Moderated', `${sci(chain.moderated_per_s, 2)} s⁻¹`],
        ['Collection', pct(r.collection.collection_efficiency, 1)],
      ],
    },
    trap: {
      state: `${sci(trapNow, 2)} confined`,
      tone: faultTone(r, 'trap'),
      metrics: [
        ['Equilibrium', sci(chain.trap_equilibrium, 2)],
        ['Capacity', sci(chain.trap_capacity, 2)],
        ['Lifetime', `${fmt(chain.trap_lifetime_s, 0)} s`],
        ['Injected', `${sci(chain.trap_injected_per_s, 2)} s⁻¹`],
      ],
    },
    antenna: {
      state: 'TT&C interface',
      tone: 'idle',
      metrics: [
        ['Model', 'not modelled'],
        ['Link', 'control only'],
        ['Evidence', 'E4'],
        ['Direction', 'up / down'],
      ],
    },
    data: {
      state: 'Experiment record',
      tone: 'ok',
      metrics: [
        ['Samples', `${r.meta.n_samples}`],
        ['Compute', `${fmt(r.meta.compute_time_ms, 0)} ms`],
        ['Export', 'CSV / JSON / MD'],
        ['Run', r.meta.simulation_id],
      ],
    },
    downlink: {
      state: 'Ground downlink',
      tone: 'idle',
      metrics: [
        ['Model', 'not modelled'],
        ['Payload', 'mission data'],
        ['Evidence', 'E4/E5'],
        ['Rate', 'n/a'],
      ],
    },
    station: {
      state: 'Command & control',
      tone: 'idle',
      metrics: [
        ['Mode', 'conceptual'],
        ['Uplink', 'commands'],
        ['Downlink', 'telemetry'],
        ['Evidence', 'E4/E5'],
      ],
    },
    earth: {
      state: 'Orbital environment',
      tone: 'ok',
      metrics: [
        ['Altitude', `${fmt(cfg.orbit.altitude_km, 0)} km`],
        ['Period', `${fmt(r.meta.orbit_period_s / 60, 0)} min`],
        ['Beta angle', `${fmt(cfg.orbit.beta_deg, 0)}°`],
        ['Attitude', cfg.orbit.attitude],
      ],
    },
    uplink: {
      state: 'Uplink commands',
      tone: 'idle',
      metrics: [
        ['Model', 'not modelled'],
        ['Payload', 'command set'],
        ['Evidence', 'E4/E5'],
        ['Rate', 'n/a'],
      ],
    },
    thermal: {
      state: `${fmt(maxOf(ts.radiator_temp_c), 0)} °C radiator`,
      tone: faultTone(r, 'thermal'),
      metrics: [
        ['Target max', `${fmt(maxOf(ts.target_temp_c), 0)} °C`],
        ['Radiator', `${fmt(r.thermal.radiator_temperature_c, 0)} °C`],
        ['Heat load', `${fmt(r.thermal.total_heat_load_w, 0)} W`],
        ['Rejection', `${fmt(r.thermal.radiator_rejection_w ?? 0, 0)} W`],
      ],
    },
    radiation: {
      state: `${fmt(chain.brems_escaping_w, 3)} W escaping`,
      tone: 'ok',
      metrics: [
        ['Shield', 'conceptual'],
        ['Photons', `${sci(chain.photons_per_s, 2)} s⁻¹`],
        ['Pair energy', `${fmt(chain.pair_energy_w, 5)} W`],
        ['Evidence', 'E4'],
      ],
    },
    vacuum: {
      state: cfg.environment?.vacuum ? 'Space vacuum' : 'Lab / chamber',
      tone: 'ok',
      metrics: [
        ['Pressure', `${fmt(cfg.environment?.chamber_pressure_pa ?? 0, 0)} Pa`],
        ['Mode', cfg.environment?.mode ?? 'orbital'],
        ['Gravity', cfg.environment?.gravity ? 'yes' : 'microgravity'],
        ['Model', 'boundary only'],
      ],
    },
    diagnostics: {
      state: `${pct(r.dla.total_transmission, 1)} beam retained`,
      tone: 'ok',
      metrics: [
        ['Energy spread', `${fmt(chain.energy_spread_kev, 1)} keV`],
        ['Peak current', `${fmt(chain.peak_bunch_current_a, 3)} A`],
        ['Bunch', `${fmt(cfg.photocathode.bunch_duration_ps, 1)} ps`],
        ['Transport', pct(r.transport.transmission, 1)],
      ],
    },
    avionics: {
      state: `${fmt(mean(ts.p_served_w), 0)} W served average`,
      tone: 'ok',
      metrics: [
        ['Bus voltage', `${fmt(cfg.power.bus_voltage_v, 0)} V`],
        ['Distribution', pct(cfg.power.distribution_efficiency, 0)],
        ['Fixed loads', `${cfg.power.loads.filter((l: any) => l.enabled).length}`],
        ['Payload share', pct(mean(ts.p_payload_w) / Math.max(1, mean(ts.p_served_w)), 1)],
      ],
    },
    attitude: {
      state: cfg.orbit.attitude,
      tone: 'ok',
      metrics: [
        ['Beta angle', `${fmt(cfg.orbit.beta_deg, 0)}°`],
        ['Pointing', cfg.orbit.attitude === 'sun_tracking' ? 'array to Sun' : 'body fixed'],
        ['Model', 'bookkeeping'],
        ['Evidence', 'E4'],
      ],
    },
    distribution: {
      state: `${pct(cfg.power.distribution_efficiency, 0)} bus efficiency`,
      tone: 'ok',
      metrics: [
        ['MPPT', pct(cfg.power.mppt_efficiency, 0)],
        ['DC/DC', pct(cfg.power.dc_dc_efficiency, 0)],
        ['Distribution', pct(cfg.power.distribution_efficiency, 0)],
        ['Bus', `${fmt(cfg.power.bus_voltage_v, 0)} V`],
      ],
    },
    interlocks: {
      state: `${r.faults?.worst_severity ?? 'INFO'} worst`,
      tone: (r.faults?.counts?.CRITICAL ?? 0) > 0 ? 'crit' : (r.faults?.counts?.HIGH ?? 0) > 0 ? 'warn' : 'ok',
      metrics: [
        ['Faults', `${r.faults?.items.length ?? 0}`],
        ['Critical', `${r.faults?.counts?.CRITICAL ?? 0}`],
        ['Shed steps', `${r.power.payload_shed_steps}`],
        ['Response', (r.faults?.items[0]?.response ?? 'MONITOR')],
      ],
    },
  }
}

export function ArchitectureDiagram({
  results,
  selected,
  onSelect,
  view,
  hidden,
}: {
  results: SimResult
  selected: string | null
  onSelect: (id: string) => void
  view: ArchitectureView
  hidden: Set<string>
}) {
  const frame = useFrame()
  const info = useMemo(() => buildInfo(results, frame as Record<string, any> | null), [results, frame])
  const flowView = view === 'flow'

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-line/50 bg-[#02060f]">
        <div className="relative" style={{ width: W, height: H }}>
          <svg className="absolute inset-0" width={W} height={H} aria-hidden>
            <defs>
              {(Object.keys(FLOW_COLORS) as FlowKind[]).map((kind) => (
                <marker
                  key={kind}
                  id={`arrow-${kind}`}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={FLOW_COLORS[kind]} />
                </marker>
              ))}
            </defs>
            <text x={18} y={40} className="fill-slate-400 font-mono" fontSize={9} letterSpacing={2}>
              SPACE SEGMENT
            </text>
            <text x={18} y={302} className="fill-slate-400 font-mono" fontSize={9} letterSpacing={2}>
              GROUND SEGMENT
            </text>
            <text x={18} y={482} className="fill-slate-400 font-mono" fontSize={9} letterSpacing={2}>
              INTERNAL ENGINEERING SUBSYSTEMS
            </text>
            {EDGES.map((edge, i) => {
              const a = nodeById(edge.from)
              const b = nodeById(edge.to)
              const active = isActive(edge.kind, results)
              const color = FLOW_COLORS[edge.kind]
              const control = edge.kind === 'control'
              return (
                <path
                  key={`${edge.from}-${edge.to}-${i}`}
                  d={edgePath(a, b, edge.curve)}
                  fill="none"
                  stroke={color}
                  strokeWidth={flowView ? (control ? 1 : 1.8) : 1}
                  strokeDasharray={control ? '4 4' : flowView ? '7 5' : undefined}
                  markerEnd={`url(#arrow-${edge.kind})`}
                  className={cx(flowView && active && 'flow-dash')}
                  opacity={flowView ? (active ? 0.9 : 0.14) : 0.34}
                />
              )
            })}
          </svg>

          {NODES.map((node) => {
            const n = info[node.id]
            if (!n) return null
            const isSelected = selected === node.id
            const isHidden = hidden.has(node.id)
            const metrics = flowView ? n.metrics : n.metrics.slice(0, node.group === 'internal' ? 1 : 2)
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelect(node.id)}
                className={cx(
                  'absolute rounded-lg border bg-[#071120]/95 text-left transition-all',
                  isSelected
                    ? 'border-cyan shadow-[0_0_0_1px_rgba(69,230,255,0.55),0_0_18px_rgba(69,230,255,0.18)]'
                    : 'border-line/80 hover:border-cyan/50',
                  isHidden && 'opacity-15',
                )}
                style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
              >
                <div className="flex items-center justify-between px-2 pt-1.5">
                  <span className="font-mono text-[8px] uppercase tracking-wider text-muted">{node.code}</span>
                  <span className="flex items-center gap-1">
                    {n.tone === 'crit' && <AlertTriangle size={9} className="text-danger" />}
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: TONE_COLOR[n.tone] }} />
                  </span>
                </div>
                <p className="px-2 text-[10px] font-medium leading-tight text-slate-100">{node.name}</p>
                <p className="px-2 font-mono text-[8px] leading-tight text-cyan/80">{n.state}</p>
                <div className="mt-1 space-y-0.5 px-2">
                  {metrics.map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-1">
                      <span className="truncate text-[7.5px] uppercase tracking-wide text-muted/80">{k}</span>
                      <span className="shrink-0 font-mono text-[8px] text-slate-300">{v}</span>
                    </div>
                  ))}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {(Object.keys(FLOW_COLORS) as FlowKind[]).map((kind) => (
          <span key={kind} className="flex items-center gap-1.5 text-[9px] text-muted">
            <span className="inline-block h-0.5 w-5 rounded" style={{ background: FLOW_COLORS[kind] }} />
            {FLOW_LABELS[kind]}
          </span>
        ))}
        <span className="ml-auto font-mono text-[9px] text-muted/60">
          {flowView ? 'animated lines follow solved subsystem state' : 'select a block for configuration and diagnostics'}
        </span>
      </div>
    </div>
  )
}
