import type { Scenario } from '../types/plan'

interface ScenarioBarProps {
  scenarios: Scenario[]
  activeScenarioId: string
  onSelect: (scenarioId: string) => void
}

export function ScenarioBar({
  scenarios,
  activeScenarioId,
  onSelect,
}: ScenarioBarProps) {
  return (
    <section className="scenario-bar no-print" aria-labelledby="scenario-heading">
      <div>
        <p className="eyebrow" id="scenario-heading">
          What if
        </p>
        <p className="scenario-bar__note">
          Each case uses the same projection. Only the listed change is applied.
        </p>
      </div>
      <div className="scenario-bar__choices" role="group" aria-label="Plan scenarios">
        {scenarios.map((scenario) => (
          <button
            key={scenario.id}
            type="button"
            className={
              scenario.id === activeScenarioId
                ? 'scenario-chip scenario-chip--active'
                : 'scenario-chip'
            }
            aria-pressed={scenario.id === activeScenarioId}
            onClick={() => onSelect(scenario.id)}
          >
            {scenario.name}
          </button>
        ))}
      </div>
    </section>
  )
}
