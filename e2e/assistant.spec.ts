import { expect, test } from '@playwright/test'

test('advisor can ask a what-if, confirm a scenario, and edit memory', async ({ page }) => {
  await page.goto('/#/clients')
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem(
      'finplanner.assistant.settings.v1',
      JSON.stringify({
        provider: 'practice',
        model: 'practice-mock',
        endpoint: '',
        useOwnKey: false,
        hideIdentifiers: true,
      }),
    )
  })
  await page.reload()
  await page.getByText('More actions').click()
  await page.getByRole('button', { name: 'Restore high-net-worth sample' }).click()
  await page.getByText('What moves the plan').waitFor({ timeout: 120_000 })
  await page.getByRole('button', { name: 'Assistant', exact: true }).click()
  await page.getByRole('button', { name: 'Build a what-if' }).click()
  await expect(page.locator('.assistant__reply > p').filter({ hasText: 'computed by the plan engine' })).toBeVisible({ timeout: 60_000 })
  await page.getByLabel('Ask the assistant').fill('Please save this scenario')
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('button', { name: 'Confirm' }).click()
  await expect(page.getByRole('heading', { name: 'Retire at 62 and move to Florida' })).toBeVisible({ timeout: 120_000 })
  await page.getByRole('button', { name: 'Assistant', exact: true }).click()
  await page.getByRole('button', { name: 'Memory' }).click()
  await page.getByLabel('Add a memory').fill('Worried about a long-term care event')
  await page.getByRole('button', { name: 'Save memory' }).click()
  await expect(page.locator('input[value="Worried about a long-term care event"]')).toBeVisible()
})
