import { useMemo, useState } from 'react'
import { MeetingMode } from './components/MeetingMode'
import { PlanCanvas } from './components/PlanCanvas'
import { createSamplePlan } from './data/defaults'
import { findScenario } from './engine/scenarios'
import { simulatePlan, simulateScenario } from './engine/simulate'
import type { Plan } from './types/plan'

export default function App() {
  const [plan, setPlan] = useState<Plan>(() => createSamplePlan())
  const [activeScenarioId, setActiveScenarioId] = useState('scenario-base')
  const [meetingMode, setMeetingMode] = useState(false)

  const activeScenario = findScenario(plan, activeScenarioId)
  const result = useMemo(() => {
    if (activeScenario.type === 'base') return simulatePlan(plan)
    return simulateScenario(plan, activeScenario)
  }, [plan, activeScenario])

  const printSummary = () => window.print()

  if (meetingMode) {
    return (
      <MeetingMode
        plan={plan}
        result={result}
        scenarioName={activeScenario.name}
        onExit={() => setMeetingMode(false)}
        onPrint={printSummary}
      />
    )
  }

  return (
    <PlanCanvas
      plan={plan}
      result={result}
      scenarios={plan.scenarios}
      activeScenarioId={activeScenario.id}
      onPlanChange={setPlan}
      onScenarioChange={setActiveScenarioId}
      onMeetingMode={() => setMeetingMode(true)}
      onPrint={printSummary}
    />
  )
}
