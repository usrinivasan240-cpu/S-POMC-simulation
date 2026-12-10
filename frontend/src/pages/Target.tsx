import { Crosshair, Flame, Radiation, Waves } from 'lucide-react'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE } from '../lib/scenarios'
import { ModuleScene } from '../spacecraft/MiniScenes'
import { ThresholdSpectrum } from '../components/charts'
import {
  Badge,
  Callout,
  EvidenceChip,
  FidelityChip,
  KeyValue,
  MetricGrid,
  PageHeader,
  Panel,
  ParamSlider,
  Stat,
} from '../components/ui'

export default function Target() {
  const { results } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { bremsstrahlung: b, chain, thermal } = results
  const targetLedger = results.ledgers.energy.items.filter((i) => ['target_deposited', 'brems_escaping', 'pair_energy'].includes(i.id))

  return (
    <>
      <PageHeader
        eyebrow="Conversion / tungsten bremsstrahlung target"
        title="Tungsten target"
        description="A thick-target Kramers spectrum converts electron kinetic energy into forward photons. The radiative fraction, escape fraction, and target thickness are scenario assumptions, not measured performance."
        evidence={PAGE_EVIDENCE.target}
      >
        <Badge tone="amber">{fmt(b.target_thickness_mm, 1)} mm W</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4" title="Electron-to-photon conversion" subtitle="Schematic shower and pair production cone">
          <ModuleScene variant="target" height={280} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Beam energy" value={fmt(b.electron_energy_mev, 2)} unit="MeV" tone="cyan" />
            <Stat label="Photons / e⁻" value={fmt(b.photons_per_electron, 2)} tone="amber" />
            <Stat label="Above threshold" value={fmt(b.photons_above_pair_threshold_per_electron, 3)} unit="per e⁻" tone="mint" />
            <Stat label="Target heat" value={fmt(thermal.components.target_deposited_w, 2)} unit="W" tone="danger" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <FidelityChip value={b.fidelity} />
            <EvidenceChip label={b.evidence} />
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-8">
          <MetricGrid cols={4}>
            <Stat label="Radiation length" value={fmt(b.radiation_length_mm, 2)} unit="mm" tone="violet" hint={`${fmt(b.density_g_cm3, 2)} g/cm³ W`} />
            <Stat label="t / X₀" value={fmt(b.t_over_x0, 3)} tone="cyan" hint={`${fmt(b.target_thickness_mm, 1)} mm / ${fmt(b.radiation_length_mm, 2)} mm`} />
            <Stat label="Radiated energy" value={pct(b.radiated_fraction_of_beam_energy, 1)} tone="amber" hint="fraction of beam energy" />
            <Stat label="Deposited heat" value={pct(b.deposited_fraction_of_beam_energy, 1)} tone="danger" hint="fraction left in target" />
          </MetricGrid>

          <Panel title="Bremsstrahlung spectrum" subtitle="Kramers shape dN/dE ∝ (1/E)(1 − E/E₀), normalized to the radiative energy fraction.">
            <ThresholdSpectrum spectrum={b.spectrum} threshold={b.pair_threshold_mev} height={300} />
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone="cyan">E₀ = {fmt(b.electron_energy_mev, 2)} MeV</Badge>
              <Badge tone="amber">mean photon {fmt(b.mean_photon_energy_mev, 2)} MeV</Badge>
              <Badge tone="mint">{fmt(b.photons_above_pair_threshold_per_electron, 3)} γ &gt; threshold / e⁻</Badge>
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-7" title="Photon and energy bookkeeping" subtitle="Rates are conditional on the payload operating period.">
          <KeyValue
            rows={[
              { label: 'Electrons reaching target', value: `${sci(chain.electrons_target_per_s, 3)} s⁻¹` },
              { label: 'Total photons emitted', value: `${sci(chain.photons_per_s, 3)} s⁻¹` },
              { label: 'Photons above 1.022 MeV', value: `${sci(chain.photons_above_threshold_per_s, 3)} s⁻¹` },
              { label: 'Average photon energy', value: `${fmt(b.mean_photon_energy_mev, 3)} MeV` },
              { label: 'Radiative share (assumed)', value: pct(b.radiative_share, 0) },
              { label: 'Beam power at target', value: `${fmt(chain.target_beam_power_w, 4)} W` },
              { label: 'Target deposited power', value: `${fmt(chain.target_deposited_w, 4)} W` },
              { label: 'Escaping bremsstrahlung', value: `${fmt(chain.brems_escaping_w, 4)} W` },
              { label: 'Pair-channel power', value: `${fmt(chain.pair_energy_w, 5)} W` },
            ]}
          />
        </Panel>

        <Panel className="xl:col-span-5" title="Target thermal state" tone="mint">
          <div className="mb-3 grid grid-cols-2 gap-2">
            <Stat label="Target temperature" value={fmt(frame?.target_temp_c ?? results.timeseries.target_temp_c[0], 1)} unit="°C" tone="amber" />
            <Stat label="Heat load" value={fmt(thermal.components.target_deposited_w, 2)} unit="W" tone="danger" />
          </div>
          <KeyValue
            rows={[
              { label: 'Density', value: `${fmt(b.density_g_cm3, 2)} g/cm³` },
              { label: 'X₀ (mass)', value: `${fmt(b.radiation_length_g_cm2, 2)} g/cm²` },
              { label: 'Target emissivity', value: pct(results.config.target.emissivity, 0) },
              { label: 'Thermal mass', value: `${fmt(results.config.target.thermal_mass_j_k, 0)} J/K` },
              { label: 'Conductance to bus', value: `${fmt(results.config.target.conductance_w_k, 2)} W/K` },
              { label: 'Environment', value: `${fmt(results.config.target.environment_temp_c, 0)} °C` },
            ]}
          />
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            Lumped target node with radiation and a conductance link. No beam-spot power density, melting, sputtering, or
            activation analysis is performed.
          </p>
        </Panel>

        <Panel className="xl:col-span-12" title="Tune the conversion model">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <ParamSlider path="target.thickness_mm" label="Target thickness" min={0.2} max={8} step={0.1} unit="mm" digits={1} />
            <ParamSlider path="target.radiative_share" label="Radiative share" min={0.2} max={0.9} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="target.density_g_cm3" label="Target density" min={8} max={22} step={0.25} unit="g/cm³" digits={2} />
            <ParamSlider path="target.radiation_length_g_cm2" label="Radiation length X₀" min={4} max={12} step={0.1} unit="g/cm²" digits={2} />
            <ParamSlider path="target.photon_escape_fraction" label="Photon escape fraction" min={0.2} max={1} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="target.emissivity" label="Thermal emissivity" min={0.05} max={0.95} step={0.01} unit="frac" digits={2} />
            <ParamSlider path="target.thermal_mass_j_k" label="Target thermal mass" min={50} max={2000} step={10} unit="J/K" />
            <ParamSlider path="target.conductance_w_k" label="Conductance to bus" min={0.05} max={5} step={0.05} unit="W/K" digits={2} />
          </div>
        </Panel>

        <Panel className="xl:col-span-12" title="Ledger entries and caveats" tone="amber">
          <div className="grid gap-3 lg:grid-cols-3">
            <div>
              <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <Radiation size={12} /> Energy ledger
              </p>
              <div className="space-y-1.5">
                {targetLedger.map((i) => (
                  <div key={i.id} className="rounded border border-line/50 bg-void/30 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-300">{i.label}</span>
                      <span className="font-mono text-[10px] text-cyan">{fmt(i.value_j, 4)} J</span>
                    </div>
                    <EvidenceChip label={i.evidence} compact />
                  </div>
                ))}
              </div>
            </div>
            <div className="lg:col-span-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <Callout tone="info" title="Modelled">
                  Kramers spectral shape, thick-target radiative fraction, exponential pair probability, photon escape,
                  lumped target heating, and all downstream rate bookkeeping.
                </Callout>
                <Callout tone="warn" title="Not modelled">
                  Full electromagnetic shower, angular distribution, self-absorption, photoneutron activation, thermal
                  stress, or radiation damage. A real design needs a Monte Carlo transport study.
                </Callout>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone="cyan">model: {b.model}</Badge>
                <Badge tone="neutral">{b.n_bins} spectral bins</Badge>
                <Badge tone="amber">threshold {fmt(b.pair_threshold_mev, 4)} MeV</Badge>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
