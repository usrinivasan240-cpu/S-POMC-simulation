"""End-to-end simulation and API tests."""
import json

import pytest
from fastapi.testclient import TestClient

from backend.api.app import app
from backend.simulation.scenario_manager import load_scenario
from backend.simulation.simulation_engine import simulate

client = TestClient(app)


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_defaults_payload():
    r = client.get("/api/defaults")
    assert r.status_code == 200
    body = r.json()
    assert "educational" in body["scenarios"]
    assert "conservative" in body["scenarios"]
    assert "exploratory" in body["scenarios"]
    assert len(body["evidence"]["subsystems"]) >= 10


def test_simulate_api():
    cfg = load_scenario("conservative")
    r = client.post("/api/simulate", json={"config": cfg, "duration_s": 600, "dt_s": 10})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["dla"]["n_stages"] == 50
    assert len(body["timeseries"]["t"]) > 10
    assert body["ledgers"]["energy"]["all_checks_passed"]
    assert body["ledgers"]["particle"]["all_checks_passed"]
    assert json.dumps(body)  # serialisable


def test_simulate_rejects_bad_input():
    cfg = load_scenario("conservative")
    cfg["dla"]["stages"] = 0
    r = client.post("/api/simulate", json={"config": cfg})
    assert r.status_code == 422


def test_lab_endpoints():
    r = client.post("/api/lab/relativity", json={"kinetic_mev": 10, "b_field_t": 1})
    assert r.status_code == 200
    assert r.json()["results"]["gamma"] > 1
    r = client.post("/api/lab/photoemission", json={"wavelength_nm": 800, "work_function_ev": 4.5})
    assert r.status_code == 200
    assert r.json()["results"]["threshold_met"] is False
    assert client.post("/api/lab/nope", json={}).status_code == 404


def test_report_endpoint():
    cfg = load_scenario("conservative")
    r = client.post("/api/report", json={"config": cfg})
    assert r.status_code == 200, r.text
    text = r.text
    assert "S-POMC Scientific Simulation Report" in text
    assert "Limitations" in text
    assert "DLA" in text


def test_educational_and_exploratory_run():
    for name in ("educational", "exploratory"):
        cfg = load_scenario(name)
        r = simulate(cfg, duration_s=1200, dt_s=10)
        assert r["meta"]["n_samples"] == 121
        assert r["dla"]["n_stages"] == cfg["dla"]["stages"]
        assert len(r["dla"]["stages"]) == cfg["dla"]["stages"]
        assert r["ledgers"]["energy"]["all_checks_passed"], name
