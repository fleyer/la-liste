import { expect, test } from '@playwright/test'
import { addItem, createList, login, newGroup } from './helpers'

test.beforeEach(async ({ page }) => { await login(page); await createList(page, 'Courses') })

test('le filtre « À acheter » range les articles cochés dans « Pris »', async ({ page }) => {
  await addItem(page, 'Lait'); await addItem(page, 'Pain')
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('item')).toHaveCount(2)
  await page.getByTestId('item').filter({ hasText: 'Lait' }).getByTestId('item-check').click()
  await expect(page.getByTestId('taken-title')).toHaveText('Pris (1)')
  await expect(page.getByTestId('taken').getByTestId('item')).toContainText('Lait')
  await expect(page.getByTestId('group').getByTestId('item')).toContainText('Pain')
  await expect(page.getByTestId('stats')).toHaveText('1 à prendre sur 2') // compteurs sur l'ensemble
  await expect(page.getByTestId('taken').getByTestId('item-check')).toBeChecked()
  await page.getByTestId('taken').getByTestId('item-check').click() // annuler : retour dans la liste principale
  await expect(page.getByTestId('taken')).toHaveCount(0)
  await expect(page.getByTestId('group').getByTestId('item')).toHaveCount(2)
  await page.getByTestId('filter-all').click()
  await expect(page.getByTestId('taken')).toHaveCount(0)
  await expect(page.getByTestId('item')).toHaveCount(2)
})

test('vue « À acheter » : aucune action d\'édition', async ({ page }) => {
  await addItem(page, 'Lait')
  await expect(page.getByTestId('item-menu')).toBeVisible()
  await expect(page.getByTestId('list-menu')).toBeVisible()
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('item-menu')).toHaveCount(0)
  await expect(page.getByTestId('list-menu')).toHaveCount(0)
  await page.getByTestId('item-check').click()
  await expect(page.getByTestId('item-menu')).toHaveCount(0)
})

test('« Tout décocher » et repli de la section « Pris »', async ({ page }) => {
  await addItem(page, 'Lait'); await addItem(page, 'Pain')
  await page.getByTestId('filter-todo').click()
  await page.getByTestId('item').filter({ hasText: 'Lait' }).getByTestId('item-check').click()
  await page.getByTestId('item').filter({ hasText: 'Pain' }).getByTestId('item-check').click()
  await expect(page.getByTestId('all-done')).toBeVisible()
  await expect(page.getByTestId('taken-title')).toHaveText('Pris (2)')
  await expect(page.getByTestId('taken').getByTestId('item').first()).toContainText('Pain') // le plus récent d'abord
  await page.getByTestId('taken-fold').click()
  await expect(page.getByTestId('taken').getByTestId('item').first()).toBeHidden()
  await page.getByTestId('uncheck-all').click()
  await expect(page.getByTestId('taken')).toHaveCount(0)
  await expect(page.getByTestId('all-done')).toHaveCount(0)
})

test('message quand tout est pris, groupes entièrement cochés masqués, choix mémorisé', async ({ page }) => {
  await newGroup(page, 'Recette')
  await addItem(page, 'Lait')
  await page.getByTestId('filter-todo').click()
  await page.getByTestId('item-check').click()
  await expect(page.getByTestId('all-done')).toBeVisible()
  await expect(page.getByTestId('group')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('filter-todo')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('all-done')).toBeVisible()
})
