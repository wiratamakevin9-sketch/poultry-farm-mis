import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function login(page: Page, username: string, password: string) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Masuk' }).click()
}

test('no horizontal scroll across 360, 768, and 1280 px viewports', async ({ page }) => {
  const widths = [360, 768, 1280]
  await login(page, 'pekerja1', 'pekerja123')
  await expect(page.getByRole('button', { name: /Kandang 1/ })).toBeVisible()
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow, `worker home at ${width}px`).toBe(false)
  }

  await login(page, 'pemilik', 'pemilik123')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForTimeout(150)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow, `owner dashboard at ${width}px`).toBe(false)
  }
})

test('axe-core reports no serious or critical accessibility violations', async ({ page }) => {
  await page.goto('/')
  const checkAxe = async (label: string) => {
    const results = await new AxeBuilder({ page }).analyze()
    const bad = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    )
    expect(
      bad.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`),
      label,
    ).toEqual([])
  }

  await checkAxe('login')
  await login(page, 'pekerja1', 'pekerja123')
  await expect(page.getByRole('button', { name: /Kandang 1/ })).toBeVisible()
  await checkAxe('worker home')
  await page.getByRole('button', { name: /Kandang 1/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Kandang 1' })).toBeVisible()
  await checkAxe('record form')

  await login(page, 'pemilik', 'pemilik123')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await checkAxe('owner dashboard')
})

test('fonts and icons load locally offline without CDN requests, and text size scales', async ({
  page,
  context,
}) => {
  const externalUrls: string[] = []
  page.on('request', (req) => {
    const url = req.url()
    if (!url.startsWith('http://localhost:') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalUrls.push(url)
    }
  })

  await login(page, 'pekerja1', 'pekerja123')
  await expect(page.getByRole('button', { name: /Kandang 1/ })).toBeVisible()
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready
    return navigator.serviceWorker.controller !== null
  })

  // Switch text size in profile menu and verify it scales root font size
  await page.getByRole('button', { name: 'Menu profil dan pengaturan' }).click()
  await page.getByRole('button', { name: 'Sangat besar' }).click()
  await page.getByRole('button', { name: 'Tutup menu' }).click()
  const fontSize = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
  expect(fontSize).toBeGreaterThanOrEqual(22)

  // Go offline and reload: icons (SVG) and fonts still render without any external CDN
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('button', { name: /Kandang 1/ })).toBeVisible()
  const svgCount = await page.locator('svg').count()
  expect(svgCount).toBeGreaterThan(5)
  expect(externalUrls).toEqual([])
})
