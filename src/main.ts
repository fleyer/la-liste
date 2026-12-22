import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { parseAuthUrlError } from './lib/authErrors'
import { setupPwa } from './lib/pwaUpdate'
import './style.css'

// Supabase renvoie les erreurs de lien (#error=…&error_code=otp_expired) dans le hash, qui est aussi celui du routeur.
const urlError = parseAuthUrlError(location.hash, location.search)
if (urlError) {
  sessionStorage.setItem('auth-url-error', urlError)
  history.replaceState(null, '', location.pathname + '#/login')
}

createApp(App).use(createPinia()).use(router).mount('#app')

setupPwa() // service worker : production uniquement
