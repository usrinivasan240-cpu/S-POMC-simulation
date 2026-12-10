"""Unit tests for the physics modules."""
import math

import pytest

from backend.physics import (
    bremsstrahlung,
    dla_model,
    electron_gun,
    photoemission,
    positron_trap,
    relativity,
    solar_power,
)
from backend.physics.constants import C, HC_EV_NM, M_E_C2_MEV
from backend.physics.pair_production import PAIR_THRESHOLD_MEV, pair_probability


def test_gamma_and_beta():
    g = relativity.gamma_from_kinetic(M_E_C2_MEV)
    assert g == pytest.approx(2.0)
    assert relativity.beta_from_gamma(g) == pytest.approx(math.sqrt(3) / 2)
    assert relativity.velocity_from_kinetic(1e9) <= C
    assert relativity.velocity_from_kinetic(1e9) > 0.99 * C
    assert relativity.velocity_from_kinetic(0) == pytest.approx(0.0)


def test_gamma_rejects_negative():
    with pytest.raises(ValueError):
        relativity.gamma_from_kinetic(-1.0)


def test_photon_energy_266nm():
    assert photoemission.photon_energy_ev(266.0) == pytest.approx(HC_EV_NM / 266.0)
    assert photoemission.photon_energy_ev(266.0) == pytest.approx(4.66, abs=0.01)


def test_photoemission_threshold():
    below = photoemission.photoemission_model(800.0, 2.0, 5e-9, 0.01, 2.0)
    assert not below["threshold_met"]
    assert below["charge_per_bunch_c"] == 0
    above = photoemission.photoemission_model(266.0, 2.0, 5e-9, 0.01, 2.0)
    assert above["threshold_met"]
    expected_photons = 5e-9 / (above["photon_energy_ev"] * 1.602176634e-19)
    assert above["photons_per_pulse"] == pytest.approx(expected_photons, rel=1e-9)
    assert above["electrons_per_bunch"] == pytest.approx(expected_photons * 0.01, rel=1e-9)
    assert above["charge_per_bunch_pc"] == pytest.approx(
        above["electrons_per_bunch"] * 1.602176634e-19 * 1e12, rel=1e-9
    )


def test_dla_constant_phase_gain():
    r = dla_model.simulate_dla(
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
    # 1 MV/m * 100e-6 m = 100 eV per stage; 10 stages = 1 keV
    assert r["total_gain_mev"] == pytest.approx(0.001, rel=1e-9)
    assert r["final_energy_mev"] == pytest.approx(0.201, rel=1e-9)
    assert not r["energy_limited"]


def test_dla_phase_can_decelerate():
    r = dla_model.simulate_dla(
        n_stages=5,
        accelerating_field_mv_m=1.0,
        interaction_length_um=100.0,
        phase_offset_deg=180.0,
        sync_error_deg=0.0,
        stage_transmission=1.0,
        coupling_efficiency=1.0,
        input_energy_mev=0.1,
        bunch_charge_c=1e-15,
        drive_pulse_energy_j=1.0,
        optical_to_beam_efficiency=1.0,
        seed=1,
    )
    assert r["final_energy_mev"] == pytest.approx(0.0995, rel=1e-9)
    assert r["total_gain_mev"] == pytest.approx(-0.0005, rel=1e-9)
    assert all(s["delta_energy_mev"] < 0 for s in r["stages"])


def test_dla_energy_limited():
    r = dla_model.simulate_dla(
        n_stages=100,
        accelerating_field_mv_m=5.0,
        interaction_length_um=1000.0,
        phase_offset_deg=0.0,
        sync_error_deg=0.0,
        stage_transmission=1.0,
        coupling_efficiency=1.0,
        input_energy_mev=1.0,
        bunch_charge_c=1e-9,
        drive_pulse_energy_j=1e-9,
        optical_to_beam_efficiency=0.1,
        seed=1,
    )
    assert r["energy_limited"]
    assert r["gain_scale"] < 1.0
    assert r["final_energy_mev"] < 499.0


def test_dla_stage_count_validation():
    with pytest.raises(ValueError):
        dla_model.simulate_dla(
            n_stages=0, accelerating_field_mv_m=1.0, interaction_length_um=100.0,
            phase_offset_deg=0, sync_error_deg=0, stage_transmission=1.0,
            coupling_efficiency=1.0, input_energy_mev=1.0, bunch_charge_c=1e-12,
            drive_pulse_energy_j=1.0, optical_to_beam_efficiency=1.0,
        )


def test_pair_threshold():
    assert PAIR_THRESHOLD_MEV == pytest.approx(1.0219979, rel=1e-6)
    assert pair_probability(1.0, 0.2) == 0.0
    assert pair_probability(1.1, 0.2) > 0.0
    assert pair_probability(10.0, 0.2) > pair_probability(2.0, 0.2)


def test_solar_power_clipping():
    facing_away = solar_power.pv_power_w(1361, 10, 0.3, 298.15, -0.0025, 0.95, -0.2)
    assert facing_away["power_w"] == 0
    facing = solar_power.pv_power_w(1361, 10, 0.3, 298.15, -0.0025, 0.95, 1.0)
    assert facing["power_w"] > 0
    assert facing["power_w"] <= 1361 * 10 * 0.3 * 0.95 + 1e-9


def test_eclipse_bounds():
    assert 0 <= solar_power.eclipse_fraction(550, 35) <= 1
    assert 0 <= solar_power.eclipse_fraction(550, 89) <= 1
    assert solar_power.eclipse_fraction(550, 35) > 0


def test_bremsstrahlung_endpoint_and_conservation():
    r = bremsstrahlung.bremsstrahlung_spectrum(10.0, 2.0, 19.25, 6.76, 0.6)
    assert r["photons_per_electron"] > 0
    assert all(s["energy_mev"] <= 10.0 + 1e-9 for s in r["spectrum"])
    radiated = sum(s["energy_mev"] * s["photons_per_bin"] for s in r["spectrum"])
    assert radiated == pytest.approx(10.0 * r["radiated_fraction_of_beam_energy"], rel=1e-6)


def test_trap_equilibrium_and_ode():
    eq = positron_trap.equilibrium_population(1000, 10)
    assert eq == pytest.approx(10000)
    n = positron_trap.analytic_population(100, 1000, 0, 10)
    assert n == pytest.approx(10000, rel=1e-3)


def test_child_langmuir_positive():
    i = electron_gun.child_langmuir_current_a(100e3, 5e-3, 1e-6)
    assert i > 0
