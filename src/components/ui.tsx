import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Button({
  variant = 'secondary',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' }) {
  return (
    <button type="button" className={`ui-button ui-button--${variant}`} {...props}>
      {children}
    </button>
  )
}

export function Card({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section className="ui-card" aria-label={label}>
      {children}
    </section>
  )
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card>
      <p className="eyebrow">{label}</p>
      <p className="ui-stat">{value}</p>
      {hint ? <p className="rail-note">{hint}</p> : null}
    </Card>
  )
}

export function Badge({ tone, children }: { tone: 'good' | 'watch' | 'alert' | 'neutral'; children: ReactNode }) {
  return <span className={`ui-badge ui-badge--${tone}`}>{children}</span>
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="page__header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description ? <p className="lede">{description}</p> : null}
      </div>
      {actions ? <div className="page__actions">{actions}</div> : null}
    </div>
  )
}

export function Skeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <span className="ui-skeleton" role="status">
      <span className="visually-hidden">{label}</span>
    </span>
  )
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ui-empty">
      <p>{title}</p>
      <p className="rail-note">{detail}</p>
    </div>
  )
}

export function Tabs({
  items,
  value,
  onChange,
}: {
  items: Array<{ id: string; label: string }>
  value: string
  onChange: (id: string) => void
}) {
  return (
    <div className="workspace__tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          className={`tab${value === item.id ? ' is-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
