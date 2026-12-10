import { Atom, Gauge, Lightbulb, Waves } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ModuleScene } from '../spacecraft/MiniScenes'
import { AXIS_COLOR, AXIS_STYLE, GRID_COLOR } from '../components/charts'
import {
  Badge,
  Callout,
  DataTable,
  EvidenceChip,
  FidelityChip,
  KeyValue,
  MetricGrid,
  PageHeader,
  Panel,
  ParamSlider,
  Stat,
} from '../components/ui'

export default function ElectronSource() {
  const { results } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { photoemission: pe, gun, chain, laser } = results
  const operating = frame?.payload_operating ?? true
  const barrier = [
    { name: 'Photon', value: pe.photon_energy_ev, color: '#45e6ff' },
    { name: 'Work fn', value: pe.work_function_ev, color: '#ff9b6b' },
    { name: 'Max K', value: pe.max_photoelectron_kinetic_ev, color: '#4fe3b0' },
  ]
  const injectionLoss = pe.electrons_per_bunch - gun.injected_charge_per_bunch_c / 1.602176634e-19

  return (
    <>
      <PageHeader
        eyebrow="Particle source / photocathode"
        title="Electron source"
        description="A 266 nm laser pulse drives photoemission from a CsK2Sb-class cathode. The Einstein threshold, charge per bunch, peak current, and extraction energy are computed; QE and effective work function remain assumptions."
        evidence={PAGE_EVIDENCE.electron}
      >
        <Badge tone={operating ? 'mint' : 'neutral'}>{operating ? 'Laser firing' : 'Idle frame'}</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5" title="Photocathode drive" subtitle="Schematic of cathode laser, target, and extraction gap">
          <ModuleScene variant="laser" height={270} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Bunch charge" value={fmt(pe.charge_per_bunch_pc, 2)} unit="pC" tone="cyan" />
            <Stat label="Electrons / bunch" value={sci(pe.electrons_per_bunch, 3)} tone="mint" />
            <Stat label="Peak current" value={fmt(pe.peak_current_a, 2)} unit="A" tone="amber" />
            <Stat label="Extraction" value={fmt(gun.initial_energy_mev * 1000, 0)} unit="keV" tone="violet" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={pe.fidelity} />
            <EvidenceChip label={pe.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-7">
          <MetricGrid cols={3}>
            <Stat
              label="Photon energy"
              value={fmt(pe.photon_energy_ev, 3)}
              unit="eV"
              tone="cyan"
              hint={`${fmt(pe.wavelength_nm, 0)} nm · hc/λ`}
            />
            <Stat
              label="Threshold margin"
              value={fmt(pe.photon_energy_ev - pe.work_function_ev, 3)}
              unit="eV"
              tone={pe.photon_energy_ev > pe.work_function_ev ? 'mint' : 'danger'}
              hint="E_photon − work function"
            />
            <Stat
              label="Max photoelectron K"
              value={fmt(pe.max_photoelectron_kinetic_ev, 3)}
              unit="eV"
              tone="mint"
              hint="ideal Einstein maximum"
            />
            <Stat label="Injection efficiency" value={pct(chain.injection_efficiency, 1)} tone="amber" hint="configured funnel acceptance" />
            <Stat
              label="Average current"
              value={sci(gun.average_current_a, 2)}
              unit="A"
              tone="cyan"
              hint={`${fmt(chain.rep_rate_hz / 1000, 1)} kHz`}
            />
            <Stat label="Child–Langmuir limit" value={fmt(gun.child_langmuir_limit_a, 2)} unit="A" tone="violet" hint="1D planar space-charge estimate" />
          </MetricGrid>

          <Panel title="Photoelectric energy balance" subtitle="The cathode emits only when photon energy exceeds the work function.">
            <div className="h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barrier} layout="vertical" margin={{ top: 8, right: 24, bottom: 4, left: 4 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" horizontal={false} />
                  <XAxis type="number" tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }} stroke={GRID_COLOR} tickFormatter={(v) => `${fmt(v, 1)} eV`} />
                  <YAxis type="category" dataKey="name" tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }} stroke={GRID_COLOR} width={56} />
                  <Tooltip
                    contentStyle={{ background: '#050c17', border: '1px solid #16283f', borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number) => [`${fmt(v, 3)} eV`, 'Energy']}
                  />
                  <Bar dataKey="value" radius={[0, 3, 3, 0]} barSize={22}>
                    {barrier.map((b) => (
                      <Cell key={b.name} fill={b.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 rounded-lg border border-line/60 bg-void/40 p-3 font-mono text-[11px] text-slate-300">
              E<sub>photon</sub> = hc/λ = {fmt(pe.photon_energy_ev, 3)} eV &nbsp;·&nbsp; K<sub>max</sub> = E<sub>photon</sub> − φ ={' '}
              {fmt(pe.max_photoelectron_kinetic_ev, 3)} eV &nbsp;·&nbsp; N<sub>e</sub> = (E<sub>pulse</sub>/E<sub>photon</sub>) QE
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Source performance" subtitle="Reduced-order bookkeeping at the cathode and extraction gap">
          <DataTable
            headers={['Quantity', 'Value', 'Basis']}
            rows={[
              ['Laser wavelength', `${fmt(pe.wavelength_nm, 1)} nm`, 'E3 photon energy'],
              ['Effective work function', `${fmt(pe.work_function_ev, 2)} eV`, 'E4 material assumption'],
              ['Quantum efficiency', pct(results.config.photocathode.quantum_efficiency, 2), 'E4 effective QE'],
              ['Photons per pulse', sci(pe.photons_per_pulse, 3), 'pulse energy / photon energy'],
              ['Electrons per bunch', sci(pe.electrons_per_bunch, 3), 'photons × QE'],
              ['Charge per bunch', `${fmt(pe.charge_per_bunch_pc, 3)} pC`, 'N_e × e'],
              ['Injected charge', `${fmt(gun.injected_charge_per_bunch_pc, 3)} pC`, `× ${pct(chain.injection_efficiency, 0)} capture`],
              ['Initial kinetic energy', `${fmt(gun.initial_energy_mev * 1000, 1)} keV`, 'extraction + photoemission'],
              ['Initial energy spread', `${fmt(gun.initial_energy_spread_ev, 0)} eV`, 'E4 assumption'],
              ['Source beam power', `${fmt(gun.beam_power_at_source_w * 1e3, 3)} mW`, 'average current × energy'],
              ['Bunch duration', `${fmt(pe.bunch_duration_ps, 1)} ps`, 'E4 pulse duration'],
              ['Peak current', `${fmt(pe.peak_current_a, 2)} A`, 'charge / duration'],
            ]}
            dense
          />
          {injectionLoss > 0 && (
            <p className="mt-2 text-[10px] text-muted">
              {sci(injectionLoss, 2)} electrons per bunch are lost to the configured injection acceptance ({pct(1 - chain.injection_efficiency, 1)}).
            </p>
          )}
        </Panel>

        <Panel className="xl:col-span-5" title="Tune the source">
          <div className="space-y-2">
            <ParamSlider path="laser.cathode.wavelength_nm" label="Drive wavelength" min={220} max={400} step={2} unit="nm" />
            <ParamSlider path="photocathode.work_function_ev" label="Effective work function" min={1.2} max={3.5} step={0.05} unit="eV" digits={2} />
            <ParamSlider path="photocathode.quantum_efficiency" label="Quantum efficiency" min={0.001} max={0.1} step={0.001} unit="frac" digits={3} />
            <ParamSlider path="photocathode.extraction_voltage_kv" label="Extraction voltage" min={50} max={500} step={5} unit="kV" />
            <ParamSlider path="photocathode.bunch_duration_ps" label="Bunch duration" min={0.5} max={10} step={0.5} unit="ps" digits={1} />
            <ParamSlider path="photocathode.injection_efficiency" label="Injection acceptance" min={0.5} max={1} step={0.01} unit="frac" digits={2} />
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Evidence and limitations" tone="amber">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <Lightbulb size={12} /> Model
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{pe.note}</p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <Gauge size={12} /> Checks
              </p>
              <KeyValue
                rows={[
                  { label: 'Threshold met', value: pe.threshold_met ? 'yes' : 'no' },
                  { label: 'Charge consistency', value: `${fmt(pe.charge_per_bunch_pc / (pe.electrons_per_bunch * 1.602176634e-7), 3)}` },
                  { label: 'Child limit > peak', value: gun.child_langmuir_limit_a > pe.peak_current_a ? 'yes' : 'no' },
                ]}
              />
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <Waves size={12} /> Caveats
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[10px] leading-relaxed text-muted">
                <li>Constant effective QE; no surface lifetime, field, or wavelength dependence.</li>
                <li>No space-charge, emittance, or cathode-laser shaping simulation.</li>
                <li>Extraction is an effective voltage gain, not an electrostatic solve.</li>
              </ul>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
