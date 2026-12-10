"""Preliminary thermal balance.

Lumped thermal nodes: solar panel, tungsten target, and a radiator whose
temperature is a quasi-steady radiative balance. These are conceptual
thermal-engineering estimates, not a spacecraft thermal-control design.
"""
from __future__ import annotations

from .constants import SIGMA_SB


def radiator_temperature_k(heat_load_w: float, area_m2: float, emissivity: float, sink_temp_k: float = 250.0) -> float:
    if area_m2 <= 0 or not 0.0 < emissivity <= 1.0:
        raise ValueError("Invalid radiator parameters")
    q = max(0.0, heat_load_w)
    t4 = q / (emissivity * SIGMA_SB * area_m2) + sink_temp_k ** 4
    return t4 ** 0.25


def target_temperature_step_c(
    temp_c: float,
    heat_load_w: float,
    thermal_mass_j_k: float,
    conductance_w_k: float,
    bus_temp_c: float,
    emissivity: float,
    area_m2: float,
    env_temp_c: float,
    dt_s: float,
) -> float:
    if thermal_mass_j_k <= 0 or area_m2 <= 0:
        raise ValueError("Invalid target thermal parameters")
    t_k = temp_c + 273.15
    t_env = env_temp_c + 273.15
    q_rad = emissivity * SIGMA_SB * area_m2 * (t_k ** 4 - t_env ** 4)
    q_cond = conductance_w_k * (temp_c - bus_temp_c)
    d_t = dt_s * (heat_load_w - q_rad - q_cond) / thermal_mass_j_k
    return max(-270.0, min(2000.0, temp_c + d_t))


def heat_balance_summary(
    pv_area_m2: float,
    solar_absorptivity: float,
    radiator_area_m2: float,
    radiator_emissivity: float,
    laser_waste_w: float,
    electronics_w: float,
    target_deposited_w: float,
    battery_loss_w: float,
) -> dict:
    total = laser_waste_w + electronics_w + target_deposited_w + battery_loss_w
    t_rad = radiator_temperature_k(max(total, 1.0), radiator_area_m2, radiator_emissivity)
    return {
        "total_heat_load_w": total,
        "radiator_temperature_k": t_rad,
        "radiator_temperature_c": t_rad - 273.15,
        "components": {
            "laser_waste_w": laser_waste_w,
            "electronics_w": electronics_w,
            "target_deposited_w": target_deposited_w,
            "battery_loss_w": battery_loss_w,
        },
        "fidelity": "Level 2 - lumped preliminary heat balance",
        "evidence": "E4: radiator area, emissivity, and split of waste heat are design assumptions",
        "limitations": [
            "No view factors, conduction network, or transient radiator model.",
            "Not a spacecraft thermal-control design.",
        ],
    }
