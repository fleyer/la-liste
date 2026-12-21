import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, currentTheme, storedTheme } from '../src/lib/theme'

describe('theme', () => {
  beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute('data-theme') })

  it('storedTheme : absent ou invalide → null', () => {
    expect(storedTheme()).toBeNull()
    localStorage.setItem('theme', 'blue')
    expect(storedTheme()).toBeNull()
  })
  it('currentTheme : le choix mémorisé prime sur le système', () => {
    localStorage.setItem('theme', 'dark')
    expect(currentTheme()).toBe('dark')
    localStorage.setItem('theme', 'light')
    expect(currentTheme()).toBe('light')
  })
  it('currentTheme : sans choix, suit le système', () => {
    const sys = (dark: boolean) => { (globalThis as any).matchMedia = () => ({ matches: dark }) }
    sys(true); expect(currentTheme()).toBe('dark')
    sys(false); expect(currentTheme()).toBe('light')
  })
  it('applyTheme : attribut + stockage', () => {
    applyTheme('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(storedTheme()).toBe('dark')
  })
})
