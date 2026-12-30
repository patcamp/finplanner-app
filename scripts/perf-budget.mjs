import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'

const preview = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4173'], {
  stdio: 'ignore',
})

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch('http://127.0.0.1:4173/')
      if (response.ok) return
    } catch {
      // Preview is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error('Preview server did not start')
}

try {
  await waitForServer()
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto('http://127.0.0.1:4173/#/clients', { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByText('More actions').click()
  await page.getByRole('button', { name: 'Restore high-net-worth sample' }).waitFor()
  await page.waitForTimeout(400)
  const start = Date.now()
  await page.getByRole('button', { name: 'Restore high-net-worth sample' }).click()
  await page.locator('.topbar__client', { hasText: 'David Voss and Elena Voss' }).waitFor({ timeout: 20000 })
  await page.getByTestId('plan-funded-share').waitFor({ timeout: 20000 })
  await page.getByText(/Funded through age/).waitFor({ timeout: 20000 })
  const headline = await page.locator('.headline').innerText()
  const funded = await page.getByTestId('plan-funded-share').innerText()
  const pct = funded.match(/(\d+)%/)?.[1]
  if (!pct || !headline.includes(`${pct}% of paths`)) {
    throw new Error(`Headline ${headline} does not match funded share ${funded}`)
  }
  const headlineMs = Date.now() - start
  await page.getByTestId('plan-supported-spending').waitFor({ timeout: 15000 })
  await page.waitForFunction(() => {
    const text = document.querySelector('[data-testid="plan-supported-spending"]')?.textContent ?? ''
    return Boolean(text) && !text.includes('Calculating')
  }, null, { timeout: 15000 })
  const spendingMs = Date.now() - start
  await page.getByText('Expected real return').waitFor({ timeout: 20000 })
  const driversMs = Date.now() - start

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await phone.goto('http://127.0.0.1:4173/#/clients', { waitUntil: 'networkidle' })
  await phone.evaluate(() => localStorage.clear())
  await phone.reload({ waitUntil: 'networkidle' })
  await phone.getByText('More actions').click()
  const phoneStart = Date.now()
  await phone.getByRole('button', { name: 'Restore high-net-worth sample' }).click()
  await phone.getByTestId('plan-funded-share').waitFor({ timeout: 15000 })
  await phone.waitForFunction(() => {
    const text = document.querySelector('[data-testid="plan-supported-spending"]')?.textContent ?? ''
    return Boolean(text) && !text.includes('Calculating')
  }, null, { timeout: 15000 })
  const phoneMs = Date.now() - phoneStart
  await browser.close()
  console.log(JSON.stringify({ headlineMs, spendingMs, driversMs, phoneMs }))
  if (headlineMs > 3000) throw new Error(`Base result took ${headlineMs}ms, budget is 3000ms`)
  if (spendingMs > 3000) throw new Error(`Supported spending took ${spendingMs}ms, budget is 3000ms`)
  if (phoneMs > 5000) throw new Error(`Phone headline took ${phoneMs}ms, budget is 5000ms`)
  if (driversMs > 5000) throw new Error(`Drivers took ${driversMs}ms, budget is 5000ms`)
} finally {
  preview.kill()
}
