import { expect, test } from '@playwright/test'
import { addItem, createList, login, newGroup } from './helpers'

test.beforeEach(async ({ page }) => { await login(page); await createList(page, 'Courses') })

test('recherche : accents, casse, combinaison avec « À acheter »', async ({ page }) => {
  await addItem(page, 'Crème fraîche'); await addItem(page, 'Lait'); await addItem(page, 'Crevettes')
  await page.getByTestId('omni').fill('CREME')
  await expect(page.getByTestId('item')).toHaveCount(1)
  await expect(page.getByTestId('item')).toContainText('Crème fraîche')
  await expect(page.getByTestId('stats')).toHaveText('3 à prendre sur 3')

  await page.getByTestId('omni').fill('cr')
  await expect(page.getByTestId('item')).toHaveCount(2)
  await page.getByTestId('item').filter({ hasText: 'Crevettes' }).getByTestId('item-check').click()
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('item')).toHaveCount(1)

  await page.getByTestId('omni').fill('zzz')
  await expect(page.getByTestId('no-match')).toBeVisible()
  await page.getByTestId('omni').fill('')
  await expect(page.getByTestId('item')).toHaveCount(2)
})

test('recherche : les groupes sans résultat sont masqués', async ({ page }) => {
  await newGroup(page, 'Recette')
  await page.getByTestId('target-group').selectOption({ label: 'Divers' })
  await addItem(page, 'Pain')
  await page.getByTestId('omni').fill('pain')
  await expect(page.getByTestId('group')).toHaveCount(1)
  await expect(page.getByTestId('group-title')).toHaveText('Divers')
})

test('suggestion du catalogue : un clic ajoute directement l\'article', async ({ page }) => {
  await page.getByTestId('omni').fill('banan')
  await expect(page.getByTestId('suggestion').first()).toHaveText('Bananes')
  await page.getByTestId('suggestion').first().click()
  await expect(page.getByTestId('item')).toContainText('Bananes')
  await expect(page.getByTestId('omni')).toHaveValue('') // champ vidé, filtre réinitialisé
  await expect(page.getByTestId('omni')).toBeFocused()
})

test('suggestion de l\'historique : quantité reprise, article déjà présent exclu', async ({ page }) => {
  await addItem(page, 'Lait d\'amande', '2 L')
  await page.getByTestId('item-check').click() // coché → de nouveau suggérable
  await page.getByTestId('omni').fill('lait d')
  await page.getByTestId('suggestion').first().click()
  await expect(page.getByTestId('item')).toHaveCount(2)
  await expect(page.getByTestId('item').last()).toContainText('2 L')
  await page.getByTestId('omni').fill('lait d\'a') // maintenant présent et non coché : plus suggéré
  await expect(page.getByTestId('suggestion')).toHaveCount(0)
})

test('« Créer » : proposé si l\'article n\'existe pas, absent s\'il existe', async ({ page }) => {
  await page.getByTestId('omni').fill('Tofu fumé')
  await expect(page.getByTestId('create-option')).toHaveText('＋ Créer « Tofu fumé »')
  await page.getByTestId('create-option').click()
  await expect(page.getByTestId('item')).toContainText('Tofu fumé')
  await page.getByTestId('omni').fill('tofu FUME') // même nom (casse/accents) : pas de doublon proposé
  await expect(page.getByTestId('create-option')).toHaveCount(0)
  await expect(page.getByTestId('add-submit')).toBeDisabled()
  await expect(page.getByTestId('no-match')).toHaveCount(0)
})

test('Entrée crée l\'article saisi, quantité comprise ; message si rien ne correspond', async ({ page }) => {
  await page.getByTestId('omni').fill('Kéfir')
  await expect(page.getByTestId('no-match')).toContainText('Entrée pour créer « Kéfir »')
  await page.getByTestId('add-qty').fill('2')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('item')).toContainText('Kéfir')
  await expect(page.getByTestId('item')).toContainText('2')
  await expect(page.getByTestId('omni')).toHaveValue('')
})

test('créer un groupe : « ＋ » à côté du sélecteur, le nouveau groupe est sélectionné automatiquement', async ({ page }) => {
  await expect(page.getByTestId('group-name')).toHaveCount(0) // pas de champ permanent
  await expect(page.getByTestId('target-group')).toHaveValue('') // Divers par défaut
  await page.getByTestId('new-group-toggle').click()
  await expect(page.getByTestId('group-name')).toBeFocused()
  await page.getByTestId('group-name').fill('Lasagnes')
  await page.getByTestId('group-add').click()
  await expect(page.getByTestId('group-name')).toHaveCount(0) // champ refermé
  await expect(page.getByTestId('target-group').locator('option:checked')).toHaveText('Lasagnes')

  await page.getByTestId('omni').fill('Béchamel')
  await expect(page.getByTestId('create-option')).toHaveText('＋ Créer « Béchamel » dans Lasagnes')
  await page.getByTestId('omni').press('Enter')
  await page.getByTestId('omni').fill('Viande hachée')
  await page.getByTestId('omni').press('Enter')
  const g = page.getByTestId('group').filter({ hasText: 'Lasagnes' })
  await expect(g.getByTestId('item')).toHaveCount(2)

  // un 2e groupe prend le relais comme cible
  await newGroup(page, 'Dessert')
  await expect(page.getByTestId('target-group').locator('option:checked')).toHaveText('Dessert')
  await page.getByTestId('omni').fill('Glace')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('group').filter({ hasText: 'Dessert' }).getByTestId('item')).toHaveCount(1)

  // retour manuel sur Divers
  await page.getByTestId('target-group').selectOption({ label: 'Divers' })
  await page.getByTestId('omni').fill('Lait')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('group').filter({ hasText: 'Divers' }).getByTestId('item')).toHaveCount(1)
})

test('nouveau groupe : Annuler/Échap referment le champ, nom vide refusé', async ({ page }) => {
  await page.getByTestId('new-group-toggle').click()
  await page.getByTestId('group-name').fill('Brouillon')
  await page.getByTestId('group-cancel').click()
  await expect(page.getByTestId('group-name')).toHaveCount(0)
  await page.getByTestId('new-group-toggle').click()
  await expect(page.getByTestId('group-name')).toHaveValue('') // réinitialisé
  await page.getByTestId('group-name').press('Escape')
  await expect(page.getByTestId('group-name')).toHaveCount(0)
  await page.getByTestId('new-group-toggle').click()
  await page.getByTestId('group-add').click() // vide : rien ne se crée
  await expect(page.getByTestId('group')).toHaveCount(0)
  await expect(page.getByTestId('target-group').locator('option')).toHaveCount(1)
})

test('suggestions au clavier : flèches, Entrée (ajoute), Échap (ferme)', async ({ page }) => {
  const input = page.getByTestId('omni')
  await input.fill('lai')
  await expect(page.getByTestId('suggestion').first()).toBeVisible()
  await input.press('ArrowDown')
  await expect(page.getByTestId('suggestion').first()).toHaveAttribute('aria-selected', 'true')
  const label = (await page.getByTestId('suggestion').first().innerText()).split('\n')[0]
  await input.press('Enter')
  await expect(page.getByTestId('item')).toHaveCount(1)
  await expect(page.getByTestId('item-name')).toHaveText(label)

  await input.fill('pom')
  await expect(page.getByTestId('suggestions')).toBeVisible()
  await input.press('Escape')
  await expect(page.getByTestId('suggestions')).toBeHidden()
})
