"""Gamma-ray pair production in a high-Z target.

Physics:
  gamma + Z -> e- + e+ + Z
Threshold photon energy: 2 m_e c^2 = 1.021998 MeV (in the nuclear field).

The high-energy pair-production probability per radiation length approaches
7/9 (PDG), giving a thin-target probability

    p(E) ~ [1 - exp(-(7/9) * t/X0)] * turn_on(E)

where turn_on(E) is a smooth, explicitly labelled threshold approximation
(not a tabulated cross-section).

Energy sharing uses the complete-screening differential probability

    f(x) ~ x^2 + (1-x)^2 + (2/3) x (1-x)

with x the electron total-energy fraction. The distribution is symmetric, so
the mean positron energy equals the symmetric approximation, but the full
spectrum (and its median) is retained instead of only the mean. Nuclear recoil
is estimated from momentum conservation and reported explicitly.
E4 / Level 2.
"""
from __future__ import annotations

import math

from .constants import M_E_C2_MEV
from .units import require_finite

PAIR_THRESHOLD_MEV = 2.0 * M_E_C2_MEV
_TUNGSTEN_MASS_MEV_C2 = 183.84 * 931.49410242
_SPECTRUM_BINS = 48
_SHARING_SAMPLES = 80


def turn_on_factor(photon_energy_mev: float, rise_scale_mev: float = 1.0) -> float:
    require_finite(photon_energy_mev, "photon_energy_mev", minimum=0.0)
    require_finite(rise_scale_mev, "rise_scale_mev", minimum=0.0)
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
    require_finite(t_over_x0, "t_over_x0", minimum=0.0)
    if photon_energy_mev < PAIR_THRESHOLD_MEV:
        return 0.0
    asymptotic = 1.0 - math.exp(-(7.0 / 9.0) * t_over_x0)
    return min(1.0, asymptotic * turn_on_factor(photon_energy_mev, rise_scale_mev))


def sharing_weight(x: float) -> float:
    """Complete-screening differential probability for electron fraction x."""
    x = min(1.0, max(0.0, x))
    return x * x + (1.0 - x) * (1.0 - x) + (2.0 / 3.0) * x * (1.0 - x)


def valid_fraction_range(photon_energy_mev: float) -> tuple[float, float]:
    """Electron total-energy fraction range with both leptons above rest."""
    if photon_energy_mev <= PAIR_THRESHOLD_MEV:
        return 0.5, 0.5
    low = M_E_C2_MEV / photon_energy_mev
    high = 1.0 - low
    return low, high


def _sharing_samples(photon_energy_mev: float) -> list[tuple[float, float]]:
    low, high = valid_fraction_range(photon_energy_mev)
    if high <= low:
        return []
    dx = (high - low) / _SHARING_SAMPLES
    samples = []
    total = 0.0
    for i in range(_SHARING_SAMPLES):
        x = low + (i + 0.5) * dx
        weight = sharing_weight(x) * dx
        samples.append((x, weight))
        total += weight
    if total <= 0:
        return []
    return [(x, weight / total) for x, weight in samples]


