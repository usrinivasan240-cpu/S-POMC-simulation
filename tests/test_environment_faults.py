"""Tests for the environment mapping and engineering fault engines."""
from __future__ import annotations

import copy

from backend.simulation.environment import apply_environment, list_environments
from backend.simulation.faults import OPERATING_STATES, SEVERITIES, detect_faults, operate_state
from backend.simulation.scenario_manager import default_config, deep_merge
from backend.simulation.simulation_engine import simulate


FAULT_KEYS = {
    "id", "name", "severity", "variable", "actual", "threshold", "subsystem",
    "downstream", "mitigation", "response",
}


def _base(overrides: dict | None = None) -> dict:
    cfg = copy.deepcopy(default_config())
    if overrides:
        cfg = deep_merge(cfg, overrides)
    return cfg


def test_environment_presets_apply_expected_fields():
    cfg = _base()
    ground = apply_environment(cfg, "ground")
    assert ground["environment"]["mode"] == "ground"
    assert ground["power"]["external_supply_w"] > 0
    assert ground["thermal"]["environment_temp_c"] == 22.0

    orbital = apply_environment(ground, "orbital")
    assert orbital["environment"]["mode"] == "orbital"
    assert orbital["power"]["external_supply_w"] == 0.0
    assert orbital["orbit"]["altitude_km"] == 550.0

    custom = apply_environment(orbital, "custom")
    assert custom["environment"]["mode"] == "custom"


def test_environment_catalogue_has_three_modes():
    catalogue = list_environments()
    assert [m["id"] for m in catalogue["modes"]] == ["ground", "orbital", "custom"]
    for mode in catalogue["modes"]:
        assert mode["fields"], f"{mode['id']} has no editable fields"
        for field in mode["fields"]:
            assert field["paths"], f"{mode['id']}/{field['id']} has no config path"


def test_ground_mode_disables_eclipse():
    cfg = apply_environment(_base(), "ground")
    result = simulate(cfg)
    assert result["meta"]["eclipse_fraction"] == 0.0
    assert result["meta"]["sunlight_fraction"] == 1.0


def test_ground_external_supply_appears_in_energy_ledger():
    cfg = apply_environment(_base(), "ground")
    result = simulate(cfg)
    external = [i for i in result["ledgers"]["energy"]["items"] if i["id"] == "external_supply"]
    assert external and external[0]["value_j"] > 0
    assert result["ledgers"]["energy"]["all_checks_passed"]


def test_fault_bundle_shape_and_state():
    result = simulate(_base())
    bundle = result["faults"]
    assert set(bundle["counts"]) == set(SEVERITIES)
    assert bundle["worst_severity"] in SEVERITIES
    for fault in bundle["items"]:
        assert FAULT_KEYS <= set(fault)
        assert fault["severity"] in SEVERITIES
        assert fault["response"]
    assert result["operating_state"]["state"] in OPERATING_STATES


def test_battery_depletion_is_detected():
    cfg = _base({
        "solar": {"irradiance_w_m2": 0.0},
        "battery": {"capacity_wh": 1.0, "initial_soc": 0.4, "min_soc": 0.15},
        "simulation": {"payload_mode": "continuous", "duration_orbits": 1.0},
    })
    result = simulate(cfg)
    ids = {f["id"] for f in result["faults"]["items"]}
    assert "PWR-001" in ids or "PWR-002" in ids
    assert result["faults"]["counts"]["CRITICAL"] >= 1 or result["faults"]["counts"]["HIGH"] >= 1


def test_detect_faults_is_pure_over_result():
    result = simulate(_base())
    before = len(result["faults"]["items"])
    again = detect_faults(result["config"], result)
    assert len(again["items"]) == before
    assert operate_state(result)["state"] == result["operating_state"]["state"]
