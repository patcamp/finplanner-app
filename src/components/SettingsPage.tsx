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
    </div>
  )
}