def _spectrum_width_mev(spectrum: list[dict]) -> float:
    energies = sorted({float(b["energy_mev"]) for b in spectrum})
    if len(energies) < 2:
        return 1.0
    diffs = [b - a for a, b in zip(energies, energies[1:]) if b - a > 0]
    return sorted(diffs)[len(diffs) // 2] if diffs else 1.0


def pair_yield(
    spectrum: list[dict],
    t_over_x0: float,
    rise_scale_mev: float = 1.0,
    collection_efficiency: float = 0.2,
) -> dict:
    require_finite(collection_efficiency, "collection_efficiency", minimum=0.0, maximum=1.0)
    require_finite(t_over_x0, "t_over_x0", minimum=0.0)

    bin_width = _spectrum_width_mev(spectrum)
    pairs_per_electron = 0.0
    pair_energy_mev_per_electron = 0.0
    pair_energy_weighted = 0.0
    recoil_weighted = 0.0
    threshold_photons = 0.0
    pair_spectrum = []
    contributing = []

    for bin_ in spectrum:
        energy = float(bin_["energy_mev"])
        photons = float(bin_["photons_per_bin"])
        if energy < PAIR_THRESHOLD_MEV or photons <= 0:
            continue
        threshold_photons += photons
        p = pair_probability(energy, t_over_x0, rise_scale_mev)
        pairs = photons * p
        if pairs <= 0:
            pair_spectrum.append({
                "photon_energy_mev": energy,
                "pair_probability": p,
                "pairs_per_electron_per_mev": 0.0,
                "positron_mean_kinetic_mev": 0.0,
            })
            continue
        positron_kev = 0.5 * (energy - PAIR_THRESHOLD_MEV)
        total_positron_mev = positron_kev + M_E_C2_MEV
        pairs_per_electron += pairs
        pair_energy_mev_per_electron += pairs * total_positron_mev
        pair_energy_weighted += pairs * energy
        recoil_weighted += pairs * (energy * energy) / (2.0 * _TUNGSTEN_MASS_MEV_C2)
        contributing.append((energy, pairs))
        pair_spectrum.append({
            "photon_energy_mev": energy,
            "pair_probability": p,
            "pairs_per_electron_per_mev": pairs / max(1e-12, bin_width),
            "positron_mean_kinetic_mev": positron_kev,
        })

    max_kinetic = max((e - PAIR_THRESHOLD_MEV for e, _ in contributing), default=0.0)
    bin_width_k = max_kinetic / _SPECTRUM_BINS if max_kinetic > 0 else 1.0
    accum = [0.0] * _SPECTRUM_BINS
    for energy, pairs in contributing:
        for x, weight in _sharing_samples(energy):
            kinetic = max(0.0, (1.0 - x) * energy - M_E_C2_MEV)
            idx = min(_SPECTRUM_BINS - 1, int(kinetic / bin_width_k)) if bin_width_k > 0 else 0
            accum[idx] += pairs * weight
    total_accum = sum(accum)
    scale = pairs_per_electron / total_accum if total_accum > 0 else 0.0
    positron_spectrum = [
        {"kinetic_mev": (i + 0.5) * bin_width_k, "pairs_per_electron_per_mev": value * scale / bin_width_k}
        for i, value in enumerate(accum)
    ]
    cumulative = 0.0
    median = 0.0
    for entry in positron_spectrum:
        cumulative += entry["pairs_per_electron_per_mev"] * bin_width_k
        if cumulative >= 0.5 * pairs_per_electron:
            median = entry["kinetic_mev"]
            break

    mean_positron_total = (pair_energy_mev_per_electron / pairs_per_electron) if pairs_per_electron > 0 else 0.0
    mean_positron_kinetic = max(0.0, mean_positron_total - M_E_C2_MEV)
    mean_photon_contributing = (pair_energy_weighted / pairs_per_electron) if pairs_per_electron > 0 else 0.0
    mean_recoil = (recoil_weighted / pairs_per_electron) if pairs_per_electron > 0 else 0.0

    return {
        "threshold_mev": PAIR_THRESHOLD_MEV,
        "pairs_per_electron": pairs_per_electron,
        "pairs_per_100_electrons": pairs_per_electron * 100.0,
        "threshold_photons_per_electron": threshold_photons,
        "mean_positron_kinetic_mev": mean_positron_kinetic,
        "mean_positron_total_mev": mean_positron_total,
        "median_positron_kinetic_mev": median,
        "mean_contributing_photon_mev": mean_photon_contributing,
        "mean_nuclear_recoil_mev": mean_recoil,
        "energy_conservation_relative_residual": (
            mean_recoil / mean_photon_contributing if mean_photon_contributing > 0 else 0.0
        ),
        "energy_sharing_model": "complete-screening differential probability f(x) = x² + (1-x)² + (2/3)x(1-x)",
        "collection_efficiency": collection_efficiency,
        "captured_per_electron": pairs_per_electron * collection_efficiency,
        "pair_spectrum": pair_spectrum,
        "positron_spectrum": positron_spectrum,
        "turn_on_scale_mev": rise_scale_mev,
        "fidelity": "Level 2 - analytical approximation with screened energy-sharing distribution",
        "evidence": "E3 threshold; E4 smooth turn-on and 7/9 asymptotic probability",
        "limitations": [
            "Smooth threshold turn-on is an approximation, not a tabulated cross-section.",
            "The 7/9 asymptote is the complete-screening high-energy limit; no tabulated cross-section is used.",
            "Energy sharing follows the high-energy screened shape; angular distributions are not sampled.",
            "Nuclear recoil is an estimate from momentum conservation, not a tracked nucleus.",
            "No positron transport, annihilation, or target escape modelling in this module.",
            "Generated positrons are not usable collected positrons; collection is applied separately.",
        ],
    }
