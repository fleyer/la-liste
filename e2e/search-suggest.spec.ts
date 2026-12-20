import { expect, test } from '@playwright/test'
import { addItem, createList, login } from './helpers'

test.beforeEach(async ({ page }) => { await login(page); await createList(page, 'Courses') })

test('recherche : accents, casse, combinaison avec « À acheter »', async ({ page }) => {
  await addItem(page, 'Crème fraîche'); await addItem(page, 'Lait'); await addItem(page, 'Crevettes')
  await page.getByTestId('search').fill('CREME')
  await expect(page.getByTestId('item')).toHaveCount(1)
  await expect(page.getByTestId('item')).toContainText('Crème fraîche')
  await expect(page.getByTestId('stats')).toHaveText('3 à prendre sur 3')

  await page.getByTestId('search').fill('cr')
  await expect(page.getByTestId('item')).toHaveCount(2)
  await page.getByTestId('item').filter({ hasText: 'Crevettes' }).getByTestId('item-check').click()
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('item')).toHaveCount(1)

  await page.getByTestId('search').fill('zzz')
  await expect(page.getByTestId('no-match')).toBeVisible()
  await page.getByTestId('search').fill('')
  await expect(page.getByTestId('item')).toHaveCount(2)
})

test('recherche : les groupes sans résultat sont masqués', async ({ page }) => {
  await page.getByTestId('group-name').fill('Recette')
  await page.getByTestId('group-add').click()
  await addItem(page, 'Pain')
  await page.getByTestId('search').fill('pain')
  await expect(page.getByTestId('group')).toHaveCount(1)
  await expect(page.getByTestId('group-title')).toHaveText('Divers')
})

test('suggestions du catalogue, choix à la souris', async ({ page }) => {
  await page.getByTestId('add-name').fill('banan')
  await expect(page.getByTestId('suggestion').first()).toHaveText('Bananes')
  await page.getByTestId('suggestion').first().click()
  await expect(page.getByTestId('add-name')).toHaveValue('Bananes')
  await expect(page.getByTestId('suggestions')).toBeHidden()
  await page.getByTestId('add-submit').click()
  await expect(page.getByTestId('item')).toContainText('Bananes')
})

test('suggestions de l\'historique : quantité préremplie, article déjà présent exclu', async ({ page }) => {
  await addItem(page, 'Lait d\'amande', '2 L')
  await page.getByTestId('item-check').click() // coché → de nouveau suggérable
  await page.getByTestId('add-name').fill('lait d')
  await page.getByTestId('suggestion').first().click()
  await expect(page.getByTestId('add-qty')).toHaveValue('2 L')
  await page.getByTestId('add-submit').click()
  await expect(page.getByTestId('item')).toHaveCount(2)
  // maintenant présent et non coché : plus suggéré
  await page.getByTestId('add-name').fill("lait d'a")
  await expect(page.getByTestId('suggestions')).toBeHidden()
})

test('suggestions au clavier : flèches, Entrée, Échap', async ({ page }) => {
  const input = page.getByTestId('add-name')
  await input.fill('lai')
  await expect(page.getByTestId('suggestion').first()).toBeVisible()
  await input.press('ArrowDown')
  await expect(page.getByTestId('suggestion').first()).toHaveAttribute('aria-selected', 'true')
  const label = (await page.getByTestId('suggestion').first().innerText()).split('\n')[0]
  await input.press('Enter') // choisit, ne valide pas
  await expect(input).toHaveValue(label)
  await expect(page.getByTestId('item')).toHaveCount(0)
  await input.press('Enter') // aucune suggestion active → valide le formulaire
  await expect(page.getByTestId('item')).toHaveCount(1)

  await input.fill('pom')
  await expect(page.getByTestId('suggestions')).toBeVisible()
  await input.press('Escape')
  await expect(page.getByTestId('suggestions')).toBeHidden()
})
