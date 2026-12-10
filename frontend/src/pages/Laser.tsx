import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Flame, Gauge, Zap } from 'lucide-react'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, kwh, pct, sci } from '../lib/format'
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

export default function Laser() {
  const { results } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { laser, chain, thermal } = results
  const cathode = laser.cathode
  const drive = laser.dla_drive
  const operating = frame?.payload_operating ?? true

  const barData = [
    { name: 'Cathode', electrical: cathode.electrical_power_w, optical: cathode.average_optical_power_w, color: '#45e6ff' },
    { name: 'DLA drive', electrical: drive.electrical_power_w, optical: drive.average_optical_power_w, color: '#ffb648' },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Power subsystem / ultrafast lasers"
        title="Laser system"
        description="Two laser channels are bookkept separately: a 266 nm photocathode drive and a 2 µm DLA drive. Pulse energy, repetition rate, transmission, wall-plug efficiency, and thermal load are explicit."
        evidence={PAGE_EVIDENCE.laser}
      >
        <Badge tone={operating ? 'mint' : 'neutral'}>{operating ? 'Firing while payload on' : 'Idle in this frame'}</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5" title="Optical train" subtitle="Schematic only — no beam propagation or damage model">
          <ModuleScene variant="laser" height={280} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Total electrical" value={fmt(laser.total_electrical_power_w, 1)} unit="W" tone="cyan" />
            <Stat label="Delivered optical" value={fmt(laser.total_optical_power_w, 2)} unit="W" tone="mint" />
            <Stat label="Wall-plug" value={pct(laser.total_optical_power_w / laser.total_electrical_power_w, 2)} tone="amber" />
            <Stat label="Waste heat" value={fmt(laser.total_thermal_load_w, 0)} unit="W" tone="danger" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={laser.fidelity} />
            <EvidenceChip label={laser.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-7">
          <MetricGrid cols={4}>
            <Stat label="Repetition rate" value={fmt(laser.rep_rate_hz / 1000, 1)} unit="kHz" tone="cyan" hint="both channels" />
            <Stat label="Drive pulse" value={fmt(drive.pulse_energy_mj, 2)} unit="mJ" tone="amber" hint={`${fmt(drive.pulse_duration_ps, 1)} ps`} />
            <Stat label="Drive peak power" value={fmt(drive.peak_power_w / 1e9, 2)} unit="GW" tone="danger" hint="pulse energy / duration" />
            <Stat label="Cathode pulse" value={fmt(cathode.pulse_energy_nj, 1)} unit="nJ" tone="cyan" hint={`${fmt(cathode.wavelength_nm, 0)} nm`} />
          </MetricGrid>

          <Panel title="Channel power accounting" subtitle="Electrical input versus delivered optical average power">
            <div className="h-[230px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="name" tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }} stroke={GRID_COLOR} />
                  <YAxis tick={{ ...AXIS_STYLE, fill: AXIS_COLOR }} stroke={GRID_COLOR} tickFormatter={(v) => fmt(v, 0)} width={48} />
                  <Tooltip
                    contentStyle={{ background: '#050c17', border: '1px solid #16283f', borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number, name: string) => [`${fmt(v, 2)} W`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'Cascadia Code, monospace' }} />
                  <Bar dataKey="electrical" name="Electrical" fill="#243b57" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="optical" name="Optical" fill="#45e6ff" radius={[3, 3, 0, 0]}>
                    {barData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Callout tone="info">
              At {pct(cathode.wall_plug_efficiency, 0)} wall-plug efficiency, the DLA channel alone draws{' '}
              <span className="font-mono text-cyan">{fmt(drive.electrical_power_w, 0)} W</span>. This is the dominant
              payload load and is included in the power simulation.
            </Callout>
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Channel parameters">
          <DataTable
            headers={['Parameter', 'Cathode channel', 'DLA drive channel']}
            rows={[
              ['Wavelength', `${fmt(cathode.wavelength_nm, 0)} nm`, `${fmt(drive.wavelength_nm / 1000, 2)} µm`],
              ['Pulse energy', `${fmt(cathode.pulse_energy_nj, 2)} nJ`, `${fmt(drive.pulse_energy_mj, 2)} mJ`],
              ['Pulse duration', `${fmt(cathode.pulse_duration_ps, 1)} ps`, `${fmt(drive.pulse_duration_ps, 1)} ps`],
              ['Repetition rate', `${fmt(cathode.rep_rate_hz / 1000, 1)} kHz`, `${fmt(drive.rep_rate_hz / 1000, 1)} kHz`],
              ['Photons per pulse', sci(cathode.photons_per_pulse, 3), sci(drive.photons_per_pulse, 3)],
              ['Average optical', `${fmt(cathode.average_optical_power_mw, 3)} mW`, `${fmt(drive.average_optical_power_w, 2)} W`],
              ['Peak power', `${fmt(cathode.peak_power_w / 1e3, 1)} kW`, `${fmt(drive.peak_power_w / 1e9, 2)} GW`],
              ['Wall-plug efficiency', pct(cathode.wall_plug_efficiency, 1), pct(drive.wall_plug_efficiency, 1)],
              ['Transmission', pct(cathode.transmission, 0), pct(drive.transmission, 0)],
              ['Thermal load', `${fmt(cathode.thermal_load_w, 3)} W`, `${fmt(drive.thermal_load_w, 0)} W`],
              ['Fidelity', cathode.fidelity, drive.fidelity],
            ]}
            dense
          />
        </Panel>

        <Panel className="xl:col-span-5" title="Tune the laser model">
          <div className="space-y-2">
            <ParamSlider path="laser.dla_drive.pulse_energy_mj" label="DLA drive pulse energy" min={0.2} max={5} step={0.05} unit="mJ" digits={2} />
            <ParamSlider path="laser.cathode.pulse_energy_nj" label="Cathode pulse energy" min={0.5} max={20} step={0.5} unit="nJ" digits={1} />
            <ParamSlider path="laser.dla_drive.wall_plug_efficiency" label="Wall-plug efficiency" min={0.005} max={0.1} step={0.005} unit="frac" digits={3} />
            <ParamSlider path="laser.dla_drive.rep_rate_hz" label="Repetition rate" min={1000} max={50000} step={1000} unit="Hz" />
            <ParamSlider path="photocathode.quantum_efficiency" label="Cathode quantum efficiency" min={0.001} max={0.1} step={0.001} unit="frac" digits={3} />
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            Editing any value marks the scenario custom and triggers a new solve. Laser-energy limits propagate to the DLA
            stage gain automatically.
          </p>
        </Panel>

        <Panel className="xl:col-span-12" title="Energy and thermal coupling" tone="amber">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
                <Zap size={11} /> Beam energy
              </p>
              <p className="mt-1 font-mono text-lg text-cyan">{fmt(chain.final_electron_energy_mev, 2)} MeV</p>
              <p className="text-[10px] text-muted">from {fmt(chain.total_dla_gain_mev, 2)} MeV of gain</p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
                <Gauge size={11} /> Energy constraint
              </p>
              <p className="mt-1 text-xs text-slate-200">{results.dla.energy_limited ? 'Laser-energy limited' : 'Below available pulse energy'}</p>
              <p className="text-[10px] text-muted">
                requested {fmt(results.dla.requested_bunch_gain_j * 1e3, 3)} mJ / bunch · available{' '}
                {fmt(results.dla.available_bunch_energy_j * 1e3, 3)} mJ
              </p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">
                <Flame size={11} /> Waste heat
              </p>
              <p className="mt-1 font-mono text-lg text-danger">{fmt(laser.total_thermal_load_w, 0)} W</p>
              <p className="text-[10px] text-muted">added to the lumped radiator load</p>
            </div>
            <div className="rounded-lg border border-line/50 bg-void/30 p-3">
              <p className="font-mono text-[9px] uppercase tracking-wider text-muted">Optical energy over window</p>
              <p className="mt-1 font-mono text-lg text-mint">
                {kwh((laser.total_optical_power_w * results.meta.payload_operating_time_s) / 1)}
              </p>
              <p className="text-[10px] text-muted">conditional on payload duty cycle · {fmt(thermal.components.laser_waste_w, 0)} W average waste</p>
            </div>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            The laser model is analytical bookkeeping. It does not model gain media, thermal lensing, damage thresholds,
            timing synchronization, or pulse-front distortion. Those omissions can change real performance by orders of
            magnitude and are outside this baseline.
          </p>
        </Panel>
      </div>
    </>
  )
}
