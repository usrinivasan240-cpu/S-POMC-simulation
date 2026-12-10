"""Evidence classification, subsystem model fidelity, limitations, references.

No project-specific experimental data exists for this integrated spacecraft.
Parameters are therefore E3 (analytical), E4 (engineering assumption), or E5
(proposed research target) unless a public source is explicitly noted.
"""
from __future__ import annotations

SUBSYSTEMS = [
    {
        "id": "solar",
        "name": "Solar photovoltaic array",
        "level": 2,
        "fidelity": "Analytical PV + lumped thermal derating",
        "evidence": "E4 area/efficiency; E3 power relation",
    },
    {
        "id": "power",
        "name": "Power conditioning and storage",
        "level": 2,
        "fidelity": "Energy-conserving battery/bus bookkeeping",
        "evidence": "E3 conservation; E4 efficiencies",
    },
    {
        "id": "laser",
        "name": "Ultrafast laser system",
        "level": 2,
        "fidelity": "Pulse-energy / average-power bookkeeping",
        "evidence": "E3 conversions; E4 wall-plug efficiency",
    },
    {
        "id": "photoemission",
        "name": "Photocathode electron source",
        "level": 2,
        "fidelity": "Photoelectric threshold + constant-QE model",
        "evidence": "E3 Einstein relation; E4 QE/work function",
    },
    {
        "id": "gun",
        "name": "Electron extraction and injection",
        "level": 2,
        "fidelity": "Relativistic kinematics + Child-Langmuir screening",
        "evidence": "E3 relativity; E4 injection efficiency",
    },
    {
        "id": "dla",
        "name": "Dielectric laser accelerator",
        "level": 2,
        "fidelity": "Phase-aware reduced-order stages with laser-energy constraint",
        "evidence": "E4/E5 gradient, coupling, 130-stage integration",
    },
    {
        "id": "transport",
        "name": "Electron beam transport",
        "level": 2,
        "fidelity": "Paraxial envelope and efficiency product",
        "evidence": "E4 efficiencies; no lattice tracking",
    },
    {
        "id": "target",
        "name": "Tungsten target / bremsstrahlung",
        "level": 2,
        "fidelity": "Kramers spectral approximation",
        "evidence": "E3 spectral form; E4 radiative fraction",
    },
    {
        "id": "pair",
        "name": "Gamma-ray pair production",
        "level": 2,
        "fidelity": "Threshold + asymptotic probability approximation",
        "evidence": "E3 threshold; E4 turn-on",
    },
    {
        "id": "collection",
        "name": "Positron collection",
        "level": 1,
        "fidelity": "Conceptual magnet + acceptance bookkeeping",
        "evidence": "E4 collection efficiency",
    },
    {
        "id": "moderation",
        "name": "Positron moderation",
        "level": 2,
        "fidelity": "Configurable efficiency model",
        "evidence": "E4 moderator efficiency and spectrum",
    },
    {
        "id": "trap",
        "name": "Positron trap",
        "level": 2,
        "fidelity": "Lumped population balance",
        "evidence": "E4/E5 lifetime, injection, capacity",
    },
    {
        "id": "thermal",
        "name": "Thermal management",
        "level": 2,
        "fidelity": "Lumped nodes and radiative balance",
        "evidence": "E4 radiator parameters",
    },
    {
        "id": "environment",
        "name": "Orbital environment",
        "level": 2,
        "fidelity": "Circular-orbit eclipse geometry and simplified attitude",
        "evidence": "E3 geometry; E4 attitude",
    },
]

PARAMETER_EVIDENCE = [
    {"parameter": "Solar irradiance at 1 AU", "value": "1361 W/m^2", "evidence": "E2", "source": "TSI / standard reference value"},
    {"parameter": "PV array area and efficiency", "value": "Configurable (default 12 m^2, 30%)", "evidence": "E4", "source": "Conceptual design assumption"},
    {"parameter": "Battery round-trip efficiency", "value": "Configurable (default 90%/90%)", "evidence": "E4", "source": "Engineering assumption"},
    {"parameter": "Laser wall-plug efficiency", "value": "Configurable (default 2%)", "evidence": "E4", "source": "Ultrafast laser class assumption"},
    {"parameter": "Cathode quantum efficiency", "value": "Configurable (default 1%)", "evidence": "E4", "source": "Material/process dependent; must be measured"},
    {"parameter": "Photocathode work function", "value": "Configurable (default 2.0 eV)", "evidence": "E4", "source": "Effective value; surface dependent"},
    {"parameter": "DLA accelerating gradient", "value": "Configurable (default 1.2 GV/m)", "evidence": "E4/E5", "source": "Research target; not demonstrated for this integrated system"},
    {"parameter": "DLA-130 integrated architecture", "value": "130 stages", "evidence": "E5", "source": "Proposed research target, not experimentally demonstrated"},
    {"parameter": "Optical-to-beam efficiency", "value": "Configurable (default 12%)", "evidence": "E4", "source": "Assumption"},
    {"parameter": "Tungsten radiation length", "value": "6.76 g/cm^2", "evidence": "E2", "source": "PDG material tables"},
    {"parameter": "Pair-production threshold", "value": "1.021998 MeV", "evidence": "E3", "source": "2 m_e c^2"},
    {"parameter": "Positron collection efficiency", "value": "Configurable (default 20%)", "evidence": "E4", "source": "No validated design"},
    {"parameter": "Moderator efficiency", "value": "Configurable (default 2e-4)", "evidence": "E4", "source": "Material/geometry dependent; must be measured"},
    {"parameter": "Trap lifetime", "value": "Configurable (default 500 s)", "evidence": "E4/E5", "source": "No validated integrated trap"},
    {"parameter": "Space qualification", "value": "None claimed", "evidence": "E5", "source": "This is a conceptual digital twin"},
]

