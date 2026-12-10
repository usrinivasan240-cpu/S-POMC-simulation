import { SCENARIOS } from '../lib/scenarios'
import { useSim } from '../state/SimulationContext'
import { cx } from './ui'

export function ScenarioSwitch({ compact = false }: { compact?: boolean }) {
  const { scenarioId, loadScenario, resetBaseline } = useSim()

  return (
    <div className={cx('flex flex-wrap items-center gap-1.5', compact && 'gap-1')}>
      {SCENARIOS.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => loadScenario(s.id)}
          className={cx(
            'rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors',
            scenarioId === s.id
              ? s.tone === 'mint'
                ? 'border-mint/50 bg-mint/10 text-mint'
                : s.tone === 'amber'
                  ? 'border-amber/50 bg-amber/10 text-amber'
                  : 'border-cyan/50 bg-cyan/10 text-cyan'
              : 'border-line bg-panel/50 text-muted hover:border-slate-500 hover:text-slate-200',
          )}
        >
          {s.name}
        </button>
      ))}
      <button
        type="button"
        onClick={resetBaseline}
        className={cx(
          'rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors',
          scenarioId === 'custom'
            ? 'border-violet/50 bg-violet/10 text-violet'
            : 'border-line bg-panel/50 text-muted hover:border-slate-500 hover:text-slate-200',
        )}
        title="Reset to the baseline parameter file without scenario overrides"
      >
        Custom
      </button>
    </div>
  )
}
