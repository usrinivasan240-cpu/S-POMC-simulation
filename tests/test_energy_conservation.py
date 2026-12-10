"""Energy conservation, battery limits, and input validation tests."""
import pytest

from backend.simulation.scenario_manager import load_scenario
from backend.simulation.simulation_engine import simulate
from backend.simulation.validation import ValidationError, validate_config


@pytest.fixture(scope="module")
def conservative_result():
    return simulate(load_scenario("conservative"))


def test_energy_ledger_closes(conservative_result):
    energy = conservative_result["ledgers"]["energy"]
    assert energy["all_checks_passed"], [c for c in energy["checks"] if not c["passed"]]


def test_battery_stays_within_bounds(conservative_result):
    cfg = conservative_result["config"]
    ts = conservative_result["timeseries"]
    assert all(
        cfg["battery"]["min_soc"] - 1e-9 <= soc <= cfg["battery"]["max_soc"] + 1e-9
        for soc in ts["soc"]
    )
    assert all(e >= 0 for e in ts["battery_energy_wh"])


def test_battery_energy_is_not_created(conservative_result):
    # If PV is zero for the whole run and the payload is off, battery must not increase.
    cfg = load_scenario("conservative")
    cfg["solar"]["irradiance_w_m2"] = 0.0
    cfg["simulation"]["payload_mode"] = "disabled"
    r = simulate(cfg, duration_s=500, dt_s=10)
    e = r["timeseries"]["battery_energy_wh"]
    assert e[-1] <= e[0] + 1e-6


def test_energy_gain_bounded_by_laser():
    cfg = load_scenario("exploratory")
    r = simulate(cfg)
    energy = r["ledgers"]["energy"]
    check = next(c for c in energy["checks"] if c["id"] == "dla_energy_limit")
    assert check["passed"]


def test_invalid_config_rejected():
    cfg = load_scenario("conservative")
    cfg["dla"]["stages"] = 0
    with pytest.raises(ValidationError):
        validate_config(cfg)
    cfg = load_scenario("conservative")
    cfg["solar"]["efficiency"] = 1.5
    with pytest.raises(ValidationError):
        validate_config(cfg)
    cfg = load_scenario("conservative")
    cfg["battery"]["min_soc"] = 0.9
    cfg["battery"]["max_soc"] = 0.2
    with pytest.raises(ValidationError):
        validate_config(cfg)


def test_solar_never_exceeds_source():
    cfg = load_scenario("conservative")
    r = simulate(cfg, duration_s=3000, dt_s=10)
    solar = cfg["solar"]
    for g_eff, p in zip(r["timeseries"]["irradiance_effective_w_m2"], r["timeseries"]["p_solar_dc_w"]):
        assert p <= g_eff * solar["area_m2"] + 1e-6


def test_bad_timestep_rejected():
    cfg = load_scenario("conservative")
    with pytest.raises(ValidationError):
        simulate(cfg, duration_s=100, dt_s=0)
    with pytest.raises(ValidationError):
        simulate(cfg, duration_s=100000, dt_s=0.1)
