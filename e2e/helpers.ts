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
  if (qty) await page.getByTestId('add-qty').fill(qty)
  await page.getByTestId('add-submit').click()
  await expect(page.getByTestId('item-name').filter({ hasText: name })).toBeVisible()
}

/** Crée un groupe via le « ＋ » du sélecteur ; le groupe devient la cible des prochains ajouts. */
export async function newGroup(page: Page, name: string) {
  await page.getByTestId('new-group-toggle').click()
  await page.getByTestId('group-name').fill(name)
  await page.getByTestId('group-add').click()
  await expect(page.getByTestId('group-title').filter({ hasText: name })).toBeVisible()
}
