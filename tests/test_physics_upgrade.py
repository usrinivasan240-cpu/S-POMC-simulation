"""Physics-upgrade verification: PHY-001..PHY-020 plus baseline regression."""
from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from backend.api.app import app
from backend.physics import (
    bremsstrahlung,
    dla_model,
    pair_production,
    positron_collection,
    positron_moderation,
    positron_trap,
    thermal_network,
    units,
)
from backend.physics.constants import M_E_C2_MEV
from backend.simulation.scenario_manager import load_scenario
from backend.simulation.simulation_engine import simulate
from backend.simulation.uncertainty import sensitivity_analysis
from backend.simulation.validation_center import run_validation

client = TestClient(app)


def _dla(**overrides):
    params = dict(
        n_stages=10,
        accelerating_field_mv_m=1.0,
        interaction_length_um=100.0,
        phase_offset_deg=0.0,
        sync_error_deg=0.0,
        stage_transmission=1.0,
        coupling_efficiency=1.0,
        input_energy_mev=0.2,
        bunch_charge_c=1e-12,
        drive_pulse_energy_j=1.0,
        optical_to_beam_efficiency=1.0,
        seed=1,
    )
    params.update(overrides)
    return dla_model.simulate_dla(**params)


def _spectrum(energy_mev: float, photons: float) -> list[dict]:
    return [
        {"energy_mev": energy_mev * 0.5, "dn_de": 0.0, "photons_per_bin": photons * 0.5},
        {"energy_mev": energy_mev, "dn_de": 0.0, "photons_per_bin": photons},
    ]


def test_phy_001_below_threshold_no_pairs():
    result = pair_production.pair_yield(_spectrum(0.5, 1e6), 0.2)
    assert result["pairs_per_electron"] == 0.0


def test_phy_002_pair_threshold_respected():
    assert pair_production.pair_probability(pair_production.PAIR_THRESHOLD_MEV - 1e-6, 1.0) == 0.0
    assert pair_production.pair_probability(pair_production.PAIR_THRESHOLD_MEV + 1e-6, 1.0) > 0.0
    assert pair_production.PAIR_THRESHOLD_MEV == pytest.approx(2.0 * M_E_C2_MEV)


def test_phy_003_zero_field_zero_gain():
    result = _dla(accelerating_field_mv_m=0.0)
    assert result["total_gain_mev"] == pytest.approx(0.0, abs=1e-15)
    assert result["final_energy_mev"] == pytest.approx(0.2)


def test_phy_004_phase_accelerates_and_decelerates():
    accel = _dla(phase_offset_deg=0.0)
    decel = _dla(phase_offset_deg=180.0)
    assert accel["total_gain_mev"] > 0
    assert decel["total_gain_mev"] < 0
    assert accel["accelerating_stages"] == accel["n_stages"]
    assert decel["decelerating_stages"] == decel["n_stages"]


def test_phy_005_zero_transmission_no_beam():
    result = _dla(stage_transmission=0.0)
    assert result["total_transmission"] == 0.0


def test_phy_006_energy_budget_respected():
    result = _dla(
        n_stages=100,
        accelerating_field_mv_m=5.0,
        interaction_length_um=1000.0,
        bunch_charge_c=1e-9,
        drive_pulse_energy_j=1e-9,
        optical_to_beam_efficiency=0.1,
    )
    limit = result["input_energy_mev"] + result["available_bunch_energy_j"] / (1e-9 * 1e6) + 1e-9
    assert result["energy_limited"]
    assert result["final_energy_mev"] <= limit


def test_phy_007_bremsstrahlung_accounting():
    result = bremsstrahlung.bremsstrahlung_spectrum(10.0, 2.0, 19.25, 6.76, 0.6)
    radiated = sum(b["energy_mev"] * b["photons_per_bin"] for b in result["spectrum"])
    assert radiated == pytest.approx(10.0 * result["radiated_fraction_of_beam_energy"], rel=1e-6)


