"""Operating-environment presets and field metadata.

The environment system is a thin, central mapping layer: each mode carries a
configuration patch plus a declarative list of editable fields whose values are
written into the existing simulation configuration. It does not invent new
physics; it selects and labels the physical settings already consumed by the
shared engine.

Modes
-----
ground : laboratory / ground-test conditions (external supply, chamber, no eclipse)
orbital: on-orbit conditions (eclipse geometry, vacuum, sun-tracking array)
custom : free configuration; no preset patch is applied
"""
from __future__ import annotations

import copy
from typing import Any

MODES = ("ground", "orbital", "custom")

_NUMBER = "number"
_SELECT = "select"


def _field(id_: str, label: str, unit: str, paths: list[str], minimum: float, maximum: float,
           step: float, kind: str = _NUMBER, options: list[str] | None = None) -> dict:
    field = {
        "id": id_,
        "label": label,
        "unit": unit,
        "paths": paths,
        "min": minimum,
        "max": maximum,
        "step": step,
        "kind": kind,
    }
    if options:
        field["options"] = options
    return field


_GROUND_FIELDS = [
    _field("lab_temperature_c", "Laboratory temperature", "°C",
           ["thermal.environment_temp_c", "target.environment_temp_c",
            "thermal.bus_temperature_c", "target.bus_temperature_c"], -40.0, 60.0, 1.0),
    _field("solar_simulator_w_m2", "Solar simulator irradiance", "W/m²",
           ["solar.irradiance_w_m2"], 0.0, 2000.0, 10.0),
    _field("external_supply_w", "External electrical supply", "W",
           ["power.external_supply_w"], 0.0, 20000.0, 100.0),
    _field("array_angle_deg", "Array incidence angle", "°",
           ["orbit.beta_deg"], 0.0, 89.0, 1.0),
    _field("chamber_pressure_pa", "Vacuum chamber pressure", "Pa",
           ["environment.chamber_pressure_pa"], 1e-7, 101325.0, 1e-5),
    _field("cooling_capacity_w", "Cooling system capacity", "W",
           ["environment.cooling_capacity_w"], 0.0, 5000.0, 10.0),
    _field("magnetic_interference_ut", "External magnetic interference", "µT",
           ["environment.magnetic_interference_ut"], 0.0, 100.0, 0.1),
    _field("radiation_background_usv_h", "Radiation background", "µSv/h",
           ["environment.radiation_background_usv_h"], 0.0, 100.0, 0.1),
]

_ORBITAL_FIELDS = [
    _field("altitude_km", "Orbit altitude", "km", ["orbit.altitude_km"], 200.0, 2000.0, 10.0),
    _field("inclination_deg", "Orbital inclination", "°", ["environment.inclination_deg"], 0.0, 180.0, 0.1),
    _field("period_s", "Orbital period", "s", ["orbit.period_s"], 3000.0, 10000.0, 10.0),
    _field("beta_deg", "Solar beta angle", "°", ["orbit.beta_deg"], 0.0, 89.0, 1.0),
    _field("attitude", "Array attitude", "", ["orbit.attitude"], 0, 0, 0, _SELECT,
           ["sun_tracking", "fixed"]),
    _field("solar_irradiance_w_m2", "Solar irradiance", "W/m²",
           ["solar.irradiance_w_m2"], 0.0, 2000.0, 10.0),
    _field("bus_temperature_c", "Bus temperature", "°C",
           ["thermal.bus_temperature_c", "target.bus_temperature_c"], -100.0, 100.0, 1.0),
    _field("environment_temp_c", "Sink temperature", "°C",
           ["thermal.environment_temp_c", "target.environment_temp_c"], -150.0, 50.0, 1.0),
    _field("duration_orbits", "Simulation duration", "orbits",
           ["simulation.duration_orbits"], 0.25, 6.0, 0.25),
]

