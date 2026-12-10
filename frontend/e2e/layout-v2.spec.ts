import AxeBuilder from '@axe-core/playwright'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const API_URL = 'http://localhost:8001'
const ALL_WIDTHS = [360, 390, 768, 1024, 1280, 1440, 1920]
const EXTRA_PHONE_WIDTHS = [320, 412]

function farmToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date())
}

async function login(page: Page, username: string, password: string) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/masuk')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Masuk' }).click()
}

async function inspectLayoutAtWidth(page: Page, route: string, width: number) {
  const height = width < 768 ? 844 : width < 1024 ? 1024 : 900
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(80)

  const issues = await page.evaluate((vw) => {
    const problems: string[] = []

    // 1. No horizontal page scroll
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      problems.push(
        `horizontal scroll: scrollWidth=${document.documentElement.scrollWidth} > innerWidth=${window.innerWidth}`,
      )
    }

    // 2. No visible block/card/control clipped beyond viewport or wider than non-scrolling container
    const main = document.querySelector('main') ?? document.body
    for (const el of main.querySelectorAll<HTMLElement>(
      'section, article, form, .ui-card, .card, .stat-card, .ui-btn, button, a, input, select, textarea',
    )) {
      if (el.closest('.table-scroll, .recharts-wrapper, .visually-hidden, .sr-only')) continue
      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue

      if (rect.right > vw + 2) {
        problems.push(
          `overflows viewport (${Math.round(rect.right)} > ${vw}): ${el.tagName}.${el.className.toString().slice(0, 32)}`,
        )
      }
      const parent = el.parentElement
      if (parent && !parent.closest('.table-scroll')) {
        const pStyle = getComputedStyle(parent)
        const scrollsX = pStyle.overflowX === 'auto' || pStyle.overflowX === 'scroll'
        if (!scrollsX) {
          const pRect = parent.getBoundingClientRect()
          if (pRect.width > 0 && rect.width > pRect.width + 3) {
            problems.push(
              `wider than parent (${Math.round(rect.width)} > ${Math.round(pRect.width)}): ${el.tagName}.${el.className.toString().slice(0, 32)}`,
            )
          }
        }
      }
    }

    // 3. No overlapping sibling interactive elements & touch target sizes
    const minTarget = vw < 768 ? 48 : 40
    const byParent = new Map<Element, { el: HTMLElement; rect: DOMRect; label: string }[]>()

    for (const control of document.querySelectorAll<HTMLElement>(
      'button, a, input, select, textarea',
    )) {
      const viaLabel = control.matches('.visually-hidden, [type=checkbox], [type=radio]')
      const el = viaLabel
        ? (control.closest('label') ??
          document.querySelector<HTMLElement>(`label[for="${control.id}"]`))
        : control
      if (!el) continue
      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue

      const label = (el.getAttribute('aria-label') || el.textContent || el.tagName)
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 36)

      // Check touch target height (skip desktop-only hidden elements)
      if (rect.height < minTarget - 0.5) {
        problems.push(`target too short (${Math.round(rect.height)}px < ${minTarget}px): ${el.tagName} "${label}"`)
      }

      const parent = el.parentElement
      if (parent) {
        const group = byParent.get(parent) ?? []
        // Avoid duplicates when a checkbox + label map to same element
        if (!group.some((g) => g.el === el)) {
          group.push({ el, rect, label })
          byParent.set(parent, group)
        }
      }
    }

    for (const group of byParent.values()) {
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          const a = group[i]
          const b = group[j]
          const overlapX = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left)
          const overlapY = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top)
          if (overlapX > 2 && overlapY > 2) {
            problems.push(`overlap (${Math.round(overlapX)}x${Math.round(overlapY)}px): "${a.label}" & "${b.label}"`)
          }
        }
      }
    }

    return problems
  }, width)

  expect(issues, `${route} @ ${width}px`).toEqual([])
}

async function checkAxe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze()
  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  )
  expect(
    seriousOrCritical.map(
      (v) => `${v.id} (${v.impact}): ${v.help} [${v.nodes.map((n) => n.target.join(' ')).join('; ')}]`,
    ),
    label,
  ).toEqual([])
}

async function fetchOwnerFirstIds(request: APIRequestContext) {
  const loginRes = await request.post(`${API_URL}/api/auth/login`, {
    data: { username: 'pemilik', password: 'pemilik123' },
  })
  const { access_token } = await loginRes.json()
  const headers = { Authorization: `Bearer ${access_token}` }
  const houses = await (await request.get(`${API_URL}/api/houses`, { headers })).json()
  const obs = await (await request.get(`${API_URL}/api/health-observations`, { headers })).json()
  const alerts = await (await request.get(`${API_URL}/api/alerts`, { headers })).json()
  return {
    houseId: houses[0]?.id as string | undefined,
    obsId: obs[0]?.id as string | undefined,
    alertId: alerts[0]?.id as string | undefined,
  }
}

