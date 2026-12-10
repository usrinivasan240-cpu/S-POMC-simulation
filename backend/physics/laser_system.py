"""Ultrafast laser subsystem bookkeeping.

Two conceptual channels are represented:
  * cathode drive laser (ultraviolet, low pulse energy)
  * DLA drive laser (near-infrared/2 um class, mJ pulse energy)

P_average = E_pulse * f_rep
P_electrical = P_average / eta_wall_plug
Optical energy delivered to the experiment is reduced by transmission.
Peak power is E_pulse / pulse_duration (transform-limited scale estimate).
"""
from __future__ import annotations

from .constants import H_PLANCK, C


def laser_channel_summary(
    pulse_energy_j: float,
    rep_rate_hz: float,
    pulse_duration_ps: float,
    wavelength_nm: float,
    wall_plug_efficiency: float,
    optical_transmission: float,
) -> dict:
    if pulse_energy_j < 0 or rep_rate_hz < 0:
        raise ValueError("Laser pulse energy and repetition rate must be non-negative")
    if pulse_duration_ps <= 0:
        raise ValueError("Pulse duration must be positive")
    if not 0.0 < wall_plug_efficiency <= 1.0:
        raise ValueError("Wall-plug efficiency must be in (0, 1]")
    if not 0.0 <= optical_transmission <= 1.0:
        raise ValueError("Optical transmission must be within [0, 1]")
    if wavelength_nm <= 0:
        raise ValueError("Wavelength must be positive")

    avg_optical = pulse_energy_j * rep_rate_hz
    electrical = avg_optical / wall_plug_efficiency if avg_optical > 0 else 0.0
    delivered = avg_optical * optical_transmission
    peak_power = pulse_energy_j / (pulse_duration_ps * 1e-12)
    photon_energy = H_PLANCK * C / (wavelength_nm * 1e-9)
    photons_per_pulse = pulse_energy_j / photon_energy if pulse_energy_j > 0 else 0.0

    return {
        "pulse_energy_j": pulse_energy_j,
        "pulse_energy_nj": pulse_energy_j * 1e9,
        "pulse_energy_mj": pulse_energy_j * 1e3,
        "rep_rate_hz": rep_rate_hz,
        "pulse_duration_ps": pulse_duration_ps,
        "wavelength_nm": wavelength_nm,
        "photon_energy_ev": photon_energy / 1.602176634e-19,
        "average_optical_power_w": avg_optical,
        "average_optical_power_mw": avg_optical * 1e3,
        "electrical_power_w": electrical,
        "delivered_optical_power_w": delivered,
        "transmission": optical_transmission,
        "peak_power_w": peak_power,
        "photons_per_pulse": photons_per_pulse,
        "wall_plug_efficiency": wall_plug_efficiency,
        "thermal_load_w": max(0.0, electrical - delivered),
        "fidelity": "Level 2 - analytical bookkeeping",
        "evidence": "E3 pulse-energy relations; E4 wall-plug efficiency and transmission",
    }


def full_laser_summary(cfg: dict) -> dict:
    cath = cfg["cathode"]
    dla = cfg["dla_drive"]
    cathode = laser_channel_summary(
        pulse_energy_j=cath["pulse_energy_nj"] * 1e-9,
        rep_rate_hz=cath["rep_rate_hz"],
        pulse_duration_ps=cath["pulse_duration_ps"],
        wavelength_nm=cath["wavelength_nm"],
        wall_plug_efficiency=cath["wall_plug_efficiency"],
        optical_transmission=cath["optical_transmission"],
    )
    drive_pulse_j = dla["pulse_energy_mj"] * 1e-3
    drive = laser_channel_summary(
        pulse_energy_j=drive_pulse_j,
        rep_rate_hz=dla["rep_rate_hz"],
        pulse_duration_ps=dla["pulse_duration_ps"],
        wavelength_nm=dla["wavelength_nm"],
        wall_plug_efficiency=dla["wall_plug_efficiency"],
        optical_transmission=dla["optical_transmission"],
    )
    total_electrical = cathode["electrical_power_w"] + drive["electrical_power_w"]
    total_optical = cathode["average_optical_power_w"] + drive["average_optical_power_w"]
    total_thermal = cathode["thermal_load_w"] + drive["thermal_load_w"]
    return {
        "cathode": cathode,
        "dla_drive": drive,
        "total_electrical_power_w": total_electrical,
        "total_optical_power_w": total_optical,
        "total_thermal_load_w": total_thermal,
        "rep_rate_hz": cath["rep_rate_hz"],
        "warnings": [] if cath["rep_rate_hz"] == drive["rep_rate_hz"] else [
            "Cathode and DLA drive repetition rates differ; the particle chain uses the cathode rate."
        ],
        "fidelity": "Level 2 - analytical bookkeeping",
        "evidence": "E3 conversions; E4 efficiencies and pulse parameters",
    }
