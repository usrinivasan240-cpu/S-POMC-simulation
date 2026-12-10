"""Modular lumped thermal network for the spacecraft.

    C_th dT/dt = Q_in - Q_out

Each node has a thermal capacitance, a radiative area/emissivity and a
conductance to the structure. The structure couples to the radiator, which
rejects heat to the environment. Integration uses explicit sub-stepping with a
stability margin derived from the local linearised loss rate; it is a lumped
network, not a finite-element thermal solution.

Capacitances, conductances and area splits are engineering assumptions (E4).
"""
from __future__ import annotations

import copy
import math

from .constants import SIGMA_SB
from .units import require_finite

DEFAULT_NODES: dict[str, dict] = {
    "solar_panel": {"capacitance_j_k": 45000.0, "area_m2": 12.0, "emissivity": 0.85, "conductance_to_structure_w_k": 8.0, "initial_c": 20.0, "min_c": -150.0, "max_c": 150.0},
    "battery": {"capacitance_j_k": 18000.0, "area_m2": 0.5, "emissivity": 0.8, "conductance_to_structure_w_k": 5.0, "initial_c": 20.0, "min_c": -20.0, "max_c": 60.0},
    "power_electronics": {"capacitance_j_k": 2500.0, "area_m2": 0.25, "emissivity": 0.8, "conductance_to_structure_w_k": 4.0, "initial_c": 20.0, "min_c": -30.0, "max_c": 85.0},
    "laser": {"capacitance_j_k": 2200.0, "area_m2": 0.2, "emissivity": 0.8, "conductance_to_structure_w_k": 3.0, "initial_c": 20.0, "min_c": -20.0, "max_c": 80.0},
    "photocathode": {"capacitance_j_k": 250.0, "area_m2": 0.01, "emissivity": 0.6, "conductance_to_structure_w_k": 0.4, "initial_c": 20.0, "min_c": -20.0, "max_c": 80.0},
    "dla": {"capacitance_j_k": 4200.0, "area_m2": 0.15, "emissivity": 0.7, "conductance_to_structure_w_k": 2.5, "initial_c": 20.0, "min_c": -30.0, "max_c": 120.0},
    "transport": {"capacitance_j_k": 1200.0, "area_m2": 0.08, "emissivity": 0.7, "conductance_to_structure_w_k": 1.2, "initial_c": 20.0, "min_c": -40.0, "max_c": 150.0},
    "target": {"capacitance_j_k": 200.0, "area_m2": 0.002, "emissivity": 0.3, "conductance_to_structure_w_k": 0.8, "initial_c": 20.0, "min_c": -50.0, "max_c": 800.0},
    "collection": {"capacitance_j_k": 2600.0, "area_m2": 0.2, "emissivity": 0.7, "conductance_to_structure_w_k": 2.0, "initial_c": 20.0, "min_c": -40.0, "max_c": 120.0},
    "moderator": {"capacitance_j_k": 700.0, "area_m2": 0.05, "emissivity": 0.6, "conductance_to_structure_w_k": 0.8, "initial_c": 20.0, "min_c": -40.0, "max_c": 150.0},
    "trap": {"capacitance_j_k": 1100.0, "area_m2": 0.08, "emissivity": 0.6, "conductance_to_structure_w_k": 1.0, "initial_c": 20.0, "min_c": -50.0, "max_c": 80.0},
    "avionics": {"capacitance_j_k": 3500.0, "area_m2": 0.3, "emissivity": 0.8, "conductance_to_structure_w_k": 5.0, "initial_c": 20.0, "min_c": -30.0, "max_c": 85.0},
    "structure": {"capacitance_j_k": 60000.0, "area_m2": 2.0, "emissivity": 0.8, "conductance_to_structure_w_k": 0.0, "initial_c": 20.0, "min_c": -100.0, "max_c": 120.0},
    "radiator": {"capacitance_j_k": 18000.0, "area_m2": 6.0, "emissivity": 0.9, "conductance_to_structure_w_k": 25.0, "initial_c": 20.0, "min_c": -150.0, "max_c": 100.0},
}

def default_network() -> dict:
    return {"nodes": copy.deepcopy(DEFAULT_NODES), "env_temp_c": -50.0}


def _merged_network(network: dict | None) -> dict:
    base = default_network()
    if not network:
        return base
    for key, value in (network.get("nodes") or {}).items():
        if key in base["nodes"] and isinstance(value, dict):
            base["nodes"][key].update(value)
        elif key not in base["nodes"]:
            base["nodes"][key] = {"capacitance_j_k": 1000.0, "area_m2": 0.1, "emissivity": 0.7,
                                  "conductance_to_structure_w_k": 1.0, "initial_c": 20.0,
                                  "min_c": -50.0, "max_c": 120.0, **value}
    if "env_temp_c" in network:
        base["env_temp_c"] = network["env_temp_c"]
    return base


def _heat_at(values, index: int) -> float:
    if isinstance(values, (list, tuple)):
        return float(values[index]) if index < len(values) else 0.0
    return float(values)


