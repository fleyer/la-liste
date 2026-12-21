<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useAuth } from '@/stores/auth'
import { useRoute, useRouter } from 'vue-router'
const auth = useAuth(); const router = useRouter(); const route = useRoute()
async function out() { await auth.signOut(); await router.replace('/login') }

// petit écran : nom et déconnexion sont repliés dans un menu (affichés en ligne sinon, voir style.css)
const open = ref(false)
const who = ref<HTMLElement | null>(null)
watch(() => route.fullPath, () => { open.value = false })
const onPointer = (e: Event) => { if (!who.value?.contains(e.target as Node)) open.value = false }
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
onMounted(() => { document.addEventListener('pointerdown', onPointer); document.addEventListener('keydown', onKey) })
onUnmounted(() => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) })
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="brand">🛒 Courses</RouterLink>
    <div v-if="auth.user" ref="who" class="who">
      <button class="menu-toggle" aria-label="Menu du compte" aria-controls="account-menu" :aria-expanded="open"
        data-testid="menu-toggle" @click="open = !open">☰</button>
      <div id="account-menu" class="account" :class="{ open }">
        <img v-if="auth.user.avatar_url" :src="auth.user.avatar_url" alt="" referrerpolicy="no-referrer" />
        <span data-testid="user-name">{{ auth.user.name }}</span>
        <button data-testid="logout" @click="out">Déconnexion</button>
      </div>
    </div>
  </header>
</template>
