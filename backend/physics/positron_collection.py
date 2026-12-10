"""Positron collection and magnetic guiding model.

The Lorentz force F = q(E + v x B) is the physical basis, but the model is
reduced to acceptance bookkeeping: a relativistic gyroradius is computed for
the mean positron energy in the collection field, compared with the aperture,
and the configured collection efficiency is applied. The visualised magnet
geometry is conceptual, not a validated spectrometer design.
"""
from __future__ import annotations

from . import relativity


def collection_model(
    pairs_per_second: float,
    mean_positron_kinetic_mev: float,
    b_field_t: float,
    aperture_radius_mm: float,
    acceptance_angle_deg: float,
    energy_acceptance_mev: float,
    collection_efficiency: float,
    transport_efficiency: float,
) -> dict:
    if pairs_per_second < 0:
        raise ValueError("Pair rate must be non-negative")
    if b_field_t < 0 or aperture_radius_mm <= 0:
        raise ValueError("Invalid magnetic collection geometry")
    if not 0.0 <= collection_efficiency <= 1.0:
        raise ValueError("Collection efficiency must be within [0, 1]")
    if not 0.0 <= transport_efficiency <= 1.0:
        raise ValueError("Transport efficiency must be within [0, 1]")

    gyroradius_mm = 0.0
    if b_field_t > 0 and mean_positron_kinetic_mev > 0:
        gyroradius_mm = relativity.gyroradius_m(mean_positron_kinetic_mev, b_field_t) * 1e3
    fits_aperture = gyroradius_mm > 0 and gyroradius_mm <= aperture_radius_mm
    energy_ok = mean_positron_kinetic_mev <= energy_acceptance_mev if energy_acceptance_mev > 0 else False

    captured = pairs_per_second * collection_efficiency
    transported = captured * transport_efficiency
    return {
        "generated_per_s": pairs_per_second,
        "captured_per_s": captured,
        "transported_to_moderator_per_s": transported,
        "lost_in_collection_per_s": pairs_per_second - captured,
        "lost_in_transport_per_s": captured - transported,
        "collection_efficiency": collection_efficiency,
        "transport_efficiency": transport_efficiency,
        "mean_positron_kinetic_mev": mean_positron_kinetic_mev,
        "b_field_t": b_field_t,
        "gyroradius_mm": gyroradius_mm,
        "aperture_radius_mm": aperture_radius_mm,
        "fits_aperture": fits_aperture,
        "acceptance_angle_deg": acceptance_angle_deg,
        "energy_acceptance_mev": energy_acceptance_mev,
        "energy_acceptance_met": energy_ok,
        "fidelity": "Level 1/2 - conceptual magnet geometry, analytical acceptance bookkeeping",
        "evidence": "E4 collection efficiency and acceptance are engineering assumptions",
        "limitations": [
            "No particle-in-cell or field-map tracking; gyroradius is a mean-energy estimate.",
            "Angular and energy acceptances are not derived from a validated magnet design.",
            "The 3D field geometry is illustrative only.",
        ],
    }
