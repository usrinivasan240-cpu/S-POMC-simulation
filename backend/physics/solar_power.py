"""Solar array and orbital illumination model.

P_solar = G * A * eta_pv(T) * cos(theta), clipped at zero when
cos(theta) <= 0 or the spacecraft is in eclipse.

Eclipse fraction for a circular orbit uses the standard cylindrical-shadow
geometry. Attitude is simplified: "tracking" orients the array normal to the
Sun in sunlight; "fixed" keeps a body-fixed normal whose angle sweeps with
orbital phase. This is a Level 2 illumination model, not a full attitude/
power-electronics solver.
"""
from __future__ import annotations

import math

from .constants import R_EARTH


def eclipse_fraction(altitude_km: float, beta_deg: float) -> float:
    if altitude_km < 0:
        raise ValueError("Altitude must be non-negative")
    h = altitude_km * 1e3
    beta = math.radians(abs(beta_deg))
    numerator = math.sqrt(h * h + 2.0 * R_EARTH * h)
    denominator = (R_EARTH + h) * math.cos(beta)
    if denominator <= 0:
        return 0.5
    ratio = numerator / denominator
    if ratio >= 1.0:
        return 0.0
    return math.acos(max(-1.0, min(1.0, ratio))) / math.pi


def is_sunlit(t_s: float, period_s: float, sun_fraction: float) -> bool:
    phase = (t_s % period_s) / period_s if period_s > 0 else 0.0
    return phase < sun_fraction


def cos_incidence(t_s: float, period_s: float, beta_deg: float, tracking: bool) -> float:
    beta = math.radians(abs(beta_deg))
    if tracking:
        return max(0.0, math.cos(beta))
    phase = (t_s % period_s) / period_s if period_s > 0 else 0.0
    return max(0.0, math.cos(beta) * math.cos(2.0 * math.pi * phase))


def panel_temperature_step(
    temp_k: float,
    irradiance_w_m2: float,
    panel_area_m2: float,
    absorptivity: float,
    emissivity: float,
    thermal_mass_j_k: float,
    dt_s: float,
    sink_temp_k: float = 4.0,
) -> float:
    """Lumped panel thermal balance (both faces radiating)."""
    q_absorbed = irradiance_w_m2 * panel_area_m2 * absorptivity
    q_radiated = 2.0 * emissivity * 5.670374419e-8 * panel_area_m2 * (temp_k ** 4 - sink_temp_k ** 4)
    temp_k = temp_k + dt_s * (q_absorbed - q_radiated) / max(thermal_mass_j_k, 1.0)
    return max(sink_temp_k, min(temp_k, 800.0))


def pv_power_w(
    irradiance_w_m2: float,
    area_m2: float,
    efficiency_ref: float,
    temp_k: float,
    temp_coeff_per_k: float,
    degradation: float,
    cos_theta: float,
) -> dict:
    if area_m2 < 0 or not 0.0 <= efficiency_ref <= 1.0:
        raise ValueError("Invalid PV array parameters")
    eta_temp = efficiency_ref * (1.0 + temp_coeff_per_k * (temp_k - 298.15))
    eta = max(0.0, min(1.0, eta_temp)) * max(0.0, min(1.0, degradation))
    geometric = max(0.0, cos_theta)
    p = irradiance_w_m2 * area_m2 * eta * geometric
    return {
        "power_w": max(0.0, p),
        "efficiency_temp_corrected": eta,
        "cos_incidence": geometric,
        "incident_power_w": irradiance_w_m2 * area_m2 * geometric,
    }
