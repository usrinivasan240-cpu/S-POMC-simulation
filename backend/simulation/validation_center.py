"""Scientific validation center.

Runs fast, reproducible checks across four categories:

- formula: equations, units and boundary conditions;
- conservation: energy/particle ledgers and distribution integrals;
- numerical: convergence and stability;
- benchmark: comparisons against analytical reference solutions.

No experimental benchmark for the integrated S-POMC architecture exists in
this repository, so that entry is explicitly reported as not available rather
than invented.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone

from backend.physics import dla_model, pair_production, positron_trap, relativity, solar_power, thermal_network, units
from backend.physics.constants import M_E_C2_MEV
from backend.simulation.scenario_manager import load_scenario
from backend.simulation.simulation_engine import simulate


def _check(checks: list[dict], id_: str, name: str, category: str, passed: bool, detail: str,
           evidence: str, reference: str = "internal analytical reference") -> None:
    checks.append({
        "id": id_,
        "name": name,
        "category": category,
        "status": "pass" if passed else "fail",
        "passed": bool(passed),
        "detail": detail,
        "evidence": evidence,
        "reference": reference,
    })


def _not_available(checks: list[dict], id_: str, name: str, detail: str) -> None:
    checks.append({
        "id": id_,
        "name": name,
        "category": "benchmark",
        "status": "not_available",
        "passed": None,
        "detail": detail,
        "evidence": "No fabricated benchmark data",
        "reference": "none available",
    })


def run_validation(full: bool = True) -> dict:
    checks: list[dict] = []

    # ------------------------------------------------------------ formula
    threshold = 2.0 * M_E_C2_MEV
    _check(checks, "VAL-F-001", "Pair threshold equals 2 m_e c^2", "formula",
           abs(pair_production.PAIR_THRESHOLD_MEV - threshold) < 1e-12,
           f"{pair_production.PAIR_THRESHOLD_MEV:.7f} MeV", "E3 analytical")

    photon_266 = units.photon_energy_ev(266.0)
    _check(checks, "VAL-F-002", "266 nm photon energy", "formula",
           abs(photon_266 - 4.6598) < 0.01, f"{photon_266:.4f} eV", "E3 hc/lambda")

    r = dla_model.simulate_dla(
        n_stages=10, accelerating_field_mv_m=1.0, interaction_length_um=100.0,
        phase_offset_deg=0.0, sync_error_deg=0.0, stage_transmission=1.0,
        coupling_efficiency=1.0, input_energy_mev=0.2, bunch_charge_c=1e-12,
        drive_pulse_energy_j=1.0, optical_to_beam_efficiency=1.0, seed=1,
    )
    _check(checks, "VAL-F-003", "DLA constant-phase gain", "formula",
           abs(r["total_gain_mev"] - 0.001) < 1e-12, f"{r['total_gain_mev']:.6e} MeV", "E3 e E L cos(phi)")

    r_dec = dla_model.simulate_dla(
        n_stages=5, accelerating_field_mv_m=1.0, interaction_length_um=100.0,
        phase_offset_deg=180.0, sync_error_deg=0.0, stage_transmission=1.0,
        coupling_efficiency=1.0, input_energy_mev=0.1, bunch_charge_c=1e-15,
        drive_pulse_energy_j=1.0, optical_to_beam_efficiency=1.0, seed=1,
    )
    _check(checks, "VAL-F-004", "DLA anti-phase decelerates", "formula",
           r_dec["total_gain_mev"] < 0 and all(s["delta_energy_mev"] < 0 for s in r_dec["stages"]),
           f"gain {r_dec['total_gain_mev']:.6e} MeV", "E3 sign convention")

    pv = solar_power.pv_power_w(1361, 10, 0.3, 298.15, -0.0025, 0.95, -0.2)
    _check(checks, "VAL-F-005", "PV power clips at zero incidence", "formula",
           pv["power_w"] == 0.0, f"P = {pv['power_w']:.3f} W", "E3 geometric clipping")

    beta = relativity.beta_from_gamma(relativity.gamma_from_kinetic(1e3))
    _check(checks, "VAL-F-006", "Relativistic speed below c", "formula",
           0.0 <= beta < 1.0 and relativity.velocity_from_kinetic(0.0) == 0.0,
           f"beta = {beta:.9f}", "E3 special relativity")

    _check(checks, "VAL-F-007", "No pairs below threshold", "formula",
           pair_production.pair_probability(0.5 * threshold, 1.0) == 0.0,
           "p(E < 2m c^2) = 0", "E3 threshold")

    # ------------------------------------------------------- conservation
    result = simulate(load_scenario("conservative"))
    energy = result["ledgers"]["energy"]
    particle = result["ledgers"]["particle"]
    _check(checks, "VAL-C-001", "Energy ledger closes", "conservation",
           energy["all_checks_passed"],
           "; ".join(f"{c['id']}={c.get('relative_error', c.get('residual_j'))}" for c in energy["checks"]),
           "E3 bookkeeping")
    _check(checks, "VAL-C-002", "Particle ledger closes", "conservation",
           particle["all_checks_passed"], f"{len(particle['checks'])} checks", "E3 bookkeeping")
    trap = result["trap"]
    _check(checks, "VAL-C-003", "Trap population balance", "conservation",
           abs(trap["balance_residual"]) < 1e-6,
           f"residual {trap['balance_residual']:.3e} e+", "E3 population balance")

    spectrum = result["pair_production"]["positron_spectrum"]
    width = (spectrum[1]["kinetic_mev"] - spectrum[0]["kinetic_mev"]) if len(spectrum) > 1 else 0.0
    integral = sum(s["pairs_per_electron_per_mev"] for s in spectrum) * width
    pairs = result["pair_production"]["pairs_per_electron"]
    rel = abs(integral - pairs) / max(pairs, 1e-30)
    _check(checks, "VAL-C-004", "Positron spectrum integral equals pair yield", "conservation",
           rel < 1e-6, f"relative error {rel:.3e}", "E3 distribution normalisation")

    short_times = [i * 10.0 for i in range(101)]
    network = thermal_network.simulate_network(
        short_times, {"target": [5.0] * len(short_times), "radiator": [0.0] * len(short_times)}
    )
    _check(checks, "VAL-C-005", "Thermal network finite and rejecting heat", "conservation",
           all(math.isfinite(n["final_c"]) for n in network["nodes"].values()) and network["radiated_j"] > 0,
           f"radiated {network['radiated_j']:.1f} J", "E3 lumped balance")

    # ----------------------------------------------------------- numerical
    if full:
        cfg = load_scenario("conservative")
        coarse = simulate(cfg, duration_s=600, dt_s=10)
        fine = simulate(cfg, duration_s=600, dt_s=5)
        soc_diff = abs(coarse["power"]["min_soc_seen"] - fine["power"]["min_soc_seen"])
        pairs_rel = abs(coarse["chain"]["pairs_per_s"] - fine["chain"]["pairs_per_s"]) / max(fine["chain"]["pairs_per_s"], 1e-30)
        _check(checks, "VAL-N-001", "Time-step convergence", "numerical",
               soc_diff < 0.02 and pairs_rel < 1e-9,
               f"delta SOC {soc_diff:.4f}, pair-rate relative {pairs_rel:.2e}", "E3 numerical convergence")

    r20 = dla_model.simulate_dla(
        n_stages=20, accelerating_field_mv_m=1.0, interaction_length_um=100.0,
        phase_offset_deg=0.0, sync_error_deg=0.0, stage_transmission=1.0,
        coupling_efficiency=1.0, input_energy_mev=0.2, bunch_charge_c=1e-12,
        drive_pulse_energy_j=1.0, optical_to_beam_efficiency=1.0, seed=1,
    )
    _check(checks, "VAL-N-002", "DLA gain scales with stage count", "numerical",
           abs(r20["total_gain_mev"] - 2.0 * r["total_gain_mev"]) < 1e-12,
           f"20-stage gain {r20['total_gain_mev']:.6e} MeV", "E3 linear stage sum")

    _check(checks, "VAL-N-003", "Pair spectrum finite and non-negative", "numerical",
           all(math.isfinite(s["kinetic_mev"]) and math.isfinite(s["pairs_per_electron_per_mev"])
               and s["pairs_per_electron_per_mev"] >= 0 for s in spectrum),
           f"{len(spectrum)} bins", "E3 numerical bounds")

    # ----------------------------------------------------------- benchmark
    below = result["pair_production"]["threshold_mev"]
    _check(checks, "VAL-B-001", "Photoelectric threshold reference", "benchmark",
           pair_production.pair_probability(below - 1e-6, 1.0) == 0.0,
           "analytical threshold reproduced", "E3 analytical reference")
    t = [i * 10.0 for i in range(101)]
    trap_num = positron_trap.integrate_population(t, 1000.0, [True] * len(t), 100.0, 1e12, 0.0)
    trap_ref = positron_trap.analytic_population(1000.0, 1000.0, 0.0, 100.0)
    trap_rel = abs(trap_num["final_population"] - trap_ref) / max(trap_ref, 1e-30)
    _check(checks, "VAL-B-002", "Trap ODE vs closed-form solution", "benchmark",
           trap_rel < 1e-3, f"relative error {trap_rel:.3e}", "E3 analytical solution")
    flux_300 = units.stefan_boltzmann_flux(300.0)
    _check(checks, "VAL-B-003", "Stefan-Boltzmann flux", "benchmark",
           abs(flux_300 - 459.3) < 1.0, f"{flux_300:.2f} W/m^2 at 300 K", "E1 physical constant")
    _not_available(
        checks, "VAL-B-004", "Integrated S-POMC experimental benchmark",
        "No published experimental dataset exists for the complete solar-to-positron chain; "
        "subsystem benchmarks require external reference data that is not bundled.",
    )

    passed = sum(1 for c in checks if c["status"] == "pass")
    failed = sum(1 for c in checks if c["status"] == "fail")
    unavailable = sum(1 for c in checks if c["status"] == "not_available")
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "checks": checks,
        "summary": {
            "passed": passed,
            "failed": failed,
            "not_available": unavailable,
            "total": len(checks),
            "all_available_passed": failed == 0,
        },
        "evidence_framework": {
            "E1": "direct experimental measurement",
            "E2": "published numerical simulation",
            "E3": "analytical derivation",
            "E4": "engineering assumption",
            "E5": "proposed future target",
        },
        "notes": [
            "Checks run on the installed code and configuration; nothing is fabricated.",
            "Benchmarks are analytical reference solutions unless a source is cited.",
            "A passing check does not upgrade the evidence class of the underlying model.",
        ],
    }
