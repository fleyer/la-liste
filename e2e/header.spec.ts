import { expect, test } from '@playwright/test'
import { login } from './helpers'

test('la déconnexion est dans un menu dépliant', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 })
  await login(page)
  await expect(page.getByTestId('logout')).toBeHidden()
  await page.getByTestId('menu-toggle').click()
  await expect(page.getByTestId('logout')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('logout')).toBeHidden()
  await page.getByTestId('menu-toggle').click()
  await page.mouse.click(10, 400) // clic à l'extérieur du menu
  await expect(page.getByTestId('logout')).toBeHidden()
  await page.getByTestId('menu-toggle').click()
  await page.getByTestId('logout').click()
  await expect(page.getByTestId('email-input')).toBeVisible()
})

test('grand écran : même menu replié', async ({ page }) => {
  await login(page)
  await expect(page.getByTestId('user-name')).toBeHidden()
  await page.getByTestId('menu-toggle').click()
  await expect(page.getByTestId('user-name')).toBeVisible()
  await expect(page.getByTestId('logout')).toBeVisible()
})
