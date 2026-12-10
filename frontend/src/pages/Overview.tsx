import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Atom,
  CircleCheck,
  Crosshair,
  Gauge,
  Satellite,
  Settings2,
  ShieldAlert,
  Sparkles,
  SunMedium,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import { useFrame, useSim } from '../state/SimulationContext'
import { fmt, pct, sci } from '../lib/format'
import { PAGE_EVIDENCE, SCENARIOS } from '../lib/scenarios'
import { SpacecraftThumb } from '../spacecraft/SpacecraftScene'
import { TimeSeriesChart } from '../components/charts'
import { Badge, Callout, EvidenceChip, FidelityChip, KeyValue, MetricGrid, PageHeader, Panel, Stat, cx } from '../components/ui'
import { ScenarioSwitch } from '../components/ScenarioSwitch'

const ChainStep = ({
  label,
  value,
  unit,
  color,
  to,
}: {
  label: string
  value: string
  unit?: string
  color: string
  to: string
}) => (
  <Link
    to={to}
    className="group flex min-w-[118px] flex-1 flex-col gap-1 rounded-lg border border-line/60 bg-navy/50 p-2.5 transition hover:border-cyan/40 hover:bg-cyan/[0.04]"
  >
    <span className="font-mono text-[9px] uppercase tracking-wider text-muted">{label}</span>
    <span className="font-mono text-sm font-semibold" style={{ color }}>
      {value}
    </span>
    {unit && <span className="text-[9px] text-muted/70">{unit}</span>}
    <ArrowRight size={11} className="mt-auto self-end text-muted/40 transition group-hover:translate-x-0.5 group-hover:text-cyan" />
  </Link>
)

