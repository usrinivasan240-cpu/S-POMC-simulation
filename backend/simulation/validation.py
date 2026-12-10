"""Input validation for simulation configuration.

Fail loudly on physically impossible or out-of-range inputs rather than
silently returning impossible results.
"""
from __future__ import annotations

import math


class ValidationError(ValueError):
    pass


def _req(cfg: dict, *path, label: str | None = None):
    node = cfg
    for key in path:
        if not isinstance(node, dict) or key not in node:
            raise ValidationError(f"Missing required configuration field: {'.'.join(path)}")
        node = node[key]
    return node


def _range(value, low, high, name, allow_low=True, allow_high=True):
    if value is None:
        raise ValidationError(f"{name} is required")
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise ValidationError(f"{name} must be numeric")
    if not math.isfinite(value):
        raise ValidationError(f"{name} must be finite (got {value})")
    if (value < low) or (not allow_low and value == low):
        raise ValidationError(f"{name} must be >= {low} (got {value})")
    if (value > high) or (not allow_high and value == high):
        raise ValidationError(f"{name} must be <= {high} (got {value})")


def validate_config(cfg: dict) -> None:
    for section in ("orbit", "solar", "battery", "power", "laser", "photocathode", "dla", "transport", "target", "pair_production", "positron", "thermal", "simulation"):
        if section not in cfg:
            raise ValidationError(f"Missing configuration section: {section}")

    _range(_req(cfg, "orbit", "altitude_km"), 100, 100000, "orbit.altitude_km")
    _range(_req(cfg, "orbit", "period_s"), 60, 1e7, "orbit.period_s")
    _range(_req(cfg, "orbit", "beta_deg"), -90, 90, "orbit.beta_deg")

    _range(_req(cfg, "solar", "irradiance_w_m2"), 0, 5000, "solar.irradiance_w_m2")
    _range(_req(cfg, "solar", "area_m2"), 0.01, 10000, "solar.area_m2")
    _range(_req(cfg, "solar", "efficiency"), 0.0001, 1, "solar.efficiency")
    _range(_req(cfg, "solar", "degradation"), 0, 1, "solar.degradation")
    _range(_req(cfg, "solar", "temp_coeff_per_k"), -0.05, 0.05, "solar.temp_coeff_per_k")
    _range(_req(cfg, "solar", "thermal_mass_j_k"), 100, 1e10, "solar.thermal_mass_j_k")

    _range(_req(cfg, "battery", "capacity_wh"), 1, 1e9, "battery.capacity_wh")
    _range(_req(cfg, "battery", "initial_soc"), 0, 1, "battery.initial_soc")
    _range(_req(cfg, "battery", "min_soc"), 0, 1, "battery.min_soc")
    _range(_req(cfg, "battery", "max_soc"), 0, 1, "battery.max_soc")
    if cfg["battery"]["min_soc"] >= cfg["battery"]["max_soc"]:
        raise ValidationError("battery.min_soc must be below battery.max_soc")
    _range(_req(cfg, "battery", "max_charge_w"), 0.01, 1e9, "battery.max_charge_w")
    _range(_req(cfg, "battery", "max_discharge_w"), 0.01, 1e9, "battery.max_discharge_w")
    _range(_req(cfg, "battery", "charge_efficiency"), 0.01, 1, "battery.charge_efficiency")
    _range(_req(cfg, "battery", "discharge_efficiency"), 0.01, 1, "battery.discharge_efficiency")

    _range(_req(cfg, "power", "mppt_efficiency"), 0.01, 1, "power.mppt_efficiency")
    _range(_req(cfg, "power", "dc_dc_efficiency"), 0.01, 1, "power.dc_dc_efficiency")
    _range(_req(cfg, "power", "distribution_efficiency"), 0.01, 1, "power.distribution_efficiency")
    loads = _req(cfg, "power", "loads")
    if not isinstance(loads, list) or len(loads) == 0:
        raise ValidationError("power.loads must be a non-empty list")
    for i, load in enumerate(loads):
        for field in ("id", "name", "power_w", "priority", "enabled"):
            if field not in load:
                raise ValidationError(f"power.loads[{i}] missing {field}")
        _range(load["power_w"], 0, 1e8, f"power.loads[{i}].power_w")
        _range(load.get("duty_cycle", 1.0), 0, 1, f"power.loads[{i}].duty_cycle")
        _range(load.get("min_soc", 0.0), 0, 1, f"power.loads[{i}].min_soc")

    cath = _req(cfg, "laser", "cathode")
    dla_l = _req(cfg, "laser", "dla_drive")
    for name, ch in (("laser.cathode", cath), ("laser.dla_drive", dla_l)):
        _range(ch["pulse_energy_nj"] if "pulse_energy_nj" in ch else ch["pulse_energy_mj"], 0, 1e9, f"{name}.pulse_energy")
        _range(ch["rep_rate_hz"], 0, 1e9, f"{name}.rep_rate_hz")
        _range(ch["pulse_duration_ps"], 1e-4, 1e6, f"{name}.pulse_duration_ps")
        _range(ch["wavelength_nm"], 1, 1e5, f"{name}.wavelength_nm")
        _range(ch["wall_plug_efficiency"], 0.0001, 1, f"{name}.wall_plug_efficiency")
        _range(ch["optical_transmission"], 0, 1, f"{name}.optical_transmission")
    if cath["rep_rate_hz"] <= 0:
        raise ValidationError("Cathode laser repetition rate must be positive")

    _range(_req(cfg, "photocathode", "work_function_ev"), 0, 20, "photocathode.work_function_ev")
    _range(_req(cfg, "photocathode", "quantum_efficiency"), 0, 1, "photocathode.quantum_efficiency")
    _range(_req(cfg, "photocathode", "extraction_voltage_kv"), 0, 100000, "photocathode.extraction_voltage_kv")
    _range(_req(cfg, "photocathode", "bunch_duration_ps"), 1e-4, 1e6, "photocathode.bunch_duration_ps")
    _range(_req(cfg, "photocathode", "initial_energy_spread_ev"), 0, 1e6, "photocathode.initial_energy_spread_ev")
    _range(_req(cfg, "photocathode", "injection_efficiency"), 0.0001, 1, "photocathode.injection_efficiency")

    _range(_req(cfg, "dla", "stages"), 1, 1000, "dla.stages")
    _range(_req(cfg, "dla", "accelerating_field_mv_m"), 0, 100000, "dla.accelerating_field_mv_m")
    _range(_req(cfg, "dla", "interaction_length_um"), 0.001, 1e6, "dla.interaction_length_um")
    _range(_req(cfg, "dla", "phase_offset_deg"), -3600, 3600, "dla.phase_offset_deg")
    _range(_req(cfg, "dla", "sync_error_deg"), 0, 180, "dla.sync_error_deg")
    _range(_req(cfg, "dla", "stage_transmission"), 0.0001, 1, "dla.stage_transmission")
    _range(_req(cfg, "dla", "coupling_efficiency"), 0.0001, 1, "dla.coupling_efficiency")
    _range(_req(cfg, "dla", "optical_to_beam_efficiency"), 0.0001, 1, "dla.optical_to_beam_efficiency")
    _range(cfg["dla"].get("transverse_field_ratio", 0.1), 0, 10, "dla.transverse_field_ratio")

    _range(_req(cfg, "transport", "length_m"), 0.001, 1e5, "transport.length_m")
    _range(_req(cfg, "transport", "transmission_efficiency"), 0.0001, 1, "transport.transmission_efficiency")
    _range(_req(cfg, "transport", "divergence_mrad"), 0, 1000, "transport.divergence_mrad")
    _range(_req(cfg, "transport", "aperture_radius_mm"), 0.001, 1000, "transport.aperture_radius_mm")

    _range(_req(cfg, "target", "thickness_mm"), 1e-4, 1000, "target.thickness_mm")
    _range(_req(cfg, "target", "density_g_cm3"), 0.01, 100, "target.density_g_cm3")
    _range(_req(cfg, "target", "radiation_length_g_cm2"), 0.01, 1000, "target.radiation_length_g_cm2")
    _range(_req(cfg, "target", "beam_spot_mm"), 0.001, 1000, "target.beam_spot_mm")
    _range(_req(cfg, "target", "radiative_share"), 0, 1, "target.radiative_share")
    _range(_req(cfg, "target", "photon_escape_fraction"), 0, 1, "target.photon_escape_fraction")

    _range(_req(cfg, "pair_production", "rise_scale_mev"), 1e-4, 1000, "pair_production.rise_scale_mev")
    _range(_req(cfg, "pair_production", "collection_efficiency"), 0, 1, "pair_production.collection_efficiency")

    pos = _req(cfg, "positron")
    for section in ("collection", "moderation", "transport", "trap"):
        if section not in pos:
            raise ValidationError(f"Missing positron.{section}")
    _range(pos["collection"]["b_field_t"], 0, 100, "positron.collection.b_field_t")
    _range(pos["collection"]["aperture_radius_mm"], 0.001, 10000, "positron.collection.aperture_radius_mm")
    _range(pos["collection"]["efficiency"], 0, 1, "positron.collection.efficiency")
    _range(pos["collection"]["transport_efficiency"], 0, 1, "positron.collection.transport_efficiency")
    _range(pos["moderation"]["efficiency"], 0, 1, "positron.moderation.efficiency")
    _range(pos["moderation"]["transmission"], 0, 1, "positron.moderation.transmission")
    _range(pos["moderation"]["acceptance_fraction"], 0, 1, "positron.moderation.acceptance_fraction")
    _range(pos["moderation"]["output_energy_ev"], 1e-6, 1000, "positron.moderation.output_energy_ev")
    _range(pos["transport"]["transmission"], 0, 1, "positron.transport.transmission")
    _range(pos["trap"]["capacity"], 1, 1e18, "positron.trap.capacity")
    _range(pos["trap"]["lifetime_s"], 1e-6, 1e9, "positron.trap.lifetime_s")
    _range(pos["trap"]["injection_efficiency"], 0, 1, "positron.trap.injection_efficiency")
    _range(pos["trap"]["initial_population"], 0, pos["trap"]["capacity"], "positron.trap.initial_population")

    _range(_req(cfg, "simulation", "dt_s"), 0.01, 3600, "simulation.dt_s")
    mode = _req(cfg, "simulation", "payload_mode")
    if mode not in ("sunlight_only", "continuous", "disabled"):
        raise ValidationError("simulation.payload_mode must be sunlight_only, continuous, or disabled")
    _range(_req(cfg, "simulation", "seed"), 0, 2**32 - 1, "simulation.seed")

    _range(_req(cfg, "target", "emissivity"), 0, 1, "target.emissivity")
    _range(_req(cfg, "target", "thermal_mass_j_k"), 1e-6, 1e12, "target.thermal_mass_j_k")
    _range(_req(cfg, "target", "conductance_w_k"), 0, 1e9, "target.conductance_w_k")
    _range(_req(cfg, "thermal", "radiator_area_m2"), 1e-6, 1e6, "thermal.radiator_area_m2")
    _range(_req(cfg, "thermal", "radiator_emissivity"), 0.0001, 1, "thermal.radiator_emissivity")
    _range(pos["collection"]["acceptance_angle_deg"], 0, 180, "positron.collection.acceptance_angle_deg")
    _range(pos["collection"]["energy_acceptance_mev"], 0, 1e6, "positron.collection.energy_acceptance_mev")
    if "external_supply_w" in cfg["power"]:
        _range(cfg["power"]["external_supply_w"], 0, 1e9, "power.external_supply_w")
    if "environment" in cfg:
        mode_env = cfg["environment"].get("mode", "orbital")
        if mode_env not in ("ground", "orbital", "custom"):
            raise ValidationError("environment.mode must be ground, orbital, or custom")
        _range(cfg["environment"].get("chamber_pressure_pa", 0.0), 0, 1e7, "environment.chamber_pressure_pa")

    batt = cfg["battery"]
    if batt["initial_soc"] < batt["min_soc"]:
        raise ValidationError("battery.initial_soc is below battery.min_soc")
    if batt["initial_soc"] > batt["max_soc"]:
        raise ValidationError("battery.initial_soc is above battery.max_soc")
