interface SliderFieldProps {
  id: string
  label: string
  value: number
  min: number
  max: number
  step: number
  displayValue: string
  hint?: string
  onChange: (value: number) => void
}

export function SliderField({
  id,
  label,
  value,
  min,
  max,
  step,
  displayValue,
  hint,
  onChange,
}: SliderFieldProps) {
  return (
    <label className="slider-field" htmlFor={id}>
      <span className="slider-field__row">
        <span className="slider-field__label">{label}</span>
        <span className="slider-field__value">{displayValue}</span>
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint ? <span className="slider-field__hint">{hint}</span> : null}
    </label>
  )
}
