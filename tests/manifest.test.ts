import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))

describe('manifest PWA', () => {
  it('champs obligatoires', () => {
    expect(manifest.name).toBeTruthy()
    expect(manifest.short_name).toBeTruthy()
    expect(manifest.display).toBe('standalone')
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i)
  })
  it('start_url et scope relatifs (sous-chemin GitHub Pages)', () => {
    expect(manifest.start_url.startsWith('/')).toBe(false)
    expect(manifest.scope.startsWith('/')).toBe(false)
  })
  it('icônes 192, 512 et maskable présentes sur disque', () => {
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes)
    expect(sizes).toContain('192x192')
    expect(sizes).toContain('512x512')
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true)
    for (const i of manifest.icons) expect(existsSync(`public/${i.src}`)).toBe(true)
  })
  it('index.html référence le manifest et theme-color', () => {
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain('rel="manifest"')
    expect(html).toContain('name="theme-color"')
  })
})
