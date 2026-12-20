// Génère les icônes PNG depuis un SVG via Chromium (Playwright). Usage : node scripts/gen-icons.mjs
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'

const glyph = `<g fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"><path d="M110 150h56l44 170h184l36-120H186"/></g><circle cx="238" cy="378" r="26" fill="#fff"/><circle cx="378" cy="378" r="26" fill="#fff"/>`
// any : fond arrondi ; maskable : fond plein + glyphe réduit dans la zone de sécurité (80 %)
const any = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#16a34a"/>${glyph}</svg>`
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#16a34a"/><g transform="translate(76.8 76.8) scale(.7)">${glyph}</g></svg>`
const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#16a34a"/>${glyph}</svg>`

const targets = [
  ['public/icons/icon-192.png', any, 192],
  ['public/icons/icon-512.png', any, 512],
  ['public/icons/maskable-512.png', maskable, 512],
  ['public/icons/apple-touch-icon.png', full, 180],
]
const browser = await chromium.launch()
const page = await browser.newPage()
for (const [file, svg, size] of targets) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
  writeFileSync(file, await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }))
}
await browser.close()
console.log('icons ok')