export default function Overview() {
  const { results, scenarioId } = useSim()
  const frame = useFrame()
  if (!results) return null
  const { chain, meta, power } = results
  const scenario = SCENARIOS.find((s) => s.id === scenarioId)
  const energyOk = results.ledgers.energy.all_checks_passed
  const particleOk = results.ledgers.particle.all_checks_passed

  return (
    <>
      <PageHeader
        eyebrow="Mission command / development baseline"
        title="S-POMC Orbiting Micro-Collider"
        description={
          <>
            A transparent, reduced-order digital twin of a solar-powered spacecraft that accelerates electrons, converts
            them to bremsstrahlung photons, produces electron–positron pairs in tungsten, and accumulates moderated
            positrons in a Penning–Malmberg trap.
          </>
        }
        evidence={PAGE_EVIDENCE.overview}
      >
        <ScenarioSwitch />
      </PageHeader>

      {scenario && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber/25 bg-amber/[0.05] px-3 py-2">
          <ShieldAlert size={14} className="text-amber" />
          <span className="text-[11px] text-slate-300">
            <span className="font-semibold text-amber">Scenario note:</span> {scenario.caution}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-7"
          title={
            <span className="flex items-center gap-2">
              <Gauge size={14} className="text-cyan" /> Active particle chain
            </span>
          }
          subtitle="Rates are conditional on payload operation and averaged over the active periods of the configured orbit. Click any stage to inspect its model."
        >
          <div className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
            <ChainStep
              label="e⁻ per bunch"
              value={fmt(chain.charge_per_bunch_pc, 2)}
              unit="pC / bunch"
              color="#45e6ff"
              to="/electron-source"
            />
            <ChainStep
              label="e⁻ at target"
              value={sci(chain.electrons_target_per_s, 2)}
              unit="electrons / s"
              color="#5b8cff"
              to="/dla"
            />
            <ChainStep
              label="γ > threshold"
              value={sci(chain.photons_above_threshold_per_s, 2)}
              unit="photons / s"
              color="#ffb648"
              to="/target"
            />
            <ChainStep
              label="e⁺ pairs"
              value={sci(chain.pairs_per_s, 2)}
              unit="pairs / s"
              color="#ff9b6b"
              to="/pair-production"
            />
            <ChainStep
              label="e⁺ moderated"
              value={sci(chain.moderated_per_s, 2)}
              unit="slow e⁺ / s"
              color="#4fe3b0"
              to="/moderation"
            />
            <ChainStep
              label="e⁺ trapped"
              value={sci(chain.trap_injected_per_s, 2)}
              unit="e⁺ / s while on"
              color="#b68cff"
              to="/trap"
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded border border-line/60 bg-void/40 px-2.5 py-2">
              <p className="font-mono text-[9px] uppercase tracking-wider text-muted">Laser → beam</p>
              <p className="font-mono text-sm text-cyan">{fmt(results.dla.total_gain_mev, 2)} MeV</p>
              <p className="text-[9px] text-muted/70">final e⁻ energy {fmt(chain.final_electron_energy_mev, 2)} MeV</p>
            </div>
            <div className="rounded border border-line/60 bg-void/40 px-2.5 py-2">
              <p className="font-mono text-[9px] uppercase tracking-wider text-muted">Cascade yield</p>
              <p className="font-mono text-sm text-amber">{pct(chain.pairs_per_electron, 2)}</p>
              <p className="text-[9px] text-muted/70">pairs per target electron</p>
            </div>
            <div className="rounded border border-line/60 bg-void/40 px-2.5 py-2">
              <p className="font-mono text-[9px] uppercase tracking-wider text-muted">Trap population</p>
              <p className="font-mono text-sm text-violet">{sci(frame?.trap_population ?? chain.trap_final_population, 2)}</p>
              <p className="text-[9px] text-muted/70">now · eq {sci(chain.trap_equilibrium, 2)}</p>
            </div>
            <div className="rounded border border-line/60 bg-void/40 px-2.5 py-2">
              <p className="font-mono text-[9px] uppercase tracking-wider text-muted">Power margin</p>
              <p className={cx('font-mono text-sm', (frame?.p_margin_w ?? 0) >= 0 ? 'text-mint' : 'text-danger')}>
                {fmt(frame?.p_margin_w ?? 0, 0)} W
              </p>
              <p className="text-[9px] text-muted/70">
                {frame?.sunlit ? 'sunlit' : 'eclipse'} · SOC {pct(frame?.soc ?? 0, 0)}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone={energyOk ? 'mint' : 'danger'}>
              <CircleCheck size={10} /> energy ledger {energyOk ? 'closed' : 'open'}
            </Badge>
            <Badge tone={particleOk ? 'mint' : 'danger'}>
              <CircleCheck size={10} /> particle ledger {particleOk ? 'balanced' : 'unbalanced'}
            </Badge>
            <Badge tone="cyan">{meta.n_samples} samples</Badge>
            <Badge tone="violet">solved in {fmt(meta.compute_time_ms, 0)} ms</Badge>
          </div>
        </Panel>

        <Panel
          className="xl:col-span-5"
          title={
            <span className="flex items-center gap-2">
              <Satellite size={14} className="text-cyan" /> Digital twin
            </span>
          }
          subtitle="Conceptual layout · drag to orbit · scroll to zoom"
          actions={
            <Link to="/spacecraft" className="rounded border border-line px-2 py-1 text-[10px] text-muted hover:border-cyan/50 hover:text-cyan">
              Open full 3D
            </Link>
          }
        >
          <SpacecraftThumb />
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded border border-line/50 bg-void/40 py-1.5">
              <p className="font-mono text-[9px] text-muted">ORBIT</p>
              <p className="font-mono text-[11px] text-slate-200">{fmt(results.config.orbit.altitude_km, 0)} km</p>
            </div>
            <div className="rounded border border-line/50 bg-void/40 py-1.5">
              <p className="font-mono text-[9px] text-muted">INCLINATION</p>
              <p className="font-mono text-[11px] text-slate-200">{fmt(results.config.orbit.beta_deg, 0)}°</p>
            </div>
            <div className="rounded border border-line/50 bg-void/40 py-1.5">
              <p className="font-mono text-[9px] text-muted">PERIOD</p>
              <p className="font-mono text-[11px] text-slate-200">{fmt(meta.orbit_period_s / 60, 1)} min</p>
            </div>
          </div>
        </Panel>

        <div className="xl:col-span-12">
          <MetricGrid cols={6}>
            <Stat
              label="Final beam energy"
              value={fmt(chain.final_electron_energy_mev, 2)}
              unit="MeV"
              hint={`${fmt(chain.total_dla_gain_mev, 2)} MeV from ${results.config.dla.stages} stages`}
              tone="cyan"
            />
            <Stat
              label="Pairs / electron"
              value={pct(chain.pairs_per_electron, 2)}
              hint={`mean e⁺ kinetic ${fmt(chain.mean_positron_kinetic_mev, 2)} MeV`}
              tone="amber"
            />
            <Stat
              label="Pairs generated"
              value={sci(chain.pairs_per_s, 2)}
              unit="s⁻¹"
              hint="while payload is operating"
              tone="amber"
            />
            <Stat
              label="Slow e⁺ produced"
              value={sci(chain.moderated_per_s, 2)}
              unit="s⁻¹"
              hint={`cascade η = ${fmt(chain.moderation_efficiency * 100, 4)}%`}
              tone="mint"
            />
            <Stat
              label="Trap equilibrium"
              value={sci(chain.trap_equilibrium, 2)}
              unit="e⁺"
              hint={`${pct(chain.trap_equilibrium / chain.trap_capacity, 1)} of ${sci(chain.trap_capacity, 1)} capacity`}
              tone="violet"
            />
            <Stat
              label="Minimum SOC"
              value={pct(power.min_soc_seen, 1)}
              hint={`payload ${pct(meta.payload_active_fraction, 1)} of orbit · ${power.payload_shed_steps} shed steps`}
              tone="mint"
            />
          </MetricGrid>
        </div>

        <Panel
          className="xl:col-span-7"
          title="Power balance across the orbit"
          subtitle="Solar generation, served load, and battery state. Shaded bands are eclipse."
        >
          <TimeSeriesChart
            ts={results.timeseries}
            series={[
              { key: 'p_solar_bus_w', name: 'Solar bus', color: '#ffb648', area: true, unit: 'W' },
              { key: 'p_served_w', name: 'Served load', color: '#4fe3b0', unit: 'W' },
              { key: 'p_requested_w', name: 'Requested load', color: '#5b8cff', dashed: true, unit: 'W' },
              { key: 'soc', name: 'SOC', color: '#45e6ff', axis: 'right', unit: 'frac' },
            ]}
            height={252}
            yLabel="Power (W)"
            y2Label="SOC"
          />
        </Panel>

        <Panel
          className="xl:col-span-5"
          title="Positron accumulation"
          subtitle="Injection only while the payload operates; the trap decays during eclipse."
        >
          <TimeSeriesChart
            ts={results.timeseries}
            series={[
              { key: 'trap_population', name: 'Stored e⁺', color: '#b68cff', area: true, unit: 'count' },
              { key: 'trap_injection_rate_per_s', name: 'Injection', color: '#4fe3b0', axis: 'right', unit: 's⁻¹' },
            ]}
            height={252}
            yLabel="e⁺ stored"
            y2Label="Rate (s⁻¹)"
          />
        </Panel>

        <Panel className="xl:col-span-8" title="Mission profile & operating principle">
          <div className="grid gap-4 md:grid-cols-2">
            <KeyValue
              rows={[
                { label: 'Repetition rate', value: `${fmt(chain.rep_rate_hz / 1000, 1)} kHz` },
                { label: 'Accelerating gradient', value: `${fmt(results.dla.accelerating_field_mv_m, 0)} MV/m (${fmt(results.dla.accelerating_field_mv_m / 1000, 2)} GV/m)` },
                { label: 'Target', value: `${results.bremsstrahlung.target_thickness_mm} mm tungsten` },
                { label: 'Collection field', value: `${fmt(results.collection.b_field_t, 1)} T · ρg ${fmt(results.collection.gyroradius_mm, 2)} mm` },
                { label: 'Trap lifetime / capacity', value: `${fmt(chain.trap_lifetime_s, 0)} s · ${sci(chain.trap_capacity, 1)}` },
                { label: 'Sunlight fraction', value: pct(meta.sunlight_fraction, 1), hint: 'cylindrical shadow model' },
              ]}
            />
            <div className="space-y-2 text-xs leading-relaxed text-muted">
              <p>
                Sunlight drives a photovoltaic bus. During sunlight, surplus energy charges the battery; during eclipse,
                non-critical payload groups are shed in priority order before the laser is allowed to trip the bus.
              </p>
              <p>
                A 266 nm pulse strikes a photocathode. The electron bunch is injected at ~0.24 MeV and phase-accelerated
                through {results.config.dla.stages} dielectric stages, then transported into a 2 mm tungsten target.
              </p>
              <p>
                Forward bremsstrahlung above 1.022 MeV creates pairs. A solenoid captures a small fraction, a moderator
                slows them, and a Penning–Malmberg trap accumulates the survivors.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <EvidenceChip label="E3: conservation laws & analytical relations" />
                <EvidenceChip label="E4: efficiency assumptions" />
                <EvidenceChip label="E5: integrated architecture" />
              </div>
            </div>
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-4">
          <Panel title="Model notices" tone="amber">
            <div className="space-y-2">
              {meta.warnings.length ? (
                meta.warnings.map((w) => (
                  <div key={w} className="flex gap-2 text-[11px] leading-relaxed text-slate-300">
                    <TriangleAlert size={13} className="mt-0.5 shrink-0 text-amber" />
                    <span>{w}</span>
                  </div>
                ))
              ) : (
                <Callout tone="success">No active model warnings for this configuration.</Callout>
              )}
              <p className="pt-1 text-[10px] leading-relaxed text-muted">
                Fidelity labels: L1 concept · L2 reduced-order · L3 higher-fidelity (not used in this baseline).
              </p>
            </div>
          </Panel>

          <Panel title="What this app is / is not">
            <div className="space-y-2 text-[11px] leading-relaxed">
              <p className="flex gap-2 text-slate-300">
                <CircleCheck size={13} className="mt-0.5 shrink-0 text-mint" />
                An auditable, runnable model with explicit equations, assumptions, numerical conservation checks, and
                parameter-level evidence labels.
              </p>
              <p className="flex gap-2 text-slate-300">
                <TriangleAlert size={13} className="mt-0.5 shrink-0 text-danger" />
                Not a source of real positron yield, flight-hardware performance, or mission feasibility claims. No
                hidden empirical data are used.
              </p>
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-12" title="Navigate the chain">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { to: '/solar', icon: SunMedium, title: 'Power & thermal', body: 'Array, battery, eclipse, radiator balance.' },
              { to: '/laser', icon: Zap, title: 'Laser & cathode', body: 'Photoelectric threshold, charge per bunch, laser load.' },
              { to: '/dla', icon: Atom, title: 'Acceleration', body: 'Stage-by-stage phase gain and laser-energy limits.' },
              { to: '/target', icon: Crosshair, title: 'Conversion', body: 'Bremsstrahlung spectrum, pairs, collection, trap.' },
              { to: '/lab', icon: Sparkles, title: 'Physics Lab', body: 'Change one variable at a time with equations shown.' },
              { to: '/budget', icon: Gauge, title: 'Budgets', body: 'Energy and particle ledgers with closure checks.' },
              { to: '/controls', icon: Settings2, title: 'Controls', body: 'Edit every scenario parameter and re-solve.' },
              { to: '/results', icon: CircleCheck, title: 'Results', body: 'Compare stages, export CSV/JSON, download report.' },
            ].map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group rounded-lg border border-line/60 bg-navy/40 p-3 transition hover:border-cyan/40 hover:bg-cyan/[0.03]"
                >
                  <Icon size={15} className="text-cyan" />
                  <p className="mt-1.5 text-xs font-medium text-slate-200 group-hover:text-cyan">{item.title}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{item.body}</p>
                </Link>
              )
            })}
          </div>
        </Panel>
      </div>
    </>
  )
}
