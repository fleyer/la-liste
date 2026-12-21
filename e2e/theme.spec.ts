import { expect, test } from '@playwright/test'
import { login } from './helpers'

const bg = (page: import('@playwright/test').Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const LIGHT = 'rgb(246, 247, 249)'
const DARK = 'rgb(17, 20, 24)'

test('sans choix : suit le thème du système, en direct', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await login(page)
  expect(await bg(page)).toBe(DARK)
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'true')
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await bg(page)).toBe(LIGHT)
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'false')
})

test('le toggle inverse le thème, le choix prime sur le système et survit au rechargement', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await login(page)
  await page.getByTestId('theme-toggle').click()
  expect(await bg(page)).toBe(DARK)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  expect(await bg(page)).toBe(DARK)
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('theme-toggle').click()
  expect(await bg(page)).toBe(LIGHT)
})

test('le libellé du toggle reflète le thème actif', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await login(page)
  await expect(page.getByTestId('theme-toggle')).toContainText('Clair')
  await page.getByTestId('theme-toggle').click()
  await expect(page.getByTestId('theme-toggle')).toContainText('Sombre')
})
