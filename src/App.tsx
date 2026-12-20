import { useEffect, useMemo, useState } from 'react'
import { MeetingMode } from './components/MeetingMode'
import { PlanCanvas } from './components/PlanCanvas'
import { createSamplePlan } from './data/defaults'
import { findScenario } from './engine/scenarios'
import { simulatePlan, simulateScenario } from './engine/simulate'
import { clearStoredPlan, loadStoredPlan, savePlan } from './state/persistence'
import type { Plan } from './types/plan'

export default function App() {
  const [plan, setPlan] = useState<Plan>(() => loadStoredPlan())
  const [activeScenarioId, setActiveScenarioId] = useState('scenario-base')
  const [meetingMode, setMeetingMode] = useState(false)

  useEffect(() => {
    savePlan(plan)
  }, [plan])

  const activeScenario = findScenario(plan, activeScenarioId)
  const result = useMemo(() => {
    if (activeScenario.type === 'base') return simulatePlan(plan)
    return simulateScenario(plan, activeScenario)
  }, [plan, activeScenario])

  const printSummary = () => window.print()
  const resetPlan = () => {
    clearStoredPlan()
    setPlan(createSamplePlan())
    setActiveScenarioId('scenario-base')
  }

  if (meetingMode) {
    return (
      <MeetingMode
        plan={plan}
        result={result}
        scenarioName={activeScenario.name}
        onExit={() => setMeetingMode(false)}
        onPrint={printSummary}
        onPlanChange={setPlan}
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
      onResetPlan={resetPlan}
    />
  )
}
