<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useIdentidadeStore } from '@/stores/identidade'
import Icone, { type NomeIcone } from '@/components/Icone.vue'

const identidade = useIdentidadeStore()
const { rede } = storeToRefs(identidade)

watch(
  () => rede.value.corPrimaria,
  (cor) => document.documentElement.style.setProperty('--cor-primaria', cor),
  { immediate: true },
)
watch(
  () => rede.value.nome,
  (nome) => (document.title = `Chamadas Escolares — ${nome}`),
  { immediate: true },
)

interface ItemMenu {
  rotulo: string
  icone: NomeIcone
  /** Link direto, ou… */
  to?: RouteLocationRaw
  /** …submenu. */
  itens?: { rotulo: string; to: RouteLocationRaw }[]
  /** Rotas (pelo nome) que deixam o item marcado como atual. */
  rotas: string[]
}

const menu: ItemMenu[] = [
  { rotulo: 'Início', icone: 'inicio', to: '/', rotas: ['inicio', 'chamada', 'chamada-semana', 'frequencia'] },
  { rotulo: 'Notas', icone: 'notas', to: '/notas', rotas: ['notas'] },
  {
    rotulo: 'Relatórios',
    icone: 'relatorios',
    rotas: ['relatorios', 'diario', 'diario-de-classe'],
    itens: [
      { rotulo: 'Diário de Classe', to: { name: 'diario-de-classe' } },
      { rotulo: 'Diário de frequência mensal', to: { name: 'diario' } },
      { rotulo: 'Todos os relatórios', to: { name: 'relatorios' } },
    ],
  },
  {
    rotulo: 'Cadastros',
    icone: 'cadastros',
    rotas: ['escolas', 'escola', 'importar'],
    itens: [
      { rotulo: 'Escolas', to: { name: 'escolas' } },
      { rotulo: 'Importar planilha', to: { name: 'importar' } },
    ],
  },
  {
    rotulo: 'Configurações',
    icone: 'configuracoes',
    rotas: ['configuracoes', 'ano-letivo', 'config-notas', 'lixeira'],
    itens: [
      { rotulo: 'Identidade da rede', to: { name: 'configuracoes' } },
      { rotulo: 'Ano letivo', to: { name: 'ano-letivo' } },
      { rotulo: 'Composição das notas', to: { name: 'config-notas' } },
      { rotulo: 'Lixeira de chamadas', to: { name: 'lixeira' } },
    ],
  },
  { rotulo: 'Modo prova', icone: 'prova', to: { name: 'chamada-prova' }, rotas: ['chamada-prova'] },
]

const rota = useRoute()
const router = useRouter()
const ativo = (item: ItemMenu) => item.rotas.includes(String(rota.name))
const atual = (to: RouteLocationRaw) => router.resolve(to).name === rota.name

/** No celular o menu inteiro abre pelo botão "Menu"; no computador, só os submenus. */
const menuAberto = ref(false)
const submenuAberto = ref<string | null>(null)

function fecharTudo() {
  menuAberto.value = false
  submenuAberto.value = null
}
watch(() => rota.fullPath, fecharTudo)

function alternarSubmenu(rotulo: string) {
  submenuAberto.value = submenuAberto.value === rotulo ? null : rotulo
}

const navegacao = ref<HTMLElement | null>(null)
function aoClicarFora(evento: MouseEvent) {
  if (submenuAberto.value && !navegacao.value?.contains(evento.target as Node)) submenuAberto.value = null
}
function aoTeclar(evento: KeyboardEvent) {
  if (evento.key === 'Escape') fecharTudo()
}
onMounted(() => {
  identidade.carregar()
  document.addEventListener('click', aoClicarFora)
  document.addEventListener('keydown', aoTeclar)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', aoClicarFora)
  document.removeEventListener('keydown', aoTeclar)
})
</script>

<template>
  <header class="topo nao-imprimir">
    <div class="topo__marca">
      <div class="faixa topo__faixa">
        <RouterLink to="/" class="marca">
          <img v-if="rede.logo" :src="rede.logo" alt="" class="marca__logo" />
          <span v-else class="marca__simbolo"><Icone nome="chamada" :tamanho="20" /></span>
          <strong class="marca__sistema">Chamadas Escolares</strong>
          <span class="marca__rede">{{ rede.nome }}</span>
        </RouterLink>
        <button
          type="button"
          class="topo__botao-menu"
          :aria-expanded="menuAberto"
          aria-controls="menu-principal"
          @click="menuAberto = !menuAberto"
        >
          <Icone :nome="menuAberto ? 'fechar' : 'menu'" /> Menu
        </button>
      </div>
    </div>

    <nav
      id="menu-principal"
      ref="navegacao"
      :class="['navegacao', { 'navegacao--aberta': menuAberto }]"
      aria-label="Menu principal"
    >
      <ul class="faixa navegacao__lista">
        <li v-for="item in menu" :key="item.rotulo" class="navegacao__item">
          <RouterLink
            v-if="item.to"
            :to="item.to"
            :class="['navegacao__link', { 'navegacao__link--ativo': ativo(item) }]"
            :aria-current="ativo(item) ? 'page' : undefined"
          >
            <Icone :nome="item.icone" /> {{ item.rotulo }}
          </RouterLink>
          <template v-else>
            <button
              type="button"
              :class="['navegacao__link', { 'navegacao__link--ativo': ativo(item) }]"
              :aria-expanded="submenuAberto === item.rotulo"
              :aria-controls="`submenu-${item.icone}`"
              @click="alternarSubmenu(item.rotulo)"
            >
              <Icone :nome="item.icone" /> {{ item.rotulo }}
              <Icone nome="seta" :tamanho="14" class="navegacao__seta" />
            </button>
            <ul v-show="submenuAberto === item.rotulo" :id="`submenu-${item.icone}`" class="submenu">
              <li v-for="sub in item.itens" :key="sub.rotulo">
                <RouterLink :to="sub.to" :aria-current="atual(sub.to) ? 'page' : undefined">{{ sub.rotulo }}</RouterLink>
              </li>
            </ul>
          </template>
        </li>
      </ul>
    </nav>
  </header>

  <main class="faixa conteudo">
    <RouterView />
  </main>
</template>
