export interface ScenarioMeta {
  id: 'educational' | 'conservative' | 'exploratory'
  name: string
  tagline: string
  description: string
  caution: string
  tone: 'mint' | 'cyan' | 'amber'
}

export const SCENARIOS: ScenarioMeta[] = [
  {
    id: 'educational',
    name: 'Educational',
    tagline: 'Small, forgiving, easy to follow',
    description:
      '10 DLA stages at 1 kHz with continuous payload operation. Energies sit near the pair-production threshold so the cascade is easy to inspect step by step.',
    caution: 'Still not a real design: only the stage count and duty cycle are softened.',
    tone: 'mint',
  },
  {
    id: 'conservative',
    name: 'Conservative',
    tagline: 'Lower gradient, fewer stages',
    description:
      '50 stages at 1 GHz-level repetition with 5 kHz laser drive and a 3 MeV-class beam. Intended as a stress test of the architecture with reduced extrapolation.',
    caution: 'Assumed efficiencies remain speculative; lower gradient reduces, but does not remove, E5 extrapolation.',
    tone: 'cyan',
  },
  {
    id: 'exploratory',
    name: 'Exploratory',
    tagline: 'Full DLA-130 baseline',
    description:
      '130 stages at 1.2 GV/m, 10 kHz, 1.6 mJ drive pulses. This is the headline architecture used throughout the development baseline.',
    caution:
      'The integrated 130-stage DLA is a proposed research target, never demonstrated as a complete accelerator. Treat as scenario arithmetic, not a claim.',
    tone: 'amber',
  },
]

export const PAGE_EVIDENCE = {
  master: 'E3 shared-engine chain · E4 environment and hardware assumptions · E5 integrated architecture',
  overview: 'E3 physics chain · E4 engineering assumptions · E5 architecture extrapolation',
  spacecraft: 'E4 conceptual geometry · not a mechanical or thermal design',
  solar: 'E3 photovoltaic relation · E4 array parameters',
  laser: 'E3 conversions · E4 efficiencies and pulse parameters',
  electron: 'E3 photoelectric threshold · E4 QE and effective work function',
  dla: 'E3 phase formula · E4/E5 gradient and 130-stage integration',
  target: 'E3 Kramers form · E4 radiative share and target geometry',
  pair: 'E3 threshold · E4 smooth turn-on and 7/9 asymptotic probability',
  collection: 'E4 collection efficiency and acceptance · E3 gyroradius',
  moderation: 'E4 efficiency and re-emission spectrum',
  trap: 'E3 population ODE · E4 injection and lifetime',
  controls: 'E3 model relations · E4 configurable parameters; edits do not upgrade evidence',
  lab: 'E3 closed-form relations · E4 parameter assumptions',
  budget: 'E3 arithmetic · E4 scenario energy values',
  results: 'E1–E5 labels attached per subsystem',
}
