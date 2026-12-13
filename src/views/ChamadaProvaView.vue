<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import { formatarData, hoje, permissaoChamada } from '@/domain/calendario'
import { separarPorTurma } from '@/domain/chamada'
import AlunoPresenca from '@/components/AlunoPresenca.vue'
import { ROTULOS_TURNO, type Aluno, type AnoLetivo, type Chamada, type StatusPresenca, type Turma } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import ContadorResumo from '@/components/ContadorResumo.vue'

/**
 * Modo prova: em dias de avaliação as turmas se misturam nas salas.
 * A coordenação escolhe várias turmas, faz uma chamada só e cada registro
 * vai para a chamada da turma certa.
 */

const identidade = useIdentidadeStore()
const { escolas } = storeToRefs(identidade)

const hojeIso = hoje()
const escolaId = ref('')
const data = ref(hojeIso)
const turmas = ref<Turma[]>([])
const selecionadas = ref<string[]>([])
const alunos = ref<Aluno[]>([])
const existentes = ref<Chamada[]>([])
const presencas = ref<Record<string, StatusPresenca>>({})
const anoLetivo = ref<AnoLetivo | null>(null)
const busca = ref('')
const carregando = ref(false)
const salvando = ref(false)
const salvo = ref(false)
const erro = ref<string | null>(null)

onMounted(async () => {
  const [ano] = await Promise.all([api.obterAnoLetivo(), identidade.carregar()])
  anoLetivo.value = ano
  if (escolas.value.length === 1) escolaId.value = escolas.value[0]?.id ?? ''
})

watch(escolaId, async (id) => {
  selecionadas.value = []
  turmas.value = id ? [...(await api.listarTurmas(id))].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) : []
})

// Recarrega a lista quando muda a seleção de turmas ou a data. Chamadas já salvas no dia vêm preenchidas.
watch(
  [selecionadas, data],
  async ([ids, dia]) => {
    salvo.value = false
    erro.value = null
    if (!ids.length) {
      alunos.value = []
      existentes.value = []
      presencas.value = {}
      return
    }
    carregando.value = true
    try {
      const [listas, chamadas] = await Promise.all([
        Promise.all(ids.map((id) => api.listarAlunos(id))),
        Promise.all(ids.map((id) => api.buscarChamada(id, dia))),
      ])
      alunos.value = listas.flat().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      existentes.value = chamadas.filter((c): c is Chamada => c !== null)
      presencas.value = Object.fromEntries(
        existentes.value.flatMap((c) => c.registros.map((r) => [r.alunoId, r.status] as const)),
      )
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao carregar as turmas.'
    } finally {
      carregando.value = false
    }
  },
  { deep: true },
)

const permissao = computed(() => permissaoChamada(data.value, anoLetivo.value, hojeIso))
const nomeTurma = computed(() => new Map(turmas.value.map((t) => [t.id, t.nome])))

const resumo = computed(() => {
  const valores = alunos.value.map((a) => presencas.value[a.id])
  return {
    presentes: valores.filter((s) => s === 'presente').length,
    faltas: valores.filter((s) => s === 'falta' || s === 'justificada').length,
    pendentes: valores.filter((s) => s === undefined).length,
  }
})

const listaFiltrada = computed(() => {
  const termo = busca.value.trim().toLocaleLowerCase('pt-BR')
  return alunos.value
    .map((aluno, i) => ({ aluno, numero: i + 1 }))
    .filter(({ aluno }) => !termo || aluno.nome.toLocaleLowerCase('pt-BR').includes(termo))
})

function alternarTurma(id: string) {
  selecionadas.value = selecionadas.value.includes(id)
    ? selecionadas.value.filter((x) => x !== id)
    : [...selecionadas.value, id]
}

function marcar(alunoId: string, status: StatusPresenca) {
  if (permissao.value.bloqueio) return
  presencas.value = { ...presencas.value, [alunoId]: status }
  salvo.value = false
}

function marcarTodosPresentes() {
  if (permissao.value.bloqueio) return
  presencas.value = Object.fromEntries(alunos.value.map((a) => [a.id, 'presente' as const]))
  salvo.value = false
}

