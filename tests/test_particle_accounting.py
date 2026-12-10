"""Particle accounting and trap population tests."""
import pytest

from backend.physics import positron_trap
from backend.simulation.scenario_manager import load_scenario
from backend.simulation.simulation_engine import simulate


@pytest.fixture(scope="module")
def result():
    return simulate(load_scenario("conservative"))


def test_particle_ledger_closes(result):
    ledger = result["ledgers"]["particle"]
    assert ledger["all_checks_passed"], [c for c in ledger["checks"] if not c["passed"]]


def test_counts_are_monotonic_through_chain(result):
    c = result["ledgers"]["particle"]["counts"]
    assert c["emitted_electrons"] >= c["injected_electrons"]
    assert c["injected_electrons"] >= c["accelerated_electrons"]
    assert c["accelerated_electrons"] >= c["electrons_on_target"]
    assert c["generated_positrons"] >= c["captured_positrons"]
    assert c["captured_positrons"] >= c["moderated_positrons"]
    assert c["moderated_positrons"] >= c["trap_injected_positrons"]


def test_trap_population_balance(result):
    trap = result["trap"]
    change = trap["final_population"] - result["config"]["positron"]["trap"]["initial_population"]
    assert trap["cumulative_injected"] == pytest.approx(
        trap["cumulative_lost"] + trap["cumulative_overflow"] + change, rel=1e-9, abs=1e-6
    )
    assert 0 <= trap["final_population"] <= trap["capacity"]


def test_trap_no_injection_decays():
    t = [i * 10.0 for i in range(101)]
    r = positron_trap.integrate_population(t, 0.0, [False] * len(t), 100.0, 1e6, 50000)
    assert r["final_population"] < 50000
    assert r["final_population"] == pytest.approx(50000 * (1 - 10.0 / 100.0) ** 100, rel=1e-9)


def test_trap_capacity_clipping():
    t = [i * 10.0 for i in range(101)]
    r = positron_trap.integrate_population(t, 1e9, [True] * len(t), 1e9, 1000, 0)
    assert r["final_population"] == pytest.approx(1000)
    assert r["cumulative_overflow"] > 0


def test_no_beam_means_no_positrons():
    cfg = load_scenario("conservative")
    cfg["laser"]["cathode"]["pulse_energy_nj"] = 0.0
    r = simulate(cfg, duration_s=1000, dt_s=10)
    assert r["chain"]["emitted_per_s"] == 0
    assert r["ledgers"]["particle"]["counts"]["generated_positrons"] == 0
