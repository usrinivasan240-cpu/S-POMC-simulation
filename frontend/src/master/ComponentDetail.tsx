import { Crosshair, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import type { SimResult } from '../types'
import { useFrame } from '../state/SimulationContext'
import { Badge, EvidenceChip, FidelityChip, KeyValue, Panel, ParamSlider } from '../components/ui'
import { NODES, SUBSYSTEM_BY_NODE, buildInfo } from './ArchitectureDiagram'
import { CUTAWAY_MODULES } from './MasterCutaway'
import { to3D } from './selection'
import { fmt } from '../lib/format'

interface DetailField {
  path: string
  label: string
  min: number
  max: number
  step: number
  unit?: string
  digits?: number
}

const DETAIL_FIELDS: Record<string, DetailField[]> = {
  solar: [
    { path: 'solar.area_m2', label: 'Array area', min: 1, max: 30, step: 0.5, unit: 'm²', digits: 1 },
    { path: 'solar.efficiency', label: 'PV efficiency', min: 0.1, max: 0.45, step: 0.01, unit: 'frac', digits: 2 },
    { path: 'solar.degradation', label: 'Degradation', min: 0.5, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  power: [
    { path: 'battery.capacity_wh', label: 'Battery capacity', min: 200, max: 8000, step: 100, unit: 'Wh' },
    { path: 'battery.initial_soc', label: 'Initial SOC', min: 0.1, max: 1, step: 0.01, unit: 'frac', digits: 2 },
    { path: 'power.distribution_efficiency', label: 'Distribution efficiency', min: 0.7, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  laser: [
    { path: 'laser.dla_drive.pulse_energy_mj', label: 'Drive pulse energy', min: 0.05, max: 5, step: 0.05, unit: 'mJ', digits: 2 },
    { path: 'laser.dla_drive.rep_rate_hz', label: 'Repetition rate', min: 100, max: 20000, step: 100, unit: 'Hz' },
    { path: 'laser.dla_drive.wall_plug_efficiency', label: 'Wall-plug efficiency', min: 0.005, max: 0.2, step: 0.005, unit: 'frac', digits: 3 },
  ],
  source: [
    { path: 'photocathode.quantum_efficiency', label: 'Quantum efficiency', min: 0.0005, max: 0.1, step: 0.0005, unit: 'frac', digits: 4 },
    { path: 'photocathode.extraction_voltage_kv', label: 'Extraction voltage', min: 20, max: 500, step: 5, unit: 'kV' },
    { path: 'photocathode.injection_efficiency', label: 'Injection efficiency', min: 0.2, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  dla: [
    { path: 'dla.stages', label: 'Stage count', min: 1, max: 200, step: 1 },
    { path: 'dla.accelerating_field_mv_m', label: 'Accelerating field', min: 100, max: 2000, step: 10, unit: 'MV/m' },
    { path: 'dla.interaction_length_um', label: 'Interaction length', min: 10, max: 500, step: 5, unit: 'µm' },
    { path: 'dla.stage_transmission', label: 'Stage transmission', min: 0.5, max: 1, step: 0.001, unit: 'frac', digits: 3 },
  ],
  target: [
    { path: 'target.thickness_mm', label: 'Target thickness', min: 0.2, max: 8, step: 0.1, unit: 'mm', digits: 1 },
    { path: 'target.radiative_share', label: 'Radiative share', min: 0.2, max: 0.9, step: 0.01, unit: 'frac', digits: 2 },
    { path: 'target.photon_escape_fraction', label: 'Photon escape', min: 0.2, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  positron: [
    { path: 'pair_production.rise_scale_mev', label: 'Pair turn-on scale', min: 0.1, max: 4, step: 0.1, unit: 'MeV', digits: 1 },
    { path: 'positron.collection.efficiency', label: 'Collection efficiency', min: 0.01, max: 0.9, step: 0.01, unit: 'frac', digits: 2 },
    { path: 'positron.collection.transport_efficiency', label: 'Transport efficiency', min: 0.1, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  trap: [
    { path: 'positron.trap.capacity', label: 'Trap capacity', min: 1e6, max: 1e9, step: 1e6, unit: 'e⁺' },
    { path: 'positron.trap.lifetime_s', label: 'Confinement lifetime', min: 10, max: 5000, step: 10, unit: 's' },
    { path: 'positron.trap.injection_efficiency', label: 'Injection efficiency', min: 0.05, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  thermal: [
    { path: 'thermal.radiator_area_m2', label: 'Radiator area', min: 1, max: 20, step: 0.5, unit: 'm²', digits: 1 },
    { path: 'thermal.radiator_emissivity', label: 'Radiator emissivity', min: 0.5, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  attitude: [{ path: 'orbit.beta_deg', label: 'Solar beta angle', min: 0, max: 89, step: 1, unit: '°' }],
  diagnostics: [
    { path: 'transport.transmission_efficiency', label: 'Transport efficiency', min: 0.3, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  distribution: [
    { path: 'power.mppt_efficiency', label: 'MPPT efficiency', min: 0.8, max: 1, step: 0.01, unit: 'frac', digits: 2 },
    { path: 'power.dc_dc_efficiency', label: 'DC/DC efficiency', min: 0.8, max: 1, step: 0.01, unit: 'frac', digits: 2 },
  ],
  interlocks: [
    { path: 'simulation.payload_min_soc', label: 'Payload min SOC', min: 0.1, max: 0.8, step: 0.01, unit: 'frac', digits: 2 },
  ],
}

const EVIDENCE_BY_NODE: Record<string, string> = {
  sun: 'environment',
  solar: 'solar',
  power: 'power',
  laser: 'laser',
  source: 'photoemission',
  dla: 'dla',
  target: 'target',
  positron: 'pair',
  trap: 'trap',
  thermal: 'thermal',
  radiation: 'target',
  vacuum: 'environment',
  diagnostics: 'transport',
  avionics: 'power',
  attitude: 'environment',
  distribution: 'power',
  interlocks: 'power',
}

export function ComponentDetail({ selected, results }: { selected: string; results: SimResult }) {
  const frame = useFrame()
  const node = NODES.find((n) => n.id === selected)
  const module = CUTAWAY_MODULES.find((m) => m.id === to3D(selected))
  const info = buildInfo(results, frame as Record<string, any> | null)[selected]
  if (!node) return null

  const subsystem = SUBSYSTEM_BY_NODE[selected]
  const relevantFaults = (results.faults?.items ?? []).filter(
    (f) => f.subsystem === subsystem || (selected === 'positron' && f.subsystem.startsWith('positron')),
  )
  const evidenceId = EVIDENCE_BY_NODE[selected]
  const evidence = results.evidence.subsystems.find((s) => s.id === evidenceId)

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <Crosshair size={13} className="text-cyan" /> {node.code} · {node.name}
        </span>
      }
      subtitle="Component configuration and live diagnostics, shared by the 2D architecture and the 3D cutaway."
      actions={
        <div className="flex items-center gap-1.5">
          {module && <Badge tone="neutral">3D {module.code}</Badge>}
          {info && <Badge tone={info.tone === 'crit' ? 'danger' : info.tone === 'warn' ? 'amber' : 'mint'}>{info.state}</Badge>}
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <div>
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
            <Crosshair size={11} /> Live diagnostics
          </p>
          <KeyValue rows={(info?.metrics ?? []).map(([label, value]) => ({ label, value }))} />
        </div>

        <div>
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
            <SlidersHorizontal size={11} /> Configuration
          </p>
          {DETAIL_FIELDS[selected]?.length ? (
            <div className="space-y-2">
              {DETAIL_FIELDS[selected].map((field) => (
                <ParamSlider key={field.path} {...field} />
              ))}
            </div>
          ) : (
            <p className="text-[10px] leading-relaxed text-muted">
              No dedicated editable parameters for this block. It is an interface, bookkeeping or boundary node;
              values are inherited from the environment and the shared bus configuration.
            </p>
          )}
        </div>

        <div>
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
            <TriangleAlert size={11} /> Faults and evidence
          </p>
          {evidence && (
            <div className="mb-2 rounded border border-line/50 bg-void/30 p-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[10px] text-slate-200">{evidence.name}</span>
                <FidelityChip value={evidence.fidelity} />
              </div>
              <p className="mt-1 text-[9px] leading-relaxed text-muted">{evidence.evidence}</p>
            </div>
          )}
          {relevantFaults.length ? (
            <div className="space-y-1">
              {relevantFaults.slice(0, 4).map((f) => (
                <div key={`${f.id}-${f.variable}`} className="rounded border border-line/50 bg-void/30 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-200">
                      <span className="mr-1 font-mono text-[8px] text-muted">{f.id}</span>
                      {f.name}
                    </span>
                    <EvidenceChip label={f.severity} compact />
                  </div>
                  <p className="mt-0.5 font-mono text-[8px] text-muted">
                    {f.variable} = {fmt(f.actual, 4)} (limit {fmt(f.threshold, 4)}) · {f.response}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-muted">No active fault is attributed to this subsystem.</p>
          )}
        </div>
      </div>
    </Panel>
  )
}
