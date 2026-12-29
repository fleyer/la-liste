import { expect, test } from '@playwright/test'
import { createList, login } from './helpers'

test('redirige vers /login si non connecté', async ({ page }) => {
  await page.goto('/#/list/xyz')
  await expect(page.getByTestId('email-input')).toBeVisible()
})

test('connexion, création, renommage, suppression de liste', async ({ page }) => {
  await login(page)
  await page.getByTestId('menu-toggle').click()
  await expect(page.getByTestId('user-name')).toHaveText('Moi')
  await page.keyboard.press('Escape')
  await createList(page, 'Semaine')
  await page.getByTestId('list-menu').click()
  await page.getByTestId('rename').click()
  await page.getByTestId('rename-input').fill('Semaine 2')
  await page.getByTestId('rename-save').click()
  await expect(page.getByTestId('list-title')).toHaveText('Semaine 2')
  await page.getByRole('link', { name: '← Listes' }).click()
  await expect(page.getByTestId('list-card')).toContainText('Semaine 2')
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('list-menu').click()
  await page.getByTestId('delete-list').click()
  await expect(page.getByTestId('list-card')).toHaveCount(0)
})

test('déconnexion', async ({ page }) => {
  await login(page)
  await page.getByTestId('menu-toggle').click()
  await page.getByTestId('logout').click()
  await expect(page.getByTestId('email-input')).toBeVisible()
})

test('la session persiste au rechargement', async ({ page }) => {
  await login(page)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
})
