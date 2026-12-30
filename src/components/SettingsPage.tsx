import { useState } from 'react'
import { loadAuditEvents } from '../enterprise/audit'
import { loadFirmTheme, saveFirmTheme } from '../enterprise/theme'
import { PageHeader, Card } from './ui'

export function SettingsPage({
  accountLabel,
  onSignIn,
  onSignOut,
}: {
  accountLabel?: string
  onSignIn?: () => void
  onSignOut?: () => void
}) {
  const [theme, setTheme] = useState(() => loadFirmTheme())
  const events = loadAuditEvents()

  return (
    <div className="page">
      <PageHeader
        eyebrow="Settings"
        title="Practice settings"
        description="Sign-in is optional. Plans stay in this browser until an advisor signs in."
      />
      <Card label="Account">
        <p className="eyebrow">Account</p>
        <p>{accountLabel ?? 'Not signed in'}</p>
        {onSignIn ? (
          <button type="button" className="ghost-button" onClick={accountLabel ? onSignOut : onSignIn}>
            {accountLabel ? 'Sign out' : 'Sign in'}
          </button>
        ) : (
          <p className="rail-note">Cloud sign-in is not configured in this environment.</p>
        )}
      </Card>
      <Card label="Firm theme">
        <p className="eyebrow">Firm theme</p>
        <p className="rail-note">The current navy, gold, and type stay in place until a firm sets its own name, color, or logo.</p>
        <label className="text-field">
          <span>Firm name</span>
          <input value={theme.name} onChange={(event) => setTheme({ ...theme, name: event.target.value })} />
        </label>
        <label className="text-field">
          <span>Accent color</span>
          <input value={theme.accentColor} onChange={(event) => setTheme({ ...theme, accentColor: event.target.value })} />
        </label>
        <label className="text-field">
          <span>Logo URL</span>
          <input value={theme.logoUrl} onChange={(event) => setTheme({ ...theme, logoUrl: event.target.value })} />
        </label>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            saveFirmTheme(theme)
          }}
        >
          Save firm theme
        </button>
        {theme.logoUrl ? <img src={theme.logoUrl} alt="" className="firm-logo" /> : null}
      </Card>
      <Card label="Audit log">
        <p className="eyebrow">Audit log</p>
        <p className="rail-note">Practice log of sign-in, plan changes, and client visibility changes. This browser list is not a tamper-resistant record.</p>
        {events.length === 0 ? <p>No events yet.</p> : (
          <ul>
            {events.slice(0, 8).map((event) => (
              <li key={`${event.at}-${event.action}`}>{event.action.replace('_', ' ')} · {event.detail}</li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
