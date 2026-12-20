import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { parseAuthUrlError } from './lib/authErrors'
import './style.css'

// Supabase renvoie les erreurs de lien (#error=…&error_code=otp_expired) dans le hash, qui est aussi celui du routeur.
const urlError = parseAuthUrlError(location.hash, location.search)
if (urlError) {
  sessionStorage.setItem('auth-url-error', urlError)
  history.replaceState(null, '', location.pathname + '#/login')
}

createApp(App).use(createPinia()).use(router).mount('#app')

// Service worker : production uniquement (évite de mettre en cache le dev server).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}
