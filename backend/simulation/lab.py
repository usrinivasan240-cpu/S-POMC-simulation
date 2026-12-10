"""Physics laboratory calculators.

Each function is independent of the mission simulation and returns both
results and the equations/variable definitions used, for transparent teaching.
"""
from __future__ import annotations

import math

from backend.physics import (
    bremsstrahlung,
    dla_model,
    electron_gun,
    pair_production,
    photoemission,
    positron_trap,
    relativity,
    solar_power,
)
from backend.physics.constants import E_CHARGE, M_E_C2_MEV


def _result(tool, title, equation, variables, results, units, note, evidence, fidelity="Level 2"):
    return {
        "tool": tool,
        "title": title,
        "equation": equation,
        "variables": variables,
        "results": results,
        "units": units,
        "note": note,
        "evidence": evidence,
        "fidelity": fidelity,
    }


def relativity_calc(p: dict) -> dict:
    k = float(p.get("kinetic_mev", 10.0))
    b = float(p.get("b_field_t", 1.0))
    if b < 0:
        raise ValueError("Magnetic field must be non-negative")
    r = relativity.relativistic_summary(k, b if b > 0 else None)
    return _result(
        "relativity", "Relativistic electron calculator",
        "gamma = 1 + K/(m_e c^2);  beta = sqrt(1 - 1/gamma^2);  v = beta c;  r_g = p/(qB)",
        {"K": "kinetic energy (MeV)", "gamma": "Lorentz factor", "beta": "v/c", "r_g": "gyroradius (m)"},
        {**r, "rest_energy_mev": M_E_C2_MEV},
        {"kinetic_mev": "MeV", "gamma": "-", "beta": "-", "velocity_m_s": "m/s", "momentum_mev_c": "MeV/c", "gyroradius_m": "m"},
        "Exact special-relativistic kinematics. Gyroradius is for a singly charged particle.",
        "E3 analytical",
    )


def photoemission_calc(p: dict) -> dict:
    wavelength = float(p.get("wavelength_nm", 266.0))
    phi = float(p.get("work_function_ev", 2.0))
    pulse_nj = float(p.get("pulse_energy_nj", 5.0))
    qe = float(p.get("quantum_efficiency", 0.01))
    bunch_ps = float(p.get("bunch_duration_ps", 2.0))
    m = photoemission.photoemission_model(wavelength, phi, pulse_nj * 1e-9, qe, bunch_ps)
    return _result(
        "photoemission", "Photocathode photoelectric calculator",
        "E_ph = hc/lambda;  K_max = E_ph - phi;  N_e = (E_pulse/E_ph) * QE",
        {"lambda": "wavelength (nm)", "phi": "work function (eV)", "QE": "quantum efficiency", "K_max": "maximum photoelectron kinetic energy (eV)"},
        m,
        {"photon_energy_ev": "eV", "max_photoelectron_kinetic_ev": "eV", "charge_per_bunch_pc": "pC", "peak_current_a": "A"},
        "Only emits when E_ph > phi. Constant effective QE is assumed.",
        "E3 threshold; E4 QE",
    )


def dla_calc(p: dict) -> dict:
    n = int(p.get("stages", 10))
    field = float(p.get("accelerating_field_mv_m", 1.0))
    length = float(p.get("interaction_length_um", 100.0))
    phase = float(p.get("phase_offset_deg", 0.0))
    sync = float(p.get("sync_error_deg", 0.0))
    coupling = float(p.get("coupling_efficiency", 0.9))
    transmission = float(p.get("stage_transmission", 0.995))
    input_energy = float(p.get("input_energy_mev", 0.2))
    charge_pc = float(p.get("charge_pc", 10.0))
    pulse_mj = float(p.get("pulse_energy_mj", 1.6))
    eta = float(p.get("optical_to_beam_efficiency", 0.1))
    r = dla_model.simulate_dla(
        n_stages=n, accelerating_field_mv_m=field, interaction_length_um=length,
        phase_offset_deg=phase, sync_error_deg=sync, stage_transmission=transmission,
        coupling_efficiency=coupling, input_energy_mev=input_energy,
        bunch_charge_c=charge_pc * 1e-12, drive_pulse_energy_j=pulse_mj * 1e-3,
        optical_to_beam_efficiency=eta, seed=7,
        transverse_field_ratio=float(p.get("transverse_field_ratio", 0.1)),
    )
    summary = {k: v for k, v in r.items() if k != "stages"}
    summary["delta_per_stage_kev_design"] = field * length * coupling / 1.0
    return _result(
        "dla", "DLA stage energy calculator",
        "dK_i = e E_acc L_eff T_i cos(phi_i);  K_N = K_0 + sum(dK_i);  E_bunch = Q K_N",
        {"E_acc": "effective accelerating field (MV/m)", "L_eff": "interaction length (um)", "T_i": "coupling factor", "phi_i": "relative phase"},
        summary,
        {"final_energy_mev": "MeV", "total_gain_mev": "MeV", "total_transmission": "-", "energy_spread_kev": "keV"},
        "Laser-energy-limited runs scale all stage gains. Not an EM/PIC simulation.",
        "E3 formula; E4/E5 parameters",
    )


