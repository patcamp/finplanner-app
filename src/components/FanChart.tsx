import { formatMoney } from '../lib/format'
import type { ConfidenceBandPoint, TrajectoryPoint } from '../types/result'

interface FanChartProps {
  bands: ConfidenceBandPoint[]
  trajectory: TrajectoryPoint[]
}

const WIDTH = 720
const HEIGHT = 340
const PAD = { top: 18, right: 36, bottom: 40, left: 68 }

function xScale(age: number, minAge: number, maxAge: number): number {
  const inner = WIDTH - PAD.left - PAD.right
  if (maxAge === minAge) return PAD.left
  return PAD.left + ((age - minAge) / (maxAge - minAge)) * inner
}

function yScale(value: number, maxValue: number): number {
  const inner = HEIGHT - PAD.top - PAD.bottom
  const safeMax = maxValue <= 0 ? 1 : maxValue
  return PAD.top + inner - (value / safeMax) * inner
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

export function FanChart({ bands, trajectory }: FanChartProps) {
  if (bands.length === 0) return null

  const minAge = bands[0].age
  const maxAge = bands[bands.length - 1].age
  const maxValue =
    Math.max(
      ...bands.map((point) => point.p90),
      ...trajectory.map((point) => point.portfolio_value),
      1,
    ) * 1.08

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => fraction * maxValue)
  const ageTicks = [minAge, Math.round((minAge + maxAge) / 2), maxAge]

  return (
    <figure className="fan-chart">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Portfolio fan chart in today's dollars, with percentile bands and a deterministic reference path"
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

        <path
          d={areaPath(bands, 'p10', 'p90', minAge, maxAge, maxValue)}
          className="fan-chart__band-outer"
        />
        <path
          d={areaPath(bands, 'p25', 'p75', minAge, maxAge, maxValue)}
          className="fan-chart__band-inner"
        />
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
      <figcaption className="fan-chart__legend">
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
          <i className="swatch swatch--deterministic" /> Straight-line real return
        </span>
      </figcaption>
    </figure>
  )
}