LIMITATIONS = [
    "This is a conceptual research digital twin. The integrated spacecraft has not been built or experimentally validated.",
    "The DLA model is a reduced-order phase-aware stage model, not an electromagnetic/particle-in-cell simulation. The DLA-130 configuration is a proposed research architecture.",
    "The bremsstrahlung spectrum is a Kramers approximation with an assumed radiative fraction; it is not a Geant4/EGS Monte Carlo result.",
    "Pair production uses a smooth threshold turn-on and the 7/9 per-radiation-length asymptotic probability; it is not a tabulated cross-section integration.",
    "Positron collection geometry is illustrative. Collection efficiency, moderator efficiency, trap lifetime, and capacity are configurable assumptions, not measured performance.",
    "The positron trap uses a single lumped population ODE; it does not resolve plasma dynamics, cooling, or space charge.",
    "Beam transport uses a paraxial envelope; no space-charge, lattice, or coherent effects are modelled.",
    "The orbital environment uses circular-orbit eclipse geometry and a simplified attitude model; no full attitude dynamics or Earth albedo.",
    "Thermal analysis is a preliminary lumped heat balance, not a spacecraft thermal-control design.",
    "No radiation-damage, single-event upset, lifetime, mass, or launch-vehicle assessment is included.",
    "All scenario results are model outputs under stated assumptions, not predictions of achievable engineering performance.",
]

REFERENCES = [
    {"id": "einstein1905", "citation": "A. Einstein, Annalen der Physik 17, 132 (1905).", "used_for": "Photoelectric relation"},
    {"id": "kramers1923", "citation": "H. A. Kramers, Philosophical Magazine 46, 836 (1923).", "used_for": "Bremsstrahlung spectral shape"},
    {"id": "betheheitler1934", "citation": "H. Bethe and W. Heitler, Proc. R. Soc. A 146, 83 (1934).", "used_for": "Bremsstrahlung / pair production theory"},
    {"id": "pdg2024", "citation": "Particle Data Group (S. Navas et al.), Review of Particle Physics, Phys. Rev. D 110, 030001 (2024).", "used_for": "Material radiation lengths, pair-production asymptotics, particle data"},
    {"id": "peralta2013", "citation": "E. A. Peralta et al., Nature 503, 91 (2013).", "used_for": "Dielectric laser acceleration proof-of-principle"},
    {"id": "england2014", "citation": "R. J. England et al., Rev. Mod. Phys. 86, 1337 (2014).", "used_for": "Dielectric laser accelerator review"},
    {"id": "child1911", "citation": "C. D. Child, Phys. Rev. 32, 492 (1911).", "used_for": "Space-charge-limited current"},
    {"id": "langmuir1913", "citation": "I. Langmuir, Phys. Rev. 2, 450 (1913).", "used_for": "Space-charge-limited current"},
    {"id": "penning1936", "citation": "F. M. Penning, Physica 3, 873 (1936).", "used_for": "Penning trap concept"},
    {"id": "codata2018", "citation": "E. Tiesinga et al., Rev. Mod. Phys. 93, 025010 (2021) (CODATA 2018).", "used_for": "Fundamental constants"},
    {"id": "geant4", "citation": "S. Agostinelli et al., Nucl. Instrum. Methods A 506, 250 (2003).", "used_for": "Recommended future Level 3 radiation transport"},
]

FIDELITY_LEVELS = [
    {"level": 1, "label": "Conceptual visualisation", "description": "Geometry and process illustration; no predictive physics claim."},
    {"level": 2, "label": "Analytical / reduced-order simulation", "description": "Governing relations with explicit assumptions and efficiency factors."},
    {"level": 3, "label": "Validated numerical physics simulation", "description": "Cross-validated solver or experimental benchmark. Not present in this revision."},
]

MODEL_WARNINGS = [
    "Exploratory results are research targets, not demonstrated engineering performance.",
    "DLA-130 integrated acceleration has not been experimentally demonstrated.",
    "Positron yields depend on unvalidated collection/moderation assumptions.",
]


def evidence_bundle() -> dict:
    return {
        "subsystems": SUBSYSTEMS,
        "parameters": PARAMETER_EVIDENCE,
        "limitations": LIMITATIONS,
        "references": REFERENCES,
        "fidelity_levels": FIDELITY_LEVELS,
        "warnings": MODEL_WARNINGS,
        "classification": "Conceptual Research Digital Twin - Preliminary Architecture and Physics Simulation",
        "revision": "Development Baseline 0.1",
    }
