<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import LogoAvatar from '@/components/LogoAvatar.vue'
import type { Turma } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'

const identidade = useIdentidadeStore()
const { escolas } = storeToRefs(identidade)
const turmas = ref<Turma[]>([])
const erro = ref<string | null>(null)

onMounted(async () => {
  try {
    const [lista] = await Promise.all([api.listarTurmas(), identidade.carregar()])
    turmas.value = lista
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao carregar as escolas.'
  }
})

const turmasPorEscola = computed(() => {
  const contagem = new Map<string, number>()
  for (const t of turmas.value) contagem.set(t.escolaId, (contagem.get(t.escolaId) ?? 0) + 1)
  return contagem
})
</script>

<template>
  <CabecalhoPagina titulo="Escolas" subtitulo="Dados e identidade visual de cada escola da rede.">
    <template #acoes>
      <RouterLink to="/importar" class="botao">Importar planilha</RouterLink>
      <RouterLink :to="{ name: 'escola', params: { id: 'nova' } }" class="botao primario">+ Nova escola</RouterLink>
    </template>
  </CabecalhoPagina>

  <p v-if="erro" class="erro">{{ erro }}</p>

  <ul class="grade-cartoes">
    <li v-for="escola in escolas" :key="escola.id">
      <RouterLink :to="{ name: 'escola', params: { id: escola.id } }" class="cartao cartao-escola">
        <LogoAvatar :nome="escola.nome" :logo="escola.logo" :tamanho="56" />
        <div>
          <strong>{{ escola.nome }}</strong>
          <small>Código {{ escola.codigo }}</small>
          <small v-if="escola.municipio">{{ escola.municipio }}{{ escola.uf ? `/${escola.uf}` : '' }}</small>
          <small>{{ turmasPorEscola.get(escola.id) ?? 0 }} turma(s)</small>
        </div>
      </RouterLink>
    </li>
  </ul>
</template>