def _substeps(temps_c: dict[str, float], nodes: dict, dt_s: float) -> int:
    required = 0.0
    for node_id, props in nodes.items():
        capacitance = max(1.0, props["capacitance_j_k"])
        conductance = max(0.0, props["conductance_to_structure_w_k"])
        if node_id == "structure":
            conductance += max(0.0, nodes["radiator"]["conductance_to_structure_w_k"])
        temp_k = max(1.0, temps_c[node_id] + 273.15)
        radiative = 4.0 * props["emissivity"] * SIGMA_SB * props["area_m2"] * temp_k ** 3
        rate = (conductance + radiative) / capacitance
        if rate > 0:
            required = max(required, 0.2 / rate)
    if required <= 0:
        return 1
    return max(1, min(200, math.ceil(dt_s / required)))


def simulate_network(
    times_s: list[float],
    heat_inputs_w: dict[str, list[float] | float] | None = None,
    network: dict | None = None,
) -> dict:
    if len(times_s) < 2:
        raise ValueError("Thermal network needs at least two time samples")
    merged = _merged_network(network)
    nodes = merged["nodes"]
    env_temp_c = float(merged["env_temp_c"])
    require_finite(env_temp_c, "env_temp_c", minimum=-273.0, maximum=1000.0)
    env_k = env_temp_c + 273.15
    heat = heat_inputs_w or {}

    temps = {node_id: float(props["initial_c"]) for node_id, props in nodes.items()}
    observed_min = dict(temps)
    observed_max = dict(temps)
    rejected_j = 0.0
    absorbed_j = 0.0
    max_substeps = 1
    stability_limited = False
    sample_stride = max(1, (len(times_s) - 1) // 200)
    history = {node_id: [{"t": float(times_s[0]), "c": temps[node_id]}] for node_id in nodes}

    for i in range(1, len(times_s)):
        dt = float(times_s[i] - times_s[i - 1])
        if dt <= 0:
            continue
        n_sub = _substeps(temps, nodes, dt)
        max_substeps = max(max_substeps, n_sub)
        if n_sub >= 200:
            stability_limited = True
        h = dt / n_sub
        q_in = {node_id: max(0.0, _heat_at(heat.get(node_id, 0.0), i)) for node_id in nodes}
        absorbed_j += sum(q_in.values()) * dt
        for _ in range(n_sub):
            structure_c = temps["structure"]
            radiator_c = temps["radiator"]
            next_temps = {}
            for node_id, props in nodes.items():
                temp_c = temps[node_id]
                temp_k = temp_c + 273.15
                q_rad = props["emissivity"] * SIGMA_SB * props["area_m2"] * (temp_k ** 4 - env_k ** 4)
                rejected_j += max(0.0, q_rad) * h
                if node_id == "structure":
                    q_cond = sum(
                        other["conductance_to_structure_w_k"] * (structure_c - temps[other_id])
                        for other_id, other in nodes.items()
                        if other_id != "structure"
                    )
                elif node_id == "radiator":
                    q_cond = props["conductance_to_structure_w_k"] * (radiator_c - structure_c)
                else:
                    q_cond = props["conductance_to_structure_w_k"] * (temp_c - structure_c)
                d_temp = h * (q_in[node_id] - q_rad - q_cond) / max(1.0, props["capacitance_j_k"])
                next_temps[node_id] = max(-270.0, min(2000.0, temp_c + d_temp))
            temps = next_temps
            for node_id, temp_c in temps.items():
                observed_min[node_id] = min(observed_min[node_id], temp_c)
                observed_max[node_id] = max(observed_max[node_id], temp_c)
        if i % sample_stride == 0:
            for node_id, temp_c in temps.items():
                history[node_id].append({"t": float(times_s[i]), "c": temp_c})

    warnings = []
    summary_nodes = {}
    for node_id, props in nodes.items():
        final_c = temps[node_id]
        status = "nominal"
        if observed_max[node_id] > props["max_c"]:
            status = "over_temperature"
            warnings.append(f"Thermal over-temperature: {node_id} reached {observed_max[node_id]:.1f} °C (limit {props['max_c']:.1f} °C).")
        elif observed_min[node_id] < props["min_c"]:
            status = "under_temperature"
            warnings.append(f"Thermal under-temperature: {node_id} reached {observed_min[node_id]:.1f} °C (limit {props['min_c']:.1f} °C).")
        summary_nodes[node_id] = {
            "final_c": final_c,
            "min_c": observed_min[node_id],
            "max_c": observed_max[node_id],
            "limit_min_c": props["min_c"],
            "limit_max_c": props["max_c"],
            "status": status,
        }

    return {
        "nodes": summary_nodes,
        "history": history,
        "env_temp_c": env_temp_c,
        "heat_absorbed_j": absorbed_j,
        "radiated_j": rejected_j,
        "warnings": warnings,
        "max_substeps": max_substeps,
        "stability_limited": stability_limited,
        "fidelity": "Level 2 - modular lumped thermal network",
        "evidence": "E3 radiative/conduction relations; E4 node capacities, conductances and area splits",
        "limitations": [
            "Lumped capacitances and conductances are engineering assumptions, not a thermal-vacuum test.",
            "No view factors, contact resistances, heat pipes or finite-element gradients.",
            "Temperature limits are generic engineering assumptions per node.",
        ],
    }
