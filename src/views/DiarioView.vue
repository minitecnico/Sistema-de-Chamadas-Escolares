<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import { calendarioDaTurma, FREQUENCIA_MINIMA, hoje } from '@/domain/calendario'
import { montarDiario, SIGLAS_STATUS } from '@/domain/diario'
import { exportarDiarioExcel } from '@/services/planilhas'
import { baixarArquivo } from '@/utils/arquivos'
import CabecalhoRelatorio from '@/components/CabecalhoRelatorio.vue'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import FiltrosTurma from '@/components/FiltrosTurma.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { textoDaQuery, useSelecaoTurma } from '@/composables/useSelecaoTurma'
import { ROTULOS_TURNO, type Aluno, type AnoLetivo, type Chamada, type ControleTurma } from '@/types'

const rota = useRoute()
const { rede } = storeToRefs(useIdentidadeStore())
const { escolas, escolaId, turmaId, turmas, escola, turma, filtrar } = useSelecaoTurma()
const mes = computed(() => textoDaQuery(rota.query.mes) || hoje().slice(0, 7))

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
const carregando = ref(false)
const exportando = ref(false)
const erro = ref<string | null>(null)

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
      alunos.value = lista
      chamadas.value = feitas
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao carregar a turma.'
    } finally {
      carregando.value = false
    }
  },
  { immediate: true },
)

const diario = computed(() => {
  if (!calendario.value || !turma.value) return null
  const [ano, numeroMes] = mes.value.split('-').map(Number)
  if (!ano || !numeroMes) return null
  return montarDiario({
    alunos: alunos.value,
    chamadas: chamadas.value,
    anoLetivo: calendario.value,
    ano,
    mes: numeroMes,
    hoje: hoje(),
  })
})

const detalhesTurma = computed(() => {
  const t = turma.value
  if (!t) return []
  return [
    [
      `Turma: ${t.nome}`,
      `Turno: ${ROTULOS_TURNO[t.turno]}`,
      t.serie ? `Ano/Série: ${t.serie}` : '',
      t.professor ? `Professor(a): ${t.professor}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  ]
})

function imprimir() {
  window.print()
}

async function exportar() {
  if (!diario.value || !turma.value) return
  exportando.value = true
  try {
    const arquivo = await exportarDiarioExcel(diario.value, { rede: rede.value, escola: escola.value, turma: turma.value })
    const nome = `diario-${turma.value.nome}-${mes.value}`.replace(/[^\p{L}\p{N}-]+/gu, '-').toLowerCase()
    baixarArquivo(arquivo, `${nome}.xlsx`)
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao exportar.'
  } finally {
    exportando.value = false
  }
}

function textoMarca(situacao: string | undefined, marca: keyof typeof SIGLAS_STATUS | null) {
  if (marca) return SIGLAS_STATUS[marca]
  return situacao === 'pendente' ? '·' : ''
}
</script>

<template>
  <div class="nao-imprimir">
    <CabecalhoPagina
      titulo="Diário de frequência mensal"
      subtitulo="Alunos × dias letivos do mês, com totais e assinaturas."
      :voltar="{ to: '/relatorios', rotulo: 'Relatórios' }"
    />

    <FiltrosTurma :escolas="escolas" :turmas="turmas" :escola-id="escolaId" :turma-id="turmaId" @filtrar="filtrar">
      <label>
        Mês
        <input type="month" :value="mes" @change="filtrar('mes', ($event.target as HTMLInputElement).value)" />
      </label>
      <template #acoes>
        <button type="button" :disabled="!diario" @click="imprimir">Imprimir / PDF</button>
        <button type="button" class="primario" :disabled="!diario || exportando" @click="exportar">
          {{ exportando ? 'Gerando…' : 'Exportar Excel' }}
        </button>
      </template>
    </FiltrosTurma>

    <p v-if="erro" class="erro">{{ erro }}</p>
    <p v-if="anoCarregado && !anoLetivo" class="aviso">
      Configure o <RouterLink to="/ano-letivo">ano letivo</RouterLink> para gerar o diário.
    </p>
    <EstadoVazio v-else-if="anoLetivo && !turma" icone="📅" titulo="Escolha a escola e a turma">
      O diário do mês aparece aqui, pronto para imprimir ou exportar.
    </EstadoVazio>
  </div>
  <p v-if="carregando" class="info nao-imprimir">Carregando…</p>

  <article v-if="diario && turma && !carregando" class="folha-relatorio">
    <CabecalhoRelatorio
      :rede="rede"
      :escola="escola"
      :titulo="`Diário de Frequência — ${diario.titulo}`"
      :detalhes="detalhesTurma"
    />

    <p v-if="diario.dias.length === 0" class="aviso">Não há dias letivos neste mês.</p>
    <p v-else-if="diario.linhas.length === 0" class="aviso">A turma não tem alunos cadastrados.</p>

    <div v-else class="rolagem">
      <table class="diario">
        <thead>
          <tr>
            <th class="diario__num">Nº</th>
            <th class="diario__nome">Aluno</th>
            <th v-for="d in diario.dias" :key="d.data" :class="['diario__dia', d.situacao]">
              <span>{{ d.dia }}</span>
              <small>{{ d.semana }}</small>
            </th>
            <th>P</th>
            <th>F</th>
            <th>J</th>
            <th>%</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in diario.linhas" :key="l.aluno.id">
            <td class="diario__num">{{ l.numero }}</td>
            <td class="diario__nome">{{ l.aluno.nome }}</td>
            <td
              v-for="(marca, j) in l.marcas"
              :key="j"
              :class="['diario__marca', diario.dias[j]?.situacao, marca]"
            >
              {{ textoMarca(diario.dias[j]?.situacao, marca) }}
            </td>
            <td>{{ l.presencas }}</td>
            <td>{{ l.faltas }}</td>
            <td>{{ l.justificadas }}</td>
            <td :class="{ destaque: l.percentual !== null && l.percentual < FREQUENCIA_MINIMA }">
              {{ l.percentual === null ? '—' : `${l.percentual.toLocaleString('pt-BR')}%` }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="diario__rodape">
      <p>
        <strong>Legenda:</strong> P = presente · F = falta · J = falta justificada ·
        <span class="amostra-pendente">·</span> = dia letivo sem chamada registrada (não conta presença nem falta) ·
        % = presenças ÷ aulas registradas (mínimo legal: {{ FREQUENCIA_MINIMA }}%).
      </p>
      <p>
        Dias letivos no mês: <strong>{{ diario.totais.diasLetivos }}</strong> ·
        Chamadas registradas: <strong>{{ diario.totais.registradas }}</strong> ·
        Sem chamada: <strong :class="{ destaque: diario.totais.pendentes > 0 }">{{ diario.totais.pendentes }}</strong> ·
        A realizar: <strong>{{ diario.totais.futuras }}</strong>
      </p>
      <p class="info">Emitido em {{ new Date().toLocaleString('pt-BR') }}</p>

      <div class="assinaturas">
        <div>Professor(a)</div>
        <div>Coordenação pedagógica</div>
        <div>Direção</div>
      </div>
    </footer>
  </article>
</template>
