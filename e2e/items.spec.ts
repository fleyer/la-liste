import { expect, test } from '@playwright/test'
import { addItem, createList, login } from './helpers'

test.beforeEach(async ({ page }) => {
  await login(page)
  await createList(page, 'Courses')
})

test('ajout, coche, décoche, compteur', async ({ page }) => {
  await addItem(page, 'Lait', '1 L')
  await addItem(page, 'Pain')
  await expect(page.getByTestId('stats')).toHaveText('2 à prendre sur 2')
  await page.getByTestId('item').filter({ hasText: 'Lait' }).getByTestId('item-check').check()
  await expect(page.getByTestId('item').filter({ hasText: 'Lait' })).toHaveClass(/checked/)
  await expect(page.getByTestId('stats')).toHaveText('1 à prendre sur 2')
  await page.reload()
  await expect(page.getByTestId('item').filter({ hasText: 'Lait' })).toHaveClass(/checked/)
  await page.getByTestId('uncheck-all').click()
  await expect(page.getByTestId('stats')).toHaveText('2 à prendre sur 2')
})

test('édition et suppression', async ({ page }) => {
  await addItem(page, 'Beurre')
  await page.getByTestId('item-edit').click()
  await page.getByTestId('edit-name').fill('Beurre doux')
  await page.getByTestId('edit-qty').fill('250 g')
  await page.getByTestId('edit-save').click()
  await expect(page.getByTestId('item')).toContainText('Beurre doux')
  await expect(page.getByTestId('item')).toContainText('250 g')
  await page.getByTestId('item-delete').click()
  await expect(page.getByTestId('item')).toHaveCount(0)
})

test('le compteur est sur la ligne des sélecteurs Tout / À acheter, aligné à droite', async ({ page }) => {
  const todo = await page.getByTestId('filter-todo').boundingBox()
  const stats = await page.getByTestId('stats').boundingBox()
  expect(todo && stats).toBeTruthy()
  // même ligne (centres verticaux proches) et compteur à droite des sélecteurs, collé au bord droit du conteneur
  expect(Math.abs((stats!.y + stats!.height / 2) - (todo!.y + todo!.height / 2))).toBeLessThan(todo!.height / 2)
  expect(stats!.x).toBeGreaterThan(todo!.x + todo!.width)
  const row = await page.locator('.filter-row').boundingBox()
  expect(Math.abs((row!.x + row!.width) - (stats!.x + stats!.width))).toBeLessThan(2)
})

test('les boutons modifier/supprimer n\'apparaissent qu\'au survol', async ({ page }) => {
  await addItem(page, 'Lait')
  const del = page.getByTestId('item-delete')
  await expect(del).toHaveCSS('opacity', '0')
  await page.getByTestId('item').hover()
  await expect(del).toHaveCSS('opacity', '1')
  await expect(page.getByTestId('item-edit')).toHaveCSS('opacity', '1')
})

test('modifier/supprimer ne restent pas affichés après un clic souris sur la case', async ({ page }) => {
  await addItem(page, 'Lait')
  const lait = page.getByTestId('item').filter({ hasText: 'Lait' })
  await lait.getByTestId('item-check').click() // la case garde le focus, mais pas un focus « clavier »
  await page.mouse.move(0, 0)
  await expect(lait.getByTestId('item-edit')).toHaveCSS('opacity', '0')
  await lait.hover()
  await expect(lait.getByTestId('item-edit')).toHaveCSS('opacity', '1')
  await page.mouse.move(0, 0)
  await lait.getByTestId('item-check').focus(); await page.keyboard.press('Tab') // focus clavier : visibles
  await expect(lait.getByTestId('item-edit')).toHaveCSS('opacity', '1')
})
