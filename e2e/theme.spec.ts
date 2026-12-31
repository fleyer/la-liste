import { expect, test, type Page } from '@playwright/test'
import { login } from './helpers'

const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const openMenu = (page: Page) => page.getByTestId('menu-toggle').click()
const LIGHT = 'rgb(246, 247, 249)'
const DARK = 'rgb(17, 20, 24)'

test('sans choix : suit le thème du système, en direct', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await login(page)
  await openMenu(page)
  expect(await bg(page)).toBe(DARK)
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'true')
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await bg(page)).toBe(LIGHT)
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'false')
})

test('le toggle est dans le menu ☰ et non dans l\'en-tête', async ({ page }) => {
  await login(page)
  await expect(page.getByTestId('theme-toggle')).toBeHidden()
  await openMenu(page)
  await expect(page.getByTestId('theme-toggle')).toBeVisible()
})

test('le toggle inverse le thème, le choix prime sur le système et survit au rechargement', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await login(page)
  await openMenu(page)
  await page.getByTestId('theme-toggle').click()
  expect(await bg(page)).toBe(DARK)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  expect(await bg(page)).toBe(DARK)
  await openMenu(page)
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('theme-toggle').click()
  expect(await bg(page)).toBe(LIGHT)
})

test('le libellé du toggle reflète le thème actif', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await login(page)
  await openMenu(page)
  await expect(page.getByTestId('theme-toggle')).toContainText('Clair')
  await page.getByTestId('theme-toggle').click()
  await expect(page.getByTestId('theme-toggle')).toContainText('Sombre')
})
