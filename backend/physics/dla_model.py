"""Reduced-order dielectric laser accelerator (DLA) stage model.

Energy gain per stage uses a phase-aware, sign-consistent formula:

    dK_i = e * E_acc * L_eff * T_i * cos(phi_i)        [in electron-volts]

with E_acc in V/m, L_eff in m, and T_i the modelled optical coupling factor.
Stage transmission is applied separately to the bunch population so that
charge losses are not double-counted as energy loss.

A global per-bunch energy constraint is also applied: the kinetic energy
delivered to the bunch cannot exceed the configured drive-pulse energy
multiplied by the optical-to-beam conversion efficiency. If the requested
energy gain violates this, all per-stage gains are scaled down and the run
is flagged as laser-energy-limited.

This is NOT a Maxwell/particle-in-cell or beam-dynamics solution. The 130-
stage configuration is a proposed research architecture, not a demonstrated
machine. Level 2, heavily assumption-driven (E4/E5).
"""
from __future__ import annotations

import math
import random

from .constants import E_CHARGE


def simulate_dla(
    n_stages: int,
    accelerating_field_mv_m: float,
    interaction_length_um: float,
    phase_offset_deg: float,
    sync_error_deg: float,
    stage_transmission: float,
    coupling_efficiency: float,
    input_energy_mev: float,
    bunch_charge_c: float,
    drive_pulse_energy_j: float,
    optical_to_beam_efficiency: float,
    energy_spread_initial_ev: float = 0.0,
    seed: int = 2026,
) -> dict:
    if not 1 <= n_stages <= 1000:
        raise ValueError("DLA stage count must lie in [1, 1000]")
    if accelerating_field_mv_m < 0:
        raise ValueError("Accelerating field must be non-negative")
    if interaction_length_um <= 0:
        raise ValueError("Interaction length must be positive")
    if not 0.0 <= stage_transmission <= 1.0:
        raise ValueError("Stage transmission must be within [0, 1]")
    if not 0.0 <= coupling_efficiency <= 1.0:
        raise ValueError("Coupling efficiency must be within [0, 1]")
    if not 0.0 <= optical_to_beam_efficiency <= 1.0:
        raise ValueError("Optical-to-beam efficiency must be within [0, 1]")
    if input_energy_mev < 0 or bunch_charge_c < 0 or drive_pulse_energy_j < 0:
        raise ValueError("Energies and charge must be non-negative")

    rng = random.Random(seed)
    phase_rad_base = math.radians(phase_offset_deg)
    sigma_phase = math.radians(sync_error_deg)
    length_m = interaction_length_um * 1e-6
    stage_gain_ev = (
        accelerating_field_mv_m * 1e6            # V/m
        * length_m                                # m
        * coupling_efficiency
    )                                             # eV

    raw = []
    survival = 1.0
    for i in range(n_stages):
        jitter = rng.gauss(0.0, sigma_phase) if sigma_phase > 0 else 0.0
        phase = phase_rad_base + jitter
        cos_phase = math.cos(phase)
        delta_ev = stage_gain_ev * cos_phase
        survival *= stage_transmission
        raw.append({
            "stage": i + 1,
            "phase_deg": phase * 180.0 / math.pi,
            "cos_phase": cos_phase,
            "delta_energy_mev": delta_ev / 1e6,
            "survival": survival,
        })

    requested_total_gain_mev = sum(s["delta_energy_mev"] for s in raw)
    requested_bunch_gain_j = max(0.0, requested_total_gain_mev * 1e6 * bunch_charge_c)
    available_bunch_energy_j = max(0.0, drive_pulse_energy_j * optical_to_beam_efficiency)

    energy_limited = False
    gain_scale = 1.0
    if requested_bunch_gain_j > 0 and requested_bunch_gain_j > available_bunch_energy_j + 1e-30:
        gain_scale = available_bunch_energy_j / requested_bunch_gain_j
        energy_limited = True

    energy_mev = input_energy_mev
    stages = []
    positive_gain = 0.0
    variance = (energy_spread_initial_ev / 1e6) ** 2
    for s in raw:
        delta = s["delta_energy_mev"] * gain_scale
        energy_mev = max(0.0, energy_mev + delta)
        positive_gain += max(0.0, delta)
        if sigma_phase > 0:
            sigma_stage = abs(delta) * abs(math.sin(math.radians(s["phase_deg"]))) * sigma_phase
            variance += sigma_stage ** 2
        stages.append({
            "stage": s["stage"],
            "phase_deg": s["phase_deg"],
            "cos_phase": s["cos_phase"],
            "delta_energy_mev": delta,
            "delta_energy_kev": delta * 1e3,
            "energy_mev": energy_mev,
            "survival": s["survival"],
        })

    final_energy_mev = energy_mev
    total_gain_mev = final_energy_mev - input_energy_mev
    total_transmission = stages[-1]["survival"] if stages else 1.0
    energy_spread_mev = max(0.0, variance) ** 0.5

    return {
        "stages": stages,
        "n_stages": n_stages,
        "input_energy_mev": input_energy_mev,
        "final_energy_mev": final_energy_mev,
        "total_gain_mev": total_gain_mev,
        "positive_gain_mev": positive_gain,
        "energy_limited": energy_limited,
        "gain_scale": gain_scale,
        "requested_bunch_gain_j": requested_bunch_gain_j,
        "available_bunch_energy_j": available_bunch_energy_j,
        "drive_pulse_energy_j": drive_pulse_energy_j,
        "optical_to_beam_efficiency": optical_to_beam_efficiency,
        "stage_transmission": stage_transmission,
        "total_transmission": total_transmission,
        "energy_spread_mev": energy_spread_mev,
        "energy_spread_kev": energy_spread_mev * 1e3,
        "mean_gain_per_stage_kev": (total_gain_mev * 1e3 / n_stages) if n_stages else 0.0,
        "phase_offset_deg": phase_offset_deg,
        "sync_error_deg": sync_error_deg,
        "accelerating_field_mv_m": accelerating_field_mv_m,
        "interaction_length_um": interaction_length_um,
        "model": "Phase-aware reduced-order stage model with per-bunch laser-energy constraint",
        "fidelity": "Level 2 - analytical/reduced-order",
        "evidence": "E4/E5: gradient, coupling, phase stability, and 130-stage integration are research assumptions",
    }


def compare_stage_counts(stage_counts: list[int], **kwargs) -> list[dict]:
    results = []
    for n in stage_counts:
        r = simulate_dla(n_stages=n, **kwargs)
        results.append({
            "stages": n,
            "final_energy_mev": r["final_energy_mev"],
            "gain_mev": r["total_gain_mev"],
            "transmission": r["total_transmission"],
            "energy_limited": r["energy_limited"],
        })
    return results
