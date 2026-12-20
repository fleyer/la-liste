<script setup lang="ts">
// Mode mock uniquement : simule le clic sur le lien de l'e-mail (équivalent d'un lien magique valide).
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
const auth = useAuth(); const router = useRouter()
onMounted(async () => {
  await auth.verifyEmailCode('mock@test.com', '123456')
  await router.replace('/')
})
</script>
<template><p class="center muted">Connexion…</p></template>
