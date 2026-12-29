import { expect, test } from '@playwright/test'
import { addItem, createList, login, signIn } from './helpers'

test('rejoindre une liste via un lien d\'invitation', async ({ page }) => {
  await page.goto('/#/join/demo-code') // non connecté → login → retour sur /join
  await signIn(page)
  await expect(page.getByTestId('list-title')).toHaveText('Liste de Alex')
  await page.getByRole('link', { name: '← Listes' }).click()
  await expect(page.getByTestId('shared-badge')).toBeVisible()
})

test('lien invalide', async ({ page }) => {
  await login(page)
  await page.goto('/#/join/nope')
  await expect(page.getByTestId('join-error')).toBeVisible()
})

test('panneau de partage : lien, membres, régénération', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await login(page)
  await createList(page, 'Partagée')
  await page.getByTestId('list-menu').click()
  await page.getByTestId('open-share').click()
  const before = await page.getByTestId('invite-link').inputValue()
  expect(before).toMatch(/#\/join\/[a-z0-9]+$/)
  await expect(page.getByTestId('member')).toHaveCount(1)
  await page.getByTestId('share').click()
  await expect(page.getByTestId('share-msg')).toHaveText('Lien copié !')
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('regenerate').click()
  await expect(page.getByTestId('invite-link')).not.toHaveValue(before)
})

test('un membre peut quitter une liste partagée, pas la supprimer', async ({ page }) => {
  await login(page)
  await page.goto('/#/join/demo-code')
  await expect(page.getByTestId('list-title')).toBeVisible()
  await addItem(page, 'Pomme')
  await page.getByTestId('list-menu').click()
  await page.getByTestId('open-share').click()
  await expect(page.getByTestId('member')).toHaveCount(2)
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('leave').click()
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
  await expect(page.getByTestId('list-card')).toHaveCount(0)
})

test('la croix ferme le panneau de partage, qu\'on peut rouvrir', async ({ page }) => {
  await login(page)
  await createList(page, 'Fermable')
  await page.getByTestId('list-menu').click()
  await page.getByTestId('open-share').click()
  await expect(page.getByTestId('share-panel')).toBeVisible()
  await page.getByTestId('close-share').click()
  await expect(page.getByTestId('share-panel')).toHaveCount(0)
  await page.getByTestId('list-menu').click()
  await page.getByTestId('open-share').click()
  await expect(page.getByTestId('share-panel')).toBeVisible()
  await expect(page.getByTestId('member')).toHaveCount(1) // se recharge correctement à la réouverture
})