async function salvar() {
  erro.value = null
  if (permissao.value.bloqueio) {
    erro.value = permissao.value.bloqueio
    return
  }
  if (resumo.value.pendentes > 0) {
    erro.value = 'Marque a presença de todos os alunos antes de salvar.'
    return
  }
  const substituidas = existentes.value.filter((c) => !c.modoProva).map((c) => nomeTurma.value.get(c.turmaId) ?? c.turmaId)
  if (
    substituidas.length &&
    !window.confirm(`Já existe chamada normal em ${formatarData(data.value)} para: ${substituidas.join(', ')}.\nSubstituir pela chamada da prova?`)
  ) {
    return
  }
  salvando.value = true
  try {
    const chamadas = separarPorTurma(alunos.value, presencas.value, data.value, new Date().toISOString())
    for (const chamada of chamadas) await api.salvarChamada(chamada)
    existentes.value = chamadas
    salvo.value = true
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao salvar.'
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <CabecalhoPagina
    titulo="Chamada — Modo prova"
    :voltar="{ to: '/', rotulo: 'Turmas' }"
    subtitulo="Turmas misturadas na mesma sala: uma lista só. Cada falta vai para a chamada da turma do aluno."
  />

  <div class="filtros filtros--simples">
    <label v-if="escolas.length > 1">
      Escola
      <select v-model="escolaId">
        <option value="">Selecione…</option>
        <option v-for="e in escolas" :key="e.id" :value="e.id">{{ e.nome }}</option>
      </select>
    </label>
    <label>
      Data
      <input v-model="data" type="date" :max="hojeIso" />
    </label>
    <label class="filtros__busca">
      Buscar aluno
      <input v-model="busca" type="search" placeholder="Nome do aluno" />
    </label>
  </div>

  <section class="painel-turmas">
    <h2>Turmas nesta sala</h2>
    <p v-if="!escolaId" class="info">Escolha a escola.</p>
    <div class="chips">
      <button
        v-for="t in turmas"
        :key="t.id"
        type="button"
        :class="['chip', { ativo: selecionadas.includes(t.id) }]"
        :aria-pressed="selecionadas.includes(t.id)"
        @click="alternarTurma(t.id)"
      >
        {{ t.nome }} <small>{{ ROTULOS_TURNO[t.turno] }}</small>
      </button>
    </div>
  </section>

  <p v-if="permissao.bloqueio" class="aviso">{{ permissao.bloqueio }}</p>
  <p v-else-if="permissao.aviso" class="aviso">{{ permissao.aviso }}</p>
  <p v-if="existentes.length" class="info">
    Já havia chamada neste dia para {{ existentes.length }} turma(s): os registros vieram preenchidos.
  </p>

  <template v-if="selecionadas.length">
    <div class="contadores">
      <ContadorResumo :valor="alunos.length" rotulo="Alunos" />
      <ContadorResumo :valor="resumo.presentes" rotulo="Presentes" tom="verde" />
      <ContadorResumo :valor="resumo.faltas" rotulo="Faltas" tom="vermelho" />
      <ContadorResumo :valor="resumo.pendentes" rotulo="Sem marcar" :tom="resumo.pendentes > 0 ? 'alerta' : null" />
    </div>

    <p v-if="carregando" class="info">Carregando…</p>
    <ul v-else class="lista-alunos">
      <AlunoPresenca
        v-for="{ aluno, numero } in listaFiltrada"
        :key="aluno.id"
        :aluno="aluno"
        :numero="numero"
        :etiqueta="nomeTurma.get(aluno.turmaId)"
        :status="presencas[aluno.id]"
        :desabilitado="!!permissao.bloqueio"
        @marcar="(status) => marcar(aluno.id, status)"
      />
    </ul>

    <p v-if="erro" class="erro">{{ erro }}</p>

    <footer v-if="alunos.length" class="rodape-acoes">
      <span class="rodape-acoes__texto">
        <template v-if="salvo">✓ Chamada da prova salva em {{ selecionadas.length }} turma(s).</template>
        <template v-else>Prova · {{ selecionadas.length }} turma(s) · {{ resumo.pendentes }} sem marcar</template>
      </span>
      <button type="button" :disabled="!!permissao.bloqueio" @click="marcarTodosPresentes">Marcar todos presentes</button>
      <button
        type="button"
        class="primario"
        :disabled="!!permissao.bloqueio || resumo.pendentes > 0 || salvando"
        @click="salvar"
      >
        {{ salvando ? 'Salvando…' : 'Salvar chamada' }}
      </button>
    </footer>
  </template>
  <p v-else-if="escolaId" class="info">Marque as turmas que estão fazendo prova nesta sala.</p>
</template>
