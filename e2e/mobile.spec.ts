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
  await page.getByRole('button', { name: 'Restore sample couple' }).click()
  await page.getByText('What moves the plan').waitFor({ timeout: 120_000 })
}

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
    if (route.endsWith('/plan')) await page.getByText('What moves the plan').waitFor({ timeout: 120_000 })
    if (route.endsWith('/present')) await page.getByText('Planning conversation').waitFor({ timeout: 120_000 })
    if (route.endsWith('/report')) await page.getByRole('button', { name: 'Share summary' }).waitFor({ timeout: 120_000 })
    await noHorizontalOverflow(page)
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(scan.violations, JSON.stringify(scan.violations, null, 2)).toEqual([])
  }

  await page.goto(`/#/clients/${clientId}/plan`)
  await page.getByText('What moves the plan').waitFor({ timeout: 120_000 })
  for (const tab of ['Cash flow', 'Strategies', 'Estate', 'Scenarios', 'Stress', 'Tax']) {
    await page.getByRole('tab', { name: tab }).click()
    await noHorizontalOverflow(page)
  }

  await page.getByRole('button', { name: 'Assistant', exact: true }).click()
  await expect(page.getByLabel('Planning assistant')).toBeVisible()
  await noHorizontalOverflow(page)
})
