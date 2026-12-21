<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
import { useEmailLogin } from '@/lib/emailLogin'
import { AUTH_MESSAGES, type AuthErrorCode } from '@/lib/authErrors'

const auth = useAuth(); const route = useRoute(); const router = useRouter()
const notice = ref('')
const redirect = computed(() => (typeof route.query.redirect === 'string' ? route.query.redirect : '/'))

// mémorise la destination : le lien e-mail quitte la page et peut s'ouvrir dans un nouvel onglet
const mail = useEmailLogin(async (email) => {
  localStorage.setItem('post-login', redirect.value)
  await auth.requestEmailLogin(email)
})
// lien ouvert dans un autre onglet : celui-ci reçoit la session et quitte l'écran de connexion
watch(() => auth.user, (user) => { if (user) void router.replace(redirect.value) })

onMounted(() => {
  const urlErr = sessionStorage.getItem('auth-url-error') as AuthErrorCode | null
  sessionStorage.removeItem('auth-url-error')
  if (urlErr) notice.value = urlErr === 'expired' ? "Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien." : AUTH_MESSAGES.other
  else if (auth.linkError === 'wrong-browser')
    notice.value = "Ouvrez le lien dans le navigateur où vous l'avez demandé."
})
</script>

<template>
  <main class="center">
    <h1>🛒 Liste de courses</h1>
    <p class="muted">Créez, partagez et cochez vos courses en temps réel.</p>
    <p v-if="notice" class="error" role="alert" data-testid="login-notice">{{ notice }}</p>

    <template v-if="mail.step.value === 'email'">
      <form class="stack" novalidate @submit.prevent="mail.submitEmail()">
        <input v-model="mail.email.value" type="email" inputmode="email" autocomplete="email" placeholder="vous@exemple.fr"
          aria-label="Adresse e-mail" data-testid="email-input" />
        <button class="primary wide" :disabled="mail.busy.value" data-testid="email-submit">Recevoir un lien</button>
      </form>
      <p v-if="mail.error.value" class="error" role="alert" data-testid="email-error">{{ mail.error.value }}</p>
    </template>

    <template v-else>
      <p data-testid="email-sent">Un lien de connexion a été envoyé à <strong>{{ mail.email.value }}</strong>.</p>
      <p class="muted">Ouvrez-le dans ce même navigateur.</p>
      <p v-if="mail.error.value" class="error" role="alert" data-testid="email-error">{{ mail.error.value }}</p>
      <div class="row center-row">
        <button :disabled="!mail.canResend.value" data-testid="resend" @click="mail.resend()">
          {{ mail.cooldown.value > 0 ? `Renvoyer (${mail.cooldown.value} s)` : 'Renvoyer le lien' }}
        </button>
        <button data-testid="change-email" @click="mail.changeEmail()">Changer d'e-mail</button>
      </div>
    </template>
  </main>
</template>
