import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('dashboard funded share and supported spending match the plan headline', async ({ page }) => {
  await page.goto('/#/clients')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByText('More actions').click()
  await page.getByRole('button', { name: 'Load demonstration book' }).click()
  await page.waitForFunction(() => {
    const cells = [...document.querySelectorAll('[data-testid^="dashboard-spending-"]')]
    return cells.length === 5 && cells.every((cell) => /\$/.test(cell.textContent ?? ''))
  }, null, { timeout: 120_000 })
  await page.getByTestId('funded-status').waitFor({ timeout: 120_000 })
  const fundedCounts = await page.getByTestId('funded-status').locator('.num').allInnerTexts()
  expect(fundedCounts.map(Number).reduce((sum, count) => sum + count, 0)).toBe(5)

  const dashboardScan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(dashboardScan.violations, JSON.stringify(dashboardScan.violations, null, 2)).toEqual([])

  const rows = await page.locator('tbody tr').evaluateAll((trs) =>
    trs.map((tr) => ({
      name: tr.querySelector('button')?.textContent ?? '',
      funded: tr.querySelector('.ui-badge')?.textContent ?? '',
      spending: tr.querySelector('[data-testid^="dashboard-spending-"]')?.textContent ?? '',
    })),
  )
  expect(rows).toHaveLength(5)

  for (const row of rows) {
    await page.getByRole('button', { name: row.name }).first().click()
    const clientId = await page.evaluate(() => location.hash.split('/')[2])
    await page.goto(`/#/clients/${clientId}/plan`)
    await expect(page.getByTestId('plan-supported-spending')).not.toContainText('Calculating', { timeout: 120_000 })
    const planFunded = await page.getByTestId('plan-funded-share').innerText()
    const planSpending = await page.getByTestId('plan-supported-spending').innerText()
    const dashPct = row.funded.match(/(\d+)%/)?.[1]
    const planPct = planFunded.match(/(\d+)%/)?.[1]
    expect(planPct, `${row.name} funded`).toBe(dashPct)
    const dashAmount = Number(row.spending.replace(/[^0-9]/g, ''))
    const planCompact = planSpending.replace(/\s*\/ year\s*/, '').trim()
    const planAmount = planCompact.includes('k')
      ? Number(planCompact.replace(/[^0-9.]/g, '')) * 1000
      : planCompact.includes('M')
        ? Number(planCompact.replace(/[^0-9.]/g, '')) * 1_000_000
        : Number(planCompact.replace(/[^0-9]/g, ''))
    expect(Math.abs(planAmount - dashAmount), `${row.name} spending ${planCompact} vs ${row.spending}`).toBeLessThan(1000)
    await page.goto('/#/clients')
    await page.waitForFunction(() => {
      const cells = [...document.querySelectorAll('[data-testid^="dashboard-spending-"]')]
      return cells.length === 5 && cells.every((cell) => /\$/.test(cell.textContent ?? ''))
    }, null, { timeout: 120_000 })
  }
})
