import { expect, test } from '@playwright/test'
import { addItem, createList, login } from './helpers'

test('les modifications d\'un onglet apparaissent dans l\'autre sans rechargement', async ({ page, context }) => {
  await login(page)
  await createList(page, 'Live')
  const other = await context.newPage()
  await other.goto(page.url())
  await expect(other.getByTestId('list-title')).toHaveText('Live')

  await addItem(page, 'Café')
  await expect(other.getByTestId('item-name').filter({ hasText: 'Café' })).toBeVisible()

  await other.getByTestId('item-check').click()
  await expect(page.getByTestId('item')).toHaveClass(/checked/)
  await expect(page.getByTestId('stats')).toHaveText('0 à prendre sur 1')
})

test('la page d\'accueil se met à jour quand une liste est créée ailleurs', async ({ page, context }) => {
  await login(page)
  const other = await context.newPage()
  await other.goto('/')
  await other.getByTestId('new-list-toggle').click()
  await other.getByTestId('new-list-name').fill('Depuis ailleurs')
  await other.getByTestId('create-list').click()
  await expect(page.getByTestId('list-card')).toContainText('Depuis ailleurs')
})
