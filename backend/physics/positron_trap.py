"""Penning-Malmberg-type positron trap population model.

Reduced-order population balance:
    dN/dt = R_in(t) - N / tau_loss
with a hard capacity N_max representing the potential-well/space-charge
limit. This is not a plasma or full trap simulation: it does not model
plasma oscillations, transport, or cooling dynamics.
"""
from __future__ import annotations

import math


def equilibrium_population(r_in_per_s: float, lifetime_s: float) -> float:
    if r_in_per_s < 0 or lifetime_s < 0:
        raise ValueError("Injection rate and lifetime must be non-negative")
    return r_in_per_s * lifetime_s


def integrate_population(
    times_s: list[float],
    r_in_per_s: float,
    active_flags: list[bool],
    lifetime_s: float,
    capacity: float,
    initial_population: float = 0.0,
) -> dict:
    if lifetime_s <= 0:
        raise ValueError("Trap lifetime must be positive")
    if capacity <= 0:
        raise ValueError("Trap capacity must be positive")
    if not len(times_s) == len(active_flags):
        raise ValueError("times and active flags must have equal length")
    if initial_population < 0 or initial_population > capacity:
        raise ValueError("Initial population must lie within [0, capacity]")

    population_series = []
    injection_series = []
    loss_series = []
    n = min(initial_population, capacity)
    cumulative_injected = 0.0
    cumulative_lost = 0.0
    cumulative_overflow = 0.0

    population_series.append(n)
    injection_series.append(0.0)
    loss_series.append(0.0)

    for i in range(1, len(times_s)):
        dt = times_s[i] - times_s[i - 1]
        if dt <= 0:
            injection_series.append(0.0)
            loss_series.append(0.0)
            population_series.append(n)
            continue
        injected = r_in_per_s * dt if active_flags[i] else 0.0
        loss = (n / lifetime_s) * dt
        n_new = n + injected - loss
        overflow = max(0.0, n_new - capacity)
        n_new = min(capacity, max(0.0, n_new))
        cumulative_injected += injected
        cumulative_lost += loss
        cumulative_overflow += overflow
        n = n_new
        population_series.append(n)
        injection_series.append(injected / dt)
        loss_series.append(loss / dt)

    balance_residual = (
        cumulative_injected - cumulative_lost - cumulative_overflow
        - (n - min(initial_population, capacity))
    )
    return {
        "population_series": population_series,
        "injection_rate_series": injection_series,
        "loss_rate_series": loss_series,
        "final_population": n,
        "statistical_uncertainty": math.sqrt(max(0.0, n)),
        "relative_uncertainty": (math.sqrt(n) / n) if n > 0 else 0.0,
        "loss_channels": {
            "wall_and_transport": cumulative_lost,
            "capacity_overflow": cumulative_overflow,
        },
        "balance_residual": balance_residual,
        "balance_relative_residual": abs(balance_residual) / max(1.0, cumulative_injected),
        "cumulative_injected": cumulative_injected,
        "cumulative_lost": cumulative_lost,
        "cumulative_overflow": cumulative_overflow,
        "equilibrium_population": equilibrium_population(r_in_per_s, lifetime_s),
        "capacity": capacity,
        "lifetime_s": lifetime_s,
        "r_in_per_s": r_in_per_s,
        "fidelity": "Level 2 - reduced-order population balance",
        "evidence": "E4/E5: injection rate and lifetime are scenario assumptions",
        "limitations": [
            "Single-species, spatially lumped population model.",
            "No plasma dynamics, cooling, or space-charge distribution.",
            "Trap capacity is an explicit user assumption.",
            "Confinement is finite-time storage, not permanent antimatter storage or an energy source.",
            "Statistical uncertainty is a Poisson estimate; model uncertainty is not included.",
        ],
    }


def analytic_population(t_s: float, r_in: float, n0: float, tau: float) -> float:
    if tau <= 0:
        raise ValueError("Lifetime must be positive")
    return r_in * tau + (n0 - r_in * tau) * math.exp(-t_s / tau)
