"""S-POMC simulation engine.

Orchestrates reduced-order physics modules, an energy-conserving power/battery
time integration, thermal nodes, and a lumped positron-trap population model.
The engine never creates energy or particles: every interface has an explicit
efficiency or loss.
"""
from __future__ import annotations

import math
import time
from datetime import datetime, timezone

from backend.physics import (
    beam_transport,
    bremsstrahlung,
    dla_model,
    electron_gun,
    energy_ledger,
    evidence,
    laser_system,
    pair_production,
    particle_ledger,
    photoemission,
    positron_collection,
    positron_moderation,
    positron_trap,
    relativity,
    solar_power,
    thermal_model,
    thermal_network,
)
from backend.physics.constants import E_CHARGE
from backend.simulation import faults as fault_engine
from backend.simulation.scenario_manager import deep_merge
from backend.simulation.validation import validate_config, ValidationError


def _payload_allowed(cfg: dict, t_s: float, sunlit: bool) -> bool:
    mode = cfg["simulation"]["payload_mode"]
    if mode == "disabled":
        return False
    if mode == "sunlight_only":
        return sunlit
    return True


def _build_chain(cfg: dict, warnings: list[str]) -> dict:
    rep = cfg["laser"]["cathode"]["rep_rate_hz"]
    cath = cfg["laser"]["cathode"]
    pc = cfg["photocathode"]
    dla_cfg = cfg["dla"]
    tr = cfg["transport"]
    tgt = cfg["target"]
    pair_cfg = cfg["pair_production"]
    pos = cfg["positron"]

    emission = photoemission.photoemission_model(
        wavelength_nm=cath["wavelength_nm"],
        work_function_ev=pc["work_function_ev"],
        pulse_energy_j=cath["pulse_energy_nj"] * 1e-9,
        quantum_efficiency=pc["quantum_efficiency"],
        bunch_duration_ps=pc["bunch_duration_ps"],
    )
    if not emission["threshold_met"]:
        warnings.append(
            f"Photon energy {emission['photon_energy_ev']:.3f} eV does not exceed the "
            f"{pc['work_function_ev']:.3f} eV work function. No photoelectrons are emitted."
        )

    gun = electron_gun.electron_source_summary(
        charge_per_bunch_c=emission["charge_per_bunch_c"],
        rep_rate_hz=rep,
        extraction_voltage_kv=pc["extraction_voltage_kv"],
        injection_efficiency=pc["injection_efficiency"],
        bunch_duration_ps=pc["bunch_duration_ps"],
        initial_energy_spread_ev=pc["initial_energy_spread_ev"],
        spot_radius_mm=pc.get("spot_radius_mm", 0.5),
        gap_mm=pc.get("gap_mm", 5.0),
    )
    warnings.extend(gun["warnings"])

    laser = laser_system.full_laser_summary(cfg["laser"])
    drive_optical_delivered = laser["dla_drive"]["delivered_optical_power_w"]
    drive_pulse_eff = cfg["laser"]["dla_drive"]["pulse_energy_mj"] * 1e-3 * cfg["laser"]["dla_drive"]["optical_transmission"]

    dla = dla_model.simulate_dla(
        n_stages=dla_cfg["stages"],
        accelerating_field_mv_m=dla_cfg["accelerating_field_mv_m"],
        interaction_length_um=dla_cfg["interaction_length_um"],
        phase_offset_deg=dla_cfg["phase_offset_deg"],
        sync_error_deg=dla_cfg["sync_error_deg"],
        stage_transmission=dla_cfg["stage_transmission"],
        coupling_efficiency=dla_cfg["coupling_efficiency"],
        input_energy_mev=gun["initial_energy_mev"],
        bunch_charge_c=gun["injected_charge_per_bunch_c"],
        drive_pulse_energy_j=drive_pulse_eff,
        optical_to_beam_efficiency=dla_cfg["optical_to_beam_efficiency"],
        energy_spread_initial_ev=pc["initial_energy_spread_ev"],
        seed=int(cfg["simulation"]["seed"]),
        transverse_field_ratio=dla_cfg.get("transverse_field_ratio", 0.1),
    )
    if dla["energy_limited"]:
        warnings.append(
            "DLA requested energy gain exceeds the delivered laser pulse energy times the "
            "optical-to-beam efficiency. Stage gains were scaled down (laser-energy-limited)."
        )
    if dla_cfg["stages"] >= 100:
        warnings.append(
            "The multistage DLA configuration (>=100 stages) is a proposed research target. "
            "It has not been experimentally demonstrated as an integrated accelerator."
        )

    input_charge = gun["injected_charge_per_bunch_c"] * dla["total_transmission"]
    transport = beam_transport.transport_model(
        input_energy_mev=dla["final_energy_mev"],
        input_charge_per_bunch_c=input_charge,
        rep_rate_hz=rep,
        length_m=tr["length_m"],
        transmission_efficiency=tr["transmission_efficiency"],
        spot_radius_mm=tr.get("input_spot_mm", tgt["beam_spot_mm"]),
        divergence_mrad=tr["divergence_mrad"],
        aperture_radius_mm=tr["aperture_radius_mm"],
        energy_spread_mev=dla["energy_spread_mev"],
    )

    target_energy = transport["output_energy_mev"]
    brems = bremsstrahlung.bremsstrahlung_spectrum(
        electron_energy_mev=target_energy,
        target_thickness_mm=tgt["thickness_mm"],
        density_g_cm3=tgt["density_g_cm3"],
        x0_mass_g_cm2=tgt["radiation_length_g_cm2"],
        radiative_share=tgt["radiative_share"],
        low_energy_cutoff_mev=tgt.get("low_energy_cutoff_mev", 0.01),
        escape_fraction=tgt["photon_escape_fraction"],
    )
    pair = pair_production.pair_yield(
        spectrum=brems["spectrum"],
        t_over_x0=brems["t_over_x0"],
        rise_scale_mev=pair_cfg["rise_scale_mev"],
        collection_efficiency=pos["collection"]["efficiency"],
    )

    pairs_per_s = transport["average_current_at_target_a"] / E_CHARGE * pair["pairs_per_electron"]
    collection = positron_collection.collection_model(
        pairs_per_second=pairs_per_s,
        mean_positron_kinetic_mev=pair["mean_positron_kinetic_mev"],
        b_field_t=pos["collection"]["b_field_t"],
        aperture_radius_mm=pos["collection"]["aperture_radius_mm"],
        acceptance_angle_deg=pos["collection"]["acceptance_angle_deg"],
        energy_acceptance_mev=pos["collection"]["energy_acceptance_mev"],
        collection_efficiency=pos["collection"]["efficiency"],
        transport_efficiency=pos["collection"]["transport_efficiency"],
    )
    moderation = positron_moderation.moderation_model(
        incident_per_s=collection["transported_to_moderator_per_s"],
        moderator_efficiency=pos["moderation"]["efficiency"],
        transmission=pos["moderation"]["transmission"] * pos["transport"]["transmission"],
        acceptance_fraction=pos["moderation"]["acceptance_fraction"],
        output_energy_ev=pos["moderation"]["output_energy_ev"],
        output_energy_spread_ev=pos["moderation"]["output_energy_spread_ev"],
    )
    trap_injected_per_s = (
        moderation["moderated_per_s"] * pos["trap"]["injection_efficiency"]
    )

    injected_per_s = gun["average_current_a"] / E_CHARGE
    emitted_per_s = emission["electrons_per_bunch"] * rep
    accelerated_per_s = injected_per_s * dla["total_transmission"]
    target_per_s = transport["average_current_at_target_a"] / E_CHARGE

    photons_per_s = target_per_s * brems["photons_per_electron"]
    photons_above = target_per_s * brems["photons_above_pair_threshold_per_electron"]

    return {
        "laser": laser,
        "emission": emission,
        "gun": gun,
        "dla": dla,
        "transport": transport,
        "brems": brems,
        "pair": pair,
        "collection": collection,
        "moderation": moderation,
        "rates": {
            "rep_rate_hz": rep,
            "emitted_per_s": emitted_per_s,
            "injected_per_s": injected_per_s,
            "accelerated_per_s": accelerated_per_s,
            "electrons_target_per_s": target_per_s,
            "photons_per_s": photons_per_s,
            "photons_above_threshold_per_s": photons_above,
            "pairs_per_s": pairs_per_s,
            "captured_per_s": collection["captured_per_s"],
            "transported_per_s": collection["transported_to_moderator_per_s"],
            "moderated_per_s": moderation["moderated_per_s"],
            "trap_injected_per_s": trap_injected_per_s,
            "photons_per_electron": brems["photons_per_electron"],
            "pairs_per_electron": pair["pairs_per_electron"],
            "injection_efficiency": pc["injection_efficiency"],
            "dla_transmission": dla["total_transmission"],
            "transport_transmission": transport["transmission"],
            "collection_efficiency": collection["collection_efficiency"],
            "collection_transport_efficiency": collection["transport_efficiency"],
            "moderation_efficiency": (
                moderation["moderated_per_s"] / collection["transported_to_moderator_per_s"]
                if collection["transported_to_moderator_per_s"] > 0 else 0.0
            ),
            "trap_injection_efficiency": pos["trap"]["injection_efficiency"],
            "trap_initial_population": pos["trap"]["initial_population"],
            "drive_optical_delivered_w": drive_optical_delivered,
            "beam_at_target_w": transport["beam_power_at_target_w"],
            "dla_beam_gain_w": (
                gun["injected_charge_per_bunch_c"] * rep * dla["total_gain_mev"] * 1e6
            ),
            "injected_beam_power_w": (
                gun["injected_charge_per_bunch_c"] * rep * gun["initial_energy_mev"] * 1e6
            ),
            "transmission_loss_power_w": (
                (gun["injected_charge_per_bunch_c"] - input_charge * transport["transmission"])
                * rep * dla["final_energy_mev"] * 1e6
            ),
            "laser_electrical_w": laser["total_electrical_power_w"],
            "laser_optical_w": (
                laser["cathode"]["delivered_optical_power_w"]
                + laser["dla_drive"]["delivered_optical_power_w"]
            ),
            "laser_waste_w": (
                laser["cathode"]["electrical_power_w"] - laser["cathode"]["delivered_optical_power_w"]
                + laser["dla_drive"]["electrical_power_w"] - laser["dla_drive"]["delivered_optical_power_w"]
            ),
            "target_deposited_w": transport["beam_power_at_target_w"] * brems["deposited_fraction_of_beam_energy"],
            "brems_escaping_w": transport["beam_power_at_target_w"] * brems["radiated_fraction_of_beam_energy"] * cfg["target"]["photon_escape_fraction"],
            "pair_energy_w": pairs_per_s * pair["mean_contributing_photon_mev"] * 1e6 * E_CHARGE,
            "moderated_positron_energy_w": moderation["moderated_per_s"] * pos["moderation"]["output_energy_ev"] * E_CHARGE,
        },
    }


