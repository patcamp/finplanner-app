import { useMemo, useState } from 'react'
import { householdLabel } from '../data/defaults'
import { runAssistantTurn } from '../assistant/agent'
import {
  appendAudit,
  appendChat,
  clearChat,
  clientMemory,
  loadMemory,
  saveMemory,
  upsertMemoryItem,
} from '../assistant/memory'
import { loadOwnKey, loadSettings } from '../assistant/settings'
import { applyConfirmedScenario, type PendingWrite } from '../assistant/tools'
import type { Plan } from '../types/plan'
import { AssistantSettings } from './AssistantSettings'
import { MemoryPanel } from './MemoryPanel'

interface AssistantPanelProps {
  clientId: string
  plan: Plan
  discreet?: boolean
  onPlanChange: (plan: Plan) => void
  onOpenComparison?: (scenarioId: string) => void
  onClose: () => void
}

const QUICK_ACTIONS = [
  { id: 'explain', label: 'Explain this plan', prompt: 'Explain this plan to the client in plain English.' },
  { id: 'prep', label: 'Meeting prep brief', prompt: 'Prepare a meeting prep brief: what changed, open decisions, and risks.' },
  { id: 'funded', label: 'Why funded share changed', prompt: 'Why did the funded share change?' },
  { id: 'whatif', label: 'Build a what-if', prompt: 'Retire at 62 and move to Florida.' },
  { id: 'earlier', label: 'Retire earlier', prompt: 'What if retirement starts earlier?' },
  { id: 'purchase', label: 'Large purchase', prompt: 'What if we make a large purchase?' },
  { id: 'decline', label: 'Market decline', prompt: 'What if there is a market decline in the first year?' },
  { id: 'spending', label: 'Supported spending', prompt: 'What supported spending does the plan engine compute?' },
  { id: 'risks', label: 'Plan risks', prompt: 'What are the plan risks?' },
  { id: 'combined', label: 'Retire and buy a home', prompt: 'What if they retire at 58 and buy a $1M vacation home?' },
  { id: 'conservative', label: 'Conservative scenario', prompt: 'Compare with a more conservative scenario.' },
  { id: 'notes', label: 'Draft meeting notes', prompt: 'Draft follow-up meeting notes.' },
  { id: 'next', label: 'Next conversations', prompt: 'Suggest the next planning conversations, including Roth, IRMAA, estate exemption, and concentrated stock.' },
] as const

