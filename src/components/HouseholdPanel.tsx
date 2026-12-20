import { partnerMember, primaryMember } from '../data/defaults'
import {
  addPartner,
  removePartner,
  setClientName,
  setGoalName,
  setMeetingDate,
  setPartnerAge,
  setPartnerName,
} from '../state/planUpdates'
import type { Plan } from '../types/plan'
import { SliderField } from './SliderField'

interface HouseholdPanelProps {
  plan: Plan
  onPlanChange: (plan: Plan) => void
}

export function HouseholdPanel({ plan, onPlanChange }: HouseholdPanelProps) {
  const primary = primaryMember(plan)
  const partner = partnerMember(plan)
  const retirementGoal = plan.goals.find((goal) => goal.type === 'retirement_spending')

  return (
    <section className="panel no-print" aria-labelledby="household-heading">
      <h2 id="household-heading">Household and meeting</h2>
      <p className="lede">
        Names, goal wording, and the meeting date appear in Meeting Mode and on
        the printed summary.
      </p>

      <label className="text-field">
        <span>Client name</span>
        <input
          type="text"
          value={plan.household.primary_client_name}
          onChange={(event) => onPlanChange(setClientName(plan, event.target.value))}
        />
      </label>
      <label className="text-field">
        <span>Goal in their words</span>
        <input
          type="text"
          value={retirementGoal?.name ?? ''}
          onChange={(event) => {
            if (!retirementGoal) return
            onPlanChange(setGoalName(plan, retirementGoal.id, event.target.value))
          }}
        />
      </label>
      <label className="text-field">
        <span>Meeting date</span>
        <input
          type="date"
          value={plan.household.meeting_date ?? ''}
          onChange={(event) => onPlanChange(setMeetingDate(plan, event.target.value))}
        />
      </label>

      {partner ? (
        <div className="partner-block">
          <div className="panel__heading-row">
            <h3>Partner</h3>
            <button
              type="button"
              className="text-button"
              onClick={() => onPlanChange(removePartner(plan))}
            >
              Remove partner
            </button>
          </div>
          <label className="text-field">
            <span>Partner name</span>
            <input
              type="text"
              value={plan.household.partner_name ?? partner.name}
              onChange={(event) => onPlanChange(setPartnerName(plan, event.target.value))}
            />
          </label>
          <SliderField
            id="partner-age"
            label="Partner current age"
            value={partner.current_age}
            min={30}
            max={80}
            step={1}
            displayValue={String(partner.current_age)}
            onChange={(value) => onPlanChange(setPartnerAge(plan, 'current_age', value))}
          />
          <SliderField
            id="partner-retirement"
            label="Partner retirement age"
            value={partner.retirement_age ?? 65}
            min={partner.current_age}
            max={Math.max(75, partner.current_age)}
            step={1}
            displayValue={String(partner.retirement_age ?? 65)}
            hint="Household savings continue until the later retirement age."
            onChange={(value) =>
              onPlanChange(setPartnerAge(plan, 'retirement_age', value))
            }
          />
          <SliderField
            id="partner-longevity"
            label="Partner longevity"
            value={partner.longevity_age ?? plan.assumptions.longevity_default}
            min={Math.max(80, partner.current_age + 1)}
            max={105}
            step={1}
            displayValue={`Age ${partner.longevity_age ?? plan.assumptions.longevity_default}`}
            hint="The plan runs through the last household longevity, shown on the primary client's age."
            onChange={(value) =>
              onPlanChange(setPartnerAge(plan, 'longevity_age', value))
            }
          />
        </div>
      ) : (
        <button
          type="button"
          className="text-button"
          onClick={() => onPlanChange(addPartner(plan))}
        >
          Add a spouse or partner
        </button>
      )}

      <p className="assumption-note">
        Primary client: age {primary.current_age}, retiring at {primary.retirement_age ?? 65}.
      </p>
    </section>
  )
}
