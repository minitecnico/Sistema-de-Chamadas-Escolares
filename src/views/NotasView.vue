<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import { textoDaQuery, useSelecaoTurma } from '@/composables/useSelecaoTurma'
import { disciplinasDaRede } from '@/domain/ficha'
import {
  CHAVE_CV,
  CHAVE_REC,
  NOTA_MAXIMA,
  TRIMESTRES,
  composicaoDoTrimestre,
  configNotasDaRede,
  creditoVariavel,
  formatarNota,
  lerNota,
  mediaTrimestre,
  notasCheias,
  partesDoCv,
  sanitizarNota,
  type Notas,
} from '@/domain/notas'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import FiltrosTurma from '@/components/FiltrosTurma.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import ContadorResumo from '@/components/ContadorResumo.vue'
import FormulaNotas from '@/components/FormulaNotas.vue'
import type { Aluno, AnoLetivo, Trimestre } from '@/types'

const rota = useRoute()
const { rede } = storeToRefs(useIdentidadeStore())

const alterado = ref(false)
const confirmarSaida = () => !alterado.value || window.confirm('Há notas não salvas. Sair mesmo assim?')

const { escolas, escolaId, turmaId, turmas, turma, filtrar } = useSelecaoTurma({
  podeTrocar: () => {
    if (!confirmarSaida()) return false
    alterado.value = false
    return true
  },
})
onBeforeRouteLeave(confirmarSaida)

const disciplinas = computed(() => disciplinasDaRede(rede.value))
const disciplina = computed(() => textoDaQuery(rota.query.disciplina) || disciplinas.value[0] || '')
const trimestre = computed<Trimestre>(() => {
  const t = Number(rota.query.trimestre)
  return t === 2 || t === 3 ? t : 1
})

const config = computed(() => configNotasDaRede(rede.value))
const mediaAprovacao = computed(() => config.value.mediaAprovacao)
const composicao = computed(() => composicaoDoTrimestre(config.value, trimestre.value))
const colunasPrincipais = computed(() => notasCheias(composicao.value))
const colunasCredito = computed(() => partesDoCv(composicao.value))
/** Com crédito variável, o cabeçalho tem duas linhas (grupo CV + atividades). */
const linhasCabecalho = computed(() => (colunasCredito.value.length ? 2 : 1))

const anoLetivo = ref<AnoLetivo | null>(null)
const anoCarregado = ref(false)
const alunos = ref<Aluno[]>([])
/** textos[alunoId][chave] = o que foi digitado */
const textos = ref<Record<string, Record<string, string>>>({})
const carregando = ref(false)
const salvando = ref(false)
const salvoEm = ref<string | null>(null)
const erro = ref<string | null>(null)

onMounted(async () => {
  anoLetivo.value = await api.obterAnoLetivo()
  anoCarregado.value = true
})

