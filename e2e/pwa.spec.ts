import { expect, test } from '@playwright/test'

test('manifest lié, valide, icônes accessibles', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const url = new URL(href!, page.url()).toString()
  const res = await request.get(url)
  expect(res.ok()).toBe(true)
  const m = await res.json()
  expect(m.display).toBe('standalone')
  for (const icon of m.icons) {
    const r = await request.get(new URL(icon.src, url).toString())
    expect(r.status(), icon.src).toBe(200)
    expect(r.headers()['content-type']).toContain('image/png')
  }
})
