<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import { calendarioDaTurma, formatarDataLonga, hoje } from '@/domain/calendario'
import { disciplinasDaRede } from '@/domain/ficha'
import { configNotasDaRede } from '@/domain/notas'
import FichaAluno from '@/components/FichaAluno.vue'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import FiltrosTurma from '@/components/FiltrosTurma.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { textoDaQuery, useSelecaoTurma } from '@/composables/useSelecaoTurma'
import type { Aluno, AnoLetivo, Chamada, ControleTurma, LancamentoNotas } from '@/types'

const rota = useRoute()
const { rede } = storeToRefs(useIdentidadeStore())
const { escolas, escolaId, turmaId, turmas, escola, turma, filtrar } = useSelecaoTurma({ dependentesDaTurma: ['aluno'] })
/** Vazio = todos os alunos da turma (caderno completo). */
const alunoId = computed(() => textoDaQuery(rota.query.aluno))

const alunos = ref<Aluno[]>([])
const chamadas = ref<Chamada[]>([])
const anoLetivo = ref<AnoLetivo | null>(null)
const anoCarregado = ref(false)
/** Calendário ajustado à turma (início do controle e dias sem aula). */
const controle = ref<ControleTurma | null>(null)
watch(
  [turmaId, () => anoLetivo.value?.ano],
  async ([id, ano]) => {
    controle.value = id && ano ? await api.obterControleTurma(id, ano) : null
  },
  { immediate: true },
)
const calendario = computed(() => (anoLetivo.value ? calendarioDaTurma(anoLetivo.value, controle.value) : null))
const lancamentos = ref<LancamentoNotas[]>([])
const carregando = ref(false)
const erro = ref<string | null>(null)
const dataHoje = hoje()
const emissao = formatarDataLonga(dataHoje)

onMounted(async () => {
  try {
    anoLetivo.value = await api.obterAnoLetivo()
    anoCarregado.value = true
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao carregar.'
  }
})

watch(
  turmaId,
  async (id) => {
    alunos.value = []
    chamadas.value = []
    if (!id) return
    carregando.value = true
    erro.value = null
    try {
      const [lista, feitas] = await Promise.all([api.listarAlunos(id), api.listarChamadas(id)])
      alunos.value = [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      chamadas.value = feitas
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao carregar a turma.'
    } finally {
      carregando.value = false
    }
  },
  { immediate: true },
)

watch(
  [turmaId, () => anoLetivo.value?.ano],
  async ([id, ano]) => {
    lancamentos.value = id && ano ? await api.listarNotasTurma(id, ano) : []
  },
  { immediate: true },
)

const selecionados = computed(() =>
  alunoId.value ? alunos.value.filter((a) => a.id === alunoId.value) : alunos.value,
)
const disciplinas = computed(() => disciplinasDaRede(rede.value))
const configNotas = computed(() => configNotasDaRede(rede.value))

function imprimir() {
  window.print()
}
</script>

<template>
  <div class="nao-imprimir">
    <CabecalhoPagina titulo="Diário de Classe" :voltar="{ to: '/relatorios', rotulo: 'Relatórios' }">
      Ficha individual do aluno, igual ao caderno em papel. A frequência vem das chamadas, as notas vêm de
      <RouterLink to="/notas">Notas</RouterLink> e as observações são digitadas na página 2 de cada aluno.
    </CabecalhoPagina>

    <FiltrosTurma :escolas="escolas" :turmas="turmas" :escola-id="escolaId" :turma-id="turmaId" @filtrar="filtrar">
      <label>
        Aluno
        <select :value="alunoId" :disabled="!turmaId" @change="filtrar('aluno', ($event.target as HTMLSelectElement).value)">
          <option value="">Todos — caderno da turma ({{ alunos.length }})</option>
          <option v-for="a in alunos" :key="a.id" :value="a.id">{{ a.nome }}</option>
        </select>
      </label>
      <template #acoes>
        <button type="button" class="primario" :disabled="!turma || selecionados.length === 0" @click="imprimir">
          Imprimir / PDF
        </button>
      </template>
    </FiltrosTurma>

    <p v-if="erro" class="erro">{{ erro }}</p>
    <p v-if="anoCarregado && !anoLetivo" class="aviso">
      Configure o <RouterLink to="/ano-letivo">ano letivo</RouterLink> para gerar o Diário de Classe.
    </p>
    <EstadoVazio v-else-if="anoLetivo && !turma" icone="📒" titulo="Escolha a escola e a turma">
      Escolha um aluno ou deixe "Todos" para o caderno completo da turma.
    </EstadoVazio>
  </div>
  <p v-if="carregando" class="info nao-imprimir">Carregando…</p>

  <template v-if="calendario && turma && !carregando">
    <p class="info nao-imprimir legenda-ficha">
      Legenda da grade: <b>P</b> presente · <b>F</b> falta · <b>J</b> falta justificada ·
      <span class="amostra-pendente">·</span> dia letivo sem chamada (não conta) ·
      <span class="amostra-sem-aula"></span> sem aula (fim de semana, feriado, recesso, dia sem aula da turma ou
      antes do início do controle de chamadas).
      Para o caderno completo, escolha "Todos" e imprima frente e verso.
    </p>
    <div class="fichas">
      <FichaAluno
        v-for="a in selecionados"
        :key="a.id"
        :aluno="a"
        :turma="turma"
        :escola="escola"
        :ano-letivo="calendario"
        :chamadas="chamadas"
        :disciplinas="disciplinas"
        :config-notas="configNotas"
        :lancamentos="lancamentos"
        :hoje="dataHoje"
        :emissao="emissao"
      />
    </div>
    <p v-if="selecionados.length === 0" class="aviso nao-imprimir">A turma não tem alunos cadastrados.</p>
  </template>
</template>
