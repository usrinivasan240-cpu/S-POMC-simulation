"""Scenario loading and deep-merge utilities."""
from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
CONFIG_DIR = ROOT / "config"

SCENARIOS = {
    "educational": "educational_scenario.json",
    "conservative": "conservative_scenario.json",
    "exploratory": "exploratory_scenario.json",
}


def deep_merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = deep_merge(out[key], value)
        else:
            out[key] = copy.deepcopy(value)
    return out


def load_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def load_scenario(name: str) -> dict:
    base = load_json(CONFIG_DIR / "default_parameters.json")
    if name == "custom":
        return base
    if name not in SCENARIOS:
        raise KeyError(f"Unknown scenario '{name}'")
    override = load_json(CONFIG_DIR / SCENARIOS[name])
    return deep_merge(base, override)


def load_all_scenarios() -> dict:
    return {name: load_scenario(name) for name in ("educational", "conservative", "exploratory")}


def default_config() -> dict:
    return load_json(CONFIG_DIR / "default_parameters.json")
