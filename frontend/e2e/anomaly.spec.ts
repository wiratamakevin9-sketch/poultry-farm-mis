import { expect, test, type Page } from '@playwright/test'

const API_URL = 'http://localhost:8001'

function farmDay(offset = 0): string {
  const d = new Date(Date.now() + offset * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(d)
}

async function login(page: Page, username: string, password: string) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Masuk' }).click()
}

test('saving a big HDP drop offline triggers an alert without network and deduplicates after sync', async ({
  page,
  context,
  request,
}) => {
  // 0. Seed 4 normal baseline days (-5..-2) for Kandang 4 and train farm anomaly model
  const ownerRes = await request.post(`${API_URL}/api/auth/login`, {
    data: { username: 'pemilik', password: 'pemilik123' },
  })
  const ownerHeaders = { Authorization: `Bearer ${(await ownerRes.json()).access_token}` }
  const workerRes = await request.post(`${API_URL}/api/auth/login`, {
    data: { username: 'pekerja2', password: 'pekerja123' },
  })
  const workerHeaders = { Authorization: `Bearer ${(await workerRes.json()).access_token}` }

  const houses: Array<{ id: string; name: string }> = await (
    await request.get(`${API_URL}/api/houses`, { headers: ownerHeaders })
  ).json()
  const k4 = houses.find((h) => h.name === 'Kandang 4')!

  const baselineRecords = [-5, -4, -3, -2].map((offset) => {
    const day = farmDay(offset)
    return {
      id: crypto.randomUUID(),
      house_id: k4.id,
      record_date: day,
      eggs_good: 4250,
      eggs_cracked: 15,
      eggs_dirty: 10,
      eggs_rejected: 5,
      feed_kg: 550,
      water_liters: null,
      dead: 1,
      culled: 0,
      notes: 'Normal baseline',
      base_version: 0,
      client_updated_at: `${day}T08:00:00+08:00`,
    }
  })
  const pushBase = await request.post(`${API_URL}/api/sync/push`, {
    headers: workerHeaders,
    data: { records: baselineRecords },
  })
  expect(pushBase.status()).toBe(200)
  expect((await pushBase.json()).results.every((r: { status: string }) => r.status === 'accepted')).toBe(true)

  const retrainRes = await request.post(`${API_URL}/api/models/anomaly/retrain`, {
    headers: ownerHeaders,
  })
  expect(retrainRes.status()).toBe(200)

  // 1. Log in online as pekerja1 so baseline records & anomaly model download to IndexedDB
  await login(page, 'pekerja1', 'pekerja123')
  await expect(page.getByRole('button', { name: /Kandang 4/ })).toBeVisible()
  await expect(page.getByText('Semua data terkirim')).toBeVisible({ timeout: 15_000 })
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready
    return navigator.serviceWorker.controller !== null
  })

  // 2. Go offline and enter a record for Kandang 4 (Kemarin) with a huge HDP drop
  await context.setOffline(true)
  await page.getByRole('button', { name: /Kemarin/ }).click()
  await page.getByRole('button', { name: /Kandang 4/ }).click()
  await expect(page.getByRole('heading', { name: 'Kandang 4' })).toBeVisible()
  await page.getByRole('textbox', { name: /^Telur bagus/ }).fill('1200')
  await page.getByRole('textbox', { name: /^Telur retak/ }).fill('10')
  await page.getByRole('textbox', { name: /^Telur kotor/ }).fill('5')
  await page.getByRole('textbox', { name: /^Telur afkir/ }).fill('5')
  await page.getByRole('button', { name: 'Lanjut ke Pakan' }).click()
  await page.getByRole('textbox', { name: /^Pakan/ }).fill('550')
  await page.getByRole('button', { name: 'Lanjut ke Ayam' }).click()
  await page.getByRole('textbox', { name: /^Ayam mati/ }).fill('1')
  await page.getByRole('textbox', { name: /^Ayam afkir/ }).fill('0')
  await page.getByRole('button', { name: 'Simpan' }).click()

  // 3. Alert & UC9 probable causes appear immediately OFFLINE on success screen AND on Kandang 4 card
  await expect(page.getByText(/Peringatan produksi/i)).toBeVisible()
  await expect(page.getByText(/HDP.*turun/i).first()).toBeVisible()
  await expect(page.getByText('Ini bukan diagnosis. Hubungi dokter hewan.')).toBeVisible()
  await expect(page.getByText('Draf: belum ditinjau dokter hewan')).toBeVisible()
  await page.getByRole('button', { name: 'Kembali ke Beranda' }).click()
  await expect(page.getByRole('button', { name: /Kandang 4/ })).toContainText(/Peringatan:/i)

  // 4. Go back online -> sync -> verify server has exactly 1 deduplicated alert for Kandang 4 Kemarin
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByText('Semua data terkirim')).toBeVisible({ timeout: 15_000 })

  const alertsRes = await request.get(`${API_URL}/api/alerts`, { headers: ownerHeaders })
  const alerts: Array<{ id: string; house_name: string; record_date: string; severity: string; changes: string[] }> =
    await alertsRes.json()
  const k4Yesterday = alerts.filter(
    (a) => a.house_name === 'Kandang 4' && a.record_date === farmDay(-1),
  )
  expect(k4Yesterday).toHaveLength(1)
  expect(k4Yesterday[0].severity).toBe('CRITICAL')
  expect(k4Yesterday[0].changes).toContain('HDP_DROP')

  // 5. Close the alert via UC10 outcome -> triggers UC7 retrain and keeps inbox clean for later specs
  const closeRes = await request.post(`${API_URL}/api/alerts/${k4Yesterday[0].id}/outcome`, {
    headers: ownerHeaders,
    data: { outcome_code: 'FALSE_ALARM', outcome_note: 'Test selesai', close_alert: true },
  })
  expect(closeRes.status()).toBe(200)
  expect((await closeRes.json()).retrained_model_version).toMatch(/^farm-rz-/)
})
