import { expect, test, type Page } from '@playwright/test'

async function login(page: Page, username: string, password: string) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Masuk' }).click()
}

test('worker records biosecurity offline, syncs online, owner sees disinfection status', async ({
  page,
  context,
}) => {
  await login(page, 'pekerja1', 'pekerja123')
  await expect(page.getByRole('button', { name: /Kandang 1/ })).toBeVisible()
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready
    return navigator.serviceWorker.controller !== null
  })

  // Go offline and record disinfection for Kandang 1
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Biosekuriti' }).click()
  await page.getByRole('button', { name: 'Catat biosekuriti' }).click()
  await page.getByLabel('Jenis kegiatan').selectOption('DISINFECTION')
  await page.getByLabel('Lokasi').selectOption({ label: 'Kandang 1' })
  await page.getByLabel(/Bahan \/ produk/).fill('Rodalon')
  await page.getByLabel(/Catatan/).fill('Semprot lantai')
  await page.getByRole('button', { name: 'Simpan kegiatan' }).click()

  await expect(page.getByText(/Kegiatan biosekuriti tersimpan di HP/)).toBeVisible()
  await expect(page.getByText('Menunggu sinyal')).toBeVisible()

  // Come back online: auto-sync uploads the queued activity
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByText('Terkirim', { exact: true })).toBeVisible({ timeout: 15_000 })

  // Log in as owner and verify biosecurity history + disinfection status
  await login(page, 'pemilik', 'pemilik123')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.goto('/pemilik/biosekuriti')
  await expect(page.getByText('Disinfeksi terakhir per kandang')).toBeVisible()
  await expect(page.getByText('Hari ini').first()).toBeVisible()
  await expect(page.getByText('Rodalon')).toBeVisible()
})
