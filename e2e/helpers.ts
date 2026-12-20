import { expect, type Page } from '@playwright/test'

export async function login(page: Page) {
  await page.goto('/')
  await page.getByTestId('login').click()
  await expect(page.getByRole('heading', { name: 'Mes listes' })).toBeVisible()
}

export async function createList(page: Page, name: string) {
  await page.getByTestId('new-list-name').fill(name)
  await page.getByTestId('create-list').click()
  await expect(page.getByTestId('list-title')).toHaveText(name)
}

export async function addItem(page: Page, name: string, qty = '') {
  await page.getByTestId('add-name').fill(name)
  if (qty) await page.getByTestId('add-qty').fill(qty)
  await page.getByTestId('add-submit').click()
  await expect(page.getByTestId('item-name').filter({ hasText: name })).toBeVisible()
}
