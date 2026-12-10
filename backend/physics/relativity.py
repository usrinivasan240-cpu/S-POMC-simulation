"""Relativistic single-particle kinematics.

Level 2 analytical model. Exact special-relativistic relations; no
non-relativistic shortcuts are used.
"""
from __future__ import annotations

from .constants import C, E_CHARGE, M_E_C2_MEV


def gamma_from_kinetic(kinetic_mev: float) -> float:
    """Lorentz factor from kinetic energy in MeV."""
    if kinetic_mev < 0:
        raise ValueError("Kinetic energy must be non-negative")
    return 1.0 + kinetic_mev / M_E_C2_MEV


def kinetic_from_gamma(gamma: float) -> float:
    if gamma < 1.0:
        raise ValueError("Lorentz gamma must be >= 1")
    return (gamma - 1.0) * M_E_C2_MEV


def beta_from_gamma(gamma: float) -> float:
    if gamma < 1.0:
        raise ValueError("Lorentz gamma must be >= 1")
    return (1.0 - 1.0 / (gamma * gamma)) ** 0.5


def velocity_from_kinetic(kinetic_mev: float) -> float:
    """Particle speed in m/s."""
    return beta_from_gamma(gamma_from_kinetic(kinetic_mev)) * C


def momentum_mev_c(kinetic_mev: float) -> float:
    """Total momentum in MeV/c."""
    g = gamma_from_kinetic(kinetic_mev)
    return (g * g - 1.0) ** 0.5 * M_E_C2_MEV


def momentum_si(kinetic_mev: float) -> float:
    """Total momentum in kg m/s."""
    return momentum_mev_c(kinetic_mev) * 1e6 * E_CHARGE / C


def gyroradius_m(kinetic_mev: float, b_tesla: float, charge_units: float = 1.0) -> float:
    """Relativistic gyroradius r = p / (|q| B). charge_units = |q|/e."""
    if b_tesla <= 0:
        raise ValueError("Magnetic field must be positive")
    return momentum_si(kinetic_mev) / (abs(charge_units) * E_CHARGE * b_tesla)


def kinetic_from_voltage(voltage_v: float, efficiency: float = 1.0) -> float:
    """Kinetic energy (MeV) gained across a potential difference."""
    if voltage_v < 0:
        raise ValueError("Accelerating voltage must be non-negative")
    return voltage_v * efficiency / 1e6


def relativistic_summary(kinetic_mev: float, b_tesla: float | None = None) -> dict:
    g = gamma_from_kinetic(kinetic_mev)
    beta = beta_from_gamma(g)
    out = {
        "kinetic_mev": kinetic_mev,
        "gamma": g,
        "beta": beta,
        "velocity_m_s": beta * C,
        "velocity_fraction_c": beta,
        "momentum_mev_c": momentum_mev_c(kinetic_mev),
        "total_energy_mev": g * M_E_C2_MEV,
    }
    if b_tesla is not None and b_tesla > 0:
        out["gyroradius_m"] = gyroradius_m(kinetic_mev, b_tesla)
    return out
