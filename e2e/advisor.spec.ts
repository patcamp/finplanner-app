import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('advisor can open the sample, review tax, and print the report', async ({ page }) => {
  await page.goto('/#/clients')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByText('More actions').click()
  await page.getByRole('button', { name: 'Restore high-net-worth sample' }).click()
  await page.getByText('What moves the plan').waitFor({ timeout: 120_000 })
  await page.getByRole('tab', { name: 'Tax' }).click()
  await expect(page.getByText('Year-by-year tax detail')).toBeVisible()

  const taxScan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(taxScan.violations, JSON.stringify(taxScan.violations, null, 2)).toEqual([])

  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Reports' }).click()
  await expect(page.getByText('Seed')).toBeVisible()
  const reportScan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(reportScan.violations, JSON.stringify(reportScan.violations, null, 2)).toEqual([])
})