watch(
  [turmaId, disciplina, trimestre, () => anoLetivo.value?.ano],
  async ([id, disc, tri, ano]) => {
    alunos.value = []
    textos.value = {}
    salvoEm.value = null
    alterado.value = false
    if (!id || !disc || !ano) return
    carregando.value = true
    erro.value = null
    try {
      const [lista, lancamento] = await Promise.all([api.listarAlunos(id), api.obterNotas(id, disc, ano, tri)])
      alunos.value = [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      textos.value = Object.fromEntries(
        alunos.value.map((a) => [
          a.id,
          Object.fromEntries(
            Object.entries(lancamento?.notas[a.id] ?? {}).map(([chave, valor]) => [chave, String(valor)]),
          ),
        ]),
      )
      salvoEm.value = lancamento?.atualizadoEm ?? null
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao carregar as notas.'
    } finally {
      carregando.value = false
    }
  },
  { immediate: true },
)

function notasDoAluno(alunoId: string): Notas {
  const notas: Notas = {}
  for (const [chave, texto] of Object.entries(textos.value[alunoId] ?? {})) {
    const valor = lerNota(texto)
    if (valor !== undefined) notas[chave] = valor
  }
  return notas
}

const linhas = computed(() =>
  alunos.value.map((aluno, i) => {
    const notas = notasDoAluno(aluno.id)
    const { [CHAVE_CV]: _cvDigitado, ...semCvDigitado } = notas
    return {
      aluno,
      numero: i + 1,
      cvAutomatico: creditoVariavel(semCvDigitado, composicao.value),
      media: mediaTrimestre(notas, config.value, trimestre.value),
    }
  }),
)

const resumo = computed(() => {
  const medias = linhas.value.map((l) => l.media).filter((m): m is number => m !== null)
  const aprovados = medias.filter((m) => m >= mediaAprovacao.value).length
  return {
    lancados: medias.length,
    mediaTurma: medias.length ? Math.round((medias.reduce((a, b) => a + b, 0) / medias.length) * 10) / 10 : null,
    aprovados,
    abaixo: medias.length - aprovados,
  }
})

function digitar(alunoId: string, chave: string, max: number, evento: Event) {
  const input = evento.target as HTMLInputElement
  const limpo = sanitizarNota(input.value, max)
  input.value = limpo
  textos.value = { ...textos.value, [alunoId]: { ...textos.value[alunoId], [chave]: limpo } }
  alterado.value = true
}

async function salvar() {
  if (!turmaId.value || !anoLetivo.value) return
  salvando.value = true
  erro.value = null
  try {
    const notas = Object.fromEntries(
      alunos.value
        .map((a) => [a.id, notasDoAluno(a.id)] as const)
        .filter(([, n]) => Object.keys(n).length > 0),
    )
    const atualizadoEm = new Date().toISOString()
    await api.salvarNotas({
      turmaId: turmaId.value,
      disciplina: disciplina.value,
      ano: anoLetivo.value.ano,
      trimestre: trimestre.value,
      notas,
      atualizadoEm,
    })
    salvoEm.value = atualizadoEm
    alterado.value = false
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao salvar as notas.'
  } finally {
    salvando.value = false
  }
}

const valor = (evento: Event) => (evento.target as HTMLSelectElement).value

/** Enter desce para o mesmo campo do próximo aluno, como numa planilha. */
function descer(numero: number, chave: string) {
  document.querySelector<HTMLInputElement>(`[data-nota="${numero + 1}:${chave}"]`)?.focus()
}
/** Ao entrar no campo, seleciona o valor para digitar por cima. */
const selecionar = (evento: FocusEvent) => (evento.target as HTMLInputElement).select()
</script>

<template>
  <CabecalhoPagina titulo="Notas" subtitulo="Lance as notas por turma, disciplina e trimestre.">
    <template #acoes>
      <RouterLink to="/configuracoes/notas" class="botao">⚙ Configurar notas</RouterLink>
    </template>
  </CabecalhoPagina>

  <FiltrosTurma :escolas="escolas" :turmas="turmas" :escola-id="escolaId" :turma-id="turmaId" @filtrar="filtrar">
    <label>
      Disciplina
      <select :value="disciplina" @change="filtrar('disciplina', valor($event))">
        <option v-for="d in disciplinas" :key="d" :value="d">{{ d }}</option>
      </select>
    </label>
    <label>
      Trimestre
      <select :value="String(trimestre)" @change="filtrar('trimestre', valor($event))">
        <option v-for="t in TRIMESTRES" :key="t" :value="String(t)">{{ t }}º trimestre</option>
      </select>
    </label>
  </FiltrosTurma>

  <details class="cartao recolhivel">
    <summary>Como a média do {{ trimestre }}º trimestre é calculada</summary>
    <FormulaNotas
      :atividades="composicao"
      :media-aprovacao="mediaAprovacao"
      :recuperacao="config.recuperacao"
      cv-digitavel
    />
  </details>

  <p v-if="anoCarregado && !anoLetivo" class="aviso">
    Configure o <RouterLink to="/ano-letivo">ano letivo</RouterLink> antes de lançar notas.
  </p>
  <p v-if="erro" class="erro">{{ erro }}</p>

  <EstadoVazio v-if="anoLetivo && !turma" icone="📝" titulo="Escolha a escola e a turma">
    As notas aparecem aqui, uma linha por aluno.
  </EstadoVazio>
  <p v-else-if="carregando" class="info">Carregando…</p>

  <template v-else-if="turma && anoLetivo">
    <div class="contadores">
      <ContadorResumo :valor="`${resumo.lancados}/${alunos.length}`" rotulo="Com nota" />
      <ContadorResumo :valor="formatarNota(resumo.mediaTurma, 1) || '—'" rotulo="Média da turma" />
      <ContadorResumo :valor="resumo.aprovados" :rotulo="`Média ≥ ${formatarNota(mediaAprovacao)}`" tom="verde" />
      <ContadorResumo :valor="resumo.abaixo" :rotulo="`Abaixo de ${formatarNota(mediaAprovacao)}`" tom="vermelho" />
    </div>

    <EstadoVazio v-if="alunos.length === 0" icone="👥" titulo="A turma não tem alunos cadastrados">
      Cadastre pela <RouterLink to="/importar">planilha</RouterLink>.
    </EstadoVazio>

    <div v-else class="rolagem cartao-tabela">
      <table class="tabela tabela-notas">
        <thead>
          <tr>
            <th :rowspan="linhasCabecalho" class="fixa fixa--numero">Nº</th>
            <th :rowspan="linhasCabecalho" class="fixa fixa--nome">Aluno</th>
            <th v-for="a in colunasPrincipais" :key="a.id" :rowspan="linhasCabecalho" class="col-nota" :title="`${a.nome} — vale até 10`">
              <span class="cab-nota"><span class="cab-nota__nome">{{ a.nome }}</span><small>/10</small></span>
            </th>
            <th v-if="colunasCredito.length" :colspan="colunasCredito.length + 1" class="grupo-cv">Crédito variável (CV)</th>
            <th v-if="config.recuperacao" :rowspan="linhasCabecalho" class="col-nota" title="Recuperação do trimestre">
              <span class="cab-nota"><span class="cab-nota__nome">Rec</span><small>/10</small></span>
            </th>
            <th :rowspan="linhasCabecalho" class="col-nota">
              <span class="cab-nota"><span class="cab-nota__nome">Média</span></span>
            </th>
            <th :rowspan="linhasCabecalho">Situação</th>
          </tr>
          <tr v-if="colunasCredito.length">
            <th v-for="a in colunasCredito" :key="a.id" class="grupo-cv col-nota" :title="`${a.nome} — vale até ${formatarNota(a.max)}`">
              <span class="cab-nota"><span class="cab-nota__nome">{{ a.nome }}</span><small>/{{ formatarNota(a.max) }}</small></span>
            </th>
            <th class="grupo-cv col-nota" title="Soma automática. Digite para substituir.">
              <span class="cab-nota"><span class="cab-nota__nome">CV</span><small>/10</small></span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in linhas" :key="l.aluno.id">
            <td class="fixa fixa--numero">{{ l.numero }}</td>
            <td class="fixa fixa--nome tabela-notas__nome">{{ l.aluno.nome }}</td>
            <td v-for="a in colunasPrincipais" :key="a.id">
              <input
                class="campo-nota"
                inputmode="decimal"
                :value="textos[l.aluno.id]?.[a.id] ?? ''"
                :aria-label="`${a.nome} de ${l.aluno.nome}`"
                enterkeyhint="next"
                :data-nota="`${l.numero}:${a.id}`"
                @focus="selecionar"
                @keydown.enter.prevent="descer(l.numero, a.id)"
                @input="digitar(l.aluno.id, a.id, NOTA_MAXIMA, $event)"
              />
            </td>
            <td v-for="a in colunasCredito" :key="a.id" class="grupo-cv">
              <input
                class="campo-nota"
                inputmode="decimal"
                :value="textos[l.aluno.id]?.[a.id] ?? ''"
                :aria-label="`${a.nome} de ${l.aluno.nome}`"
                enterkeyhint="next"
                :data-nota="`${l.numero}:${a.id}`"
                @focus="selecionar"
                @keydown.enter.prevent="descer(l.numero, a.id)"
                @input="digitar(l.aluno.id, a.id, a.max, $event)"
              />
            </td>
            <td v-if="colunasCredito.length" class="grupo-cv">
              <input
                :class="['campo-nota', { 'campo-nota--manual': textos[l.aluno.id]?.[CHAVE_CV] }]"
                inputmode="decimal"
                :value="textos[l.aluno.id]?.[CHAVE_CV] ?? ''"
                :placeholder="formatarNota(l.cvAutomatico)"
                :title="textos[l.aluno.id]?.[CHAVE_CV] ? 'CV digitado (substitui a soma). Apague para voltar à soma.' : 'Soma automática'"
                :aria-label="`CV de ${l.aluno.nome}`"
                enterkeyhint="next"
                :data-nota="`${l.numero}:${CHAVE_CV}`"
                @focus="selecionar"
                @keydown.enter.prevent="descer(l.numero, CHAVE_CV)"
                @input="digitar(l.aluno.id, CHAVE_CV, NOTA_MAXIMA, $event)"
              />
            </td>
            <td v-if="config.recuperacao">
              <input
                class="campo-nota"
                inputmode="decimal"
                :value="textos[l.aluno.id]?.[CHAVE_REC] ?? ''"
                :aria-label="`Recuperação de ${l.aluno.nome}`"
                enterkeyhint="next"
                :data-nota="`${l.numero}:${CHAVE_REC}`"
                @focus="selecionar"
                @keydown.enter.prevent="descer(l.numero, CHAVE_REC)"
                @input="digitar(l.aluno.id, CHAVE_REC, NOTA_MAXIMA, $event)"
              />
            </td>
            <td :class="['tabela-notas__media', { destaque: l.media !== null && l.media < mediaAprovacao }]">
              {{ l.media === null ? '—' : formatarNota(l.media, 1) }}
            </td>
            <td>
              <span v-if="l.media === null" class="info">—</span>
              <span v-else-if="l.media >= mediaAprovacao" class="badge ok">Aprovado</span>
              <span v-else class="badge alerta">{{ config.recuperacao ? 'Recuperação' : 'Abaixo da média' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer v-if="alunos.length" class="rodape-acoes">
      <span class="rodape-acoes__texto">
        <template v-if="alterado">Alterações não salvas.</template>
        <template v-else-if="salvoEm">✓ Salvo em {{ new Date(salvoEm).toLocaleString('pt-BR') }}</template>
        <template v-else>Nenhuma nota lançada ainda.</template>
      </span>
      <RouterLink :to="{ name: 'diario-de-classe', query: { escola: escolaId, turma: turmaId } }" class="botao">
        Ver no Diário de Classe
      </RouterLink>
      <button type="button" class="primario" :disabled="!alterado || salvando" @click="salvar">
        {{ salvando ? 'Salvando…' : 'Salvar notas' }}
      </button>
    </footer>
  </template>
</template>
