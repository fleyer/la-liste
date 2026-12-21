import { createRouter, createWebHashHistory } from 'vue-router'
import { useAuth } from '@/stores/auth'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/login', component: () => import('@/views/LoginView.vue'), meta: { public: true } },
    ...(import.meta.env.VITE_MOCK === '1' ? [{ path: '/auth/mock', component: () => import('@/views/MockMagicLink.vue'), meta: { public: true } }] : []), // condition en ligne : sinon le chunk est généré au build
    { path: '/', component: () => import('@/views/HomeView.vue') },
    { path: '/join/:code', component: () => import('@/views/JoinView.vue'), props: true },
    { path: '/list/:id', component: () => import('@/views/ListView.vue'), props: true },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuth()
  await auth.init()
  if (auth.user) {
    // retour du lien e-mail : reprendre la destination mémorisée avant de quitter la page
    const dest = localStorage.getItem('post-login')
    if (dest) {
      localStorage.removeItem('post-login')
      if (dest !== to.fullPath) return dest
    }
    if (to.path === '/login') return '/'
    return
  }
  if (!to.meta.public) return { path: '/login', query: { redirect: to.fullPath } }
})
