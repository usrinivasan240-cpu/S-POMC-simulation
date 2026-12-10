export type SimConfig = Record<string, any>

export type EvidenceLabel = 'E1' | 'E2' | 'E3' | 'E4' | 'E5'

export interface EvidenceSubsystem {
  id: string
  name: string
  level: 1 | 2 | 3
  fidelity: string
  evidence: string
}

export interface EvidenceParameter {
  parameter: string
  value: string
  evidence: string
  source: string
}

export interface Reference {
  id: string
  citation: string
  used_for: string
}

export interface EvidenceBundle {
  subsystems: EvidenceSubsystem[]
  parameters: EvidenceParameter[]
  limitations: string[]
  references: Reference[]
  fidelity_levels: { level: number; label: string; description: string }[]
  warnings: string[]
  classification: string
  revision: string
}

export interface SimMeta {
  simulation_id: string
  generated_at: string
  scenario: string
  scenario_id: string
  revision: string
  classification: string
  compute_time_ms: number
  duration_s: number
  dt_s: number
  n_samples: number
  orbit_period_s: number
  sunlight_fraction: number
  eclipse_fraction: number
  payload_active_fraction: number
  payload_operating_time_s: number
  warnings: string[]
  evidence: EvidenceBundle
  fidelity_levels: { level: number; label: string; description: string }[]
}

export interface TimeSeries {
  t: number[]
  sunlit: boolean[]
  cos_incidence: number[]
  irradiance_effective_w_m2: number[]
  p_solar_dc_w: number[]
  p_solar_bus_w: number[]
  p_requested_w: number[]
  p_served_w: number[]
  p_payload_w: number[]
  p_battery_charge_w: number[]
  p_battery_discharge_w: number[]
  p_margin_w: number[]
  p_curtailed_w: number[]
  p_shed_w: number[]
  battery_energy_wh: number[]
  soc: number[]
  panel_temp_c: number[]
  target_temp_c: number[]
  radiator_temp_c: number[]
  trap_population: number[]
  trap_injection_rate_per_s: number[]
  trap_loss_rate_per_s: number[]
  safe_mode: boolean[]
  payload_operating: boolean[]
  [key: string]: any[]
}

export interface DlaStage {
  stage: number
  phase_deg: number
  cos_phase: number
  delta_energy_mev: number
  delta_energy_kev: number
  energy_mev: number
  survival: number
}

export interface DlaComparison {
  stages: number
  final_energy_mev: number
  gain_mev: number
  transmission: number
  energy_limited: boolean
  energy_spread_kev: number
}

export interface SpectrumBin {
  energy_mev: number
  dn_de: number
  photons_per_bin: number
}

export interface PairBin {
  photon_energy_mev: number
  pair_probability: number
  pairs_per_electron_per_mev: number
  positron_mean_kinetic_mev: number
}

export interface Chain {
  [key: string]: any
  rep_rate_hz: number
  emitted_per_s: number
  injected_per_s: number
  accelerated_per_s: number
  electrons_target_per_s: number
  photons_per_s: number
  photons_above_threshold_per_s: number
  pairs_per_s: number
  captured_per_s: number
  transported_per_s: number
  moderated_per_s: number
  trap_injected_per_s: number
  charge_per_bunch_pc: number
  electrons_per_bunch: number
  photon_energy_ev: number
  final_electron_energy_mev: number
  total_dla_gain_mev: number
  energy_spread_kev: number
  target_energy_mev: number
  target_beam_power_w: number
  photons_per_electron: number
  pairs_per_electron: number
  mean_positron_kinetic_mev: number
  trap_equilibrium: number
  trap_capacity: number
  trap_lifetime_s: number
  trap_final_population: number
  trap_injected_total: number
  active_time_s: number
  energy_limited: boolean
  solar_fraction: number
}

export interface LedgerCheck {
  id: string
  label: string
  detail?: string
  passed: boolean
  relative_error?: number
  residual_j?: number
  note?: string
  [key: string]: any
}

export interface EnergyItem {
  id: string
  label: string
  value_j: number
  value_kwh: number
  category: 'source' | 'store' | 'load' | 'loss' | 'intermediate'
  note: string
  evidence: string
}

export interface EnergyLedger {
  items: EnergyItem[]
  checks: LedgerCheck[]
  totals: Record<string, number>
  all_checks_passed: boolean
  note: string
}

export interface ParticleStep {
  from: string
  to: string
  upstream_per_s: number
  downstream_per_s: number
  loss_per_s: number
  efficiency: number | null
  note?: string
  evidence: string
}

export interface ParticleLedger {
  operating_time_s: number
  steps: ParticleStep[]
  checks: LedgerCheck[]
  all_checks_passed: boolean
  counts: Record<string, number>
  note: string
}

export type FaultSeverity = 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL'

export interface Fault {
  id: string
  name: string
  severity: FaultSeverity
  variable: string
  actual: number
  threshold: number
  unit: string
  subsystem: string
  downstream: string
  mitigation: string
  response: string
}

export interface FaultBundle {
  items: Fault[]
  counts: Record<FaultSeverity, number>
  worst_severity: FaultSeverity
  any_critical: boolean
  note: string
}

export interface OperatingStateSummary {
  state: string
  detail: string
  states: string[]
  safe_mode_fraction: number
  payload_active_fraction: number
}

export interface EnvironmentField {
  id: string
  label: string
  unit: string
  paths: string[]
  min: number
  max: number
  step: number
  kind: 'number' | 'select'
  options?: string[]
}

export interface EnvironmentPreset {
  id: 'ground' | 'orbital' | 'custom'
  label: string
  description: string
  fields: EnvironmentField[]
  patch: SimConfig
}

export interface EnvironmentCatalogue {
  modes: EnvironmentPreset[]
  notes: string[]
}

export interface SimResult {
  meta: SimMeta
  config: SimConfig
  timeseries: TimeSeries
  laser: any
  photoemission: any
  gun: any
  dla: any & { stages: DlaStage[]; comparisons: DlaComparison[]; n_stages: number }
  transport: any
  bremsstrahlung: any & { spectrum: SpectrumBin[] }
  pair_production: any & { pair_spectrum: PairBin[] }
  collection: any
  moderation: any & { output_spectrum: { energy_ev: number; weight: number }[] }
  trap: any
  chain: Chain
  power: any
  thermal: any
  ledgers: { energy: EnergyLedger; particle: ParticleLedger }
  evidence: EvidenceBundle
  assumptions: Record<string, string>
  faults: FaultBundle
  operating_state: OperatingStateSummary
  thermal_network?: any
}

export interface DefaultsResponse {
  defaults: SimConfig
  scenarios: Record<string, SimConfig>
  scenario_ids: string[]
  evidence: EvidenceBundle
  constants: Record<string, number>
  version: string
}

export interface LabResponse {
  tool: string
  title: string
  equation: string
  variables: Record<string, string>
  results: Record<string, any>
  units: Record<string, string>
  note: string
  evidence: string
  fidelity: string
}

export type ScenarioId = 'educational' | 'conservative' | 'exploratory' | 'custom'