def test_phy_008_pair_energy_accounting():
    result = pair_production.pair_yield(_spectrum(8.0, 1e3), 0.2)
    assert result["mean_nuclear_recoil_mev"] >= 0
    assert result["energy_conservation_relative_residual"] < 1e-3
    width = result["positron_spectrum"][1]["kinetic_mev"] - result["positron_spectrum"][0]["kinetic_mev"]
    integral = sum(b["pairs_per_electron_per_mev"] for b in result["positron_spectrum"]) * width
    assert integral == pytest.approx(result["pairs_per_electron"], rel=1e-6)


def test_phy_009_zero_b_no_confinement_claim():
    result = positron_collection.collection_model(
        pairs_per_second=1e9, mean_positron_kinetic_mev=1.0, b_field_t=0.0,
        aperture_radius_mm=20.0, acceptance_angle_deg=30.0, energy_acceptance_mev=30.0,
        collection_efficiency=0.3, transport_efficiency=0.8,
    )
    assert result["magnetic_confinement"] is False
    assert result["captured_per_s"] == 0.0


def test_phy_010_acceptance_influences_collection():
    kwargs = dict(
        pairs_per_second=1e9, mean_positron_kinetic_mev=1.0, b_field_t=2.0,
        acceptance_angle_deg=30.0, collection_efficiency=0.3, transport_efficiency=0.8,
    )
    wide = positron_collection.collection_model(aperture_radius_mm=20.0, energy_acceptance_mev=30.0, **kwargs)
    narrow = positron_collection.collection_model(aperture_radius_mm=0.2, energy_acceptance_mev=30.0, **kwargs)
    low_energy = positron_collection.collection_model(aperture_radius_mm=20.0, energy_acceptance_mev=0.1, **kwargs)
    assert narrow["captured_per_s"] < wide["captured_per_s"]
    assert low_energy["captured_per_s"] == 0.0


def test_phy_011_zero_moderation_efficiency():
    result = positron_moderation.moderation_model(1e6, 0.0, 0.7, 0.9, 1.5, 0.5)
    assert result["moderated_per_s"] == 0.0
    assert result["conservation_residual_per_s"] == pytest.approx(0.0, abs=1e-9)


def test_phy_012_zero_trap_injection_no_growth():
    times = [i * 10.0 for i in range(101)]
    result = positron_trap.integrate_population(times, 0.0, [True] * len(times), 100.0, 1e9, 0.0)
    assert max(result["population_series"]) == 0.0


def test_phy_013_trap_capacity_respected():
    times = [i * 10.0 for i in range(101)]
    result = positron_trap.integrate_population(times, 1e9, [True] * len(times), 1e9, 1000.0, 0.0)
    assert max(result["population_series"]) <= 1000.0 + 1e-9
    assert result["cumulative_overflow"] > 0
    assert result["balance_relative_residual"] < 1e-12


def test_phy_014_thermal_equilibrium_stable():
    times = [i * 10.0 for i in range(101)]
    result = thermal_network.simulate_network(times, {}, {"env_temp_c": 20.0})
    assert max(abs(node["final_c"] - 20.0) for node in result["nodes"].values()) < 1e-6


def test_phy_015_more_heat_higher_temperature():
    times = [i * 10.0 for i in range(201)]
    cold = thermal_network.simulate_network(times, {"target": 0.0}, {"env_temp_c": 20.0})
    hot = thermal_network.simulate_network(times, {"target": 100.0}, {"env_temp_c": 20.0})
    assert hot["nodes"]["target"]["final_c"] > cold["nodes"]["target"]["final_c"] + 1.0
    assert hot["nodes"]["radiator"]["final_c"] > cold["nodes"]["radiator"]["final_c"]


def test_phy_016_eclipse_reduces_pv():
    from backend.simulation.scenario_manager import deep_merge

    sunny = simulate(load_scenario("exploratory"))
    eclipsed = simulate(deep_merge(load_scenario("exploratory"), {"orbit": {"beta_deg": 0.0}}))
    assert eclipsed["meta"]["eclipse_fraction"] > sunny["meta"]["eclipse_fraction"]
    ts = eclipsed["timeseries"]
    in_eclipse = next(i for i, lit in enumerate(ts["sunlit"]) if not lit)
    in_sunlight = next(i for i, lit in enumerate(sunny["timeseries"]["sunlit"]) if lit)
    assert ts["p_solar_bus_w"][in_eclipse] == 0.0
    assert ts["irradiance_effective_w_m2"][in_eclipse] == 0.0
    assert sunny["timeseries"]["p_solar_bus_w"][in_sunlight] > 0.0