def _comparisons(cfg: dict, chain: dict) -> list[dict]:
    dla_cfg = cfg["dla"]
    pc = cfg["photocathode"]
    drive_pulse_eff = (
        cfg["laser"]["dla_drive"]["pulse_energy_mj"] * 1e-3
        * cfg["laser"]["dla_drive"]["optical_transmission"]
    )
    counts = [1, 10, 50, 100, 130]
    results = []
    for n in counts:
        r = dla_model.simulate_dla(
            n_stages=n,
            accelerating_field_mv_m=dla_cfg["accelerating_field_mv_m"],
            interaction_length_um=dla_cfg["interaction_length_um"],
            phase_offset_deg=dla_cfg["phase_offset_deg"],
            sync_error_deg=dla_cfg["sync_error_deg"],
            stage_transmission=dla_cfg["stage_transmission"],
            coupling_efficiency=dla_cfg["coupling_efficiency"],
            input_energy_mev=chain["gun"]["initial_energy_mev"],
            bunch_charge_c=chain["gun"]["injected_charge_per_bunch_c"],
            drive_pulse_energy_j=drive_pulse_eff,
            optical_to_beam_efficiency=dla_cfg["optical_to_beam_efficiency"],
            energy_spread_initial_ev=pc["initial_energy_spread_ev"],
            seed=int(cfg["simulation"]["seed"]),
        )
        results.append({
            "stages": n,
            "final_energy_mev": r["final_energy_mev"],
            "gain_mev": r["total_gain_mev"],
            "transmission": r["total_transmission"],
            "energy_limited": r["energy_limited"],
            "energy_spread_kev": r["energy_spread_kev"],
        })
    return results


