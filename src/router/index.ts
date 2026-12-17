import { createRouter, createWebHistory } from 'vue-router'
import FichaView from '@/views/FichaView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', name: 'diario-de-classe', component: FichaView },
    { path: '/:caminho(.*)*', redirect: '/' },
  ],
})

export default router
