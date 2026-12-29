import { expect, test, type Page } from '@playwright/test'
import { addItem, createList, login } from './helpers'

const row = (page: Page, name: string) => page.getByTestId('item').filter({ hasText: name })

/** Appui prolongé à la souris sur la ligne d'un article. */
async function longPress(page: Page, name: string, ms = 650) {
  const box = (await row(page, name).getByTestId('item-name').boundingBox())!
  await page.mouse.move(box.x + 4, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await login(page); await createList(page, 'Courses')
  for (const n of ['Lait', 'Pain', 'Oeufs']) await addItem(page, n)
})

test('appui prolongé : démarre la sélection et affiche la barre ; un clic bref coche toujours', async ({ page }) => {
  await row(page, 'Lait').getByTestId('item-name').click()
  await expect(row(page, 'Lait').getByTestId('item-check')).toBeChecked()
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)

  await longPress(page, 'Pain')
  await expect(page.getByTestId('selection-bar')).toBeVisible()
  await expect(page.getByTestId('selection-count')).toHaveText('1 sélectionné')
  await expect(row(page, 'Pain')).toHaveAttribute('aria-selected', 'true')
  await expect(row(page, 'Pain').getByTestId('item-check')).toHaveCount(0) // case remplacée par l'indicateur
  await expect(row(page, 'Pain').getByTestId('item-select')).toBeVisible()
})

test('un appui trop court ou un déplacement n\'active pas le mode', async ({ page }) => {
  await longPress(page, 'Pain', 150)
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)
  const box = (await row(page, 'Oeufs').getByTestId('item-name').boundingBox())!
  await page.mouse.move(box.x + 4, box.y + 5)
  await page.mouse.down()
  await page.mouse.move(box.x + 4, box.y + 60, { steps: 5 }) // défilement
  await page.waitForTimeout(650)
  await page.mouse.up()
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)
})

test('sélectionner plusieurs, cocher puis décocher', async ({ page }) => {
  await longPress(page, 'Lait')
  await row(page, 'Pain').getByTestId('item-name').click() // appui bref : ajoute
  await expect(page.getByTestId('selection-count')).toHaveText('2 sélectionnés')
  await row(page, 'Pain').getByTestId('item-name').click() // retire
  await expect(page.getByTestId('selection-count')).toHaveText('1 sélectionné')
  await row(page, 'Oeufs').getByTestId('item-name').click()

  await page.getByTestId('selection-check').click()
  await expect(page.getByTestId('selection-bar')).toHaveCount(0) // le mode se ferme
  await expect(row(page, 'Lait').getByTestId('item-check')).toBeChecked()
  await expect(row(page, 'Oeufs').getByTestId('item-check')).toBeChecked()
  await expect(row(page, 'Pain').getByTestId('item-check')).not.toBeChecked()

  await longPress(page, 'Lait')
  await row(page, 'Oeufs').getByTestId('item-name').click()
  await expect(page.getByTestId('selection-check')).toHaveText('☐ Décocher') // tous déjà cochés
  await page.getByTestId('selection-check').click()
  await expect(row(page, 'Lait').getByTestId('item-check')).not.toBeChecked()
  await expect(row(page, 'Oeufs').getByTestId('item-check')).not.toBeChecked()
})

test('supprimer la sélection : confirmation pour plusieurs articles', async ({ page }) => {
  await longPress(page, 'Lait')
  await row(page, 'Pain').getByTestId('item-name').click()
  let message = ''
  page.once('dialog', (d) => { message = d.message(); void d.accept() })
  await page.getByTestId('selection-delete').click()
  await expect(page.getByTestId('item')).toHaveCount(1)
  expect(message).toBe('Supprimer 2 articles ?')
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)

  await longPress(page, 'Oeufs') // un seul article : pas de confirmation
  await page.getByTestId('selection-delete').click()
  await expect(page.getByTestId('item')).toHaveCount(0)
})

test('sortie : ✕, Échap, désélection du dernier article, changement de filtre', async ({ page }) => {
  await longPress(page, 'Lait')
  await page.getByTestId('selection-cancel').click()
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)

  await longPress(page, 'Lait')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)

  await longPress(page, 'Lait')
  await row(page, 'Lait').getByTestId('item-name').click()
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)

  await longPress(page, 'Lait')
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)
  await expect(row(page, 'Lait').getByTestId('item-check')).not.toBeChecked() // rien n'a changé
})

test('bouton retour : quitte le mode sélection sans quitter la liste', async ({ page }) => {
  await longPress(page, 'Lait')
  await row(page, 'Pain').getByTestId('item-name').click()
  await page.goBack()
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)
  await expect(page.getByTestId('list-title')).toHaveText('Courses') // toujours sur la liste
  await expect(row(page, 'Lait').getByTestId('item-check')).not.toBeChecked() // rien modifié

  await longPress(page, 'Lait') // le mode peut être relancé
  await expect(page.getByTestId('selection-bar')).toBeVisible()
  await page.getByTestId('selection-cancel').click() // sortie par ✕ : l'entrée d'historique est retirée
  await expect(page.getByTestId('selection-bar')).toHaveCount(0)
  await page.goBack() // un seul retour suffit pour revenir à l'accueil
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
})

test('entrée par le menu « ⋯ » (clavier / lecteur d\'écran)', async ({ page }) => {
  await row(page, 'Pain').getByTestId('item-menu').click()
  await page.getByTestId('item-select-menu').click()
  await expect(page.getByTestId('selection-count')).toHaveText('1 sélectionné')
})

test('hors ligne : cocher la sélection fonctionne puis se resynchronise', async ({ page, context }) => {
  await context.setOffline(true)
  await longPress(page, 'Lait')
  await row(page, 'Pain').getByTestId('item-name').click()
  await page.getByTestId('selection-check').click()
  await expect(row(page, 'Lait').getByTestId('item-check')).toBeChecked()
  await context.setOffline(false)
  await expect(page.getByTestId('pending-count')).toBeHidden()
  await page.reload()
  await expect(row(page, 'Pain').getByTestId('item-check')).toBeChecked()
})
