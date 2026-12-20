import { createCollegeGoal, portfolioValue } from '../data/defaults'
import { formatMoneyExact } from '../lib/format'
import {
  removeGoal,
  setBucketValue,
  setGoalAmount,
  setGoalName,
  setGoalTiming,
  upsertGoal,
} from '../state/planUpdates'
import type { AssetBucketType, Goal, Plan } from '../types/plan'
import { SliderField } from './SliderField'

interface GoalsAndBucketsProps {
  plan: Plan
  onPlanChange: (plan: Plan) => void
}

const BUCKET_LABELS: Record<AssetBucketType, string> = {
  taxable: 'Taxable',
  tax_deferred: 'Tax-deferred',
  tax_free: 'Tax-free',
  other: 'Other',
}

function legacyGoal(plan: Plan): Goal {
  return {
    id: 'goal-legacy',
    type: 'legacy',
    name: 'Legacy',
    priority: 'wish',
    annual_amount: 250000,
    end_age: plan.assumptions.longevity_default,
    notes: 'One-time amount in today\'s dollars',
  }
}

export function GoalsAndBuckets({ plan, onPlanChange }: GoalsAndBucketsProps) {
  const college = plan.goals.find((goal) => goal.id === 'goal-college')
  const legacy = plan.goals.find((goal) => goal.id === 'goal-legacy')
  const bucketTypes: AssetBucketType[] = ['taxable', 'tax_deferred', 'tax_free']
  const currentAge = plan.household.members[0]?.current_age ?? 52

  return (
    <section className="panel panel--ownership no-print" aria-labelledby="goals-heading">
      <h2 id="goals-heading">Goals and accounts</h2>
      <p className="lede">
        Retirement stays the primary goal. Additional goals are withdrawn in the
        years they are active. Account buckets are shown separately and summed
        for the projection. Figures are before tax.
      </p>

      <ul className="goal-list">
        {plan.goals.map((goal) => (
          <li key={goal.id}>
            <div className="goal-list__top">
              <strong>{goal.name}</strong>
              <span>{goal.priority}</span>
            </div>
            <p>
              {goal.type === 'legacy'
                ? `${formatMoneyExact(goal.annual_amount)} once at age ${goal.end_age ?? plan.assumptions.longevity_default}`
                : `${formatMoneyExact(goal.annual_amount)} a year`}
              {goal.start_age != null ? ` from age ${goal.start_age}` : ''}
              {goal.type !== 'legacy' && goal.end_age != null ? ` through age ${goal.end_age}` : ''}
            </p>
            {goal.type !== 'retirement_spending' ? (
              <>
                <label className="text-field">
                  <span>{goal.name} wording</span>
                  <input
                    type="text"
                    value={goal.name}
                    onChange={(event) =>
                      onPlanChange(setGoalName(plan, goal.id, event.target.value))
                    }
                  />
                </label>
                <SliderField
                  id={`goal-${goal.id}`}
                  label={`${goal.name} amount`}
                  value={goal.annual_amount}
                  min={0}
                  max={goal.type === 'legacy' ? 1000000 : 80000}
                  step={1000}
                  displayValue={formatMoneyExact(goal.annual_amount)}
                  onChange={(value) => onPlanChange(setGoalAmount(plan, goal.id, value))}
                />
                {goal.type === 'legacy' ? (
                  <SliderField
                    id={`goal-end-${goal.id}`}
                    label={`${goal.name} age`}
                    value={goal.end_age ?? plan.assumptions.longevity_default}
                    min={currentAge}
                    max={105}
                    step={1}
                    displayValue={`Age ${goal.end_age ?? plan.assumptions.longevity_default}`}
                    onChange={(value) =>
                      onPlanChange(setGoalTiming(plan, goal.id, { end_age: value }))
                    }
                  />
                ) : (
                  <>
                    <SliderField
                      id={`goal-start-${goal.id}`}
                      label={`${goal.name} start age`}
                      value={goal.start_age ?? currentAge}
                      min={currentAge}
                      max={90}
                      step={1}
                      displayValue={`Age ${goal.start_age ?? currentAge}`}
                      onChange={(value) =>
                        onPlanChange(setGoalTiming(plan, goal.id, { start_age: value }))
                      }
                    />
                    <SliderField
                      id={`goal-end-${goal.id}`}
                      label={`${goal.name} end age`}
                      value={goal.end_age ?? (goal.start_age ?? currentAge) + 3}
                      min={goal.start_age ?? currentAge}
                      max={95}
                      step={1}
                      displayValue={`Age ${goal.end_age ?? (goal.start_age ?? currentAge) + 3}`}
                      onChange={(value) =>
                        onPlanChange(setGoalTiming(plan, goal.id, { end_age: value }))
                      }
                    />
                  </>
                )}
              </>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="inline-actions">
        {college ? (
          <button
            type="button"
            className="text-button"
            onClick={() => onPlanChange(removeGoal(plan, college.id))}
          >
            Remove college goal
          </button>
        ) : (
          <button
            type="button"
            className="text-button"
            onClick={() => onPlanChange(upsertGoal(plan, createCollegeGoal(plan)))}
          >
            Add college goal
          </button>
        )}
        {legacy ? (
          <button
            type="button"
            className="text-button"
            onClick={() => onPlanChange(removeGoal(plan, legacy.id))}
          >
            Remove legacy goal
          </button>
        ) : (
          <button
            type="button"
            className="text-button"
            onClick={() => onPlanChange(upsertGoal(plan, legacyGoal(plan)))}
          >
            Add legacy goal
          </button>
        )}
      </div>

      <div className="bucket-grid">
        {bucketTypes.map((type) => {
          const bucket = plan.asset_buckets.find((item) => item.type === type)
          const value = bucket?.current_value ?? 0
          return (
            <label key={type} className="bucket-field">
              <span>{BUCKET_LABELS[type]}</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={Math.round(value)}
                onChange={(event) =>
                  onPlanChange(setBucketValue(plan, type, Number(event.target.value)))
                }
              />
            </label>
          )
        })}
      </div>
      <p className="assumption-note">
        Combined portfolio: {formatMoneyExact(portfolioValue(plan))}. Results are
        before tax. Withdrawal order is not applied yet.
      </p>
    </section>
  )
}
