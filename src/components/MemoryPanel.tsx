import { useState } from 'react'
import {
  deleteMemoryItem,
  searchMemory,
  upsertMemoryItem,
  type MemoryBook,
} from '../assistant/memory'

export function MemoryPanel({
  clientId,
  book,
  onChange,
  onClose,
}: {
  clientId: string
  book: MemoryBook
  onChange: (book: MemoryBook) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [text, setText] = useState('')
  const items = searchMemory(book, clientId, query)

  return (
    <div className="assistant-settings" role="dialog" aria-label="Client memory">
      <h3>What the assistant knows about this client</h3>
      <label>
        Search memory
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <ul className="memory-list">
        {items.map((item) => (
          <li key={item.id}>
            <input
              value={item.text}
              onChange={(event) => onChange(upsertMemoryItem(book, clientId, { ...item, text: event.target.value }))}
            />
            <button type="button" className="text-button" onClick={() => onChange(deleteMemoryItem(book, clientId, item.id))}>
              Delete
            </button>
          </li>
        ))}
      </ul>
      <label>
        Add a memory
        <input value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <div className="assistant__footer">
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            if (!text.trim()) return
            onChange(
              upsertMemoryItem(book, clientId, {
                id: `mem-${Date.now()}`,
                kind: 'preference',
                text: text.trim(),
                approved: true,
              }),
            )
            setText('')
          }}
        >
          Save memory
        </button>
        <button type="button" className="text-button" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  )
}
