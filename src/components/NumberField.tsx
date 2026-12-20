interface NumberFieldProps {
  id: string
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  sliderMax?: number
  prefix?: string
  suffix?: string
  percent?: boolean
  hint?: string
  compact?: boolean
  onChange: (value: number) => void
}

function clamp(value: number, min?: number, max?: number): number {
  let next = value
  if (min != null) next = Math.max(min, next)
  if (max != null) next = Math.min(max, next)
  return next
}

export function NumberField({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  sliderMax,
  prefix,
  suffix,
  percent = false,
  hint,
  compact = false,
  onChange,
}: NumberFieldProps) {
  const display = percent ? Number((value * 100).toFixed(2)) : value
  const rangeMin = min ?? 0
  const rangeMax = Math.max(sliderMax ?? max ?? value, value, rangeMin)

  const commit = (raw: number) => {
    if (!Number.isFinite(raw)) return
    const next = percent ? raw / 100 : raw
    onChange(clamp(next, min, max))
  }

  return (
    <label className={`number-field${compact ? ' number-field--compact' : ''}`} htmlFor={id}>
      <span className="number-field__row">
        <span className="number-field__label">{label}</span>
        <span className="number-field__input-wrap">
          {prefix ? <span>{prefix}</span> : null}
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
        step={percent ? Number((step * 100).toFixed(4)) : step}
        value={Number.isFinite(display) ? display : 0}
            onChange={(event) => commit(Number(event.target.value))}
          />
          {suffix ? <span>{suffix}</span> : null}
        </span>
      </span>
      <input
        type="range"
        min={rangeMin}
        max={rangeMax}
        step={step}
        value={Math.min(rangeMax, Math.max(rangeMin, value))}
        onChange={(event) =>
          commit(percent ? Number(event.target.value) * 100 : Number(event.target.value))
        }
        aria-label={`${label} slider`}
      />
      {hint ? <span className="number-field__hint">{hint}</span> : null}
    </label>
  )
}
