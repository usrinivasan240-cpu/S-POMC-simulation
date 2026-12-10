"""Engineering fault detection and operating-state summary.

Every fault carries the full diagnostic record required by the master control
panel: identifier, name, severity, triggering variable, actual value, threshold,
affected subsystem, downstream effects, engineering mitigation and the safety
response. Detection is read-only: it never changes the simulation parameters.
"""
from __future__ import annotations

SEVERITIES = ("INFO", "WARNING", "HIGH", "CRITICAL")
_RANK = {severity: rank for rank, severity in enumerate(SEVERITIES)}
_DEFAULT_RESPONSE = {
    "INFO": "MONITOR",
    "WARNING": "MONITOR",
    "HIGH": "LIMIT_PAYLOAD",
    "CRITICAL": "SAFE_MODE",
}

OPERATING_STATES = [
    "Initialised",
    "Standby",
    "Power preparation",
    "Payload preparation",
    "Electron generation",
    "Electron acceleration",
    "Particle production",
    "Positron collection",
    "Positron moderation",
    "Positron confinement",
    "Safe mode",
    "Simulation fault",
]


def _num(value, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _series(timeseries: dict, key: str) -> list[float]:
    values = timeseries.get(key)
    if not isinstance(values, list):
        return []
    return [_num(v) for v in values]


def _max_series(timeseries: dict, key: str) -> float:
    values = _series(timeseries, key)
    return max(values) if values else 0.0


def _min_series(timeseries: dict, key: str) -> float:
    values = _series(timeseries, key)
    return min(values) if values else 0.0


def _mean_series(timeseries: dict, key: str) -> float:
    values = _series(timeseries, key)
    return sum(values) / len(values) if values else 0.0


def operate_state(result: dict) -> dict:
    """Human-readable operating-state summary derived from the solved result."""
    chain = result.get("chain", {})
    power = result.get("power", {})
    trap = result.get("trap", {})
    meta = result.get("meta", {})

    safe_steps = int(power.get("safe_mode_steps", 0) or 0)
    n_samples = max(1, int(meta.get("n_samples", 1) or 1))
    safe_fraction = safe_steps / n_samples
    active_fraction = _num(meta.get("payload_active_fraction", 0.0))

    if safe_steps > 0 and safe_fraction > 0.01:
        state = "Safe mode"
        detail = "Payload load shedding occurred in at least one control step."
    elif active_fraction <= 0.0:
        state = "Standby"
        detail = "The payload never operated in this scenario/period."
    elif _num(chain.get("pairs_per_s")) <= 0.0:
        state = "Electron acceleration"
        detail = "Electron beam established; no pair production predicted."
    elif _num(chain.get("moderated_per_s")) <= 0.0:
        state = "Particle production"
        detail = "Pairs are produced; no moderated positrons reach the trap."
    elif _num(trap.get("final_population")) > 0.0:
        state = "Positron confinement"
        detail = "The full chain is active and positrons are confined in the trap."
    elif _num(chain.get("captured_per_s")) > 0.0:
        state = "Positron collection"
        detail = "Positrons are captured and transported, but the trap population is empty."
    else:
        state = "Particle production"
        detail = "Particle production is active with negligible downstream capture."

    return {
        "state": state,
        "detail": detail,
        "states": OPERATING_STATES,
        "safe_mode_fraction": safe_fraction,
        "payload_active_fraction": active_fraction,
    }


def detect_faults(cfg: dict, result: dict) -> dict:
    """Return the engineering fault bundle for a solved simulation result."""
    faults: list[dict] = []

    def add(id_: str, name: str, severity: str, variable: str, actual: float,
            threshold: float, subsystem: str, downstream: str, mitigation: str,
            response: str | None = None, unit: str = "") -> None:
        faults.append({
            "id": id_,
            "name": name,
            "severity": severity,
            "variable": variable,
            "actual": actual,
            "threshold": threshold,
            "unit": unit,
            "subsystem": subsystem,
            "downstream": downstream,
            "mitigation": mitigation,
            "response": response or _DEFAULT_RESPONSE[severity],
        })

    chain = result.get("chain", {})
    timeseries = result.get("timeseries", {})
    power = result.get("power", {})
    thermal = result.get("thermal", {})
    trap = result.get("trap", {})
    dla = result.get("dla", {})
    brems = result.get("bremsstrahlung", {})
    pair = result.get("pair_production", {})
    collection = result.get("collection", {})
    moderation = result.get("moderation", {})
    ledgers = result.get("ledgers", {})
    meta = result.get("meta", {})

    battery = cfg.get("battery", {})
    sim = cfg.get("simulation", {})
    environment = cfg.get("environment", {})
    external_supply_w = _num(cfg.get("power", {}).get("external_supply_w", 0.0))

    min_soc = _num(power.get("min_soc_seen", 1.0))
    min_soc_limit = _num(battery.get("min_soc", 0.15))
    shed_steps = int(power.get("payload_shed_steps", 0) or 0)
    avg_solar_bus = _mean_series(timeseries, "p_solar_bus_w")
    laser_electrical = _num(chain.get("laser_electrical_w"))
    min_margin = _min_series(timeseries, "p_margin_w")
    max_target_temp = _max_series(timeseries, "target_temp_c")
    max_radiator_temp = _max_series(timeseries, "radiator_temp_c")
    min_panel_temp = _min_series(timeseries, "panel_temp_c")

    # ---------------------------------------------------------------- power
    if min_soc <= min_soc_limit + 1e-6:
        add("PWR-001", "Battery at minimum state of charge", "CRITICAL", "soc_min",
            min_soc, min_soc_limit, "power",
            "Payload shedding and loss of the electron/positron chain during the low-SOC period.",
            "Increase array area, reduce payload duty cycle, raise battery capacity or use an external supply.",
            "SAFE_MODE")
    if shed_steps > 0:
        add("PWR-002", "Payload load shedding", "HIGH", "payload_shed_steps",
            shed_steps, 0, "power",
            "Intermittent laser/accelerator operation; reduced positron production.",
            "Reduce payload duty cycle or increase generation/storage.",
            "LIMIT_PAYLOAD")
    if external_supply_w <= 0 and avg_solar_bus < laser_electrical:
        add("PWR-003", "Solar generation below payload demand", "WARNING", "p_solar_bus_avg_w",
            avg_solar_bus, laser_electrical, "power",
            "Battery must cover the difference; eclipse operation is at risk.",
            "Increase array area/efficiency or reduce laser duty cycle.", unit="W")
    if min_margin < 0:
        add("PWR-004", "Negative bus power margin", "WARNING", "p_margin_min_w",
            min_margin, 0.0, "power",
            "Bus is drawing from stored energy at the worst point of the orbit.",
            "Add generation or storage, or lower the payload load.", unit="W")

    # ---------------------------------------------------------------- laser
    wall_plug = _num(cfg.get("laser", {}).get("dla_drive", {}).get("wall_plug_efficiency", 0.02))
    if wall_plug < 0.05:
        add("LAS-001", "Low laser wall-plug efficiency", "WARNING", "wall_plug_efficiency",
            wall_plug, 0.05, "laser",
            "High electrical demand and waste heat for the delivered optical power.",
            "Treat as an E4 assumption; better laser technology would raise overall efficiency.")
    jitter = _num(cfg.get("laser", {}).get("dla_drive", {}).get("timing_jitter_ps", 0.0))
    if jitter > 0.5:
        add("LAS-002", "Laser timing jitter", "WARNING", "timing_jitter_ps",
            jitter, 0.5, "laser",
            "Phase error in DLA stages; reduced accelerating gradient.",
            "Improve synchronization or increase phase tolerance.", unit="ps")

    # ------------------------------------------------------ electron source
    qe = _num(cfg.get("photocathode", {}).get("quantum_efficiency", 0.01))
    if qe < 0.005:
        add("SRC-001", "Low photocathode quantum efficiency", "WARNING", "quantum_efficiency",
            qe, 0.005, "electron_source",
            "Fewer emitted electrons per laser pulse; lower beam charge.",
            "Use a higher-QE cathode or more laser pulse energy.")
    if _num(chain.get("charge_per_bunch_pc")) <= 0:
        add("SRC-002", "No photoemission", "CRITICAL", "charge_per_bunch_pc",
            0.0, 0.0, "electron_source",
            "The DLA and every downstream stage receive no electrons.",
            "Check photon energy vs work function, QE and laser pulse energy.",
            "SAFE_MODE", unit="pC")

    # ------------------------------------------------------------------ DLA
    sync_error = _num(cfg.get("dla", {}).get("sync_error_deg", 0.0))
    if sync_error > 10:
        add("DLA-001", "Phase synchronisation error", "HIGH", "sync_error_deg",
            sync_error, 10.0, "dla",
            "Reduced average accelerating gradient and increased energy spread.",
            "Improve laser-electron synchronization or reduce stage count.", unit="°")
    transmission = _num(dla.get("total_transmission", 1.0))
    if transmission < 0.5:
        add("DLA-002", "Excessive beam transmission loss", "HIGH", "total_transmission",
            transmission, 0.5, "dla",
            "Fewer electrons reach the target; reduced photon and positron yield.",
            "Raise stage transmission/coupling or reduce the number of stages.")
    if bool(dla.get("energy_limited")):
        add("DLA-003", "Laser-energy-limited acceleration", "WARNING", "energy_limited",
            _num(dla.get("gain_scale", 0.0)), 1.0, "dla",
            "Stage gains are scaled below the nominal design value.",
            "Increase drive pulse energy or optical-to-beam efficiency.")

    # --------------------------------------------------------------- target
    if max_target_temp > 500.0:
        add("TGT-001", "Target overheating", "CRITICAL", "target_temp_max_c",
            max_target_temp, 500.0, "target",
            "Material damage risk; pair production reliability degraded.",
            "Improve conduction/radiation, lower beam power or add a heat spreader.",
            "SAFE_MODE", unit="°C")
    elif max_target_temp > 250.0:
        add("TGT-002", "High target temperature", "HIGH", "target_temp_max_c",
            max_target_temp, 250.0, "target",
            "Thermal stress and reduced margin to material limits.",
            "Increase conductance/emissivity or reduce beam power.", unit="°C")
    elif max_target_temp > 120.0:
        add("TGT-003", "Elevated target temperature", "WARNING", "target_temp_max_c",
            max_target_temp, 120.0, "target",
            "Thermal drift of conversion efficiency.",
            "Monitor; improve heat rejection if it rises further.", unit="°C")
    target_energy = _num(chain.get("target_energy_mev"))
    threshold = _num(brems.get("pair_threshold_mev", 1.0219979))
    if 0 < target_energy < threshold:
        add("TGT-004", "Electron energy below pair-production threshold", "WARNING",
            "target_energy_mev", target_energy, threshold, "target",
            "No bremsstrahlung photons can exceed 1.022 MeV; no pairs are produced.",
            "Increase DLA output energy or reduce transport losses.", unit="MeV")

    # ----------------------------------------------------------------- pair
    pairs_per_electron = _num(pair.get("pairs_per_electron"))
    if _num(chain.get("photons_above_threshold_per_s")) <= 0:
        add("PAIR-001", "No photons above threshold", "HIGH", "photons_above_threshold_per_s",
            0.0, 1.0, "pair_production",
            "No pair production; positron chain is inactive.",
            "Raise electron energy or target radiative output.", unit="s⁻¹")
    elif pairs_per_electron < 1e-3:
        add("PAIR-002", "Low pair-production yield", "WARNING", "pairs_per_electron",
            pairs_per_electron, 1e-3, "pair_production",
            "Low positron generation rate.",
            "Increase target thickness/escape fraction or beam energy.")

    # ------------------------------------------------------------- positron
    collection_eff = _num(collection.get("collection_efficiency", 0.0))
    if 0 < collection_eff < 0.05:
        add("POS-001", "Low positron collection efficiency", "WARNING", "collection_efficiency",
            collection_eff, 0.05, "positron_collection",
            "Most generated positrons are lost before transport.",
            "Increase magnetic field/acceptance or collection efficiency.")
    transport_eff = _num(collection.get("transport_efficiency", 0.0))
    if 0 < transport_eff < 0.3:
        add("POS-002", "Low positron transport efficiency", "WARNING", "transport_efficiency",
            transport_eff, 0.3, "positron_collection",
            "Few positrons reach the moderator.",
            "Improve beam optics or shorten the transport line.")
    mod_eff = _num(moderation.get("moderated_per_s", 0.0)) / max(1.0, _num(collection.get("transported_to_moderator_per_s", 0.0)))
    if 0 < mod_eff < 1e-5:
        add("POS-003", "Low moderation efficiency", "WARNING", "moderation_efficiency",
            mod_eff, 1e-5, "positron_moderation",
            "Few slow positrons are available for trapping.",
            "Use a more efficient moderator material or geometry.")
    lifetime = _num(trap.get("lifetime_s", chain.get("trap_lifetime_s", 0.0)))
    if 0 < lifetime < 60:
        add("POS-004", "Short trap confinement lifetime", "HIGH", "trap_lifetime_s",
            lifetime, 60.0, "positron_trap",
            "Trap population decays quickly; equilibrium population is low.",
            "Improve vacuum and magnetic confinement.", unit="s")
    capacity = max(1.0, _num(chain.get("trap_capacity", 1.0)))
    final_population = _num(trap.get("final_population"))
    if _num(trap.get("cumulative_overflow")) > 0 or final_population >= capacity:
        add("POS-005", "Trap at capacity", "HIGH", "trap_population_fraction",
            final_population / capacity, 1.0, "positron_trap",
            "Overflow losses; stored population saturates.",
            "Raise trap capacity or reduce injection rate.")
    elif _num(trap.get("equilibrium_population")) > 0:
        fill = _num(trap.get("equilibrium_population")) / capacity
        if fill > 0.8:
            add("POS-006", "Trap near capacity", "WARNING", "trap_population_fraction",
                fill, 0.8, "positron_trap",
                "Limited headroom for additional accumulation.",
                "Monitor; raise capacity before equilibrium reaches 100%.")

    # -------------------------------------------------------------- thermal
    if max_radiator_temp > 80:
        add("THM-001", "Radiator overheating", "HIGH", "radiator_temp_max_c",
            max_radiator_temp, 80.0, "thermal",
            "Reduced heat rejection; downstream component temperatures rise.",
            "Increase radiator area/emissivity or reduce heat load.", unit="°C")
    elif max_radiator_temp > 60:
        add("THM-002", "Elevated radiator temperature", "WARNING", "radiator_temp_max_c",
            max_radiator_temp, 60.0, "thermal",
            "Reduced thermal margin.", "Monitor; increase rejection if it rises.", unit="°C")
    if min_panel_temp < -80:
        add("THM-003", "Solar panel under-temperature", "WARNING", "panel_temp_min_c",
            min_panel_temp, -80.0, "thermal",
            "Possible eclipse chill-down; material and efficiency effects not modelled in detail.",
            "Verify material limits; add heaters if required.", unit="°C")

    # -------------------------------------------------------------- ledgers
    energy_ledger = ledgers.get("energy", {})
    if energy_ledger and not energy_ledger.get("all_checks_passed", True):
        failed = [c.get("id") for c in energy_ledger.get("checks", []) if not c.get("passed", False)]
        add("LED-001", "Energy ledger closure failure", "CRITICAL", "energy_ledger",
            len(failed), 0, "accounting",
            "Energy bookkeeping is inconsistent; engineering conclusions are unsafe.",
            "Inspect the failed checks and the simulation inputs.",
            "EMERGENCY_STOP", unit="failed checks")
    particle_ledger = ledgers.get("particle", {})
    if particle_ledger and not particle_ledger.get("all_checks_passed", True):
        failed = [c.get("id") for c in particle_ledger.get("checks", []) if not c.get("passed", False)]
        add("LED-002", "Particle ledger closure failure", "CRITICAL", "particle_ledger",
            len(failed), 0, "accounting",
            "Particle bookkeeping is inconsistent; yield conclusions are unsafe.",
            "Inspect the failed checks and the simulation inputs.",
            "EMERGENCY_STOP", unit="failed checks")

    # ---------------------------------------------------------- environment
    if environment.get("mode") == "orbital" and sim.get("payload_mode") == "continuous":
        add("ENV-001", "Continuous payload operation includes eclipse", "INFO",
            "payload_mode", 1, 0, "environment",
            "Battery must carry the payload through eclipse; expect deeper SOC swing.",
            "Consider 'sunlight_only' payload mode to compare duty cycles.")
    if environment.get("mode") == "ground":
        chamber_pa = _num(environment.get("chamber_pressure_pa", 0.0))
        if chamber_pa > 1e3:
            add("ENV-002", "Chamber near atmospheric pressure", "WARNING",
                "chamber_pressure_pa", chamber_pa, 1e3, "environment",
                "Vacuum-dependent subsystems would not operate as modelled.",
                "Pump the chamber down or treat the run as an ambient-pressure test.",
                unit="Pa")

    faults.sort(key=lambda f: (-_RANK[f["severity"]], f["id"]))
    counts = {severity: sum(1 for f in faults if f["severity"] == severity) for severity in SEVERITIES}
    worst = next((f["severity"] for f in faults if f["severity"] != "INFO"), "INFO")

    return {
        "items": faults,
        "counts": counts,
        "worst_severity": worst,
        "any_critical": counts["CRITICAL"] > 0,
        "note": (
            "Fault detection is a rule-based engineering diagnostic over the reduced-order "
            "result. It is not a certified flight protection system; responses are advisory."
        ),
    }