def brems_calc(p: dict) -> dict:
    energy = float(p.get("electron_energy_mev", 14.0))
    thickness = float(p.get("thickness_mm", 2.0))
    density = float(p.get("density_g_cm3", 19.25))
    x0 = float(p.get("radiation_length_g_cm2", 6.76))
    share = float(p.get("radiative_share", 0.6))
    r = bremsstrahlung.bremsstrahlung_spectrum(energy, thickness, density, x0, share)
    return _result(
        "bremsstrahlung", "Bremsstrahlung photon spectrum explorer",
        "dN/dE ~ (1/E)(1 - E/E0);  t/X0 = rho t / X0_mass;  E_rad = f_rad E0",
        {"E0": "electron kinetic energy (MeV)", "t": "target thickness", "X0": "radiation length", "f_rad": "radiative energy fraction"},
        {**{k: v for k, v in r.items() if k != "spectrum"}, "spectrum": r["spectrum"]},
        {"energy_mev": "MeV", "dn_de": "photons / MeV / electron", "photons_per_electron": "-"},
        "Kramers approximation. Full Monte Carlo transport recommended for design.",
        "E3 spectral form; E4 radiative share",
    )


def pair_calc(p: dict) -> dict:
    photon = float(p.get("photon_energy_mev", 5.0))
    t_over_x0 = float(p.get("t_over_x0", 0.2))
    rise = float(p.get("rise_scale_mev", 1.0))
    prob = pair_production.pair_probability(photon, t_over_x0, rise)
    return _result(
        "pair", "Pair-production threshold calculator",
        "threshold: E_gamma >= 2 m_e c^2 = 1.021998 MeV;  p_pair ~ [1 - exp(-(7/9) t/X0)] * turn_on(E)",
        {"E_gamma": "photon energy (MeV)", "t/X0": "target thickness in radiation lengths", "p_pair": "pair probability per photon"},
        {
            "threshold_mev": pair_production.PAIR_THRESHOLD_MEV,
            "above_threshold": photon >= pair_production.PAIR_THRESHOLD_MEV,
            "pair_probability": prob,
            "turn_on_factor": pair_production.turn_on_factor(photon, rise),
            "asymptotic_probability": 1.0 - math.exp(-(7.0 / 9.0) * t_over_x0),
            "photon_energy_above_threshold_mev": photon - pair_production.PAIR_THRESHOLD_MEV if photon >= pair_production.PAIR_THRESHOLD_MEV else 0.0,
        },
        {"pair_probability": "-", "threshold_mev": "MeV"},
        "Smooth threshold turn-on is an approximation, not a tabulated cross-section.",
        "E3 threshold; E4 approximation",
    )


def efficiency_calc(p: dict) -> dict:
    factors = [
        ("injection", float(p.get("injection", 0.95))),
        ("dla_transmission", float(p.get("dla_transmission", 0.5))),
        ("transport", float(p.get("transport", 0.85))),
        ("collection", float(p.get("collection", 0.2))),
        ("moderation", float(p.get("moderation", 0.0002))),
        ("trap_injection", float(p.get("trap_injection", 0.5))),
    ]
    cumulative = 1.0
    rows = []
    for name, value in factors:
        if not 0 <= value <= 1:
            raise ValueError(f"{name} must be in [0, 1]")
        cumulative *= value
        rows.append({"stage": name, "efficiency": value, "cumulative": cumulative})
    return _result(
        "efficiency", "Cascade efficiency calculator",
        "eta_total = eta_1 * eta_2 * ... * eta_n",
        {"eta_i": "efficiency of each interface"},
        {"stages": rows, "total_efficiency": cumulative, "one_in_n": (1.0 / cumulative) if cumulative > 0 else None},
        {"efficiency": "-", "one_in_n": "-"},
        "Multiplying interface efficiencies assumes independent losses. Correlations are not modelled.",
        "E3 product; E4 factors",
    )


