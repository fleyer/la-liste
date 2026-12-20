<script setup lang="ts">
import { useAuth } from '@/stores/auth'
import { useRouter } from 'vue-router'
const auth = useAuth(); const router = useRouter()
async function out() { await auth.signOut(); await router.replace('/login') }
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="brand">🛒 Courses</RouterLink>
    <span v-if="auth.user" class="who">
      <img v-if="auth.user.avatar_url" :src="auth.user.avatar_url" alt="" referrerpolicy="no-referrer" />
      <span data-testid="user-name">{{ auth.user.name }}</span>
      <button data-testid="logout" @click="out">Déconnexion</button>
    </span>
  </header>
</template>
