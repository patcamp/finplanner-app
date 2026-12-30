import { useState } from 'react'
import { probeConnection } from '../assistant/agent'
import { loadOwnKey, loadSettings, saveOwnKey, saveSettings } from '../assistant/settings'
import { PROVIDER_CATALOG, type ProviderId, type ProviderSettings } from '../assistant/types'

export function AssistantSettings({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<ProviderSettings>(() => loadSettings())
  const [ownKey, setOwnKey] = useState(() => loadOwnKey())
  const [status, setStatus] = useState('')
  const catalog = PROVIDER_CATALOG.find((item) => item.id === settings.provider) ?? PROVIDER_CATALOG[0]

  function update(patch: Partial<ProviderSettings>) {
    const next = { ...settings, ...patch }
    setSettings(next)
    saveSettings(next)
  }

  return (
    <div className="assistant-settings" role="dialog" aria-label="Assistant settings">
      <h3>Assistant settings</h3>
      <label>
        Provider
        <select
          value={settings.provider}
          onChange={(event) => {
            const provider = event.target.value as ProviderId
            const next = PROVIDER_CATALOG.find((item) => item.id === provider)
            update({
              provider,
              endpoint: next?.endpoint ?? settings.endpoint,
              model: next?.models[0] ?? settings.model,
              hideIdentifiers: provider === 'ollama' || provider === 'practice' ? false : true,
            })
          }}
        >
          {PROVIDER_CATALOG.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Model
        <input
          value={settings.model}
          onChange={(event) => update({ model: event.target.value })}
          list="assistant-models"
        />
        <datalist id="assistant-models">
          {(catalog?.models ?? []).map((model) => (
            <option key={model} value={model} />
          ))}
        </datalist>
      </label>
      <label>
        Endpoint
        <input value={settings.endpoint} onChange={(event) => update({ endpoint: event.target.value })} />
      </label>
      <label className="check-row">
        <input
          type="checkbox"
          checked={settings.hideIdentifiers}
          onChange={(event) => update({ hideIdentifiers: event.target.checked })}
        />
        Hide client names and exact identifiers
      </label>
      <label className="check-row">
        <input
          type="checkbox"
          checked={settings.useOwnKey}
          onChange={(event) => update({ useOwnKey: event.target.checked })}
        />
        Use my own key, stored only in this browser
      </label>
      {settings.useOwnKey ? (
        <label>
          Your key
          <input
            type="password"
            value={ownKey}
            onChange={(event) => {
              setOwnKey(event.target.value)
              saveOwnKey(event.target.value)
            }}
          />
          <span className="rail-note">This key stays in this browser. Anyone using this computer can read it.</span>
        </label>
      ) : null}
      <p className="rail-note">
        The default hosted key stays on the server. Free hosted models may log prompts.
      </p>
      <div className="assistant__footer">
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            void probeConnection(settings, ownKey || null).then(setStatus)
          }}
        >
          Test connection
        </button>
        <button type="button" className="text-button" onClick={onClose}>
          Done
        </button>
      </div>
      {status ? <p>{status}</p> : null}
    </div>
  )
}
