import { expect, test } from '@playwright/test'
import { addItem, createList, login } from './helpers'

test.beforeEach(async ({ page }) => { await login(page); await createList(page, 'Courses') })

test('le filtre « À acheter » masque les articles cochés', async ({ page }) => {
  await addItem(page, 'Lait'); await addItem(page, 'Pain')
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('item')).toHaveCount(2)
  await page.getByTestId('item').filter({ hasText: 'Lait' }).getByTestId('item-check').click()
  await expect(page.getByTestId('item')).toHaveCount(1)
  await expect(page.getByTestId('item')).toContainText('Pain')
  await expect(page.getByTestId('stats')).toHaveText('1 à prendre sur 2') // compteurs sur l'ensemble
  await page.getByTestId('filter-all').click()
  await expect(page.getByTestId('item')).toHaveCount(2)
})

test('message quand tout est pris, groupes entièrement cochés masqués, choix mémorisé', async ({ page }) => {
  await page.getByTestId('group-name').fill('Recette')
  await page.getByTestId('group-add').click()
  await addItem(page, 'Lait')
  await page.getByTestId('filter-todo').click()
  await page.getByTestId('item-check').click()
  await expect(page.getByTestId('all-done')).toBeVisible()
  await expect(page.getByTestId('group')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('filter-todo')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('all-done')).toBeVisible()
})
