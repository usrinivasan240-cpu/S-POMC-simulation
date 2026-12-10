"""Positron collection and magnetic guiding model.

The Lorentz force F = q(E + v x B) is the physical basis, but the model is
reduced to acceptance bookkeeping: a relativistic gyroradius is computed for
the mean positron energy in the collection field, compared with the aperture,
and the configured collection efficiency is applied. The visualised magnet
geometry is conceptual, not a validated spectrometer design.
"""
from __future__ import annotations

import math

from . import relativity
from .units import require_finite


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
    require_finite(pairs_per_second, "pairs_per_second", minimum=0.0)
    require_finite(mean_positron_kinetic_mev, "mean_positron_kinetic_mev", minimum=0.0)
    require_finite(b_field_t, "b_field_t", minimum=0.0)
    require_finite(aperture_radius_mm, "aperture_radius_mm", minimum=1e-9)
    require_finite(acceptance_angle_deg, "acceptance_angle_deg", minimum=0.0, maximum=180.0)
    require_finite(energy_acceptance_mev, "energy_acceptance_mev", minimum=0.0)
    require_finite(collection_efficiency, "collection_efficiency", minimum=0.0, maximum=1.0)
    require_finite(transport_efficiency, "transport_efficiency", minimum=0.0, maximum=1.0)

    gyroradius_mm = 0.0
    if b_field_t > 0 and mean_positron_kinetic_mev > 0:
        gyroradius_mm = relativity.gyroradius_m(mean_positron_kinetic_mev, b_field_t) * 1e3
    fits_aperture = gyroradius_mm > 0 and gyroradius_mm <= aperture_radius_mm
    if gyroradius_mm <= 0 or b_field_t <= 0:
        geometric_acceptance = 0.0
    elif fits_aperture:
        geometric_acceptance = 1.0
    else:
        geometric_acceptance = (aperture_radius_mm / gyroradius_mm) ** 2
    energy_ok = mean_positron_kinetic_mev <= energy_acceptance_mev if energy_acceptance_mev > 0 else False
    energy_acceptance_fraction = 1.0 if energy_ok else 0.0
    effective_efficiency = collection_efficiency * geometric_acceptance * energy_acceptance_fraction
    half_angle = math.radians(acceptance_angle_deg) / 2.0
    isotropic_fraction = 0.5 * (1.0 - math.cos(half_angle))

    captured = pairs_per_second * effective_efficiency
    transported = captured * transport_efficiency
    return {
        "generated_per_s": pairs_per_second,
        "captured_per_s": captured,
        "transported_to_moderator_per_s": transported,
        "lost_in_collection_per_s": pairs_per_second - captured,
        "lost_in_transport_per_s": captured - transported,
        "collection_efficiency": collection_efficiency,
        "effective_collection_efficiency": effective_efficiency,
        "geometric_acceptance": geometric_acceptance,
        "energy_acceptance_fraction": energy_acceptance_fraction,
        "transport_efficiency": transport_efficiency,
        "mean_positron_kinetic_mev": mean_positron_kinetic_mev,
        "b_field_t": b_field_t,
        "gyroradius_mm": gyroradius_mm,
        "aperture_radius_mm": aperture_radius_mm,
        "fits_aperture": fits_aperture,
        "magnetic_confinement": b_field_t > 0 and fits_aperture,
        "acceptance_angle_deg": acceptance_angle_deg,
        "isotropic_acceptance_fraction": isotropic_fraction,
        "energy_acceptance_mev": energy_acceptance_mev,
        "energy_acceptance_met": energy_ok,
        "fidelity": "Level 1/2 - conceptual magnet geometry, analytical acceptance bookkeeping",
        "evidence": "E4 collection efficiency and acceptance are engineering assumptions",
        "limitations": [
            "No particle-in-cell or field-map tracking; gyroradius is a mean-energy estimate.",
            "Aperture and energy acceptance now reduce the configured efficiency; angular acceptance is reported but not multiplied in to avoid double counting.",
            "Isotropic acceptance fraction is a reference value for an unpolarised source, not the actual beam pitch-angle distribution.",
            "The 3D field geometry is illustrative only.",
        ],
    }
