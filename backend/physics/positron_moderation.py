"""Positron moderation model.

Fast positrons entering a solid moderator thermalise and a small fraction
re-emit as slow positrons. The moderator efficiency is *not* a universal
constant: it depends on material, surface, geometry, and incident spectrum.
Here it is a user-configurable efficiency (default E4 assumption), together
with transmission and energy-acceptance factors.

The output energy distribution is a narrow conceptual distribution around a
configured re-emission energy; it is not a measured spectrum.
"""
from __future__ import annotations

import math


def moderation_model(
    incident_per_s: float,
    moderator_efficiency: float,
    transmission: float,
    acceptance_fraction: float,
    output_energy_ev: float,
    output_energy_spread_ev: float,
) -> dict:
    if incident_per_s < 0:
        raise ValueError("Incident positron rate must be non-negative")
    if not 0.0 <= moderator_efficiency <= 1.0:
        raise ValueError("Moderator efficiency must be within [0, 1]")
    if not 0.0 <= transmission <= 1.0 or not 0.0 <= acceptance_fraction <= 1.0:
        raise ValueError("Transmission and acceptance must be within [0, 1]")
    if output_energy_ev <= 0 or output_energy_spread_ev < 0:
        raise ValueError("Invalid re-emission energy")

    output = incident_per_s * moderator_efficiency * transmission * acceptance_fraction
    lost = incident_per_s - output
    bins = []
    for i in range(41):
        e = output_energy_ev * (0.25 + 1.5 * i / 40.0)
        sigma = max(output_energy_spread_ev, 1e-9)
        w = math.exp(-0.5 * ((e - output_energy_ev) / sigma) ** 2)
        bins.append({"energy_ev": e, "weight": w})
    norm = sum(b["weight"] for b in bins) or 1.0
    for b in bins:
        b["weight"] = b["weight"] / norm
    mean_energy = sum(b["energy_ev"] * b["weight"] for b in bins)
    variance = sum((b["energy_ev"] - mean_energy) ** 2 * b["weight"] for b in bins)

    return {
        "incident_per_s": incident_per_s,
        "moderated_per_s": output,
        "lost_per_s": lost,
        "moderator_efficiency": moderator_efficiency,
        "transmission": transmission,
        "acceptance_fraction": acceptance_fraction,
        "output_energy_ev": output_energy_ev,
        "output_energy_spread_ev": output_energy_spread_ev,
        "output_spectrum": bins,
        "spectrum_mean_energy_ev": mean_energy,
        "spectrum_sigma_ev": math.sqrt(max(0.0, variance)),
        "effective_efficiency": output / max(incident_per_s, 1e-30),
        "conservation_residual_per_s": incident_per_s - output - lost,
        "fidelity": "Level 2 - reduced-order efficiency model",
        "evidence": "E4: efficiency and re-emission spectrum are configurable assumptions",
        "limitations": [
            "Fast-positron implantation, thermalisation, and surface re-emission are not simulated.",
            "The efficiency is not a material property; it must be supplied from experiment.",
            "The output energy distribution is illustrative, not measured.",
        ],
    }
