# Engineering Decision Log

Entries are append-only. Each records the decision, the reason, and the effect on
existing behaviour and evidence.

## EDL-001 - Record the baseline before changing physics

- Date: 2026-12-10
- Decision: capture ten standard configurations in `tests/baselines/scenario_baseline.json`
  with `scripts/record_baseline.py` before any model change.
- Reason: protect existing functionality and make unintended numerical drift visible.
- Effect: `tests/test_physics_upgrade.py::test_baseline_regression` fails on any change
  beyond `rel_tol=1e-6`.

## EDL-002 - Central units module

- Decision: add `backend/physics/units.py` with explicit SI conversions, unit-dimension
  groups, finite-value checks and reference constants.
- Reason: units were spread across modules and NaN/infinity handling was ad hoc.
- Effect: validation rejects non-finite inputs; new modules use the shared conversions.

## EDL-003 - Pair energy sharing as a distribution, not a single mean

- Decision: keep the 7/9 asymptotic probability and smooth threshold turn-on, but derive
  the positron spectrum from the complete-screening probability
  `f(x) = x^2 + (1-x)^2 + (2/3)x(1-x)`.
- Reason: the previous symmetric mean was numerically correct for the mean but discarded
  the distribution and the median.
- Effect: `pairs_per_electron` and the mean positron energy are unchanged (the
  distribution is symmetric); `positron_spectrum`, the median and the nuclear-recoil
  residual are added. Angular sampling remains out of scope.

## EDL-004 - Magnetic acceptance must affect collection

- Decision: multiply the configured collection efficiency by the aperture
  (area) factor and the energy-acceptance factor; a zero magnetic field yields zero
  captured positrons and no confinement claim.
- Reason: the previous model computed `fits_aperture` but did not use it.
- Effect: default configurations have acceptance factors of one, so the baseline is
  unchanged; narrowing the aperture or energy window now reduces the yield. Angular
  acceptance is reported but not multiplied in, to avoid double counting.

## EDL-005 - Thermal network as an additional analysis layer

- Decision: add a 14-node lumped network (`thermal_network.py`) as a post-processing
  simulation over the solved timeline. Do not replace the existing target/panel/radiator
  nodes.
- Reason: the existing model has only three thermal quantities; a modular network gives
  per-subsystem temperatures, limits and warnings without destabilising the baseline.
- Effect: `thermal_network` is added to results; existing thermal time series are
  untouched. Capacitances, conductances and area splits are labelled E4 assumptions.
- Correction during implementation: the structure node initially did not receive the
  conducted heat from the other nodes. The coupling is now symmetric (Newton's third law)
  and the regression test `PHY-015` covers it.

## EDL-006 - Validation center reports "not available" instead of inventing benchmarks

- Decision: `validation_center.py` runs formula, conservation and numerical checks and
  marks the integrated experimental benchmark as `not_available`.
- Reason: no published experimental dataset for the complete chain exists in the
  repository, and fabricating one is prohibited.
- Effect: `GET /api/validation` is transparent about what has and has not been validated.

## EDL-007 - Sensitivity analysis on demand only

- Decision: add central-difference one-at-a-time elasticities at `POST /api/sensitivity`;
  never run them automatically on page load.
- Reason: 21 simulation runs per request are acceptable on demand but not for boot.
- Effect: the Master Control Panel offers an explicit "Run sensitivity" action; the
  method is local and deterministic, not a probabilistic uncertainty propagation.

## EDL-008 - Preserve APIs and the Master Control Panel

- Decision: add result keys (`thermal_network`, pair/DLA diagnostics) and endpoints;
  do not rename or remove existing ones.
- Reason: the frontend and existing tests depend on the current schema.
- Effect: `PHY-020` checks the existing keys plus the additions.
