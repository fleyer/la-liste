import { expect, test, type Page } from '@playwright/test'
import { addItem, createList, login, newGroup, openOptions, setQty, setTargetGroup } from './helpers'

async function setup(page: Page) {
  await login(page); await createList(page, 'Courses')
  await newGroup(page, 'Lasagnes')
  const g = page.getByTestId('group').filter({ hasText: 'Lasagnes' })
  await g.getByTestId('group-add-item').click()
  await g.getByTestId('group-item-name').fill('Pâtes')
  await g.getByTestId('group-item-submit').click()
  await setTargetGroup(page, 'Divers') // le groupe créé est sélectionné par défaut
  await addItem(page, 'Lait')
}

test('en vue « À acheter », plus de création : le champ devient une simple recherche', async ({ page }) => {
  await setup(page)
  await expect(page.getByTestId('add-submit')).toBeVisible()
  await openOptions(page)
  await expect(page.getByTestId('qty-tag')).toBeVisible()
  await expect(page.getByTestId('group-tag')).toBeVisible()
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('omni')).toHaveAttribute('placeholder', 'Rechercher un article…')
  await expect(page.getByTestId('add-submit')).toHaveCount(0)
  await expect(page.getByTestId('qty-tag')).toHaveCount(0)
  await expect(page.getByTestId('group-tag')).toHaveCount(0)
  await expect(page.getByTestId('target-group')).toHaveCount(0)
  await expect(page.getByTestId('group-add-item')).toHaveCount(0)
  await page.getByTestId('omni').fill('nouvel article')
  await expect(page.getByTestId('suggestions')).toHaveCount(0) // ni suggestions ni « Créer »
  await page.getByTestId('omni').press('Enter')
  await page.getByTestId('filter-all').click()
  await page.getByTestId('omni').fill('')
  await expect(page.getByTestId('item-name').filter({ hasText: 'nouvel article' })).toHaveCount(0)
  await expect(page.getByTestId('group-add-item').first()).toBeVisible()
})

test('le bouton Grouper/Dégrouper n\'existe qu\'en vue « À acheter »', async ({ page }) => {
  await setup(page)
  await expect(page.getByTestId('toggle-grouped')).toHaveCount(0)
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('toggle-grouped')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('toggle-grouped')).toHaveText('Grouper par recette')
})

test('le bouton n\'est pas dans le groupe de boutons du sélecteur de vue', async ({ page }) => {
  await setup(page)
  await page.getByTestId('filter-todo').click()
  await expect(page.getByRole('group', { name: 'Affichage' }).getByTestId('toggle-grouped')).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Affichage' }).getByRole('button')).toHaveCount(2)
})

test('dégrouper : liste plate sans en-têtes, avec le nom du groupe en étiquette', async ({ page }) => {
  await setup(page)
  await page.getByTestId('filter-todo').click()
  await expect(page.getByTestId('group-title')).toHaveCount(2) // Lasagnes + Divers
  await page.getByTestId('toggle-grouped').click()
  await expect(page.getByTestId('toggle-grouped')).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByTestId('group-title')).toHaveCount(0)
  await expect(page.getByTestId('item')).toHaveCount(2)
  await expect(page.getByTestId('item').filter({ hasText: 'Pâtes' }).getByTestId('item-group')).toHaveText('Lasagnes')
  await expect(page.getByTestId('item').filter({ hasText: 'Lait' }).getByTestId('item-group')).toHaveCount(0)
  // cocher sort l'article de la liste principale (il passe dans « Pris »), y compris en vue plate
  await page.getByTestId('item').filter({ hasText: 'Pâtes' }).getByTestId('item-check').click()
  await expect(page.getByTestId('group').getByTestId('item')).toHaveCount(1)
  await expect(page.getByTestId('taken').getByTestId('item')).toHaveCount(1)
  await page.getByTestId('toggle-grouped').click()
  await expect(page.getByTestId('group-title')).toHaveCount(1)
})

test('le choix groupé/dégroupé est mémorisé par liste, la vue « Tout » reste groupée', async ({ page }) => {
  await setup(page)
  await page.getByTestId('filter-todo').click()
  await page.getByTestId('toggle-grouped').click()
  await page.reload()
  await expect(page.getByTestId('toggle-grouped')).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByTestId('group-title')).toHaveCount(0)
  await page.getByTestId('filter-all').click()
  await expect(page.getByTestId('group-title').first()).toBeVisible() // en-têtes visibles en vue Tout
})

test('la recherche fonctionne en vue dégroupée', async ({ page }) => {
  await setup(page)
  await page.getByTestId('filter-todo').click()
  await page.getByTestId('toggle-grouped').click()
  await page.getByTestId('omni').fill('pate')
  await expect(page.getByTestId('item')).toHaveCount(1)
})

test('recherche : cocher / décocher un groupe depuis les propositions', async ({ page }) => {
  await setup(page)
  await page.getByTestId('omni').fill('lasag')
  const opt = page.getByTestId('group-check-option')
  await expect(opt).toHaveCount(1)
  await expect(opt).toContainText('Tout cocher « Lasagnes »')
  await expect(opt).toContainText('0/1')
  await expect(page.getByTestId('item')).toHaveCount(1)
  await opt.click()
  await expect(page.getByTestId('item')).toHaveClass(/checked/)
  await expect(page.getByTestId('omni')).toHaveValue('lasag') // texte conservé
  await page.getByTestId('omni').press('ArrowDown')
  await expect(page.getByTestId('group-check-option')).toContainText('Tout décocher « Lasagnes »')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('item')).not.toHaveClass(/checked/)
  await expect(page.getByTestId('item')).toHaveCount(1)
})

test('recherche : Entrée sans proposition active ne coche rien ; rien sans texte', async ({ page }) => {
  await setup(page)
  await page.getByTestId('omni').fill('lasag')
  await page.getByTestId('omni').press('Enter') // comportement spec 12 : crée l'article « lasag », ne coche rien
  await expect(page.getByTestId('stats')).toHaveText('3 à prendre sur 3')
  await page.getByTestId('omni').fill('')
  await expect(page.getByTestId('group-check-option')).toHaveCount(0)
})

test('recherche en vue « À acheter » : propositions de groupes seules, les articles passent dans « Pris »', async ({ page }) => {
  await setup(page)
  await page.getByTestId('filter-todo').click()
  await page.getByTestId('omni').fill('lasag')
  await expect(page.getByTestId('suggestion')).toHaveCount(0)
  await expect(page.getByTestId('create-option')).toHaveCount(0)
  await page.getByTestId('group-check-option').click()
  await expect(page.getByTestId('taken').getByTestId('item')).toContainText('Pâtes')
  await page.getByTestId('omni').press('ArrowDown')
  await expect(page.getByTestId('group-check-option')).toContainText('Tout décocher')
  await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('taken')).toHaveCount(0)
})
