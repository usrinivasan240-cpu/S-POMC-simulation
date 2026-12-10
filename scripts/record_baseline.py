"""Record reproducible baseline metrics for the standard scenarios.

Run from the project root before changing physics models:

    python scripts/record_baseline.py

The output is consumed by tests/test_baseline_regression.py.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.simulation.environment import apply_environment
from backend.simulation.scenario_manager import deep_merge, load_scenario
from backend.simulation.simulation_engine import simulate

OUTPUT = ROOT / "tests" / "baselines" / "scenario_baseline.json"


def cases() -> dict[str, dict]:
    exploratory = load_scenario("exploratory")
    return {
        "educational": load_scenario("educational"),
        "conservative": load_scenario("conservative"),
        "exploratory": exploratory,
        "ground": apply_environment(exploratory, "ground"),
        "orbital": apply_environment(exploratory, "orbital"),
        "low_solar": deep_merge(exploratory, {"solar": {"irradiance_w_m2": 600.0}}),
        "high_solar": deep_merge(exploratory, {"solar": {"irradiance_w_m2": 1600.0}}),
        "eclipse": deep_merge(exploratory, {"orbit": {"beta_deg": 0.0}, "simulation": {"payload_mode": "continuous"}}),
        "low_power": deep_merge(exploratory, {"solar": {"area_m2": 2.0}, "battery": {"capacity_wh": 200.0}}),
        "high_temp": deep_merge(
            exploratory,
            {
                "target": {
                    "thermal_mass_j_k": 50.0,
                    "conductance_w_k": 0.05,
                    "emissivity": 0.05,
                }
            },
        ),
    }


def metrics(result: dict) -> dict:
    ts = result["timeseries"]
    energy = result["ledgers"]["energy"]
    particle = result["ledgers"]["particle"]
    return {
        "final_electron_energy_mev": result["chain"]["final_electron_energy_mev"],
        "dla_gain_mev": result["chain"]["total_dla_gain_mev"],
        "dla_transmission": result["dla"]["total_transmission"],
        "photons_per_s": result["chain"]["photons_per_s"],
        "pairs_per_s": result["chain"]["pairs_per_s"],
        "pairs_per_electron": result["chain"]["pairs_per_electron"],
        "mean_positron_kinetic_mev": result["chain"]["mean_positron_kinetic_mev"],
        "captured_per_s": result["chain"]["captured_per_s"],
        "moderated_per_s": result["chain"]["moderated_per_s"],
        "trap_injected_per_s": result["chain"]["trap_injected_per_s"],
        "trap_equilibrium": result["chain"]["trap_equilibrium"],
        "trap_final_population": result["trap"]["final_population"],
        "min_soc_seen": result["power"]["min_soc_seen"],
        "payload_shed_steps": result["power"]["payload_shed_steps"],
        "target_temp_max_c": max(ts["target_temp_c"]),
        "radiator_temp_max_c": max(ts["radiator_temp_c"]),
        "panel_temp_max_c": max(ts["panel_temp_c"]),
        "energy_ledger_passed": energy["all_checks_passed"],
        "particle_ledger_passed": particle["all_checks_passed"],
    }


def main() -> None:
    results = {name: metrics(simulate(cfg)) for name, cfg in cases().items()}
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(results, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"wrote {OUTPUT} ({len(results)} cases)")


if __name__ == "__main__":
    main()
