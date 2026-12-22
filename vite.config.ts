/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  base: './',
  plugins: [
    vue(),
    VitePWA({
      // le manifest reste dans public/manifest.webmanifest (lié dans index.html, vérifié par les tests)
      manifest: false,
      registerType: 'prompt', // nouvelle version : installée en arrière-plan, activée quand l'utilisateur le décide (UpdatePrompt)
      injectRegister: false, // enregistrement dans main.ts (production uniquement)
      workbox: {
        // toute la coquille, écrans chargés à la demande compris : l'app s'ouvre hors ligne
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // pas de runtimeCaching : les requêtes Supabase (autre origine) ne sont jamais mises en cache
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
    env: { VITE_MOCK: '1' },
  },
})
