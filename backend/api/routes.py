"""FastAPI routes for the S-POMC digital twin."""
from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse

from backend.physics import evidence
from backend.simulation import lab
from backend.simulation.environment import list_environments
from backend.simulation.report_builder import build_report
from backend.simulation.scenario_manager import SCENARIOS, default_config, load_all_scenarios, load_scenario
from backend.simulation.simulation_engine import simulate
from backend.simulation.uncertainty import sensitivity_analysis
from backend.simulation.validation import ValidationError
from backend.simulation.validation_center import run_validation

router = APIRouter()


def _json_safe(obj):
    try:
        json.dumps(obj, allow_nan=False)
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=500, detail=f"Simulation produced a non-finite value: {exc}")
    return obj


@router.get("/health")
def health():
    return {
        "status": "ok",
        "service": "S-POMC conceptual research digital twin",
        "revision": "Development Baseline 0.1",
        "mode": "CPU-only local simulation",
    }


@router.get("/defaults")
def defaults():
    scenarios = load_all_scenarios()
    return {
        "defaults": default_config(),
        "scenarios": scenarios,
        "scenario_ids": list(SCENARIOS.keys()),
        "evidence": evidence.evidence_bundle(),
        "constants": {
            "c_m_s": 299792458.0,
            "m_e_c2_mev": 0.510998950,
            "elementary_charge_c": 1.602176634e-19,
            "pair_threshold_mev": 1.0219979,
        },
        "version": "0.1.0",
    }


@router.get("/environments")
def environments():
    return list_environments()


@router.get("/validation")
def validation(full: bool = True):
    return _json_safe(run_validation(full=full))


@router.post("/sensitivity")
def sensitivity(payload: dict | None = None):
    payload = payload or {}
    cfg = payload.get("config") or default_config()
    try:
        return _json_safe(sensitivity_analysis(
            cfg,
            parameters=payload.get("parameters"),
            relative_step=float(payload.get("relative_step", 0.1)),
            duration_s=payload.get("duration_s"),
            dt_s=payload.get("dt_s"),
        ))
    except (ValidationError, ValueError, KeyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/scenarios/{name}")
def scenario(name: str):
    try:
        return load_scenario(name)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/simulate")
def run_simulation(payload: dict | None = None):
    payload = payload or {}
    cfg = payload.get("config") or default_config()
    duration = payload.get("duration_s")
    dt = payload.get("dt_s")
    try:
        result = simulate(cfg, duration_s=duration, dt_s=dt)
        return _json_safe(result)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=500, detail=f"Simulation failed: {exc}") from exc


@router.post("/lab/{tool}")
def run_lab(tool: str, payload: dict | None = None):
    fn = lab.TOOLS.get(tool)
    if fn is None:
        raise HTTPException(status_code=404, detail=f"Unknown laboratory tool '{tool}'")
    try:
        return _json_safe(fn(payload or {}))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=500, detail=f"Calculator failed: {exc}") from exc


@router.post("/report", response_class=PlainTextResponse)
def report(payload: dict | None = None):
    payload = payload or {}
    cfg = payload.get("config") or default_config()
    try:
        result = simulate(cfg)
        markdown = build_report(cfg, result)
        return PlainTextResponse(markdown, media_type="text/markdown")
    except (ValidationError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
