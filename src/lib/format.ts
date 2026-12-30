export function formatMoney(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000
    const digits = millions >= 10 ? 1 : 2
    return `${sign}$${millions.toFixed(digits)}M`
  }
  if (abs >= 10_000) return `${sign}$${Math.round(abs / 1000)}k`
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`
}

export function formatMoneyExact(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

export function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

export function formatSignedMoney(value: number): string {
  if (Math.abs(value) < 1) return formatMoney(0)
  return `${value > 0 ? '+' : '−'}${formatMoney(Math.abs(value))}`
}

export function formatSignedPoints(shareDelta: number): string {
  const points = Math.round(shareDelta * 100)
  if (points === 0) return '0 pts'
  return `${points > 0 ? '+' : '−'}${Math.abs(points)} pts`
}
