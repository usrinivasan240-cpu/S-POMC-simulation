"""Gamma-ray pair production in a high-Z target.

Physics:
  gamma + Z -> e- + e+ + Z
Threshold photon energy: 2 m_e c^2 = 1.021998 MeV (in the nuclear field).

The high-energy pair-production probability per radiation length approaches
7/9 (PDG), giving a thin-target probability

    p(E) ~ [1 - exp(-(7/9) * t/X0)] * turn_on(E)

where turn_on(E) is a smooth, explicitly labelled threshold approximation
(not a tabulated cross-section). The photon spectrum from the bremsstrahlung
module is integrated to obtain pairs per electron and the mean positron
energy. E4 / Level 2.
"""
from __future__ import annotations

import math

from .constants import M_E_C2_MEV

PAIR_THRESHOLD_MEV = 2.0 * M_E_C2_MEV


def turn_on_factor(photon_energy_mev: float, rise_scale_mev: float = 1.0) -> float:
    if photon_energy_mev < PAIR_THRESHOLD_MEV:
        return 0.0
    if rise_scale_mev <= 0:
        return 1.0
    return 1.0 - math.exp(-(photon_energy_mev - PAIR_THRESHOLD_MEV) / rise_scale_mev)


def pair_probability(
    photon_energy_mev: float,
    t_over_x0: float,
    rise_scale_mev: float = 1.0,
) -> float:
    if t_over_x0 < 0:
        raise ValueError("Target thickness fraction must be non-negative")
    if photon_energy_mev < PAIR_THRESHOLD_MEV:
        return 0.0
    asymptotic = 1.0 - math.exp(-(7.0 / 9.0) * t_over_x0)
    return min(1.0, asymptotic * turn_on_factor(photon_energy_mev, rise_scale_mev))


def pair_yield(
    spectrum: list[dict],
    t_over_x0: float,
    rise_scale_mev: float = 1.0,
    collection_efficiency: float = 0.2,
) -> dict:
    if not 0.0 <= collection_efficiency <= 1.0:
        raise ValueError("Collection efficiency must be within [0, 1]")
    if t_over_x0 < 0:
        raise ValueError("Target thickness fraction must be non-negative")

    pairs_per_electron = 0.0
    pair_energy_mev_per_electron = 0.0
    pair_energy_weighted = 0.0
    threshold_photons = 0.0
    pair_spectrum = []
    for bin_ in spectrum:
        energy = bin_["energy_mev"]
        photons = bin_["photons_per_bin"]
        if energy < PAIR_THRESHOLD_MEV:
            continue
        threshold_photons += photons
        p = pair_probability(energy, t_over_x0, rise_scale_mev)
        pairs = photons * p
        positron_kev = 0.5 * (energy - PAIR_THRESHOLD_MEV)   # energy sharing, symmetric approximation
        total_positron_mev = positron_kev + M_E_C2_MEV       # total energy incl. rest mass
        pairs_per_electron += pairs
        pair_energy_mev_per_electron += pairs * total_positron_mev
        pair_energy_weighted += pairs * energy
        pair_spectrum.append({
            "photon_energy_mev": energy,
            "pair_probability": p,
            "pairs_per_electron_per_mev": pairs / max(1e-12, (spectrum[1]["energy_mev"] - spectrum[0]["energy_mev"]) if len(spectrum) > 1 else 1.0),
            "positron_mean_kinetic_mev": positron_kev,
        })

    mean_positron_total = (pair_energy_mev_per_electron / pairs_per_electron) if pairs_per_electron > 0 else 0.0
    mean_positron_kinetic = max(0.0, mean_positron_total - M_E_C2_MEV)
    mean_photon_contributing = (pair_energy_weighted / pairs_per_electron) if pairs_per_electron > 0 else 0.0

    return {
        "threshold_mev": PAIR_THRESHOLD_MEV,
        "pairs_per_electron": pairs_per_electron,
        "pairs_per_100_electrons": pairs_per_electron * 100.0,
        "threshold_photons_per_electron": threshold_photons,
        "mean_positron_kinetic_mev": mean_positron_kinetic,
        "mean_positron_total_mev": mean_positron_total,
        "mean_contributing_photon_mev": mean_photon_contributing,
        "collection_efficiency": collection_efficiency,
        "captured_per_electron": pairs_per_electron * collection_efficiency,
        "pair_spectrum": pair_spectrum,
        "turn_on_scale_mev": rise_scale_mev,
        "fidelity": "Level 2 - analytical approximation",
        "evidence": "E3 threshold; E4 smooth turn-on and 7/9 asymptotic probability",
        "limitations": [
            "Smooth threshold turn-on is an approximation, not a tabulated cross-section.",
            "Energy sharing between e- and e+ is approximated as symmetric in the high-energy limit.",
            "No positron transport, annihilation, or target escape modelling in this module.",
            "Generated positrons are not usable collected positrons; collection is applied separately.",
        ],
    }
