import { expect, test } from '@playwright/test'
import { addItem, createList, login } from './helpers'

test('cocher pendant la synchro : la case ne change plus d\'état', async ({ page }) => {
  await login(page)
  await createList(page, 'Semaine')
  await addItem(page, 'Lait')
  await expect(page.getByTestId('sync-done')).toBeVisible()

  await page.evaluate(() => localStorage.setItem('mock-latency', '1500')) // serveur lent
  await page.reload()
  const box = page.getByTestId('item').filter({ hasText: 'Lait' }).getByTestId('item-check')
  await expect(box).toBeVisible() // instantané affiché, relecture en cours
  await box.check()
  // relève chaque changement d'état pendant la relecture, l'envoi différé et la relecture suivante
  const states = await box.evaluate((el: HTMLInputElement) => new Promise<boolean[]>((done) => {
    const seen = [el.checked]
    const timer = setInterval(() => { if (el.checked !== seen.at(-1)) seen.push(el.checked) }, 20)
    setTimeout(() => { clearInterval(timer); done(seen) }, 9000)
  }))
  expect(states).toEqual([true])
  await expect(page.getByTestId('pending-count')).toBeHidden()
})
