import { expect, type Page } from '@playwright/test'

/** Depuis l'écran de connexion : e-mail puis clic (simulé) sur le lien. */
export async function signIn(page: Page) {
  await page.getByTestId('email-input').fill('moi@test.fr')
  await page.getByTestId('email-submit').click()
  await expect(page.getByTestId('email-sent')).toBeVisible()
  await page.goto('/#/auth/mock')
}

export async function login(page: Page) {
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
}

export async function createList(page: Page, name: string) {
  await page.getByTestId('new-list-toggle').click()
  await page.getByTestId('new-list-name').fill(name)
  await page.getByTestId('create-list').click()
  const card = page.getByTestId('list-card').filter({ hasText: name })
  await expect(card.getByTestId('new-badge')).toBeVisible() // créée, sans navigation automatique
  await card.getByRole('link').click()
  await expect(page.getByTestId('list-title')).toHaveText(name)
}

export async function addItem(page: Page, name: string, qty = '') {
  await page.getByTestId('omni').fill(name)
  if (qty) { await setQty(page, qty); await page.getByTestId('add-submit').click() }
  else await page.getByTestId('omni').press('Enter')
  await expect(page.getByTestId('item-name').filter({ hasText: name })).toBeVisible()
}

/** Ouvre la ligne d'options (quantité, groupe) sous le champ : le « ＋ » de la ligne de recherche. */
export async function openOptions(page: Page) {
  if (!(await page.getByTestId('add-options').isVisible())) await page.getByTestId('add-submit').click()
  await expect(page.getByTestId('add-options')).toBeVisible()
}

/** Saisit la quantité via le tag « Qté ». */
export async function setQty(page: Page, qty: string) {
  await openOptions(page)
  await page.getByTestId('qty-tag').click()
  await page.getByTestId('add-qty').fill(qty)
  await page.getByTestId('add-qty').press('Enter')
}

/** Choisit le groupe cible via le tag « Groupe ». */
export async function setTargetGroup(page: Page, label: string) {
  await openOptions(page)
  await page.getByTestId('group-tag').click()
  await page.getByTestId('target-group').fill(label)
  await page.getByTestId('suggestion').filter({ hasText: label }).first().click()
  await expect(page.getByTestId('group-tag')).toContainText(label)
}

/** Crée un groupe depuis le tag « Groupe » (champ de recherche → « Créer le groupe ») ; il devient la cible des prochains ajouts. */
export async function newGroup(page: Page, name: string) {
  await openOptions(page)
  await page.getByTestId('group-tag').click()
  await page.getByTestId('target-group').fill(name)
  await page.getByTestId('create-option').click()
  await expect(page.getByTestId('group-title').filter({ hasText: name })).toBeVisible()
}
