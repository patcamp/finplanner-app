import { useMemo, useState } from 'react'
import { PlanCanvas } from './components/PlanCanvas'
import { createSamplePlan } from './data/defaults'
import { simulatePlan } from './engine/simulate'
import type { Plan } from './types/plan'

export default function App() {
  const [plan, setPlan] = useState<Plan>(() => createSamplePlan())
  const result = useMemo(() => simulatePlan(plan), [plan])

  return <PlanCanvas plan={plan} result={result} onPlanChange={setPlan} />
}
