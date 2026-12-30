import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const width = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
    return width - window.innerWidth
  })
  expect(overflow, 'page-level horizontal overflow').toBeLessThanOrEqual(1)
}

async function openSample(page: Page) {
  await page.goto('/#/clients')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByText('More actions').click()
  await page.getByRole('button', { name: 'Restore high-net-worth sample' }).click()
  await page.getByTestId('plan-supported-spending').waitFor({ timeout: 15_000 })
  await expect(page.getByTestId('plan-supported-spending')).not.toContainText('Calculating', { timeout: 15_000 })
}

test('plan headline appears within the mobile budget', async ({ page }) => {
  await page.goto('/#/clients')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByText('More actions').click()
  const start = Date.now()
  await page.getByRole('button', { name: 'Restore high-net-worth sample' }).click()
  await expect(page.getByTestId('plan-funded-share')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('plan-supported-spending')).not.toContainText('Calculating', { timeout: 15_000 })
  expect(Date.now() - start).toBeLessThan(15_000)
  await expect(page.getByTestId('plan-supported-spending')).not.toContainText('$0')
})

test('mobile routes stay within the viewport and pass axe', async ({ page }) => {
  await openSample(page)
  const clientId = await page.evaluate(() => location.hash.split('/')[2])
  const routes = [
    '/#/clients',
    `/#/clients/${clientId}/household`,
    `/#/clients/${clientId}/goals`,
    `/#/clients/${clientId}/plan`,
    `/#/clients/${clientId}/present`,
    `/#/clients/${clientId}/report`,
  ]

  for (const route of routes) {
    await page.goto(route)
    if (route.endsWith('/plan')) {
      await expect(page.getByTestId('plan-supported-spending')).not.toContainText('Calculating', { timeout: 15_000 })
    }
    if (route.endsWith('/present')) await page.locator('.present h1').waitFor({ timeout: 120_000 })
    if (route.endsWith('/report')) await page.getByRole('button', { name: 'Share summary' }).waitFor({ timeout: 120_000 })
    await noHorizontalOverflow(page)
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(scan.violations, JSON.stringify(scan.violations, null, 2)).toEqual([])
  }

  await page.goto(`/#/clients/${clientId}/plan`)
  await expect(page.getByTestId('plan-supported-spending')).not.toContainText('Calculating', { timeout: 15_000 })
  const planSpending = (await page.getByTestId('plan-supported-spending').innerText()).replace(/\s*\/ year\s*/, '').trim()
  expect(planSpending).not.toBe('$0')
  await page.goto(`/#/clients/${clientId}/present`)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByTestId('present-supported-spending')).not.toContainText('Calculating', { timeout: 15_000 })
  const presentSpending = (await page.getByTestId('present-supported-spending').innerText()).replace(/\s*\/ year supported\s*/, '').trim()
  expect(presentSpending).toBe(planSpending)

  await page.goto(`/#/clients/${clientId}/plan`)
  await page.getByLabel('Plan section').waitFor()
  for (const tab of ['cashflow', 'strategies', 'estate', 'scenarios', 'stress', 'tax']) {
    await page.getByLabel('Plan section').selectOption(tab)
    await noHorizontalOverflow(page)
  }

  await page.getByRole('button', { name: 'Assistant', exact: true }).click()
  await expect(page.getByLabel('Planning assistant')).toBeVisible()
  await noHorizontalOverflow(page)
})
