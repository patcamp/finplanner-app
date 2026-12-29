import { formatMoney } from './format'

export function fundedShareLabel(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

export function supportedSpendingLabel(amount: number, aboveBound: boolean, bound: number): string {
  if (aboveBound) return `More than ${formatMoney(bound)}`
  return formatMoney(amount)
}

export function priorityLabel(priority: 'need' | 'want' | 'wish'): string {
  if (priority === 'need') return 'Need'
  if (priority === 'want') return 'Want'
  return 'Wish'
}