def trap_calc(p: dict) -> dict:
    r_in = float(p.get("r_in_per_s", 1e5))
    tau = float(p.get("lifetime_s", 500.0))
    n0 = float(p.get("initial_population", 0.0))
    t = float(p.get("time_s", 100.0))
    capacity = float(p.get("capacity", 5e8))
    if not 0 <= n0 <= capacity:
        raise ValueError("Initial population must be within capacity")
    n_t = positron_trap.analytic_population(t, r_in, n0, tau)
    n_t_capped = min(capacity, max(0.0, n_t))
    return _result(
        "trap", "Positron population calculator",
        "dN/dt = R_in - N/tau;  N(t) = R_in tau + (N0 - R_in tau) exp(-t/tau)",
        {"R_in": "successful injection rate (s^-1)", "tau": "effective loss lifetime (s)", "N0": "initial population", "N_eq": "equilibrium population"},
        {
            "equilibrium_population": r_in * tau,
            "population_at_time": n_t,
            "population_capped_at_capacity": n_t_capped,
            "capacity": capacity,
            "fraction_of_capacity": n_t_capped / capacity,
            "time_constants": t / tau if tau > 0 else None,
        },
        {"population": "count", "time": "s"},
        "Lumped single-species model. Not a plasma/trap simulation.",
        "E3 ODE; E4 parameters",
    )


def solar_calc(p: dict) -> dict:
    g = float(p.get("irradiance_w_m2", 1361.0))
    area = float(p.get("area_m2", 12.0))
    eta = float(p.get("efficiency", 0.3))
    theta = float(p.get("incidence_deg", 0.0))
    temp = float(p.get("panel_temp_k", 300.0))
    degradation = float(p.get("degradation", 0.95))
    hours = float(p.get("sunlight_hours", 1.0))
    r = solar_power.pv_power_w(
        g, area, eta, temp, float(p.get("temp_coeff_per_k", -0.0025)), degradation, math.cos(math.radians(theta))
    )
    return _result(
        "solar", "Solar array power calculator",
        "P = G A eta(T) cos(theta);  eta(T) = eta_ref [1 + beta(T - T_ref)];  E = P t",
        {"G": "irradiance (W/m^2)", "A": "array area (m^2)", "eta": "efficiency", "theta": "incidence angle"},
        {
            "power_w": r["power_w"],
            "incident_on_aperture_w": g * area * math.cos(math.radians(theta)),
            "efficiency_temp_corrected": r["efficiency_temp_corrected"],
            "cos_incidence": r["cos_incidence"],
            "energy_wh": r["power_w"] * hours,
        },
        {"power_w": "W", "energy_wh": "Wh"},
        "Cosine is clipped at zero when the array faces away from the Sun.",
        "E3 relation; E4 parameters",
    )


def budget_calc(p: dict) -> dict:
    generation = float(p.get("generation_w", 3000.0))
    load = float(p.get("load_w", 1500.0))
    battery_wh = float(p.get("battery_wh", 2500.0))
    soc = float(p.get("soc", 0.75))
    eclipse_min = float(p.get("eclipse_min", 33.0))
    margin = generation - load
    usable_wh = battery_wh * soc
    eclipse_wh = load * eclipse_min / 60.0
    return _result(
        "budget", "Energy budget calculator",
        "margin = P_gen - P_load;  E_eclipse = P_load t_eclipse;  endurance = E_usable/P_load",
        {"P_gen": "generation (W)", "P_load": "load (W)", "E_usable": "usable stored energy (Wh)"},
        {
            "margin_w": margin,
            "surplus_energy_wh_per_hour": margin,
            "usable_battery_wh": usable_wh,
            "eclipse_load_wh": eclipse_wh,
            "eclipse_margin_wh": usable_wh - eclipse_wh,
            "battery_endurance_h": usable_wh / load if load > 0 else None,
            "margin_fraction": margin / generation if generation > 0 else None,
        },
        {"power": "W", "energy": "Wh", "time": "h"},
        "Steady-state bookkeeping. Does not replace the full simulation.",
        "E3 arithmetic; E4 scenario values",
    )


TOOLS = {
    "relativity": relativity_calc,
    "photoemission": photoemission_calc,
    "dla": dla_calc,
    "bremsstrahlung": brems_calc,
    "pair": pair_calc,
    "efficiency": efficiency_calc,
    "trap": trap_calc,
    "solar": solar_calc,
    "budget": budget_calc,
}
