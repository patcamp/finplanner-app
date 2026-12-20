import { formatMoney } from '../lib/format'
import type { BehavioralDelta } from '../types/result'

interface BehavioralCompareProps {
  delta: BehavioralDelta
}

export function BehavioralCompare({ delta }: BehavioralCompareProps) {
  return (
    <section className="panel panel--behavior" aria-labelledby="behavior-heading">
      <h2 id="behavior-heading">Cost of going to cash</h2>
      <p className="lede">
        This case assumes a 20% decline at the start of retirement, then one year
        in cash, then a return to the plan assumptions. It is a comparison, not a
        forecast of what someone should do. Figures are before tax.
      </p>
      <div className="compare-grid">
        <div>
          <p className="eyebrow">Base plan</p>
          <p className="compare-range">
            {formatMoney(delta.base_range_low)} to {formatMoney(delta.base_range_high)}
          </p>
        </div>
        <div>
          <p className="eyebrow">After going to cash</p>
          <p className="compare-range">
            {formatMoney(delta.scenario_range_low)} to{' '}
            {formatMoney(delta.scenario_range_high)}
          </p>
        </div>
        <div>
          <p className="eyebrow">Median difference</p>
          <p className="compare-range compare-range--delta">
            {formatMoney(delta.median_ending_delta)}
          </p>
        </div>
      </div>
      <p className="outcome-support">{delta.summary}</p>
    </section>
  )
}
