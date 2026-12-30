import { useMemo, useState } from 'react'
import { formatMoney } from '../lib/format'
import type { ConfidenceBandPoint, TrajectoryPoint } from '../types/result'

interface OverlaySeries {
  label: string
  bands: ConfidenceBandPoint[]
  className?: string
}

interface FanChartProps {
  bands: ConfidenceBandPoint[]
  trajectory: TrajectoryPoint[]
  retirementAge?: number
  overlay?: OverlaySeries | null
  overlays?: OverlaySeries[]
  compact?: boolean
}

const WIDTH = 760
const HEIGHT = 320
const PAD = { top: 16, right: 18, bottom: 36, left: 64 }

function niceMax(value: number): number {
  if (value <= 0) return 1
  const exp = 10 ** Math.floor(Math.log10(value))
  const n = value / exp
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10
  return nice * exp
}

function xScale(age: number, minAge: number, maxAge: number): number {
  const inner = WIDTH - PAD.left - PAD.right
  if (maxAge === minAge) return PAD.left
  return PAD.left + ((age - minAge) / (maxAge - minAge)) * inner
}

function yScale(value: number, maxValue: number): number {
  const inner = HEIGHT - PAD.top - PAD.bottom
  const safeMax = maxValue <= 0 ? 1 : maxValue
  const clamped = Math.min(safeMax, Math.max(0, value))
  return PAD.top + inner - (clamped / safeMax) * inner
}

function areaPath(
  bands: ConfidenceBandPoint[],
  lowKey: 'p10' | 'p25',
  highKey: 'p90' | 'p75',
  minAge: number,
  maxAge: number,
  maxValue: number,
): string {
  const upper = bands
    .map((point, index) => {
      const command = index === 0 ? 'M' : 'L'
      return `${command}${xScale(point.age, minAge, maxAge).toFixed(1)},${yScale(point[highKey], maxValue).toFixed(1)}`
    })
    .join(' ')
  const lower = bands
    .slice()
    .reverse()
    .map((point) => {
      return `L${xScale(point.age, minAge, maxAge).toFixed(1)},${yScale(point[lowKey], maxValue).toFixed(1)}`
    })
    .join(' ')
  return `${upper} ${lower} Z`
}

function linePath(
  points: Array<{ age: number; value: number }>,
  minAge: number,
  maxAge: number,
  maxValue: number,
): string {
  return points
    .map((point, index) => {
      const command = index === 0 ? 'M' : 'L'
      return `${command}${xScale(point.age, minAge, maxAge).toFixed(1)},${yScale(point.value, maxValue).toFixed(1)}`
    })
    .join(' ')
}