_CUSTOM_FIELDS = _GROUND_FIELDS + [f for f in _ORBITAL_FIELDS if f["id"] not in
                                  {"solar_irradiance_w_m2", "beta_deg"}]

PRESETS: dict[str, dict[str, Any]] = {
    "ground": {
        "id": "ground",
        "label": "Ground-level laboratory",
        "description": (
            "Chamber / bench configuration with an external electrical supply and a solar "
            "simulator. Eclipse is disabled because the hardware is not in orbit. Vacuum, "
            "gravity, cooling and radiation-background entries are recorded environment "
            "metadata; only the mapped fields affect the reduced-order physics."
        ),
        "fields": _GROUND_FIELDS,
        "patch": {
            "environment": {
                "mode": "ground",
                "gravity": True,
                "vacuum": False,
                "ambient_temp_c": 22.0,
                "chamber_pressure_pa": 1e-5,
                "cooling_capacity_w": 800.0,
                "ground_power_capacity_w": 5000.0,
                "magnetic_interference_ut": 0.0,
                "radiation_background_usv_h": 0.1,
            },
            "power": {"external_supply_w": 2000.0},
            "solar": {"irradiance_w_m2": 1361.0},
            "orbit": {"beta_deg": 0.0, "attitude": "sun_tracking"},
            "thermal": {"environment_temp_c": 22.0, "bus_temperature_c": 22.0},
            "target": {"environment_temp_c": 22.0, "bus_temperature_c": 22.0},
            "simulation": {"payload_mode": "continuous"},
        },
    },
    "orbital": {
        "id": "orbital",
        "label": "Orbital flight environment",
        "description": (
            "Low-Earth-orbit baseline with cylindrical Earth-shadow eclipse, vacuum "
            "radiative exchange and a sun-tracking array. Orbital sunlight availability "
            "is time-dependent; eclipse is not ignored."
        ),
        "fields": _ORBITAL_FIELDS,
        "patch": {
            "environment": {
                "mode": "orbital",
                "gravity": False,
                "vacuum": True,
                "ambient_temp_c": -50.0,
                "chamber_pressure_pa": 0.0,
                "inclination_deg": 97.6,
                "radiation_background_usv_h": 0.5,
            },
            "power": {"external_supply_w": 0.0},
            "solar": {"irradiance_w_m2": 1361.0},
            "orbit": {"altitude_km": 550.0, "period_s": 5760.0, "beta_deg": 35.0, "attitude": "sun_tracking"},
            "thermal": {"environment_temp_c": -50.0, "bus_temperature_c": 20.0},
            "target": {"environment_temp_c": -50.0, "bus_temperature_c": 20.0},
        },
    },
    "custom": {
        "id": "custom",
        "label": "Custom environment",
        "description": (
            "No preset is imposed. Every field below is written directly into the "
            "simulation configuration and validated when the simulation runs."
        ),
        "fields": _CUSTOM_FIELDS,
        "patch": {"environment": {"mode": "custom"}},
    },
}


def list_environments() -> dict:
    """Return preset metadata for the API (patches included for local merging)."""
    return {
        "modes": [copy.deepcopy(PRESETS[m]) for m in MODES],
        "notes": [
            "Environment presets only remap existing configuration fields; they do not add new physics.",
            "Gravity, pressure and radiation-background entries are recorded metadata unless a mapped field consumes them.",
            "A ground test is not orbital qualification.",
        ],
    }


def apply_environment(cfg: dict, mode: str, overrides: dict | None = None) -> dict:
    """Return a new config with a mode preset (and optional overrides) applied."""
    if mode not in PRESETS:
        raise KeyError(f"Unknown environment mode '{mode}'")
    from backend.simulation.scenario_manager import deep_merge

    out = deep_merge(cfg, PRESETS[mode]["patch"])
    if overrides:
        out = deep_merge(out, overrides)
    out.setdefault("environment", {})["mode"] = mode
    return out
