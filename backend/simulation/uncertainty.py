"""One-at-a-time uncertainty and sensitivity analysis.

For each selected parameter the engine is re-run at (1 - step) and (1 + step)
of its nominal value. The reported sensitivity is the dimensionless
elasticity

    S = (dY / Y) / (dX / X)

estimated with a central difference. This is a local, deterministic analysis:
it does not propagate distributions, correlations or model-form uncertainty.
"""
from __future__ import annotations

import copy
import math

from backend.simulation.simulation_engine import simulate

DEFAULT_PARAMETERS = [
    "solar.area_m2",
    "solar.efficiency",
    "laser.dla_drive.wall_plug_efficiency",
    "dla.sync_error_deg",
    "dla.stage_transmission",
    "target.thickness_mm",
    "pair_production.collection_efficiency",
    "positron.collection.efficiency",
    "positron.moderation.efficiency",
    "positron.trap.lifetime_s",
]

OUTPUTS = {
    "final_electron_energy_mev": lambda r: r["chain"]["final_electron_energy_mev"],
    "pairs_per_s": lambda r: r["chain"]["pairs_per_s"],
    "trap_equilibrium": lambda r: r["chain"]["trap_equilibrium"],
    "min_soc_seen": lambda r: r["power"]["min_soc_seen"],
    "target_temp_max_c": lambda r: max(r["timeseries"]["target_temp_c"]),
}


def _get(config: dict, path: str) -> float:
    node = config
    for key in path.split("."):
        if not isinstance(node, dict) or key not in node:
            raise KeyError(f"Unknown parameter path '{path}'")
        node = node[key]
    if isinstance(node, bool) or not isinstance(node, (int, float)):
        raise ValueError(f"Parameter '{path}' is not numeric")
    return float(node)


def _set(config: dict, path: str, value: float) -> dict:
    out = copy.deepcopy(config)
    parts = path.split(".")
    node = out
    for key in parts[:-1]:
        node = node[key]
    node[parts[-1]] = value
    return out


def _outputs(result: dict) -> dict[str, float]:
    values = {}
    for name, fn in OUTPUTS.items():
        value = float(fn(result))
        values[name] = value if math.isfinite(value) else 0.0
    return values


def sensitivity_analysis(
    config: dict,
    parameters: list[str] | None = None,
    relative_step: float = 0.1,
    duration_s: float | None = None,
    dt_s: float | None = None,
) -> dict:
    if not 0 < relative_step < 0.5:
        raise ValueError("relative_step must lie in (0, 0.5)")
    parameter_paths = parameters or DEFAULT_PARAMETERS
    base_result = simulate(config, duration_s=duration_s, dt_s=dt_s)
    base_outputs = _outputs(base_result)

    rows = []
    for path in parameter_paths:
        nominal = _get(config, path)
        low_value = nominal * (1.0 - relative_step)
        high_value = nominal * (1.0 + relative_step)
        low = _outputs(simulate(_set(config, path, low_value), duration_s=duration_s, dt_s=dt_s))
        high = _outputs(simulate(_set(config, path, high_value), duration_s=duration_s, dt_s=dt_s))
        for output, base_value in base_outputs.items():
            derivative = (high[output] - low[output]) / (high_value - low_value) if high_value != low_value else 0.0
            elasticity = derivative * nominal / base_value if base_value not in (0.0,) else 0.0
            rows.append({
                "parameter": path,
                "output": output,
                "nominal": nominal,
                "base": base_value,
                "low": low[output],
                "high": high[output],
                "elasticity": elasticity,
            })

    ranking = {}
    for output in base_outputs:
        ranking[output] = sorted(
            (row for row in rows if row["output"] == output),
            key=lambda row: abs(row["elasticity"]),
            reverse=True,
        )[:5]

    return {
        "relative_step": relative_step,
        "parameters": parameter_paths,
        "outputs": list(base_outputs),
        "base": base_outputs,
        "rows": rows,
        "ranking": ranking,
        "method": "central-difference one-at-a-time elasticity",
        "fidelity": "Level 2 - local deterministic sensitivity",
        "limitations": [
            "Local derivative at the nominal point; not a global or probabilistic uncertainty analysis.",
            "Parameters are varied independently; correlations are not modelled.",
            "Model-form and numerical uncertainty are not included.",
            "Elasticity near zero output can be misleading; absolute values are reported alongside.",
        ],
    }
