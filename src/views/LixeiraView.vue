<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '@/services/api'
import { formatarData } from '@/domain/calendario'
import { contarChamada } from '@/domain/chamada'
import type { Chamada, Turma } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const itens = ref<Chamada[]>([])
const turmas = ref<Map<string, Turma>>(new Map())
const erro = ref<string | null>(null)

async function carregar() {
  try {
    const [lixeira, lista] = await Promise.all([api.listarLixeira(), api.listarTurmas()])
    itens.value = lixeira
    turmas.value = new Map(lista.map((t) => [t.id, t]))
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao carregar a lixeira.'
  }
}
onMounted(carregar)

async function restaurar(c: Chamada) {
  await api.restaurarChamada(c.turmaId, c.data)
  await carregar()
}

async function apagar(c: Chamada) {
  const nome = turmas.value.get(c.turmaId)?.nome ?? 'turma'
  if (!window.confirm(`Apagar DEFINITIVAMENTE a chamada de ${nome} em ${formatarData(c.data)}? Não dá para desfazer.`)) return
  await api.apagarChamada(c.turmaId, c.data)
  await carregar()
}
</script>

<template>
  <CabecalhoPagina
    titulo="Lixeira de chamadas"
    :voltar="{ to: '/', rotulo: 'Turmas' }"
    subtitulo="Chamadas excluídas não contam na frequência. Restaure se foi engano."
  />

  <p v-if="erro" class="erro">{{ erro }}</p>
  <EstadoVazio v-if="!itens.length" icone="🗑" titulo="A lixeira está vazia" />

  <div v-else class="rolagem cartao-tabela">
  <table class="tabela">
    <thead>
      <tr><th>Turma</th><th>Data da aula</th><th>Presentes / Faltas</th><th>Excluída em</th><th></th></tr>
    </thead>
    <tbody>
      <tr v-for="c in itens" :key="`${c.turmaId}:${c.data}`">
        <td>{{ turmas.get(c.turmaId)?.nome ?? '—' }}</td>
        <td>{{ formatarData(c.data) }}</td>
        <td>{{ contarChamada(c).presentes }} / {{ contarChamada(c).faltas }}</td>
        <td>{{ c.excluidaEm ? new Date(c.excluidaEm).toLocaleString('pt-BR') : '' }}</td>
        <td>
          <div class="acoes acoes--fim">
            <button type="button" class="botao-perigo" @click="apagar(c)">Apagar de vez</button>
            <button type="button" class="primario" @click="restaurar(c)">Restaurar</button>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
  </div>
</template>