test.describe('Redesign V2 responsive layout & accessibility suite', () => {
  test.setTimeout(180_000)

  test('public routes pass layout and axe checks at all widths', async ({ page }) => {
    const publicRoutes = ['/masuk', '/daftar']
    for (const route of publicRoutes) {
      await page.goto(route)
      await expect(page.locator('h1')).toBeVisible()
      for (const width of [...EXTRA_PHONE_WIDTHS, ...ALL_WIDTHS]) {
        await inspectLayoutAtWidth(page, route, width)
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await checkAxe(page, `${route} @ 390px`)
      await page.setViewportSize({ width: 1280, height: 900 })
      await checkAxe(page, `${route} @ 1280px`)
    }
  })

  test('all owner routes pass layout and axe checks at all widths', async ({ page, request }) => {
    const ids = await fetchOwnerFirstIds(request)
    await login(page, 'pemilik', 'pemilik123')
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

    const ownerRoutes = [
      '/pemilik/dashboard',
      '/pemilik/catatan',
      '/pemilik/kesehatan',
      '/pemilik/stok',
      '/pemilik/penjualan',
      '/pemilik/jadwal',
      '/pemilik/biosekuriti',
      '/pemilik/asisten',
      '/pemilik/lainnya',
      '/pemilik/peternakan',
      '/pemilik/kandang',
      '/pemilik/pengguna',
      '/pemilik/konflik',
      '/pemilik/testing-data',
      ...(ids.obsId ? [`/pemilik/kesehatan/${ids.obsId}`] : []),
      ...(ids.alertId ? [`/pemilik/kesehatan/peringatan/${ids.alertId}`] : []),
    ]

    for (const route of ownerRoutes) {
      await page.goto(route)
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 })
      for (const width of ALL_WIDTHS) {
        await inspectLayoutAtWidth(page, route, width)
      }
      if (route === '/pemilik/dashboard' || route === '/pemilik/penjualan') {
        for (const w of EXTRA_PHONE_WIDTHS) {
          await inspectLayoutAtWidth(page, route, w)
        }
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await checkAxe(page, `${route} @ 390px`)
      await page.setViewportSize({ width: 1280, height: 900 })
      await checkAxe(page, `${route} @ 1280px`)
    }
  })

  test('all worker routes pass layout and axe checks at all widths', async ({ page, request }) => {
    const ids = await fetchOwnerFirstIds(request)
    await login(page, 'pekerja1', 'pekerja123')
    await expect(page.getByRole('button', { name: /Kandang 1/ })).toBeVisible()

    const workerRoutes = [
      '/',
      ...(ids.houseId ? [`/catat/${ids.houseId}/${farmToday()}`] : []),
      '/kesehatan',
      '/kesehatan/baru',
      '/biosekuriti',
      '/buku',
      '/suara',
      '/konflik',
      '/testing-data',
    ]

    for (const route of workerRoutes) {
      await page.goto(route)
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 })
      for (const width of ALL_WIDTHS) {
        await inspectLayoutAtWidth(page, route, width)
      }
      if (route === '/' || route.startsWith('/catat/')) {
        for (const w of EXTRA_PHONE_WIDTHS) {
          await inspectLayoutAtWidth(page, route, w)
        }
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await checkAxe(page, `${route} @ 390px`)
      await page.setViewportSize({ width: 1280, height: 900 })
      await checkAxe(page, `${route} @ 1280px`)
    }
  })

  test('bundled Plus Jakarta Sans font loads offline with zero CDN requests', async ({
    page,
    context,
  }) => {
    const externalUrls: string[] = []
    page.on('request', (req) => {
      const url = req.url()
      if (
        !url.startsWith('http://localhost:') &&
        !url.startsWith('data:') &&
        !url.startsWith('blob:')
      ) {
        externalUrls.push(url)
      }
    })

    await login(page, 'pemilik', 'pemilik123')
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await page.waitForFunction(async () => {
      await navigator.serviceWorker.ready
      return navigator.serviceWorker.controller !== null
    })

    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('h1').first()).toBeVisible()

    const loadedFonts = await page.evaluate(async () => {
      await document.fonts.ready
      return [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/['"]/g, ''))
    })
    expect(loadedFonts.some((f) => f.includes('Plus Jakarta Sans'))).toBe(true)
    expect(externalUrls).toEqual([])
  })
})
