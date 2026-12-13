import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', name: 'inicio', component: HomeView },
    {
      path: '/chamada/prova',
      name: 'chamada-prova',
      component: () => import('@/views/ChamadaProvaView.vue'),
    },
    {
      path: '/chamadas/lixeira',
      name: 'lixeira',
      component: () => import('@/views/LixeiraView.vue'),
    },
    {
      path: '/chamada/:turmaId/semana',
      name: 'chamada-semana',
      component: () => import('@/views/ChamadaSemanaView.vue'),
      props: (rota) => ({
        turmaId: String(rota.params.turmaId),
        semana: typeof rota.query.semana === 'string' ? rota.query.semana : undefined,
      }),
    },
    {
      path: '/chamada/:turmaId',
      name: 'chamada',
      component: () => import('@/views/ChamadaView.vue'),
      props: (rota) => ({
        turmaId: String(rota.params.turmaId),
        data: typeof rota.query.data === 'string' ? rota.query.data : undefined,
      }),
    },
    {
      path: '/turma/:turmaId/frequencia',
      name: 'frequencia',
      component: () => import('@/views/FrequenciaView.vue'),
      props: true,
    },
    { path: '/notas', name: 'notas', component: () => import('@/views/NotasView.vue') },
    { path: '/relatorios', name: 'relatorios', component: () => import('@/views/RelatoriosView.vue') },
    { path: '/relatorios/diario', name: 'diario', component: () => import('@/views/DiarioView.vue') },
    {
      path: '/relatorios/diario-de-classe',
      name: 'diario-de-classe',
      component: () => import('@/views/FichaView.vue'),
    },
    { path: '/escolas', name: 'escolas', component: () => import('@/views/EscolasView.vue') },
    {
      path: '/escolas/:id',
      name: 'escola',
      component: () => import('@/views/EscolaView.vue'),
      props: true,
    },
    { path: '/importar', name: 'importar', component: () => import('@/views/ImportarView.vue') },
    { path: '/ano-letivo', name: 'ano-letivo', component: () => import('@/views/AnoLetivoView.vue') },
    { path: '/configuracoes', name: 'configuracoes', component: () => import('@/views/ConfiguracoesView.vue') },
    {
      path: '/configuracoes/notas',
      name: 'config-notas',
      component: () => import('@/views/ConfigNotasView.vue'),
    },
    {
      path: '/:caminho(.*)*',
      name: 'nao-encontrado',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
})

export default router
