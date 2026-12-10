"""Electron extraction and injection accounting.

The extraction voltage sets the mean kinetic energy after the gun:
  K0 = eta_inj * e * V_extract
Beam current follows from bunch charge and repetition rate. The DC
Child-Langmuir limit is provided only as an order-of-magnitude diagnostic
for a planar gap; pulsed RF/DC guns require a dedicated design.
"""
from __future__ import annotations

from .constants import E_CHARGE, EPS0, M_E
from . import relativity


def child_langmuir_current_a(voltage_v: float, gap_m: float, area_m2: float) -> float:
    """1-D planar Child-Langmuir space-charge-limited current (A)."""
    if voltage_v < 0 or gap_m <= 0 or area_m2 <= 0:
        raise ValueError("Invalid Child-Langmuir geometry")
    q_over_m = E_CHARGE / M_E
    j = (4.0 / 9.0) * EPS0 * (2.0 * q_over_m) ** 0.5 * voltage_v ** 1.5 / (gap_m * gap_m)
    return j * area_m2


def electron_source_summary(
    charge_per_bunch_c: float,
    rep_rate_hz: float,
    extraction_voltage_kv: float,
    injection_efficiency: float,
    bunch_duration_ps: float,
    initial_energy_spread_ev: float,
    spot_radius_mm: float = 0.5,
    gap_mm: float = 5.0,
) -> dict:
    if charge_per_bunch_c < 0 or rep_rate_hz < 0:
        raise ValueError("Charge and repetition rate must be non-negative")
    if not 0.0 <= injection_efficiency <= 1.0:
        raise ValueError("Injection efficiency must be within [0, 1]")
    if extraction_voltage_kv < 0:
        raise ValueError("Extraction voltage must be non-negative")

    injected_charge = charge_per_bunch_c * injection_efficiency
    avg_current = injected_charge * rep_rate_hz
    initial_energy_mev = relativity.kinetic_from_voltage(extraction_voltage_kv * 1e3, injection_efficiency)
    rel = relativity.relativistic_summary(initial_energy_mev)
    peak_current = injected_charge / (bunch_duration_ps * 1e-12)
    area = 3.141592653589793 * (spot_radius_mm * 1e-3) ** 2
    cl_current = child_langmuir_current_a(extraction_voltage_kv * 1e3, gap_mm * 1e-3, area)
    beam_power_w = avg_current * initial_energy_mev * 1e6

    warnings = []
    if peak_current > cl_current:
        warnings.append(
            "Peak bunch current exceeds the 1-D DC Child-Langmuir estimate for the "
            "assumed gap/spot; a pulsed high-field gun design or longer bunch would be required."
        )

    return {
        "injected_charge_per_bunch_c": injected_charge,
        "injected_charge_per_bunch_pc": injected_charge * 1e12,
        "average_current_a": avg_current,
        "peak_current_a": peak_current,
        "initial_energy_mev": initial_energy_mev,
        "initial_energy_kev": initial_energy_mev * 1e3,
        "initial_energy_spread_ev": initial_energy_spread_ev,
        "beam_power_at_source_w": beam_power_w,
        "child_langmuir_limit_a": cl_current,
        "spot_radius_mm": spot_radius_mm,
        "relativity": rel,
        "warnings": warnings,
        "fidelity": "Level 2 - analytical/reduced-order",
        "evidence": "E3 kinematics; E4 injection efficiency and effective energy gain",
    }
