import { expect, test, type Page } from '@playwright/test'

async function askLink(page: Page, email = 'moi@test.fr') {
  await page.getByTestId('email-input').fill(email)
  await page.getByTestId('email-submit').click()
}

test('connexion par lien : la session persiste', async ({ page }) => {
  await page.goto('/')
  await askLink(page)
  await expect(page.getByTestId('email-sent')).toContainText('moi@test.fr')
  await expect(page.getByTestId('resend')).toBeDisabled()
  await page.goto('/#/auth/mock')
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
})

test('e-mail invalide : erreur, pas d\'envoi', async ({ page }) => {
  await page.goto('/')
  await askLink(page, 'pas-un-email')
  await expect(page.getByTestId('email-error')).toHaveText('Adresse e-mail invalide.')
  await expect(page.getByTestId('email-sent')).toHaveCount(0)
})

test('limite d\'envoi atteinte', async ({ page }) => {
  await page.goto('/')
  await askLink(page, 'ratelimit@test.fr')
  await expect(page.getByTestId('email-error')).toContainText('Trop de demandes')
})

test('changer d\'e-mail', async ({ page }) => {
  await page.goto('/')
  await askLink(page)
  await page.getByTestId('change-email').click()
  await expect(page.getByTestId('email-input')).toBeVisible()
})

test('retour sur /join/:code quand le lien s\'ouvre dans un nouvel onglet', async ({ page, context }) => {
  await page.goto('/#/join/demo-code')
  await askLink(page)
  await expect(page.getByTestId('email-sent')).toBeVisible()
  const tab = await context.newPage()
  await tab.goto('/#/auth/mock')
  await expect(tab.getByTestId('list-title')).toHaveText('Liste de Alex')
})

test('lien magique (mock) connecte et ramène à l\'accueil', async ({ page }) => {
  await page.goto('/#/auth/mock')
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
})

test('erreur de lien expiré dans l\'URL → message sur l\'écran de login', async ({ page }) => {
  await page.goto('/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
  await expect(page.getByTestId('login-notice')).toContainText('expiré')
  await expect(page.getByTestId('email-input')).toBeVisible()
})
