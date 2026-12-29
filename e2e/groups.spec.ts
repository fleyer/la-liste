import { expect, test, type Page } from '@playwright/test'
import { addItem, createList, login, newGroup, openOptions, setQty, setTargetGroup } from './helpers'

async function addGroup(page: Page, name: string) {
  await newGroup(page, name)
}
const group = (page: Page, name: string) => page.getByTestId('group').filter({ has: page.getByTestId('group-title').filter({ hasText: new RegExp(`^${name}$`) }) })

test.beforeEach(async ({ page }) => { await login(page); await createList(page, 'Courses') })

test('créer un groupe, y ajouter et déplacer des articles, progression', async ({ page }) => {
  await addGroup(page, 'Lasagnes')
  await group(page, 'Lasagnes').getByTestId('group-add-item').click()
  await group(page, 'Lasagnes').getByTestId('group-item-name').fill('Pâtes')
  await group(page, 'Lasagnes').getByTestId('group-item-submit').click()
  await expect(group(page, 'Lasagnes').getByTestId('item')).toHaveCount(1)

  await setTargetGroup(page, 'Divers') // le groupe créé était sélectionné
  await addItem(page, 'Lait') // → Divers
  await expect(group(page, 'Divers').getByTestId('item')).toHaveCount(1)

  await group(page, 'Divers').getByTestId('item-menu').click()
  await group(page, 'Divers').getByTestId('item-edit').click()
  await page.getByTestId('edit-group').selectOption({ label: 'Lasagnes' })
  await page.getByTestId('edit-save').click()
  await expect(group(page, 'Lasagnes').getByTestId('item')).toHaveCount(2)
  await expect(group(page, 'Lasagnes').getByTestId('group-progress')).toHaveText('0/2')

  await group(page, 'Lasagnes').getByTestId('group-check-all').click()
  await expect(group(page, 'Lasagnes').getByTestId('group-progress')).toHaveText('2/2')
  await group(page, 'Lasagnes').getByTestId('group-check-all').click()
  await expect(group(page, 'Lasagnes').getByTestId('group-progress')).toHaveText('0/2')
})

test('supprimer un groupe garde les articles dans Divers', async ({ page }) => {
  await addGroup(page, 'Recette')
  await group(page, 'Recette').getByTestId('group-add-item').click()
  await group(page, 'Recette').getByTestId('group-item-name').fill('Oeufs')
  await group(page, 'Recette').getByTestId('group-item-submit').click()
  await expect(page.getByTestId('item')).toHaveCount(1)
  const answers = [false] // 1er confirm = supprimer le groupe (oui), 2e = avec articles (non)
  let n = 0
  page.on('dialog', (d) => (n++ === 0 ? d.accept() : answers[0] ? d.accept() : d.dismiss()))
  await group(page, 'Recette').getByTestId('group-menu').click()
  await group(page, 'Recette').getByTestId('group-delete').click()
  await expect(page.getByTestId('group-title').filter({ hasText: 'Recette' })).toHaveCount(0)
  await expect(group(page, 'Divers').getByTestId('item')).toHaveCount(1)
})

test('replier un groupe masque ses articles', async ({ page }) => {
  await addItem(page, 'Pain')
  await group(page, 'Divers').getByTestId('group-fold').click()
  await expect(page.getByTestId('item')).toBeHidden()
})
