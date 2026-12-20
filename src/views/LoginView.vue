<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
import { useEmailLogin } from '@/lib/emailLogin'
import { AUTH_MESSAGES, type AuthErrorCode } from '@/lib/authErrors'

const auth = useAuth(); const route = useRoute(); const router = useRouter()
const googleError = ref('')
const notice = ref('')
const redirect = computed(() => (typeof route.query.redirect === 'string' ? route.query.redirect : '/'))

// mémorise la destination : l'OAuth Google et le lien e-mail quittent la page
const remember = () => sessionStorage.setItem('post-login', redirect.value)

const mail = useEmailLogin(
  {
    request: async (email) => { remember(); await auth.requestEmailLogin(email) },
    verify: (email, code) => auth.verifyEmailCode(email, code),
  },
  async () => { sessionStorage.removeItem('post-login'); await router.replace(redirect.value) },
)

async function google() {
  googleError.value = ''
  try {
    remember()
    await auth.signIn()
    if (auth.user) { sessionStorage.removeItem('post-login'); await router.replace(redirect.value) }
  } catch (e) { googleError.value = (e as Error).message }
}

onMounted(() => {
  const urlErr = sessionStorage.getItem('auth-url-error') as AuthErrorCode | null
  sessionStorage.removeItem('auth-url-error')
  if (urlErr) notice.value = urlErr === 'expired' ? "Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau code." : AUTH_MESSAGES.other
  else if (auth.linkError === 'wrong-browser')
    notice.value = "Ouvrez le lien dans le navigateur où vous l'avez demandé, ou saisissez le code reçu par e-mail."
})
</script>

<template>
  <main class="center">
    <h1>🛒 Liste de courses</h1>
    <p class="muted">Créez, partagez et cochez vos courses en temps réel.</p>
    <p v-if="notice" class="error" role="alert" data-testid="login-notice">{{ notice }}</p>

    <template v-if="mail.step.value === 'email'">
      <button class="primary wide" data-testid="login" @click="google">Continuer avec Google</button>
      <p v-if="googleError" class="error" role="alert">{{ googleError }}</p>
      <p class="or muted">ou</p>
      <form class="stack" novalidate @submit.prevent="mail.submitEmail()">
        <input v-model="mail.email.value" type="email" inputmode="email" autocomplete="email" placeholder="vous@exemple.fr"
          aria-label="Adresse e-mail" data-testid="email-input" />
        <button class="wide" :disabled="mail.busy.value" data-testid="email-submit">Recevoir un code</button>
      </form>
      <p v-if="mail.error.value" class="error" role="alert" data-testid="email-error">{{ mail.error.value }}</p>
    </template>

    <template v-else>
      <p data-testid="email-sent">Un code à 6 chiffres a été envoyé à <strong>{{ mail.email.value }}</strong>.</p>
      <form class="stack" @submit.prevent="mail.verify()">
        <input :value="mail.code.value" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="9"
          placeholder="••••••" aria-label="Code à 6 chiffres" data-testid="code-input" autofocus
          @input="mail.setCode(($event.target as HTMLInputElement).value)" />
        <button class="primary wide" :disabled="mail.busy.value || mail.lock.value > 0" data-testid="code-submit">Valider</button>
      </form>
      <p v-if="mail.error.value" class="error" role="alert" data-testid="code-error">{{ mail.error.value }}</p>
      <p v-if="mail.lock.value > 0" class="muted" data-testid="locked">Nouvel essai possible dans {{ mail.lock.value }} s.</p>
      <p class="muted">Vous pouvez aussi cliquer sur le lien de l'e-mail, depuis ce même navigateur.</p>
      <div class="row center-row">
        <button :disabled="!mail.canResend.value" data-testid="resend" @click="mail.resend()">
          {{ mail.cooldown.value > 0 ? `Renvoyer (${mail.cooldown.value} s)` : 'Renvoyer le code' }}
        </button>
        <button data-testid="change-email" @click="mail.changeEmail()">Changer d'e-mail</button>
      </div>
    </template>
  </main>
</template>
