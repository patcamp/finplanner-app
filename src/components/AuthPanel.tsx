import { useState } from 'react'
import { getSupabase } from '../cloud/client'

export function AuthPanel({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const supabase = getSupabase()

  if (!supabase) {
    return (
      <div className="auth-panel" role="dialog" aria-label="Sign in">
        <p>Cloud sign-in is not configured. The plan still works on this computer.</p>
        <button type="button" className="text-button" onClick={onClose}>
          Close
        </button>
      </div>
    )
  }

  return (
    <div className="auth-panel" role="dialog" aria-label="Sign in">
      <h2>Advisor sign-in</h2>
      <label>
        Email
        <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" />
      </label>
      <label>
        Password
        <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" />
      </label>
      <div className="assistant__footer">
        <button
          type="button"
          className="primary-button"
          onClick={() => {
            void supabase.auth.signInWithPassword({ email, password }).then(({ error }) => {
              setMessage(error ? error.message : 'Signed in.')
              if (!error) onClose()
            })
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            void supabase.auth.signUp({ email, password }).then(({ error }) => {
              setMessage(error ? error.message : 'Check your email if confirmation is required. The first sign-up creates your firm.')
            })
          }}
        >
          Create account
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            void supabase.auth
              .signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
              .then(({ error }) => {
                setMessage(error ? error.message : 'Check your email for the sign-in link.')
              })
          }}
        >
          Email me a link
        </button>
        <button type="button" className="text-button" onClick={onClose}>
          Close
        </button>
      </div>
      {message ? <p>{message}</p> : null}
    </div>
  )
}
