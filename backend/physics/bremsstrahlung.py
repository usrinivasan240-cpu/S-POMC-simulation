"""Bremsstrahlung target model.

Model basis and honesty statement
---------------------------------
The photon spectrum uses Kramers' thick-target spectral shape
    dN/dE ~ (1/E) * (1 - E/E0),  E_min <= E <= E0
normalised to a radiative energy fraction f_rad of the incident electron
kinetic energy. f_rad itself is estimated with a thin-target radiation-
length relation multiplied by an assumed radiative-loss share. This is a
documented *approximation* (Kramers 1923), NOT a validated Monte Carlo
transport calculation. Photon absorption, multiple scattering, and exact
angular distributions are not modelled. Marked E4 / Level 2.
"""
from __future__ import annotations

from .constants import M_E_C2_MEV

N_BINS = 140


def radiation_length_material(density_g_cm3: float, x0_mass_g_cm2: float) -> float:
    if density_g_cm3 <= 0 or x0_mass_g_cm2 <= 0:
        raise ValueError("Invalid material density or radiation length")
    return (x0_mass_g_cm2 / density_g_cm3) * 1e-2  # m


def bremsstrahlung_spectrum(
    electron_energy_mev: float,
    target_thickness_mm: float,
    density_g_cm3: float,
    x0_mass_g_cm2: float,
    radiative_share: float = 0.6,
    low_energy_cutoff_mev: float = 0.01,
    escape_fraction: float = 0.9,
    n_bins: int = N_BINS,
) -> dict:
    if electron_energy_mev <= 0:
        raise ValueError("Electron energy must be positive")
    if target_thickness_mm <= 0:
        raise ValueError("Target thickness must be positive")
    if not 0.0 <= radiative_share <= 1.0:
        raise ValueError("Radiative share must be within [0, 1]")

    x0_m = radiation_length_material(density_g_cm3, x0_mass_g_cm2)
    thickness_m = target_thickness_mm * 1e-3
    t_over_x0 = thickness_m / x0_m
    interaction_fraction = 1.0 - pow(2.718281828459045, -t_over_x0)
    radiated_fraction = interaction_fraction * radiative_share

    e0 = electron_energy_mev
    e_min = min(low_energy_cutoff_mev, e0 * 0.5)
    edges = [e_min + (e0 - e_min) * i / n_bins for i in range(n_bins + 1)]
    mids = [0.5 * (edges[i] + edges[i + 1]) for i in range(n_bins)]
    # Raw Kramers shape. Integrals computed numerically over the bin grid.
    raw = [(1.0 / e) * (1.0 - e / e0) for e in mids]
    de = (e0 - e_min) / n_bins
    integral_shape = sum(r * de for r in raw)
    if integral_shape <= 0:
        raise ValueError("Invalid Kramers spectrum normalisation")

    # Energy carried per electron = radiated_fraction * E0 [MeV].
    # dN/dE normalisation: integral E * dN/dE dE = radiated energy.
    energy_integral_raw = sum(r * m * de for r, m in zip(raw, mids))
    norm_energy = radiated_fraction * e0 / energy_integral_raw
    spectrum = []
    total_photons = 0.0
    above_threshold = 0.0
    threshold = 2.0 * M_E_C2_MEV
    for i, (e, r) in enumerate(zip(mids, raw)):
        dn_de = r * norm_energy                       # photons / MeV / electron
        d_photons = dn_de * de                        # photons / electron in bin
        total_photons += d_photons
        if e >= threshold:
            above_threshold += d_photons
        spectrum.append({
            "energy_mev": e,
            "dn_de": dn_de,
            "photons_per_bin": d_photons,
        })

    mean_photon = (radiated_fraction * e0 / total_photons) if total_photons > 0 else 0.0
    # Energy-weighted mean is above; number-weighted mean is useful too.
    num_mean = sum(s["energy_mev"] * s["photons_per_bin"] for s in spectrum) / total_photons if total_photons else 0.0

    radiative_power_fraction = radiated_fraction
    deposited_fraction = max(0.0, 1.0 - escape_fraction * radiated_fraction)

    return {
        "electron_energy_mev": e0,
        "target_thickness_mm": target_thickness_mm,
        "density_g_cm3": density_g_cm3,
        "radiation_length_g_cm2": x0_mass_g_cm2,
        "radiation_length_mm": x0_m * 1e3,
        "t_over_x0": t_over_x0,
        "radiative_share": radiative_share,
        "radiated_fraction_of_beam_energy": radiative_power_fraction,
        "deposited_fraction_of_beam_energy": deposited_fraction,
        "spectrum": spectrum,
        "photons_per_electron": total_photons,
        "photons_above_pair_threshold_per_electron": above_threshold,
        "mean_photon_energy_mev": mean_photon,
        "number_mean_photon_energy_mev": num_mean,
        "pair_threshold_mev": threshold,
        "n_bins": n_bins,
        "model": "Kramers thick-target spectral shape with thin-target radiative-fraction estimate",
        "fidelity": "Level 2 - documented analytical approximation",
        "evidence": "E3 spectral form (Kramers 1923); E4 radiative share and escape fraction",
        "limitations": [
            "No photon transport or absorption in the target after emission.",
            "Angular distribution and electron multiple scattering are not modelled.",
            "A full Geant4/EGS Monte Carlo is required for Level 3.",
        ],
    }
