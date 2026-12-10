# S-POMC Digital Twin

Solar-Powered Orbiting Micro-Collider: a conceptual research digital twin of a spacecraft that
accelerates electrons with a dielectric laser accelerator, converts them to bremsstrahlung photons
in a tungsten target, produces electron-positron pairs, and accumulates moderated positrons in a
Penning-Malmberg trap.

This is a reduced-order simulation for research and education. It is **not** a flight design and
makes no spacecraft performance claim.

## Requirements

- Python 3.11+ (tested on 3.15)
- Node.js 20+ / npm
- Windows, macOS or Linux; the bundled launcher is Windows (`start.bat`)

## Quick start

Double-click `start.bat`, or run the two services manually from the project root:

```powershell
python -m uvicorn backend.api.app:app --port 8000
```

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173> - the root redirects to the Master Control Panel.

## Master Control Panel

Route: `/master-control` (the primary page).

- Mission status header with the live operating state, environment, power, battery,
  thermal condition and alert counts.
- Single control bar: START, PAUSE, RESUME, RESET, SINGLE STEP, speed and EMERGENCY STOP.
- Interactive 2D engineering architecture (system view or animated energy/particle flow view).
  Every block is selectable and shows inputs, outputs, power, efficiency, losses, thermal
  condition and warning state.
- Interactive full-width 3D spacecraft cutaway with external, cutaway, exploded, thermal-map,
  particle, energy, positron, radiation and subsystem-inspection views; full-screen mode,
  component hiding and selection synchronised with the 2D diagram.
- Component detail panel: live diagnostics, editable parameters and attributed faults.
- Environment configuration: ground-level, orbital and custom modes (see below).
- Engineering diagnostics with INFO/WARNING/HIGH/CRITICAL severity, trigger, actual value,
  threshold, affected subsystem, downstream effect, mitigation and advisory response.
- Live telemetry groups and charts: power/SOC, trap population, thermal nodes, DLA stage energy.
- Unified energy and particle ledgers with explicit closure checks.
- Scenario management: research templates, save/load/duplicate/delete, compare table and
  JSON import/export, stored locally in the browser.

### Environment modes

- **Ground-level laboratory** - external bus supply, solar simulator, no orbital eclipse,
  chamber metadata. A ground test is not orbital qualification.
- **Orbital** - LEO baseline with cylindrical Earth-shadow eclipse, vacuum radiative exchange
  and a sun-tracking array.
- **Custom** - every field is editable and validated when the simulation runs.

Presets only remap existing configuration fields. Gravity, pressure, cooling and
radiation-background entries are recorded metadata unless a mapped field consumes them.

## Subsystem pages

`/overview`, `/spacecraft`, `/controls`, `/solar`, `/laser`, `/electron-source`, `/dla`,
`/target`, `/pair-production`, `/collection`, `/moderation`, `/trap`, `/lab`, `/budget`,
`/results`.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service status |
| GET | `/api/defaults` | Default config, scenarios, evidence, constants |
| GET | `/api/environments` | Ground/orbital/custom presets and field metadata |
| GET | `/api/scenarios/{name}` | Merged scenario configuration |
| POST | `/api/simulate` | Solve `{ config }` (optionally `duration_s`, `dt_s`) |
| POST | `/api/lab/{tool}` | Physics Lab calculator |
| POST | `/api/report` | Markdown technical report |

Simulation results include `faults` and `operating_state` in addition to the physical blocks,
time series, chain rates and ledgers.

## Scientific framework

Evidence labels: **E1** experimental measurement, **E2** published numerical simulation,
**E3** analytical calculation, **E4** engineering assumption, **E5** proposed research target.
Fidelity levels: **Level 1** analytical, **Level 2** reduced-order numerical, **Level 3** advanced
solver (not available in this build).

Key limits:

- The 130-stage DLA is a proposed research target, never demonstrated as a complete accelerator.
- The photon pair-production threshold is 1.022 MeV; electron beam energy is not photon energy.
- Not every photon creates a pair, not every pair is collected, moderated or trapped.
- The bremsstrahlung model is Kramers-shaped; no full Monte Carlo shower is run.
- The fault engine is rule-based and advisory, not a certified flight protection system.
- Antimatter production consumes energy; it is not a net energy source.

## Tests

```powershell
python -m pytest -q
```

```powershell
cd frontend
npm run build
```
