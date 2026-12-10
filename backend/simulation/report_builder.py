"""Scientific report generator (Markdown)."""
from __future__ import annotations

from datetime import datetime, timezone


def _n(value, digits=3):
    try:
        return f"{float(value):,.{digits}f}"
    except Exception:
        return str(value)


def build_report(config: dict, result: dict) -> str:
    meta = result["meta"]
    chain = result["chain"]
    dla = result["dla"]
    trap = result["trap"]
    energy = result["ledgers"]["energy"]
    particles = result["ledgers"]["particle"]
    ts = result["timeseries"]
    lines = []
    add = lines.append

    add("# S-POMC Scientific Simulation Report")
    add("")
    add("**Solar-Powered Orbiting Micro-Collider — Conceptual Research Digital Twin**")
    add("")
    add(f"- Classification: {meta['classification']}")
    add(f"- Revision: {meta['revision']}")
    add(f"- Scenario: {meta['scenario']}")
    add(f"- Generated (UTC): {datetime.now(timezone.utc).isoformat()}")
    add(f"- Simulation window: {_n(meta['duration_s'], 0)} s, dt = {_n(meta['dt_s'], 1)} s, {meta['n_samples']} samples")
    add("")
    add("> This report is a model output under stated assumptions. The integrated spacecraft has not been built or experimentally validated. No space-qualification, mass, or flight-readiness claim is made.")
    add("")

    add("## 1. Configuration")
    add("")
    add("| Parameter | Value |")
    add("|---|---|")
    rows = [
        ("Orbit altitude", f"{_n(config['orbit']['altitude_km'], 1)} km"),
        ("Orbit period", f"{_n(config['orbit']['period_s'], 0)} s"),
        ("Beta angle", f"{_n(config['orbit']['beta_deg'], 1)} deg"),
        ("Sunlight fraction (model)", f"{_n(meta['sunlight_fraction'] * 100, 1)} %"),
        ("Array area", f"{_n(config['solar']['area_m2'], 2)} m^2"),
        ("Array efficiency", f"{_n(config['solar']['efficiency'] * 100, 1)} %"),
        ("Battery capacity", f"{_n(config['battery']['capacity_wh'], 0)} Wh"),
        ("Cathode wavelength", f"{_n(config['laser']['cathode']['wavelength_nm'], 0)} nm"),
        ("Work function", f"{_n(config['photocathode']['work_function_ev'], 2)} eV"),
        ("Quantum efficiency", f"{_n(config['photocathode']['quantum_efficiency'] * 100, 3)} %"),
        ("Extraction voltage", f"{_n(config['photocathode']['extraction_voltage_kv'], 0)} kV"),
        ("DLA stages", f"{config['dla']['stages']}"),
        ("DLA gradient", f"{_n(config['dla']['accelerating_field_mv_m'], 2)} MV/m"),
        ("DLA interaction length", f"{_n(config['dla']['interaction_length_um'], 1)} um"),
        ("Target", f"{config['target']['material']}, {_n(config['target']['thickness_mm'], 2)} mm"),
        ("Collection efficiency", f"{_n(config['positron']['collection']['efficiency'] * 100, 1)} %"),
        ("Moderator efficiency", f"{_n(config['positron']['moderation']['efficiency'], 6)}"),
        ("Trap lifetime", f"{_n(config['positron']['trap']['lifetime_s'], 0)} s"),
    ]
    for name, value in rows:
        add(f"| {name} | {value} |")
    add("")

    add("## 2. Models and Equations")
    add("")
    add("- Solar: `P = G A eta(T) cos(theta)`, clipped at zero; eclipse geometry for a circular orbit.")
    add("- Power: energy-conserving bus with MPPT/DC-DC, distribution, battery charge/discharge efficiencies, priority load shedding.")
    add("- Photoelectric: `K_max = h f - phi`; emitted charge from photon count and constant effective quantum efficiency.")
    add("- Relativity: `gamma = 1 + K/(m_e c^2)`, `beta = sqrt(1 - 1/gamma^2)`.")
    add("- DLA: `dK_i = e E_acc L_eff T_i cos(phi_i)`, with per-bunch laser-energy constraint.")
    add("- Bremsstrahlung: Kramers shape `dN/dE ~ (1/E)(1 - E/E0)` normalised to a radiative fraction.")
    add("- Pair production: threshold `E_gamma >= 1.021998 MeV`; `p_pair ~ [1 - exp(-(7/9) t/X0)] * turn_on(E)`; energy sharing from the complete-screening probability `f(x) ~ x^2 + (1-x)^2 + (2/3)x(1-x)`.")
    add("- Positron trap: `dN/dt = R_in - N/tau` with capacity clipping; finite-time confinement, not permanent storage.")
    add("- Thermal network: `C_th dT/dt = Q_in - Q_out`, with `Q_rad = eps sigma A (T^4 - T_env^4)` and lumped conductances.")
    add("")

    add("## 3. Results")
    add("")
    add("### 3.1 Power")
    add("")
    add("| Quantity | Value |")
    add("|---|---|")
    pv_avg = sum(ts["p_solar_bus_w"]) / max(1, len(ts["p_solar_bus_w"]))
    add(f"| Mean PV bus power | {_n(pv_avg, 1)} W |")
    add(f"| Final battery energy | {_n(ts['battery_energy_wh'][-1], 1)} Wh |")
    add(f"| Minimum state of charge | {_n(result['power']['min_soc_seen'] * 100, 1)} % |")
    add(f"| Payload operating fraction | {_n(meta['payload_active_fraction'] * 100, 1)} % |")
    add(f"| Payload operating time | {_n(meta['payload_operating_time_s'], 0)} s |")
    add("")

    add("### 3.2 Particle chain (per operating second and over the run)")
    add("")
    add("| Quantity | Rate | Count over run |")
    add("|---|---|---|")
    counts = particles["counts"]
    add(f"| Emitted electrons | {_n(chain['emitted_per_s'], 3)} /s | {_n(counts['emitted_electrons'], 3)} |")
    add(f"| Injected electrons | {_n(chain['injected_per_s'], 3)} /s | {_n(counts['injected_electrons'], 3)} |")
    add(f"| Electrons at target | {_n(chain['electrons_target_per_s'], 3)} /s | {_n(counts['electrons_on_target'], 3)} |")
    add(f"| Bremsstrahlung photons | {_n(chain['photons_per_s'], 3)} /s | {_n(counts['bremsstrahlung_photons'], 3)} |")
    add(f"| Generated positrons | {_n(chain['pairs_per_s'], 3)} /s | {_n(counts['generated_positrons'], 3)} |")
    add(f"| Captured positrons | {_n(chain['captured_per_s'], 3)} /s | {_n(counts['captured_positrons'], 3)} |")
    add(f"| Moderated positrons | {_n(chain['moderated_per_s'], 3)} /s | {_n(counts['moderated_positrons'], 3)} |")
    add(f"| Positrons injected into trap | {_n(chain['trap_injected_per_s'], 3)} /s | {_n(counts['trap_injected_positrons'], 3)} |")
    add(f"| Trapped at end | — | {_n(counts['trap_final_positrons'], 3)} |")
    add("")

    add("### 3.3 Accelerator and trap")
    add("")
    add("| Quantity | Value |")
    add("|---|---|")
    add(f"| Bunch charge | {_n(chain['charge_per_bunch_pc'], 3)} pC |")
    add(f"| Injection energy | {_n(result['gun']['initial_energy_mev'] * 1e3, 2)} keV |")
    add(f"| Energy after {dla['n_stages']} DLA stages | {_n(dla['final_energy_mev'], 3)} MeV |")
    add(f"| Total DLA gain | {_n(dla['total_gain_mev'], 3)} MeV |")
    add(f"| DLA transmission | {_n(dla['total_transmission'] * 100, 2)} % |")
    add(f"| DLA energy-limited | {'yes' if dla['energy_limited'] else 'no'} |")
    add(f"| Energy spread (model) | {_n(dla['energy_spread_kev'], 2)} keV |")
    add(f"| Energy-gain phase uncertainty | {_n(dla.get('energy_gain_phase_uncertainty_mev', 0.0), 5)} MeV |")
    add(f"| Transverse divergence (diagnostic) | {_n(dla.get('transverse_divergence_mrad', 0.0), 3)} mrad |")
    add(f"| Accelerator efficiency | {_n(dla.get('accelerator_efficiency', 0.0) * 100, 3)} % |")
    add(f"| Pair threshold | 1.021998 MeV |")
    add(f"| Pairs per electron | {_n(chain['pairs_per_electron'], 5)} |")
    add(f"| Median positron kinetic energy | {_n(result['pair_production'].get('median_positron_kinetic_mev', 0.0), 4)} MeV |")
    add(f"| Nuclear-recoil relative residual | {_n(result['pair_production'].get('energy_conservation_relative_residual', 0.0), 9)} |")
    add(f"| Trap equilibrium population | {_n(trap['equilibrium_population'], 3)} |")
    add(f"| Trap final population | {_n(trap['final_population'], 3)} |")
    add(f"| Trap statistical uncertainty | ±{_n(trap.get('statistical_uncertainty', 0.0), 3)} |")
    add(f"| Trap lifetime | {_n(trap['lifetime_s'], 0)} s |")
    add("")

    network = result.get("thermal_network")
    if network:
        add("### 3.4 Thermal network")
        add("")
        add("| Node | Final (C) | Min (C) | Max (C) | Limit min/max (C) | Status |")
        add("|---|---|---|---|---|---|")
        for node_id, node in network["nodes"].items():
            add(
                f"| {node_id} | {_n(node['final_c'], 1)} | {_n(node['min_c'], 1)} | {_n(node['max_c'], 1)} "
                f"| {_n(node['limit_min_c'], 0)} / {_n(node['limit_max_c'], 0)} | {node['status']} |"
            )
        add("")
        add(f"Radiated energy over the run: {_n(network['radiated_j'], 1)} J. "
            f"Absorbed heat input: {_n(network['heat_absorbed_j'], 1)} J. "
            f"Max integration substeps: {network['max_substeps']}.")
        add("")
        if network.get("warnings"):
            for warning in network["warnings"]:
                add(f"- {warning}")
            add("")

    add("### 3.5 Conservation checks")
    add("")
    add("| Check | Passed |")
    add("|---|---|")
    for check in energy["checks"]:
        add(f"| Energy: {check['label']} | {'PASS' if check['passed'] else 'FAIL'} |")
    for check in particles["checks"]:
        add(f"| Particles: {check['label']} | {'PASS' if check['passed'] else 'FAIL'} |")
    add("")

    add("## 4. Assumptions and Evidence")
    add("")
    add("Every parameter is labelled E1–E5 in the application. This integrated system has no E1 measurements; defaults are E3/E4/E5.")
    add("")
    add("### Model fidelity")
    add("")
    add("| Subsystem | Level | Fidelity | Evidence |")
    add("|---|---|---|---|")
    for s in result["evidence"]["subsystems"]:
        add(f"| {s['name']} | {s['level']} | {s['fidelity']} | {s['evidence']} |")
    add("")

    add("## 5. Limitations")
    add("")
    for item in result["evidence"]["limitations"]:
        add(f"- {item}")
    add("")

    if meta["warnings"]:
        add("## 6. Simulation Warnings")
        add("")
        for item in meta["warnings"]:
            add(f"- {item}")
        add("")

    add("## 7. References")
    add("")
    for ref in result["evidence"]["references"]:
        add(f"- {ref['citation']} — used for: {ref['used_for']}.")
    add("")

    add("## 8. Conclusion")
    add("")
    add("The simulation demonstrates an end-to-end, conservation-checked reduced-order model of the proposed S-POMC chain. "
        "Key results are conditional on the configured assumptions. The DLA-130 integrated architecture, positron collection "
        "efficiency, moderator efficiency, and trap lifetime remain unvalidated research parameters and must not be read as "
        "achievable engineering performance.")
    add("")
    add("Reproducibility: this report is regenerated from the saved configuration and the recorded model revision. "
        "Automated checks: `python -m pytest -q`; validation center: `GET /api/validation`; "
        "local sensitivity: `POST /api/sensitivity`.")
    add("")
    add("_Generated by the S-POMC local simulation. CPU-only; no external services used._")
    add("")
    return "\n".join(lines)
