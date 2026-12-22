/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  base: './',
  plugins: [
    vue(),
    {
      // liste des fichiers du build, lue par public/sw.js pour tout mettre en cache (écrans chargés à la demande compris)
      name: 'precache-manifest',
      apply: 'build',
      generateBundle(_, bundle) {
        const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html')
        this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files) })
      },
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
    env: { VITE_MOCK: '1' },
  },
})
