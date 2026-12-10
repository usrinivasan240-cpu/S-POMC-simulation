"""Central scientific units, conversions and numerical checks.

Internally the simulation uses SI. Displayed units are converted explicitly at
the boundary. This module is intentionally small and dependency-free; it does
not attempt a full dimensional-analysis type system.

Dimension groups are declared for the units used by the project so that a
mixed-unit expression can be rejected instead of silently misinterpreted.
"""
from __future__ import annotations

import math

from .constants import C, E_CHARGE, H_PLANCK, K_B, M_E, M_E_C2_MEV, SIGMA_SB

EV_J = E_CHARGE
MEV_J = 1e6 * E_CHARGE
KEV_J = 1e3 * E_CHARGE
GEV_J = 1e9 * E_CHARGE

UNIT_DIMENSIONS: dict[str, str] = {
    "J": "energy",
    "eV": "energy",
    "keV": "energy",
    "MeV": "energy",
    "GeV": "energy",
    "W": "power",
    "mW": "power",
    "T": "magnetic_flux_density",
    "mT": "magnetic_flux_density",
    "m": "length",
    "mm": "length",
    "um": "length",
    "nm": "length",
    "s": "time",
    "ps": "time",
    "fs": "time",
    "K": "temperature",
    "C": "temperature",
    "kg": "mass",
    "V": "voltage",
    "kV": "voltage",
    "MV/m": "electric_field",
    "V/m": "electric_field",
    "Hz": "frequency",
    "kHz": "frequency",
    "MHz": "frequency",
    "GHz": "frequency",
    "C_coulomb": "charge",
    "pC": "charge",
}

_ENERGY_TO_J = {"J": 1.0, "eV": EV_J, "keV": KEV_J, "MeV": MEV_J, "GeV": GEV_J}
_POWER_TO_W = {"W": 1.0, "mW": 1e-3}
_LENGTH_TO_M = {"m": 1.0, "mm": 1e-3, "um": 1e-6, "nm": 1e-9}
_TIME_TO_S = {"s": 1.0, "ps": 1e-12, "fs": 1e-15}
_FREQ_TO_HZ = {"Hz": 1.0, "kHz": 1e3, "MHz": 1e6, "GHz": 1e9}


def _convert(value: float, table: dict[str, float], from_unit: str, to_unit: str, name: str) -> float:
    if from_unit not in table or to_unit not in table:
        raise ValueError(f"{name}: unsupported conversion {from_unit} -> {to_unit}")
    require_finite(value, name)
    return value * table[from_unit] / table[to_unit]


def to_joules(value: float, unit: str = "J") -> float:
    return _convert(value, _ENERGY_TO_J, unit, "J", "energy")


def from_joules(value_j: float, unit: str = "J") -> float:
    return _convert(value_j, _ENERGY_TO_J, "J", unit, "energy")


def to_watts(value: float, unit: str = "W") -> float:
    return _convert(value, _POWER_TO_W, unit, "W", "power")


def to_metres(value: float, unit: str = "m") -> float:
    return _convert(value, _LENGTH_TO_M, unit, "m", "length")


def from_metres(value_m: float, unit: str = "m") -> float:
    return _convert(value_m, _LENGTH_TO_M, "m", unit, "length")


def to_seconds(value: float, unit: str = "s") -> float:
    return _convert(value, _TIME_TO_S, unit, "s", "time")


def to_hertz(value: float, unit: str = "Hz") -> float:
    return _convert(value, _FREQ_TO_HZ, unit, "Hz", "frequency")


def celsius_to_kelvin(value_c: float) -> float:
    require_finite(value_c, "temperature_c")
    return value_c + 273.15


def kelvin_to_celsius(value_k: float) -> float:
    require_finite(value_k, "temperature_k")
    if value_k < 0:
        raise ValueError("Absolute temperature must be non-negative")
    return value_k - 273.15


def require_finite(value, name: str, minimum: float | None = None, maximum: float | None = None) -> float:
    """Validate a numeric input: finite and within optional bounds."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a real number (got {value!r})")
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f"{name} must be finite (got {number})")
    if minimum is not None and number < minimum:
        raise ValueError(f"{name} must be >= {minimum} (got {number})")
    if maximum is not None and number > maximum:
        raise ValueError(f"{name} must be <= {maximum} (got {number})")
    return number


def assert_same_dimension(a_unit: str, b_unit: str, context: str = "quantity") -> None:
    """Reject combining values whose declared dimensions differ."""
    if a_unit not in UNIT_DIMENSIONS or b_unit not in UNIT_DIMENSIONS:
        raise ValueError(f"{context}: unknown unit in '{a_unit}' or '{b_unit}'")
    dim_a = UNIT_DIMENSIONS[a_unit]
    dim_b = UNIT_DIMENSIONS[b_unit]
    if dim_a != dim_b:
        raise ValueError(f"{context}: dimension mismatch ({a_unit} [{dim_a}] vs {b_unit} [{dim_b}])")


def photon_energy_ev(wavelength_nm: float) -> float:
    require_finite(wavelength_nm, "wavelength_nm", minimum=1e-9)
    return H_PLANCK * C / (wavelength_nm * 1e-9) / E_CHARGE


def electron_rest_energy_mev() -> float:
    return M_E * C * C / MEV_J


def thermal_energy_ev(temperature_k: float) -> float:
    require_finite(temperature_k, "temperature_k", minimum=0.0)
    return K_B * temperature_k / E_CHARGE


def stefan_boltzmann_flux(temperature_k: float) -> float:
    require_finite(temperature_k, "temperature_k", minimum=0.0)
    return SIGMA_SB * temperature_k ** 4


REFERENCE_CONSTANTS = {
    "c_m_s": C,
    "elementary_charge_c": E_CHARGE,
    "electron_mass_kg": M_E,
    "electron_rest_energy_mev": M_E_C2_MEV,
    "planck_j_s": H_PLANCK,
    "boltzmann_j_k": K_B,
    "stefan_boltzmann_w_m2_k4": SIGMA_SB,
}