def _simulate_time(cfg: dict, chain: dict, times: list[float], dt_s: float) -> dict:
    orbit = cfg["orbit"]
    solar_cfg = cfg["solar"]
    battery = cfg["battery"]
    power = cfg["power"]
    sim = cfg["simulation"]
    pos = cfg["positron"]
    th = cfg["thermal"]
    rep = chain["rates"]["rep_rate_hz"]

    period = orbit["period_s"]
    environment_mode = str(cfg.get("environment", {}).get("mode", "orbital")).lower()
    eclipse_frac = (
        0.0
        if environment_mode == "ground"
        else solar_power.eclipse_fraction(orbit["altitude_km"], orbit["beta_deg"])
    )
    sun_fraction = max(0.0, min(1.0, 1.0 - eclipse_frac))
    external_supply_w = (
        max(0.0, float(power.get("external_supply_w", 0.0)))
        if environment_mode == "ground"
        else 0.0
    )

    capacity_wh = battery["capacity_wh"]
    e_wh = capacity_wh * battery["initial_soc"]
    panel_temp_k = solar_cfg.get("initial_temp_k", 290.0)
    target_temp_c = th.get("target_initial_temp_c", 20.0)
    trap_flags: list[bool] = []
    payload_flags: list[bool] = []

    fixed_loads = [
        dict(load) for load in power["loads"]
        if load.get("enabled", True)
    ]
    payload_power = chain["rates"]["laser_electrical_w"]
    payload_group = [
        {"id": "dla_drive_laser", "name": "DLA drive laser (computed)", "power_w": chain["laser"]["dla_drive"]["electrical_power_w"],
         "priority": 5, "enabled": True, "duty_cycle": 1.0, "group": "payload", "min_soc": sim.get("payload_min_soc", 0.35)},
        {"id": "cathode_laser", "name": "Cathode laser (computed)", "power_w": chain["laser"]["cathode"]["electrical_power_w"],
         "priority": 5, "enabled": True, "duty_cycle": 1.0, "group": "payload", "min_soc": sim.get("payload_min_soc", 0.35)},
    ]
    all_loads = fixed_loads + payload_group

    ts = {key: [] for key in [
        "t", "sunlit", "cos_incidence", "irradiance_effective_w_m2", "p_solar_dc_w", "p_solar_bus_w",
        "p_requested_w", "p_served_w", "p_payload_w", "p_battery_charge_w", "p_battery_discharge_w",
        "p_margin_w", "p_curtailed_w", "p_shed_w", "battery_energy_wh", "soc", "panel_temp_c",
        "target_temp_c", "radiator_temp_c", "trap_population", "trap_injection_rate_per_s",
        "trap_loss_rate_per_s", "safe_mode", "payload_operating",
    ]}
    load_energy_bus_j: dict[str, float] = {load["id"]: 0.0 for load in all_loads}

    accum = {
        "solar_incident_j": 0.0, "pv_electrical_j": 0.0, "mppt_loss_j": 0.0, "pv_bus_j": 0.0,
        "served_bus_j": 0.0, "delivered_j": 0.0, "distribution_loss_j": 0.0,
        "battery_charge_bus_j": 0.0, "battery_discharge_bus_j": 0.0,
        "battery_loss_j": 0.0, "curtailed_j": 0.0, "external_supply_j": 0.0,
    }
    active_time = 0.0
    payload_shed_steps = 0
    safe_mode_steps = 0
    min_soc_seen = battery["initial_soc"]
    initial_battery_j = e_wh * 3600.0

    for idx, t in enumerate(times):
        sunlit = solar_power.is_sunlit(t, period, sun_fraction)
        cos_inc = solar_power.cos_incidence(
            t, period, orbit["beta_deg"], orbit.get("attitude", "sun_tracking") == "sun_tracking"
        ) if sunlit else 0.0
        g = solar_cfg["irradiance_w_m2"] if sunlit else 0.0
        pv = solar_power.pv_power_w(
            irradiance_w_m2=g,
            area_m2=solar_cfg["area_m2"],
            efficiency_ref=solar_cfg["efficiency"],
            temp_k=panel_temp_k,
            temp_coeff_per_k=solar_cfg["temp_coeff_per_k"],
            degradation=solar_cfg["degradation"],
            cos_theta=cos_inc,
        )
        pv_dc = pv["power_w"]
        pv_bus = pv_dc * power["mppt_efficiency"] * power["dc_dc_efficiency"]
        soc = e_wh / capacity_wh if capacity_wh > 0 else 0.0
        e_usable_wh = max(0.0, (soc - battery["min_soc"]) * capacity_wh)
        dt_h = dt_s / 3600.0
        discharge_cap_bus = min(
            battery["max_discharge_w"],
            e_usable_wh * battery["discharge_efficiency"] / dt_h if dt_h > 0 else 0.0,
        )
        available_bus = pv_bus + discharge_cap_bus + external_supply_w
        external_used_w = 0.0

        payload_allowed = _payload_allowed(cfg, t, sunlit)
        payload_by_soc = soc >= sim.get("payload_min_soc", 0.35)
        payload_requested = payload_allowed and payload_by_soc

        groups: dict[str, dict] = {}
        for load in all_loads:
            gid = load.get("group", load["id"])
            if gid == "payload" and not payload_requested:
                continue
            if soc < load.get("min_soc", 0.0):
                continue
            bucket = groups.setdefault(gid, {
                "id": gid,
                "priority": load["priority"],
                "min_soc": load.get("min_soc", 0.0),
                "loads": [],
                "power_w": 0.0,
            })
            bucket["priority"] = min(bucket["priority"], load["priority"])
            bucket["min_soc"] = max(bucket["min_soc"], load.get("min_soc", 0.0))
            bucket["loads"].append(load)
            bucket["power_w"] += load["power_w"] * load.get("duty_cycle", 1.0)

        requested = sum(grp["power_w"] for grp in groups.values())
        served_total = requested
        served_groups = {gid: True for gid in groups}
        if requested > available_bus:
            for grp in sorted(groups.values(), key=lambda x: (-x["priority"], -x["power_w"])):
                if served_total <= available_bus:
                    break
                served_total -= grp["power_w"]
                served_groups[grp["id"]] = False
        served_total = max(0.0, served_total)
        external_used_w = min(external_supply_w, served_total)

        payload_group_served = served_groups.get("payload", False) and payload_requested
        payload_operating = bool(payload_group_served)
        payload_power_served = (
            sum(grp["power_w"] for gid, grp in groups.items() if gid == "payload" and served_groups.get(gid))
        )

        for gid, grp in groups.items():
            if not served_groups.get(gid, False):
                continue
            for load in grp["loads"]:
                p = load["power_w"] * load.get("duty_cycle", 1.0)
                load_energy_bus_j[load["id"]] = load_energy_bus_j.get(load["id"], 0.0) + p * dt_s

        if payload_requested and not payload_operating:
            payload_shed_steps += 1
            safe_mode_steps += 1

        net = pv_bus + external_used_w - served_total
        charge_w = 0.0
        discharge_w = 0.0
        curtailed = 0.0
        charge_stored_wh = 0.0
        discharge_stored_wh = 0.0
        if net >= 0:
            space_wh = max(0.0, (battery["max_soc"] * capacity_wh) - e_wh)
            charge_w = min(net, battery["max_charge_w"], space_wh / dt_h if dt_h > 0 else 0.0)
            charge_stored_wh = charge_w * dt_h * battery["charge_efficiency"]
            e_wh = min(battery["max_soc"] * capacity_wh, e_wh + charge_stored_wh)
            curtailed = max(0.0, net - charge_w)
            accum["battery_charge_bus_j"] += charge_w * dt_s
            accum["battery_loss_j"] += charge_w * dt_s * (1.0 - battery["charge_efficiency"])
        else:
            discharge_w = min(-net, battery["max_discharge_w"], discharge_cap_bus)
            discharge_stored_wh = discharge_w * dt_h / battery["discharge_efficiency"]
            e_wh = max(battery["min_soc"] * capacity_wh, e_wh - discharge_stored_wh)
            accum["battery_discharge_bus_j"] += discharge_w * dt_s
            accum["battery_loss_j"] += (
                discharge_w * dt_s / battery["discharge_efficiency"] - discharge_w * dt_s
            )

        accum["external_supply_j"] += external_used_w * dt_s
        accum["solar_incident_j"] += g * solar_cfg["area_m2"] * max(0.0, cos_inc) * dt_s
        accum["pv_electrical_j"] += pv_dc * dt_s
        accum["mppt_loss_j"] += (pv_dc - pv_bus) * dt_s
        accum["pv_bus_j"] += pv_bus * dt_s
        accum["served_bus_j"] += served_total * dt_s
        accum["delivered_j"] += served_total * power["distribution_efficiency"] * dt_s
        accum["distribution_loss_j"] += served_total * (1.0 - power["distribution_efficiency"]) * dt_s
        accum["curtailed_j"] += curtailed * dt_s

        if payload_operating and idx < len(times) - 1:
            active_time += dt_s
        payload_flags.append(payload_operating)
        trap_flags.append(payload_operating)

        target_heat_w = chain["rates"]["target_deposited_w"] if payload_operating else 0.0
        target_temp_c = thermal_model.target_temperature_step_c(
            temp_c=target_temp_c,
            heat_load_w=target_heat_w,
            thermal_mass_j_k=th.get("target_thermal_mass_j_k", 200.0),
            conductance_w_k=th.get("target_conductance_w_k", 0.8),
            bus_temp_c=th.get("bus_temperature_c", 20.0),
            emissivity=th.get("target_emissivity", 0.3),
            area_m2=th.get("target_area_m2", 0.002),
            env_temp_c=th.get("environment_temp_c", -50.0),
            dt_s=dt_s,
        )
        laser_waste = chain["rates"]["laser_waste_w"] if payload_operating else 0.0
        fixed_served = max(0.0, served_total - payload_power_served)
        heat_now = laser_waste + 0.35 * fixed_served + target_heat_w
        radiator_temp_k = thermal_model.radiator_temperature_k(
            max(heat_now, 1.0), th["radiator_area_m2"], th["radiator_emissivity"]
        )

        panel_temp_k = solar_power.panel_temperature_step(
            temp_k=panel_temp_k,
            irradiance_w_m2=g * max(0.0, cos_inc),
            panel_area_m2=solar_cfg["area_m2"],
            absorptivity=solar_cfg.get("absorptivity", 0.9),
            emissivity=solar_cfg.get("emissivity", 0.85),
            thermal_mass_j_k=solar_cfg["thermal_mass_j_k"],
            dt_s=dt_s,
        )

        soc = e_wh / capacity_wh
        min_soc_seen = min(min_soc_seen, soc)
        ts["t"].append(t)
        ts["sunlit"].append(bool(sunlit))
        ts["cos_incidence"].append(cos_inc)
        ts["irradiance_effective_w_m2"].append(g * cos_inc)
        ts["p_solar_dc_w"].append(pv_dc)
        ts["p_solar_bus_w"].append(pv_bus)
        ts["p_requested_w"].append(requested)
        ts["p_served_w"].append(served_total)
        ts["p_payload_w"].append(payload_power_served)
        ts["p_battery_charge_w"].append(charge_w)
        ts["p_battery_discharge_w"].append(discharge_w)
        ts["p_margin_w"].append(net)
        ts["p_curtailed_w"].append(curtailed)
        ts["p_shed_w"].append(max(0.0, requested - served_total))
        ts["battery_energy_wh"].append(e_wh)
        ts["soc"].append(soc)
        ts["panel_temp_c"].append(panel_temp_k - 273.15)
        ts["target_temp_c"].append(target_temp_c)
        ts["radiator_temp_c"].append(radiator_temp_k - 273.15)
        ts["safe_mode"].append(bool(payload_requested and not payload_operating))
        ts["payload_operating"].append(bool(payload_operating))

    # Trap population integration over the generated timeline.
    trap_flags_shifted = [False] + payload_flags[:-1]
    trap = positron_trap.integrate_population(
        times_s=times,
        r_in_per_s=chain["rates"]["trap_injected_per_s"],
        active_flags=trap_flags_shifted,
        lifetime_s=pos["trap"]["lifetime_s"],
        capacity=pos["trap"]["capacity"],
        initial_population=pos["trap"]["initial_population"],
    )
    ts["trap_population"] = trap["population_series"]
    ts["trap_injection_rate_per_s"] = trap["injection_rate_series"]
    ts["trap_loss_rate_per_s"] = trap["loss_rate_series"]

    final_battery_j = e_wh * 3600.0
    accum.update({
        "battery_initial_j": initial_battery_j,
        "battery_final_j": final_battery_j,
        "charge_efficiency": battery["charge_efficiency"],
        "discharge_efficiency": battery["discharge_efficiency"],
        "pv_conversion_loss_j": max(0.0, accum["solar_incident_j"] - accum["pv_electrical_j"]),
        "optical_to_beam_efficiency": cfg["dla"]["optical_to_beam_efficiency"],
    })

    active_fraction = active_time / max(1e-9, times[-1] - times[0]) if len(times) > 1 else 0.0
    return {
        "timeseries": ts,
        "trap": trap,
        "accum": accum,
        "active_time_s": active_time,
        "active_fraction": active_fraction,
        "payload_shed_steps": payload_shed_steps,
        "safe_mode_steps": safe_mode_steps,
        "min_soc_seen": min_soc_seen,
        "sun_fraction": sun_fraction,
        "eclipse_fraction": eclipse_frac,
        "load_energy_bus_j": load_energy_bus_j,
        "payload_power_w": payload_power,
        "sim_dt_s": dt_s,
    }


