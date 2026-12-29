import { expect, test } from '@playwright/test'
import { addItem, createList, login, newGroup } from './helpers'

const row = (page: import('@playwright/test').Page, name: string) => page.getByTestId('item').filter({ hasText: name })

test('hors ligne : cocher, ajouter, supprimer, puis resynchronisation au retour du réseau', async ({ page, context }) => {
  await login(page)
  await createList(page, 'Semaine')
  await addItem(page, 'Lait'); await addItem(page, 'Pain')

  await context.setOffline(true)
  await expect(page.getByTestId('offline-banner')).toBeVisible()
  await row(page, 'Lait').getByTestId('item-check').check()
  await addItem(page, 'Oeufs')
  await row(page, 'Pain').getByTestId('item-menu').click()
  await row(page, 'Pain').getByTestId('item-delete').click()
  await expect(row(page, 'Pain')).toHaveCount(0)
  await expect(page.getByTestId('pending-count')).toContainText('modification')

  await context.setOffline(false)
  await expect(page.getByTestId('offline-banner')).toBeHidden()
  await expect(page.getByTestId('pending-count')).toBeHidden()
  await expect(page.getByTestId('sync-done')).toBeVisible() // fin de synchro : icône verte dans le menu, puis retour au ☰
  await expect(page.getByTestId('sync-done')).toBeHidden()
  await expect(page.getByTestId('menu-toggle')).toHaveText('☰')

  await page.reload() // état relu depuis le « serveur » : tout a été synchronisé
  await expect(row(page, 'Lait').getByTestId('item-check')).toBeChecked()
  await expect(row(page, 'Oeufs')).toBeVisible()
  await expect(row(page, 'Pain')).toHaveCount(0)
})

test('hors ligne : les listes et leurs articles se lisent depuis l\'instantané', async ({ page, context }) => {
  await login(page)
  await createList(page, 'Semaine')
  await addItem(page, 'Lait')
  await page.getByRole('link', { name: '← Listes' }).click()
  await expect(page.getByTestId('list-card')).toHaveCount(1)

  await context.setOffline(true)
  await page.getByTestId('list-card').click() // navigation interne : relecture depuis l'instantané
  await expect(page.getByTestId('offline-banner')).toBeVisible()
  await expect(row(page, 'Lait')).toBeVisible()
  await page.getByRole('link', { name: '← Listes' }).click()
  await expect(page.getByTestId('list-card')).toContainText('Semaine')
})

test('hors ligne : création de liste, partage et renommage sont désactivés', async ({ page, context }) => {
  await login(page)
  await createList(page, 'Semaine')
  await context.setOffline(true)
  await expect(page.getByTestId('offline-banner')).toBeVisible()
  await page.getByTestId('list-menu').click()
  await expect(page.getByTestId('open-share')).toBeDisabled()
  await expect(page.getByTestId('rename')).toBeDisabled()
  await page.getByRole('link', { name: '← Listes' }).click()
  await expect(page.getByTestId('new-list-toggle')).toBeDisabled()
  await page.getByTestId('list-menu').click()
  await expect(page.getByTestId('delete-list')).toBeDisabled()
  await context.setOffline(false)
  await expect(page.getByTestId('new-list-toggle')).toBeEnabled()
})

test('hors ligne : un groupe et son article créés hors ligne arrivent liés', async ({ page, context }) => {
  await login(page)
  await createList(page, 'Semaine')
  await context.setOffline(true)
  await newGroup(page, 'Lasagnes')
  await addItem(page, 'Pâtes')
  await context.setOffline(false)
  await expect(page.getByTestId('pending-count')).toBeHidden()
  await page.reload()
  const group = page.getByTestId('group').filter({ has: page.getByTestId('group-title').filter({ hasText: 'Lasagnes' }) })
  await expect(group.getByTestId('item-name')).toHaveText('Pâtes')
})

test('déconnexion avec des modifications en attente : confirmation', async ({ page, context }) => {
  await login(page)
  await createList(page, 'Semaine')
  await context.setOffline(true)
  await addItem(page, 'Lait')
  await page.getByTestId('menu-toggle').click()
  let message = ''
  page.once('dialog', (d) => { message = d.message(); void d.dismiss() })
  await page.getByTestId('logout').click()
  expect(message).toContain('non synchronisée')
  await expect(row(page, 'Lait')).toBeVisible() // annulé : toujours connecté
})
