import { expect, test, type Page } from '@playwright/test'

async function askCode(page: Page, email = 'moi@test.fr') {
  await page.getByTestId('email-input').fill(email)
  await page.getByTestId('email-submit').click()
}

test('connexion par code à 6 chiffres', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('login')).toBeVisible() // Google visible
  await askCode(page)
  await expect(page.getByTestId('email-sent')).toContainText('moi@test.fr')
  await expect(page.getByTestId('resend')).toBeDisabled()
  await page.getByTestId('code-input').fill('123456') // validation automatique
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
})

test('code collé avec espaces', async ({ page }) => {
  await page.goto('/')
  await askCode(page)
  await page.getByTestId('code-input').fill('123 456')
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
})

test('e-mail invalide : erreur, pas d\'étape code', async ({ page }) => {
  await page.goto('/')
  await askCode(page, 'pas-un-email')
  await expect(page.getByTestId('email-error')).toHaveText('Adresse e-mail invalide.')
  await expect(page.getByTestId('code-input')).toHaveCount(0)
})

test('code incorrect puis expiré', async ({ page }) => {
  await page.goto('/')
  await askCode(page)
  await page.getByTestId('code-input').fill('654321')
  await expect(page.getByTestId('code-error')).toHaveText('Code incorrect.')
  await expect(page.getByTestId('code-input')).toHaveValue('')
  await page.getByTestId('code-input').fill('000000')
  await expect(page.getByTestId('code-error')).toContainText('expiré')
  await expect(page.getByTestId('login')).toHaveCount(0) // toujours non connecté
})

test('limite d\'envoi atteinte', async ({ page }) => {
  await page.goto('/')
  await askCode(page, 'ratelimit@test.fr')
  await expect(page.getByTestId('email-error')).toContainText('Trop de demandes')
})

test('changer d\'e-mail', async ({ page }) => {
  await page.goto('/')
  await askCode(page)
  await page.getByTestId('change-email').click()
  await expect(page.getByTestId('email-input')).toBeVisible()
})

test('retour sur /join/:code après connexion par code', async ({ page }) => {
  await page.goto('/#/join/demo-code')
  await askCode(page)
  await page.getByTestId('code-input').fill('123456')
  await expect(page.getByTestId('list-title')).toHaveText('Liste de Alex')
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
