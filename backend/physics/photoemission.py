"""Laser-driven photocathode emission model.

Model basis:
  * Einstein photoelectric relation K_max = h f - phi (exact, E3).
  * Photon count from pulse energy (E3).
  * Emitted charge = N_photons * QE * e, with QE supplied as an
    engineering assumption (E4) unless a measured QE curve is entered.
A single effective work function and constant QE are assumed. This is a
reduced-order source model, not a Schottky/space-charge emission solver.
"""
from __future__ import annotations

from .constants import E_CHARGE, HC_EV_NM


def photon_energy_ev(wavelength_nm: float) -> float:
    if wavelength_nm <= 0:
        raise ValueError("Laser wavelength must be positive")
    return HC_EV_NM / wavelength_nm


def photoemission_model(
    wavelength_nm: float,
    work_function_ev: float,
    pulse_energy_j: float,
    quantum_efficiency: float,
    bunch_duration_ps: float,
) -> dict:
    if pulse_energy_j < 0:
        raise ValueError("Laser pulse energy must be non-negative")
    if not 0.0 <= quantum_efficiency <= 1.0:
        raise ValueError("Quantum efficiency must be within [0, 1]")
    if bunch_duration_ps <= 0:
        raise ValueError("Bunch duration must be positive")
    if work_function_ev < 0:
        raise ValueError("Work function must be non-negative")

    e_ph = photon_energy_ev(wavelength_nm)
    k_max = e_ph - work_function_ev
    threshold_met = k_max > 0.0

    photons_per_pulse = 0.0
    electrons_per_bunch = 0.0
    charge_per_bunch_c = 0.0
    if threshold_met and pulse_energy_j > 0.0:
        photons_per_pulse = pulse_energy_j / (e_ph * E_CHARGE)
        electrons_per_bunch = photons_per_pulse * quantum_efficiency
        charge_per_bunch_c = electrons_per_bunch * E_CHARGE

    peak_current_a = charge_per_bunch_c / (bunch_duration_ps * 1e-12)

    return {
        "wavelength_nm": wavelength_nm,
        "photon_energy_ev": e_ph,
        "work_function_ev": work_function_ev,
        "max_photoelectron_kinetic_ev": max(0.0, k_max),
        "threshold_met": threshold_met,
        "photons_per_pulse": photons_per_pulse,
        "electrons_per_bunch": electrons_per_bunch,
        "charge_per_bunch_c": charge_per_bunch_c,
        "charge_per_bunch_pc": charge_per_bunch_c * 1e12,
        "bunch_duration_ps": bunch_duration_ps,
        "peak_current_a": peak_current_a,
        "note": (
            "Constant-QE reduced-order model. Real QE depends on photon energy, "
            "surface preparation, field, and lifetime."
        ),
        "fidelity": "Level 2 - analytical/reduced-order",
        "evidence": "E4 (QE and effective work function are assumptions unless sourced)",
    }
