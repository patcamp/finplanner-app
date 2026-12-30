import { useState } from 'react'
import {
  loadPortalVisibility,
  savePortalVisibility,
  type PortalVisibility,
} from '../portal/visibility'
import { Card } from './ui'

const FIELDS: Array<{ key: keyof PortalVisibility; label: string }> = [
  { key: 'showNetWorth', label: 'Net worth' },
  { key: 'showGoals', label: 'Goals' },
  { key: 'showReadiness', label: 'Readiness' },
  { key: 'showScenarios', label: 'Limited scenario exploration' },
]

export function PortalVisibilityPanel({ clientId }: { clientId: string }) {
  const [visibility, setVisibility] = useState(() => loadPortalVisibility(clientId))

  const update = (key: keyof PortalVisibility, value: boolean) => {
    const next = { ...visibility, [key]: value }
    setVisibility(next)
    savePortalVisibility(clientId, next)
  }

  return (
    <Card label="Client portal visibility">
      <p className="eyebrow">Client portal visibility</p>
      <p className="rail-note">Hidden fields stay out of the client overview. Cloud enforcement is in the portal migration, which is not applied from this change.</p>
      {FIELDS.map((field) => (
        <label key={field.key} className="check-row">
          <input
            type="checkbox"
            checked={visibility[field.key]}
            onChange={(event) => update(field.key, event.target.checked)}
          />
          {field.label}
        </label>
      ))}
    </Card>
  )
}