def simulate(config: dict, duration_s: float | None = None, dt_s: float | None = None) -> dict:
    started = time.perf_counter()
    cfg = deep_merge({}, config)
    validate_config(cfg)
    warnings: list[str] = []

    period = cfg["orbit"]["period_s"]
    duration = float(duration_s) if duration_s is not None else float(period) * float(cfg["simulation"].get("duration_orbits", 2.0))
    dt = float(dt_s) if dt_s is not None else float(cfg["simulation"]["dt_s"])
    if duration <= 0 or dt <= 0:
        raise ValidationError("Simulation duration and timestep must be positive")
    if duration / dt > 20000:
        raise ValidationError("Requested time resolution is too fine (>20,000 steps). Increase dt or shorten duration.")
    n_steps = int(math.floor(duration / dt)) + 1
    times = [i * dt for i in range(n_steps)]
    # Force last sample to exactly match duration when divisible; otherwise keep uniform grid.
    if times and duration - times[-1] > dt * 0.5 and times[-1] < duration:
        times.append(duration)

    chain = _build_chain(cfg, warnings)
    dla = chain["dla"]
    comparisons = _comparisons(cfg, chain)
    time_result = _simulate_time(cfg, chain, times, dt)
    accum = time_result["accum"]

    active_s = max(0.0, time_result["active_time_s"])
    rates = chain["rates"]
    trap = time_result["trap"]

    thermal_ts = time_result["timeseries"]
    operating_flags = thermal_ts["payload_operating"]

    def active_profile(value: float) -> list[float]:
        return [value if flag else 0.0 for flag in operating_flags]

    network_heat_inputs = {
        "solar_panel": [
            max(0.0, irradiance) * cfg["solar"]["area_m2"] * cfg["solar"].get("absorptivity", 0.9)
            for irradiance in thermal_ts["irradiance_effective_w_m2"]
        ],
        "battery": [
            charge * (1.0 - cfg["battery"]["charge_efficiency"])
            + discharge * (1.0 / max(cfg["battery"]["discharge_efficiency"], 1e-12) - 1.0)
            for charge, discharge in zip(thermal_ts["p_battery_charge_w"], thermal_ts["p_battery_discharge_w"])
        ],
        "laser": active_profile(rates["laser_waste_w"]),
        "target": active_profile(rates["target_deposited_w"]),
        "dla": active_profile(rates["transmission_loss_power_w"]),
        "avionics": [
            0.35 * max(0.0, served - payload)
            for served, payload in zip(thermal_ts["p_served_w"], thermal_ts["p_payload_w"])
        ],
    }
    thermal_network_result = thermal_network.simulate_network(
        times, network_heat_inputs, cfg.get("thermal", {}).get("network")
    )

    # Chain energies over the actual operating time.
    chain_metrics = {
        "dla_beam_gain_j": rates["dla_beam_gain_w"] * active_s,
        "injected_beam_energy_j": rates["injected_beam_power_w"] * active_s,
        "dla_transmission_loss_energy_j": rates["transmission_loss_power_w"] * active_s,
        "beam_at_target_j": rates["beam_at_target_w"] * active_s,
        "target_deposited_j": rates["target_deposited_w"] * active_s,
        "brems_escaping_j": rates["brems_escaping_w"] * active_s,
        "pair_energy_j": rates["pair_energy_w"] * active_s,
        "moderated_positron_energy_j": rates["moderated_positron_energy_w"] * active_s,
        "laser_electrical_j": rates["laser_electrical_w"] * active_s,
        "laser_optical_j": rates["laser_optical_w"] * active_s,
        "laser_waste_j": rates["laser_waste_w"] * active_s,
        "battery_loss_j": accum["battery_loss_j"],
        "charge_efficiency": cfg["battery"]["charge_efficiency"],
        "discharge_efficiency": cfg["battery"]["discharge_efficiency"],
        "optical_to_beam_efficiency": cfg["dla"]["optical_to_beam_efficiency"],
    }
    full_energy_metrics = {**accum, **chain_metrics}
    energy = energy_ledger.build_energy_ledger(full_energy_metrics)

    chain_for_ledger = {
        **rates,
        "trap_injected_per_s": rates["trap_injected_per_s"],
    }
    particles = particle_ledger.build_particle_ledger(chain_for_ledger, active_s, trap)

    heat = thermal_model.heat_balance_summary(
        pv_area_m2=cfg["solar"]["area_m2"],
        solar_absorptivity=cfg["solar"].get("absorptivity", 0.9),
        radiator_area_m2=cfg["thermal"]["radiator_area_m2"],
        radiator_emissivity=cfg["thermal"]["radiator_emissivity"],
        laser_waste_w=rates["laser_waste_w"] * time_result["active_fraction"],
        electronics_w=0.35 * max(0.0, (accum["served_bus_j"] / max(1.0, times[-1] - times[0])) - rates["laser_electrical_w"] * time_result["active_fraction"]),
        target_deposited_w=rates["target_deposited_w"] * time_result["active_fraction"],
        battery_loss_w=accum["battery_loss_j"] / max(1.0, times[-1] - times[0]),
    )

    # Warnings based on integrated behaviour.
    if time_result["payload_shed_steps"] > 0:
        warnings.append(
            f"Payload was shed for {time_result['payload_shed_steps']} control steps "
            "(insufficient power/energy or battery state of charge)."
        )
    if time_result["min_soc_seen"] <= cfg["battery"]["min_soc"] + 1e-6:
        warnings.append("Battery reached its configured minimum state of charge; safe-mode load shedding occurred.")
    if active_s <= 0:
        warnings.append("Payload never operated: no beam or positron production in this scenario/period.")
    if rates["pairs_per_s"] <= 0:
        warnings.append("No pair production predicted: target or photon spectrum does not reach the threshold.")
    if cfg["solar"].get("attitude", cfg["orbit"].get("attitude", "sun_tracking")) == "fixed":
        warnings.append("Fixed panel attitude produces a varying incidence angle and lower average array power.")
    warnings.append("No space qualification, radiation-hardness, lifetime, mass, or thermal-vacuum claim is made.")

    deterministic_warnings = list(dict.fromkeys(warnings))

    result = {
        "meta": {
            "simulation_id": f"SPOMC-{int(time.time())}",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "scenario": cfg.get("meta", {}).get("name", "Custom configuration"),
            "scenario_id": cfg.get("meta", {}).get("id", "custom"),
            "revision": "Development Baseline 0.1",
            "classification": "Conceptual Research Digital Twin",
            "compute_time_ms": round((time.perf_counter() - started) * 1000.0, 2),
            "duration_s": times[-1] if times else 0.0,
            "dt_s": dt,
            "n_samples": len(times),
            "orbit_period_s": period,
            "sunlight_fraction": time_result["sun_fraction"],
            "eclipse_fraction": time_result["eclipse_fraction"],
            "payload_active_fraction": time_result["active_fraction"],
            "payload_operating_time_s": active_s,
            "warnings": deterministic_warnings,
            "evidence": evidence.evidence_bundle(),
            "fidelity_levels": evidence.FIDELITY_LEVELS,
        },
        "config": cfg,
        "timeseries": time_result["timeseries"],
        "laser": chain["laser"],
        "photoemission": chain["emission"],
        "gun": chain["gun"],
        "dla": {
            **dla,
            "comparisons": comparisons,
            "stage_count_requested": cfg["dla"]["stages"],
        },
        "transport": chain["transport"],
        "bremsstrahlung": chain["brems"],
        "pair_production": chain["pair"],
        "collection": chain["collection"],
        "moderation": chain["moderation"],
        "trap": trap,
        "chain": {
            **rates,
            "charge_per_bunch_pc": chain["emission"]["charge_per_bunch_pc"],
            "electrons_per_bunch": chain["emission"]["electrons_per_bunch"],
            "photon_energy_ev": chain["emission"]["photon_energy_ev"],
            "final_electron_energy_mev": dla["final_energy_mev"],
            "total_dla_gain_mev": dla["total_gain_mev"],
            "dla_energy_limited": dla["energy_limited"],
            "energy_spread_kev": dla["energy_spread_kev"],
            "target_energy_mev": chain["transport"]["output_energy_mev"],
            "target_beam_power_w": chain["transport"]["beam_power_at_target_w"],
            "photons_per_electron": chain["brems"]["photons_per_electron"],
            "pairs_per_electron": chain["pair"]["pairs_per_electron"],
            "mean_positron_kinetic_mev": chain["pair"]["mean_positron_kinetic_mev"],
            "trap_equilibrium": trap["equilibrium_population"],
            "trap_capacity": trap["capacity"],
            "trap_lifetime_s": trap["lifetime_s"],
            "trap_injected_total": trap["cumulative_injected"],
            "trap_lost_total": trap["cumulative_lost"],
            "trap_overflow_total": trap["cumulative_overflow"],
            "trap_final_population": trap["final_population"],
            "active_time_s": active_s,
            "energy_limited": dla["energy_limited"],
            "gain_scale": dla["gain_scale"],
            "child_langmuir_limit_a": chain["gun"]["child_langmuir_limit_a"],
            "peak_bunch_current_a": chain["gun"]["peak_current_a"],
            "solar_fraction": time_result["sun_fraction"],
            "eclipse_fraction": time_result["eclipse_fraction"],
        },
        "power": {
            "payload_power_w": time_result["payload_power_w"],
            "payload_min_soc": cfg["simulation"].get("payload_min_soc", 0.35),
            "sun_fraction": time_result["sun_fraction"],
            "eclipse_fraction": time_result["eclipse_fraction"],
            "min_soc_seen": time_result["min_soc_seen"],
            "payload_shed_steps": time_result["payload_shed_steps"],
            "safe_mode_steps": time_result["safe_mode_steps"],
            "load_energy_bus_j": time_result["load_energy_bus_j"],
            "capacity_wh": cfg["battery"]["capacity_wh"],
        },
        "thermal": heat,
        "thermal_network": thermal_network_result,
        "ledgers": {
            "energy": energy,
            "particle": particles,
        },
        "evidence": evidence.evidence_bundle(),
        "assumptions": {
            "note": "All scenario results are model outputs under the stated assumptions.",
            "photon_source": "Kramers approximation; full Monte Carlo transport is pending.",
            "dla": "Reduced-order phase model with a per-bunch laser-energy constraint; no PIC/EM solver.",
            "positrons": "Collection, moderation, and trap parameters are user-configurable assumptions.",
        },
    }
    result["faults"] = fault_engine.detect_faults(cfg, result)
    result["operating_state"] = fault_engine.operate_state(result)
    return result
