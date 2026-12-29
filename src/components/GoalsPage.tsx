import { householdHorizonAge, primaryMember, retirementGoal } from '../data/defaults'
import { priorityLabel } from '../lib/copy'
import { formatMoneyExact } from '../lib/format'
import {
  addGoal,
  removeGoal,
  setGoalAmount,
  setGoalName,
  setGoalPriority,
  setGoalTiming,
  setRetirementSpending,
} from '../state/planUpdates'
import type { Goal, GoalPriority, Plan } from '../types/plan'

interface GoalsPageProps {
  plan: Plan
  onPlanChange: (plan: Plan) => void
}

const PRIORITIES: GoalPriority[] = ['need', 'want', 'wish']

function isOneTimeGoal(goal: Goal): boolean {
  if (goal.type === 'legacy') return true
  if (goal.start_age == null && goal.end_age != null) return true
  if (goal.start_age != null && goal.end_age != null && goal.start_age === goal.end_age) return true
  return false
}

function timelineStyle(goal: Goal, currentAge: number, horizon: number) {
  const span = Math.max(1, horizon - currentAge)
  if (isOneTimeGoal(goal)) {
    const age = goal.end_age ?? goal.start_age ?? horizon
    const left = ((Math.min(horizon, Math.max(currentAge, age)) - currentAge) / span) * 100
    return { left: `${left}%`, width: '12px', oneTime: true }
  }
  const start = goal.start_age ?? currentAge
  const end = goal.end_age ?? horizon
  const left = ((Math.max(currentAge, start) - currentAge) / span) * 100
  const width = ((Math.min(horizon, end) - Math.max(currentAge, start)) / span) * 100
  const clampedWidth = Math.min(100 - left, Math.max(width, 3))
  return { left: `${left}%`, width: `${clampedWidth}%`, oneTime: false }
}

export function GoalsPage({ plan, onPlanChange }: GoalsPageProps) {
  const currentAge = primaryMember(plan).current_age
  const horizon = householdHorizonAge(plan)
  const retirement = retirementGoal(plan)

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <p className="eyebrow">Goals first</p>
          <h1>Goals</h1>
          <p className="lede">
            Keep the wording in the client&apos;s language. Priority is Need, Want, or Wish.
            Timing can be ages or calendar years.
          </p>
        </div>
        <div className="page__actions">
          <button type="button" className="ghost-button" onClick={() => onPlanChange(addGoal(plan, 'college'))}>
            Add college
          </button>
          <button type="button" className="ghost-button" onClick={() => onPlanChange(addGoal(plan, 'legacy'))}>
            Add legacy
          </button>
          <button type="button" className="solid-button" onClick={() => onPlanChange(addGoal(plan, 'custom'))}>
            Add goal
          </button>
        </div>
      </div>

      <section className="panel">
        <h2>Goal list</h2>
        <table className="data-table data-table--edit data-table--goals">
          <thead>
            <tr>
              <th>Goal in their words</th>
              <th>Priority</th>
              <th>Amount</th>
              <th>Start age</th>
              <th>End age</th>
              <th>Start year</th>
              <th>End year</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {plan.goals.map((goal) => (
              <tr key={goal.id}>
                <td>
                  <input
                    value={goal.name}
                    onChange={(event) => onPlanChange(setGoalName(plan, goal.id, event.target.value))}
                  />
                </td>
                <td>
                  <select
                    value={goal.priority}
                    onChange={(event) =>
                      onPlanChange(
                        setGoalPriority(plan, goal.id, event.target.value as GoalPriority),
                      )
                    }
                  >
                    {PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {priorityLabel(priority)}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    value={Math.round(goal.annual_amount)}
                    onChange={(event) => {
                      const amount = Number(event.target.value)
                      onPlanChange(
                        goal.type === 'retirement_spending'
                          ? setRetirementSpending(plan, amount)
                          : setGoalAmount(plan, goal.id, amount),
                      )
                    }}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={goal.start_age ?? ''}
                    onChange={(event) =>
                      onPlanChange(
                        setGoalTiming(plan, goal.id, { start_age: Number(event.target.value) }),
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={goal.end_age ?? ''}
                    onChange={(event) =>
                      onPlanChange(
                        setGoalTiming(plan, goal.id, { end_age: Number(event.target.value) }),
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={goal.start_year ?? ''}
                    onChange={(event) =>
                      onPlanChange(
                        setGoalTiming(plan, goal.id, {
                          start_year: event.target.value === '' ? undefined : Number(event.target.value),
                        }),
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={goal.end_year ?? ''}
                    onChange={(event) =>
                      onPlanChange(
                        setGoalTiming(plan, goal.id, {
                          end_year: event.target.value === '' ? undefined : Number(event.target.value),
                        }),
                      )
                    }
                  />
                </td>
                <td>
                  {goal.type === 'retirement_spending' ? (
                    <span className="muted">Primary</span>
                  ) : (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => onPlanChange(removeGoal(plan, goal.id))}
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {retirement ? (
          <p className="assumption-note">
            Retirement lifestyle goal: {formatMoneyExact(retirement.annual_amount)} a year in
            today&apos;s dollars, starting at age {retirement.start_age ?? primaryMember(plan).retirement_age}.
          </p>
        ) : null}
      </section>

      <section className="panel">
        <h2>Timeline</h2>
        <div className="timeline">
          <div className="timeline__axis">
            <span>Age {currentAge}</span>
            <span>Age {horizon}</span>
          </div>
          {plan.goals.map((goal) => (
            <div key={goal.id} className="timeline__row">
              <div className="timeline__label">
                <strong>{goal.name}</strong>
                <span>
                  {priorityLabel(goal.priority)} · {formatMoneyExact(goal.annual_amount)}
                </span>
              </div>
              <div className="timeline__track">
                {(() => {
                  const style = timelineStyle(goal, currentAge, horizon)
                  return (
                    <i
                      className={`timeline__bar timeline__bar--${goal.priority}${style.oneTime ? ' timeline__bar--point' : ''}`}
                      style={{ left: style.left, width: style.width }}
                      title={style.oneTime ? 'One-time goal' : undefined}
                    />
                  )
                })()}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
