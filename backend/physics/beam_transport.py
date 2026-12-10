"""Electron beam transport from DLA to the tungsten target.

A paraxial envelope estimate is used:
  sigma(z) ~= sqrt(sigma0^2 + (epsilon_eff * z)^2)
with an effective divergence supplied by the beamline configuration.
Transmission losses are an explicit product of efficiency factors. This is
not a space-charge or lattice tracking code.
"""
from __future__ import annotations

import math

from . import relativity


def transport_model(
    input_energy_mev: float,
    input_charge_per_bunch_c: float,
    rep_rate_hz: float,
    length_m: float,
    transmission_efficiency: float,
    spot_radius_mm: float,
    divergence_mrad: float,
    aperture_radius_mm: float,
    energy_spread_mev: float,
) -> dict:
    if length_m <= 0:
        raise ValueError("Beamline length must be positive")
    if not 0.0 <= transmission_efficiency <= 1.0:
        raise ValueError("Transmission efficiency must be within [0, 1]")

    sigma_target_mm = math.sqrt(spot_radius_mm ** 2 + (divergence_mrad * 1e-3 * length_m * 1e3) ** 2)
    aperture_loss = 1.0
    if sigma_target_mm > 0:
        aperture_loss = min(1.0, (aperture_radius_mm / sigma_target_mm) ** 2)
    total_transmission = transmission_efficiency * aperture_loss
    output_charge = input_charge_per_bunch_c * total_transmission
    avg_current = output_charge * rep_rate_hz
    beam_power = avg_current * input_energy_mev * 1e6
    rel = relativity.relativistic_summary(input_energy_mev)

    return {
        "length_m": length_m,
        "input_energy_mev": input_energy_mev,
        "output_energy_mev": input_energy_mev,
        "energy_spread_mev": energy_spread_mev,
        "input_charge_per_bunch_pc": input_charge_per_bunch_c * 1e12,
        "output_charge_per_bunch_pc": output_charge * 1e12,
        "transmission": total_transmission,
        "magnetic_steering_transmission": transmission_efficiency,
        "aperture_transmission": aperture_loss,
        "spot_radius_at_target_mm": sigma_target_mm,
        "aperture_radius_mm": aperture_radius_mm,
        "divergence_mrad": divergence_mrad,
        "average_current_at_target_a": avg_current,
        "beam_power_at_target_w": beam_power,
        "relativity": rel,
        "fidelity": "Level 2 - paraxial envelope approximation",
        "evidence": "E4 optical/beamline efficiencies; envelope model is not a lattice tracking solution",
    }
