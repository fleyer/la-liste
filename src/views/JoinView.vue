<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { repo } from '@/lib'

const props = defineProps<{ code: string }>()
const router = useRouter()
const error = ref('')
onMounted(async () => {
  try { await router.replace(`/list/${await repo.joinList(props.code)}`) }
  catch { error.value = "Ce lien d'invitation n'est pas valide ou a expiré." }
})
</script>

<template>
  <main class="center">
    <p v-if="!error" class="muted">Ajout à la liste…</p>
    <template v-else>
      <p class="error" role="alert" data-testid="join-error">{{ error }}</p>
      <RouterLink to="/">Retour aux listes</RouterLink>
    </template>
  </main>
</template>