def test_phy_017_battery_within_limits():
    result = simulate(load_scenario("exploratory"))
    cfg = result["config"]["battery"]
    assert min(result["timeseries"]["soc"]) >= cfg["min_soc"] - 1e-9
    assert max(result["timeseries"]["soc"]) <= cfg["max_soc"] + 1e-9


def test_phy_018_energy_ledger_closes():
    result = simulate(load_scenario("conservative"))
    assert result["ledgers"]["energy"]["all_checks_passed"]


def test_phy_019_particle_ledger_closes():
    result = simulate(load_scenario("conservative"))
    assert result["ledgers"]["particle"]["all_checks_passed"]


def test_phy_020_api_compatibility():
    cfg = load_scenario("conservative")
    response = client.post("/api/simulate", json={"config": cfg, "duration_s": 600, "dt_s": 10})
    assert response.status_code == 200, response.text
    body = response.json()
    for key in ("meta", "config", "timeseries", "laser", "gun", "dla", "transport", "bremsstrahlung",
                "pair_production", "collection", "moderation", "trap", "chain", "power", "thermal",
                "ledgers", "evidence", "assumptions", "faults", "operating_state", "thermal_network"):
        assert key in body, key
    assert body["pair_production"]["positron_spectrum"]


def test_units_round_trip_and_dimensions():
    assert units.to_joules(1.0, "MeV") == pytest.approx(units.MEV_J)
    assert units.from_joules(units.MEV_J, "MeV") == pytest.approx(1.0)
    assert units.to_metres(1.0, "mm") == pytest.approx(1e-3)
    assert units.to_seconds(1.0, "ps") == pytest.approx(1e-12)
    assert units.to_hertz(1.0, "kHz") == pytest.approx(1e3)
    with pytest.raises(ValueError):
        units.assert_same_dimension("MeV", "T")
    with pytest.raises(ValueError):
        units.require_finite(float("nan"), "x")
    with pytest.raises(ValueError):
        units.require_finite(float("inf"), "x")


def test_validation_center_runs():
    report = run_validation(full=True)
    assert report["summary"]["failed"] == 0, [c for c in report["checks"] if c["status"] == "fail"]
    assert report["summary"]["not_available"] >= 1


def test_sensitivity_analysis_reports_ranking():
    cfg = load_scenario("conservative")
    result = sensitivity_analysis(
        cfg,
        parameters=["target.thickness_mm", "positron.moderation.efficiency"],
        relative_step=0.1,
        duration_s=600,
        dt_s=10,
    )
    assert len(result["rows"]) == 2 * len(result["outputs"])
    assert set(result["ranking"]) == set(result["outputs"])
    thickness_pairs = next(row for row in result["rows"] if row["parameter"] == "target.thickness_mm" and row["output"] == "pairs_per_s")
    moderation_pairs = next(row for row in result["rows"] if row["parameter"] == "positron.moderation.efficiency" and row["output"] == "pairs_per_s")
    assert thickness_pairs["elasticity"] > 0
    assert moderation_pairs["elasticity"] == pytest.approx(0.0, abs=1e-12)


def test_baseline_regression():
    import json
    from pathlib import Path

    from scripts.record_baseline import cases, metrics

    baseline_path = Path(__file__).resolve().parent / "baselines" / "scenario_baseline.json"
    baseline = json.loads(baseline_path.read_text(encoding="utf-8"))
    for name, cfg in cases().items():
        current = metrics(simulate(cfg))
        expected = baseline[name]
        for key, value in expected.items():
            actual = current[key]
            if isinstance(value, bool):
                assert actual is value, f"{name}/{key}"
            else:
                assert math.isclose(actual, value, rel_tol=1e-6, abs_tol=1e-9), f"{name}/{key}: {actual} vs {value}"
