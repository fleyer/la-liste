<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'

const auth = useAuth(); const route = useRoute(); const router = useRouter()
const error = ref('')
async function go() {
  try {
    // mémorise la destination : l'OAuth Google quitte la page
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    sessionStorage.setItem('post-login', redirect)
    await auth.signIn()
    if (auth.user) {
      sessionStorage.removeItem('post-login')
      await router.replace(redirect)
    }
  } catch (e) { error.value = (e as Error).message }
}
</script>

<template>
  <main class="center">
    <h1>🛒 Liste de courses</h1>
    <p class="muted">Créez, partagez et cochez vos courses en temps réel.</p>
    <button class="primary" data-testid="login" @click="go">Continuer avec Google</button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </main>
</template>