export function AssistantPanel({ clientId, plan, discreet, onPlanChange, onOpenComparison, onClose }: AssistantPanelProps) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingWrite[]>([])
  const [book, setBook] = useState(() => loadMemory())
  const chat = clientMemory(book, clientId).chat
  const settings = loadSettings()
  const names = useMemo(
    () => [plan.household.primary_client_name, plan.household.partner_name ?? '', ...plan.household.members.map((member) => member.name)],
    [plan],
  )

  async function ask(prompt: string) {
    setBusy(true)
    setError(null)
    try {
      const currentSettings = loadSettings()
      if (currentSettings.provider !== 'practice') {
        const status = await fetch('/api/chat', { method: 'GET' }).catch(() => null)
        if (!status || status.status === 404) {
          // Status is optional. The chat call itself reports a missing key.
        }
      }
      const memory = clientMemory(loadMemory(), clientId)
      const result = await runAssistantTurn({
        settings: currentSettings,
        ownKey: loadOwnKey() || null,
        userText: prompt,
        context: { clientId, plan, memory: loadMemory() },
        names,
        memoryNotes: memory.items.filter((item) => item.approved).map((item) => item.text),
      })
      let next = appendChat(loadMemory(), clientId, 'user', prompt, false)
      next = appendChat(next, clientId, 'assistant', result.text, true, {
        model: result.model,
        calculations: result.calculations,
      })
      next = appendAudit(next, clientId, {
        at: new Date().toISOString(),
        model: result.model,
        promptSummary: prompt.slice(0, 140),
        tools: result.toolsCalled,
      })
      saveMemory(next)
      setBook(next)
      setPending(result.pending)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'The assistant could not answer.'
      setError(
        message.includes('key') || message.includes('fetch')
          ? 'No model key is configured. The rest of the plan still works. Open Settings to add a key, or use the practice assistant.'
          : message,
      )
    } finally {
      setBusy(false)
    }
  }

  function confirmPending(item: PendingWrite) {
    if (item.kind === 'save_scenario' && item.scenario) {
      onPlanChange(applyConfirmedScenario(plan, item.scenario))
      onOpenComparison?.(item.scenario.id)
      const next = upsertMemoryItem(loadMemory(), clientId, {
        id: `scenario-${item.scenario.id}`,
        kind: 'scenario_note',
        text: item.scenario.name,
        scenarioId: item.scenario.id,
        approved: true,
      })
      saveMemory(next)
      setBook(next)
    }
    if (item.kind === 'write_memory' && item.memoryText) {
      const next = upsertMemoryItem(loadMemory(), clientId, {
        id: `mem-${Date.now()}`,
        kind: item.memoryKind ?? 'preference',
        text: item.memoryText,
        approved: true,
      })
      saveMemory(next)
      setBook(next)
    }
    setPending((current) => current.filter((entry) => entry !== item))
  }

  return (
    <aside className={`assistant${discreet ? ' assistant--discreet' : ''}`} aria-label="Planning assistant">
      <header className="assistant__header">
        <div>
          <p className="eyebrow">{discreet ? 'Advisor only' : 'Assistant'}</p>
          <h2>{householdLabel(plan)}</h2>
        </div>
        <button type="button" className="text-button" onClick={onClose}>
          Close
        </button>
      </header>
      <p className="assistant__notice">
        Free hosted models may log prompts. Hide names is {settings.hideIdentifiers ? 'on' : 'off'}.
        Output is not investment, tax, or legal advice. AI-drafted text is marked.
      </p>
      <div className="assistant__actions">
        {QUICK_ACTIONS.map((action) => (
          <button key={action.id} type="button" className="secondary-button" onClick={() => ask(action.prompt)} disabled={busy}>
            {action.label}
          </button>
        ))}
      </div>
      <div className="assistant__transcript">
        {chat.length === 0 ? (
          <p className="lede">
            Ask about this plan. Figures come from the plan engine. If no model key is configured, the rest of the plan still works.
          </p>
        ) : (
          chat.map((message, index) => (
            <div key={`${message.role}-${index}`} className={message.role === 'assistant' ? 'assistant__reply' : ''}>
              <p>
                {message.drafted ? <span className="assistant__mark">AI draft. </span> : null}
                {message.text}
              </p>
              {message.model ? <p className="rail-note">Answered by {message.model}</p> : null}
              {message.calculations && message.calculations.length > 0 ? (
                <details className="assistant__calc">
                  <summary>How this was calculated</summary>
                  <p>Assumptions: illustrative plan assumptions, engine figures only, not tax or legal advice.</p>
                  {message.calculations.map((step) => (
                    <div key={`${step.name}-${step.input}`}>
                      <p>Tool: {step.name}</p>
                      <p>Inputs: {step.input}</p>
                      <p>Engine output: {step.output}</p>
                    </div>
                  ))}
                </details>
              ) : null}
            </div>
          ))
        )}
      </div>
      {pending.map((item) => (
        <div key={item.summary} className="assistant__confirm">
          <p>{item.summary}</p>
          <button type="button" className="primary-button" onClick={() => confirmPending(item)}>
            Confirm
          </button>
        </div>
      ))}
      {error ? <p className="form-error">{error}</p> : null}
      <form
        className="assistant__composer"
        onSubmit={(event) => {
          event.preventDefault()
          const prompt = draft.trim()
          if (!prompt) return
          setDraft('')
          void ask(prompt)
        }}
      >
        <label className="sr-only" htmlFor="assistant-input">
          Ask the assistant
        </label>
        <input
          id="assistant-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask about this plan"
        />
        <button type="submit" className="primary-button" disabled={busy}>
          {busy ? 'Working…' : 'Send'}
        </button>
      </form>
      <div className="assistant__footer">
        <button type="button" className="text-button" onClick={() => setSettingsOpen(true)}>
          Settings
        </button>
        <button type="button" className="text-button" onClick={() => setMemoryOpen(true)}>
          Memory
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            const next = clearChat(loadMemory(), clientId)
            saveMemory(next)
            setBook(next)
          }}
        >
          Clear chat
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            const audit = clientMemory(loadMemory(), clientId).audit
            const blob = new Blob([JSON.stringify(audit, null, 2)], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = 'assistant-audit.json'
            link.click()
            URL.revokeObjectURL(url)
          }}
        >
          Export audit log
        </button>
      </div>
      {settingsOpen ? <AssistantSettings onClose={() => setSettingsOpen(false)} /> : null}
      {memoryOpen ? (
        <MemoryPanel
          clientId={clientId}
          book={book}
          onChange={(next) => {
            saveMemory(next)
            setBook(next)
          }}
          onClose={() => setMemoryOpen(false)}
        />
      ) : null}
    </aside>
  )
}
