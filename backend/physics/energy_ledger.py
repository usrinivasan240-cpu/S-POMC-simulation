"""Energy ledger construction and explicit conservation checks."""
from __future__ import annotations


def build_energy_ledger(m: dict) -> dict:
    """Build a per-run energy ledger from integrated quantities (all joules).

    Required keys are documented in simulation_engine. Values are integrated
    over the simulation duration, not instantaneous powers.
    """
    pv_bus = m["pv_bus_j"]
    discharge_bus = m["battery_discharge_bus_j"]
    served_bus = m["served_bus_j"]
    charge_bus = m["battery_charge_bus_j"]
    curtailed = m["curtailed_j"]
    external_supply = m.get("external_supply_j", 0.0)
    residual = pv_bus + external_supply + discharge_bus - served_bus - charge_bus - curtailed
    denom = max(1.0, pv_bus + external_supply + discharge_bus + served_bus)
    bus_closure_error = abs(residual) / denom

    stored_change = m["battery_final_j"] - m["battery_initial_j"]
    stored_change_calc = (
        m["battery_charge_bus_j"] * m["charge_efficiency"]
        - m["battery_discharge_bus_j"] / m["discharge_efficiency"]
    )
    battery_error = abs(stored_change - stored_change_calc) / max(1.0, abs(stored_change_calc))

    optical_to_beam = (
        m["dla_beam_gain_j"] / m["laser_optical_j"]
        if m["laser_optical_j"] > 0 else 0.0
    )
    channel_balance_error = abs(
        m["beam_at_target_j"]
        + m["dla_transmission_loss_energy_j"]
        - m["dla_beam_gain_j"]
        - m["injected_beam_energy_j"]
    ) / max(1.0, m["dla_beam_gain_j"] + m["injected_beam_energy_j"])

    def item(id_, label, value_j, category, note, evidence):
        return {
            "id": id_,
            "label": label,
            "value_j": value_j,
            "value_kwh": value_j / 3.6e6,
            "category": category,
            "note": note,
            "evidence": evidence,
        }

    items = [
        item("solar_incident", "Solar radiant energy intercepted by array", m["solar_incident_j"], "source",
             "G x A x cos(theta), only during sunlight", "E3 relation / E4 array"),
        item("pv_electrical", "Photovoltaic electrical energy (DC)", m["pv_electrical_j"], "source",
             "After temperature derating, degradation, cosine loss", "E3/E4"),
        item("external_supply", "External ground-test supply", external_supply, "source",
             "Laboratory supply used in ground mode; zero in orbital mode", "E4 boundary"),
        item("pv_conversion_loss", "PV conversion and optical loss", m["pv_conversion_loss_j"], "loss",
             "Incident minus PV electrical; includes spectrum, cosine and thermal derating", "E3 balance"),
        item("mppt_loss", "MPPT and DC/DC conversion loss", m["mppt_loss_j"], "loss",
             "Configured converter efficiencies", "E4"),
        item("battery_charge", "Battery charge energy (bus side)", m["battery_charge_bus_j"], "store",
             "Energy sent to battery; stored energy is lower", "E3 balance"),
        item("battery_stored_change", "Battery net stored-energy change", stored_change, "store",
             "Final minus initial; negative means net discharge", "E3 balance"),
        item("battery_round_trip_loss", "Battery charge/discharge losses", m["battery_loss_j"], "loss",
             "From configured charge/discharge efficiencies", "E4"),
        item("battery_discharge", "Battery discharge energy delivered to bus", m["battery_discharge_bus_j"], "source",
             "Bus-side discharge energy", "E3 balance"),
        item("loads_bus", "Subsystem loads at bus interface", m["served_bus_j"], "load",
             "Served electrical load before distribution loss", "E3/E4"),
        item("distribution_loss", "Electrical distribution loss", m["distribution_loss_j"], "loss",
             "Configured distribution efficiency", "E4"),
        item("loads_delivered", "Subsystem loads delivered", m["delivered_j"], "load",
             "Bus load times distribution efficiency", "E3 balance"),
        item("curtailed", "Curtailed solar energy", m["curtailed_j"], "loss",
             "Surplus PV that could not be stored or used", "E3 balance"),
        item("laser_electrical", "Laser system electrical input", m["laser_electrical_j"], "load",
             "Cathode laser + DLA drive laser while payload operates", "E3/E4"),
        item("laser_optical", "Laser optical output (delivered)", m["laser_optical_j"], "intermediate",
             "Pulse energy x repetition x active time x transmission", "E3/E4"),
        item("laser_waste", "Laser waste heat", m["laser_waste_j"], "loss",
             "Electrical input minus delivered optical; includes support/thermal overhead", "E4"),
        item("dla_beam_gain", "DLA kinetic-energy gain delivered to beam", m["dla_beam_gain_j"], "intermediate",
             "Bunch charge x total energy gain x repetition x active time", "E3 constrained"),
        item("injected_beam_energy", "Injected electron-beam kinetic energy", m["injected_beam_energy_j"], "intermediate",
             "Injected charge x injection energy", "E3"),
        item("dla_transmission_loss", "Beam energy lost to DLA/transport charge loss", m["dla_transmission_loss_energy_j"], "loss",
             "Kinetic energy carried by electrons lost before the target", "E3 product"),
        item("beam_target", "Electron-beam energy reaching target", m["beam_at_target_j"], "intermediate",
             "Measured by the reduced-order transport model", "E3/E4"),
        item("target_deposited", "Target deposited heat", m["target_deposited_j"], "loss",
             "Beam energy minus escaping bremsstrahlung", "E3 approximation"),
        item("brems_escaping", "Escaping bremsstrahlung energy", m["brems_escaping_j"], "intermediate",
             "Radiated photon energy assumed to escape the target; branch, not additional heat", "E4"),
        item("pair_energy", "Energy converted into e+/e- pairs", m["pair_energy_j"], "intermediate",
             "Subset of escaping photon energy; not additive to target heat", "E4"),
        item("moderated_positron_energy", "Moderated positron kinetic energy", m["moderated_positron_energy_j"], "intermediate",
             "Slow positrons carry small kinetic energy", "E3/E4"),
    ]

    checks = [
        {
            "id": "electrical_bus_closure",
            "label": "Electrical bus energy closure",
            "detail": "PV bus + battery discharge = served bus + battery charge + curtailment",
            "residual_j": residual,
            "relative_error": bus_closure_error,
            "passed": bus_closure_error < 1e-6,
        },
        {
            "id": "battery_storage",
            "label": "Battery storage consistency",
            "detail": "Delta stored energy = charge x eta_charge - discharge / eta_discharge",
            "residual_j": stored_change - stored_change_calc,
            "relative_error": battery_error,
            "passed": battery_error < 1e-6,
        },
        {
            "id": "dla_energy_limit",
            "label": "DLA laser-energy constraint",
            "detail": "Beam gain must not exceed delivered laser energy x coupling efficiency",
            "optical_to_beam": optical_to_beam,
            "allowed": m.get("optical_to_beam_efficiency", None),
            "passed": optical_to_beam <= m.get("optical_to_beam_efficiency", 1.0) + 1e-9,
        },
        {
            "id": "beam_energy_chain",
            "label": "Beam energy chain closure",
            "detail": "Target beam energy + transmission losses = DLA beam gain + injected beam energy",
            "relative_error": channel_balance_error,
            "passed": channel_balance_error < 1e-6,
        },
    ]

    totals = {
        "source_j": sum(i["value_j"] for i in items if i["category"] == "source"),
        "load_j": sum(i["value_j"] for i in items if i["category"] == "load"),
        "loss_j": sum(i["value_j"] for i in items if i["category"] == "loss"),
        "store_j": sum(i["value_j"] for i in items if i["category"] == "store"),
    }
    return {
        "items": items,
        "checks": checks,
        "totals": totals,
        "all_checks_passed": all(c.get("passed", False) for c in checks),
        "note": "Energy accounting is unverified design-stage bookkeeping. Branches such as pair energy are not additive to target heat.",
    }
