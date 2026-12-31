import { expect, test } from '@playwright/test'
import { addItem, createList, login, newGroup, openOptions, setQty, setTargetGroup } from './helpers'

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
  await expect(page.getByTestId('group').getByTestId('item')).toHaveCount(1) // Crevettes est dans « Pris »
  await expect(page.getByTestId('taken').getByTestId('item')).toHaveCount(1)

  await page.getByTestId('omni').fill('zzz')
  await expect(page.getByTestId('no-match')).toBeVisible()
  await page.getByTestId('omni').fill('')
  await expect(page.getByTestId('item')).toHaveCount(3)
})

test('recherche : les groupes sans résultat sont masqués', async ({ page }) => {
  await newGroup(page, 'Recette')
  await setTargetGroup(page, 'Divers')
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
  await expect(page.getByTestId('item')).toHaveClass(/checked/) // attendre que le store l'ait pris en compte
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
  await page.getByTestId('create-option').click() // ouvre le formulaire complet (tags), n'ajoute pas encore
  await expect(page.getByTestId('add-options')).toBeVisible()
  await expect(page.getByTestId('item')).toHaveCount(0)
  await expect(page.getByTestId('omni')).toHaveValue('Tofu fumé')
  await page.getByTestId('add-submit').click()
  await expect(page.getByTestId('item')).toContainText('Tofu fumé')
  await page.getByTestId('omni').fill('tofu FUME') // même nom (casse/accents) : pas de doublon proposé
  await expect(page.getByTestId('create-option')).toHaveCount(0)
  await openOptions(page)
  await expect(page.getByTestId('add-submit')).toBeDisabled()
  await expect(page.getByTestId('no-match')).toHaveCount(0)
})

test('Entrée crée l\'article saisi, quantité comprise ; message si rien ne correspond', async ({ page }) => {
  await page.getByTestId('omni').fill('Kéfir')
  await expect(page.getByTestId('no-match')).toContainText('Entrée pour créer « Kéfir »')
  await setQty(page, '2')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('item')).toContainText('Kéfir')
  await expect(page.getByTestId('item')).toContainText('2')
  await expect(page.getByTestId('omni')).toHaveValue('')
})

test('créer un groupe : tag « Groupe » en champ de recherche, « Créer le groupe » si rien ne correspond', async ({ page }) => {
  await openOptions(page)
  await expect(page.getByTestId('group-tag')).toContainText('Divers') // Divers par défaut
  await expect(page.getByTestId('new-group-toggle')).toHaveCount(0)
  await page.getByTestId('group-tag').click()
  await expect(page.getByTestId('target-group')).toBeFocused()
  await page.getByTestId('target-group').fill('Lasagnes')
  await expect(page.getByTestId('create-option')).toHaveText('＋ Créer le groupe « Lasagnes »')
  await page.getByTestId('create-option').click()
  await expect(page.getByTestId('target-group')).toHaveCount(0) // champ refermé
  await expect(page.getByTestId('group-tag')).toContainText('Lasagnes')

  await page.getByTestId('omni').fill('Béchamel')
  await expect(page.getByTestId('create-option')).toHaveText('＋ Créer « Béchamel » dans Lasagnes')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('item')).toHaveCount(1) // attendre l'ajout avant d'enchaîner
  await page.getByTestId('omni').fill('Viande hachée')
  await page.getByTestId('omni').press('Enter')
  const g = page.getByTestId('group').filter({ hasText: 'Lasagnes' })
  await expect(g.getByTestId('item')).toHaveCount(2)

  // un 2e groupe prend le relais comme cible
  await newGroup(page, 'Dessert')
  await expect(page.getByTestId('group-tag')).toContainText('Dessert')
  await page.getByTestId('omni').fill('Glace')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('group').filter({ hasText: 'Dessert' }).getByTestId('item')).toHaveCount(1)

  // retour manuel sur Divers
  await setTargetGroup(page, 'Divers')
  await page.getByTestId('omni').fill('Lait')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('group').filter({ hasText: 'Divers' }).getByTestId('item')).toHaveCount(1)
})

test('champ groupe : Échap referme, Entrée crée ou choisit, vide ne crée rien', async ({ page }) => {
  await openOptions(page)
  await page.getByTestId('group-tag').click()
  await page.getByTestId('target-group').fill('Brouillon')
  await page.getByTestId('target-group').press('Escape') // ferme le champ
  await expect(page.getByTestId('target-group')).toHaveCount(0)
  await expect(page.getByTestId('group')).toHaveCount(0)
  await page.getByTestId('group-tag').click()
  await expect(page.getByTestId('target-group')).toHaveValue('') // réinitialisé
  await expect(page.getByTestId('create-option')).toHaveCount(0) // rien de saisi : pas de création
  await page.getByTestId('target-group').fill('Dessert')
  await page.getByTestId('target-group').press('Enter') // crée, sans ajouter d'article
  await expect(page.getByTestId('group-tag')).toContainText('Dessert')
  await expect(page.getByTestId('item')).toHaveCount(0)
  await page.getByTestId('group-tag').click()
  await page.getByTestId('target-group').fill('divers')
  await page.getByTestId('target-group').press('Enter') // nom exact : choisi, pas de doublon
  await expect(page.getByTestId('group-tag')).toContainText('Divers')
  await expect(page.getByTestId('group-title')).toHaveCount(1)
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
