<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useAuth } from '@/stores/auth'
import { useNetwork } from '@/stores/network'
import { applyTheme, currentTheme, storedTheme, type Theme } from '@/lib/theme'
import { useRoute, useRouter } from 'vue-router'
const auth = useAuth(); const router = useRouter(); const route = useRoute()
const network = useNetwork()
async function out() {
  if (network.pending && !confirm(`${network.pending} modification(s) non synchronisée(s) seront perdues. Se déconnecter quand même ?`)) return
  await auth.signOut(); await router.replace('/login') }

// thème affiché : choix mémorisé, sinon réglage du système (suivi en direct tant qu'aucun choix n'est fait)
const theme = ref<Theme>(currentTheme())
const toggleTheme = () => { theme.value = theme.value === 'dark' ? 'light' : 'dark'; applyTheme(theme.value) }
const themeLabel = computed(() => (theme.value === 'dark' ? '🌙 Sombre' : '☀️ Clair'))
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
const onSystem = () => { if (!storedTheme()) theme.value = currentTheme() }

// nom et déconnexion sont repliés dans un menu ☰ (sur tous les écrans, voir style.css)
const open = ref(false)
const who = ref<HTMLElement | null>(null)
watch(() => route.fullPath, () => { open.value = false })
const onPointer = (e: Event) => { if (!who.value?.contains(e.target as Node)) open.value = false }
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
onMounted(() => { media?.addEventListener('change', onSystem); document.addEventListener('pointerdown', onPointer); document.addEventListener('keydown', onKey) })
onUnmounted(() => { media?.removeEventListener('change', onSystem); document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); if (doneTimer) clearTimeout(doneTimer) })

// synchronisation : le ☰ devient une icône qui tourne (bleu), puis reste un instant en vert une fois terminé, sans décaler la mise en page
const sync = ref<'idle' | 'syncing' | 'done'>('idle')
let doneTimer: ReturnType<typeof setTimeout> | null = null
watch(() => network.online && (network.syncing || network.pending > 0), (active) => {
  if (doneTimer) { clearTimeout(doneTimer); doneTimer = null }
  if (active) sync.value = 'syncing'
  else if (sync.value === 'syncing' && network.online && !network.pending) { // terminé (et non interrompu par une coupure)
    sync.value = 'done'
    doneTimer = setTimeout(() => { sync.value = 'idle'; doneTimer = null }, 1500)
  } else sync.value = 'idle'
})
const syncLabel = () => (sync.value === 'syncing' ? 'Synchronisation…' : sync.value === 'done' ? 'Synchronisé' : '')
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="brand">🛒 Courses</RouterLink>
    <!-- connecté : l'interrupteur est dans le menu ☰ ; sinon (écran de connexion) il reste dans l'en-tête -->
    <button v-if="!auth.user && !auth.loading" class="toggle-pill theme-toggle" :class="{ on: theme === 'dark' }" role="switch" :aria-checked="theme === 'dark'"
      aria-label="Thème sombre" data-testid="theme-toggle" @click="toggleTheme">{{ themeLabel }}<span class="dot"></span></button>
    <div v-if="auth.user" ref="who" class="who">
      <button class="menu-toggle" aria-label="Menu du compte" aria-controls="account-menu" :aria-expanded="open"
        data-testid="menu-toggle" @click="open = !open">
        <span class="ico" aria-hidden="true">
          <svg v-if="sync !== 'idle'" class="sync" :class="sync === 'syncing' ? 'spin' : 'done'" :data-testid="sync === 'syncing' ? 'syncing' : 'sync-done'"
            viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" />
          </svg>
          <template v-else>☰</template>
        </span>
        <span class="sr-only" role="status">{{ syncLabel() }}</span>
      </button>
      <div id="account-menu" class="account" :class="{ open }">
        <img v-if="auth.user.avatar_url" :src="auth.user.avatar_url" alt="" referrerpolicy="no-referrer" />
        <span data-testid="user-name">{{ auth.user.name }}</span>
        <button class="toggle-pill menu-theme" :class="{ on: theme === 'dark' }" role="switch" :aria-checked="theme === 'dark'"
          aria-label="Thème sombre" data-testid="theme-toggle" @click="toggleTheme">{{ themeLabel }}<span class="dot"></span></button>
        <button data-testid="logout" @click="out">Déconnexion</button>
      </div>
    </div>
    <!-- réserve la place du ☰ pendant la lecture de la session : sinon l'interrupteur de thème se décale à son apparition -->
    <div v-else-if="auth.loading" class="who" style="visibility:hidden" aria-hidden="true">
      <button class="menu-toggle" tabindex="-1" disabled><span class="ico">☰</span></button>
    </div>
  </header>
</template>