export function FanChart({
  bands,
  trajectory,
  retirementAge,
  overlay,
  overlays = [],
  compact = false,
}: FanChartProps) {
  const overlaySeries = overlay ? [overlay, ...overlays] : overlays
  const [hoverAge, setHoverAge] = useState<number | null>(null)
  const [focusMedian, setFocusMedian] = useState(false)

  const chart = useMemo(() => {
    if (bands.length === 0) return null
    const minAge = bands[0].age
    const maxAge = bands[bands.length - 1].age
    const p90Peak = Math.max(
      ...bands.map((point) => point.p90),
      ...trajectory.map((point) => point.portfolio_value),
      ...overlaySeries.flatMap((series) => series.bands.map((point) => point.p90)),
      1,
    )
    const medianPeak = Math.max(
      ...bands.map((point) => point.p75),
      ...trajectory.map((point) => point.portfolio_value),
      ...overlaySeries.flatMap((series) => series.bands.map((point) => point.p75)),
      1,
    )
    const fullMax = niceMax(p90Peak * 1.08)
    const focusedMax = niceMax(medianPeak * 1.18)
    const clipped = p90Peak > focusedMax * 1.02
    const maxValue = focusMedian ? focusedMax : fullMax
    return { minAge, maxAge, maxValue, clipped, p90Peak }
  }, [bands, trajectory, overlaySeries, focusMedian])

  if (!chart || bands.length === 0) return null

  const { minAge, maxAge, maxValue, clipped, p90Peak } = chart
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => fraction * maxValue)
  const ageTicks = [minAge, Math.round((minAge + maxAge) / 2), maxAge]
  const hover = hoverAge == null ? null : bands.find((point) => point.age === hoverAge) ?? null
  const hoverOverlay =
    hoverAge == null ? null : overlaySeries[0]?.bands.find((point) => point.age === hoverAge) ?? null
  const hoverX = hover ? xScale(hover.age, minAge, maxAge) : 0

  return (
    <figure className={`fan-chart${compact ? ' fan-chart--compact' : ''}`}>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Portfolio range in today's dollars, with percentile bands"
        onMouseLeave={() => setHoverAge(null)}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const x = ((event.clientX - rect.left) / rect.width) * WIDTH
          const ratio = (x - PAD.left) / (WIDTH - PAD.left - PAD.right)
          const age = Math.round(minAge + ratio * (maxAge - minAge))
          setHoverAge(Math.min(maxAge, Math.max(minAge, age)))
        }}
      >
        {yTicks.map((tick) => {
          const y = yScale(tick, maxValue)
          return (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y}
                y2={y}
                className="fan-chart__grid"
              />
              <text x={PAD.left - 8} y={y + 4} className="fan-chart__tick" textAnchor="end">
                {formatMoney(tick)}
              </text>
            </g>
          )
        })}

        {retirementAge != null && retirementAge >= minAge && retirementAge <= maxAge ? (
          <g>
            <line
              x1={xScale(retirementAge, minAge, maxAge)}
              x2={xScale(retirementAge, minAge, maxAge)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
              className="fan-chart__retire"
            />
            <text
              x={xScale(retirementAge, minAge, maxAge) + 6}
              y={PAD.top + 12}
              className="fan-chart__tick"
            >
              Retire
            </text>
          </g>
        ) : null}

        <path
          d={areaPath(bands, 'p10', 'p90', minAge, maxAge, maxValue)}
          className="fan-chart__band-outer"
        />
        <path
          d={areaPath(bands, 'p25', 'p75', minAge, maxAge, maxValue)}
          className="fan-chart__band-inner"
        />
        {overlaySeries.map((series, index) => (
          <path
            key={series.label}
            d={linePath(
              series.bands.map((point) => ({ age: point.age, value: point.p50 })),
              minAge,
              maxAge,
              maxValue,
            )}
            className={`fan-chart__overlay fan-chart__overlay--${index % 3}`}
          />
        ))}
        <path
          d={linePath(
            bands.map((point) => ({ age: point.age, value: point.p50 })),
            minAge,
            maxAge,
            maxValue,
          )}
          className="fan-chart__median"
        />
        <path
          d={linePath(
            trajectory.map((point) => ({
              age: point.age,
              value: point.portfolio_value,
            })),
            minAge,
            maxAge,
            maxValue,
          )}
          className="fan-chart__deterministic"
        />

        {hover ? (
          <line
            x1={hoverX}
            x2={hoverX}
            y1={PAD.top}
            y2={HEIGHT - PAD.bottom}
            className="fan-chart__hover"
          />
        ) : null}

        {ageTicks.map((age, index) => (
          <text
            key={age}
            x={xScale(age, minAge, maxAge)}
            y={HEIGHT - 12}
            className="fan-chart__tick"
            textAnchor={index === 0 ? 'start' : index === ageTicks.length - 1 ? 'end' : 'middle'}
          >
            Age {age}
          </text>
        ))}
      </svg>
      {hover ? (
        <div className="fan-chart__tooltip">
          Age {hover.age}: median {formatMoney(hover.p50)}, middle half {formatMoney(hover.p25)} to{' '}
          {formatMoney(hover.p75)}
          {hoverOverlay ? ` · ${overlaySeries[0]?.label} median ${formatMoney(hoverOverlay.p50)}` : ''}
        </div>
      ) : (
        <figcaption className="fan-chart__legend">
          <button
            type="button"
            className="text-button"
            onClick={() => setFocusMedian((value) => !value)}
          >
            {focusMedian ? 'Show the full 90th percentile' : 'Focus the median'}
          </button>
          {focusMedian && clipped ? (
            <span>
              The 90th percentile reaches {formatMoney(p90Peak)} and runs above this scale.
            </span>
          ) : (
            <span>The scale includes the 90th percentile so the upper band stays on the chart.</span>
          )}
          <span>
            <i className="swatch swatch--outer" /> 10th–90th
          </span>
          <span>
            <i className="swatch swatch--inner" /> 25th–75th
          </span>
          <span>
            <i className="swatch swatch--median" /> Median
          </span>
          <span>
            <i className="swatch swatch--deterministic" /> Straight-line path
          </span>
          {overlay ? (
            <span>
              <i className="swatch swatch--overlay" /> {overlay.label}
            </span>
          ) : null}
        </figcaption>
      )}
    </figure>
  )
}
