<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '@/services/api'
import { montarFicha, COLUNAS_FINAL } from '@/domain/ficha'
import { aprovadoNoAno, colunasDoTrimestre, formatarNota, montarBoletim, TRIMESTRES } from '@/domain/notas'
import CabecalhoFicha from '@/components/CabecalhoFicha.vue'
import type { Aluno, AnoLetivo, Chamada, ConfigNotas, Escola, LancamentoNotas, Turma } from '@/types'

const props = defineProps<{
  aluno: Aluno
  turma: Turma
  escola: Escola | null
  anoLetivo: AnoLetivo
  chamadas: Chamada[]
  disciplinas: string[]
  configNotas: ConfigNotas
  lancamentos: LancamentoNotas[]
  hoje: string
  emissao: string
}>()

const ficha = computed(() =>
  montarFicha({ aluno: props.aluno, chamadas: props.chamadas, anoLetivo: props.anoLetivo, hoje: props.hoje }),
)

// ---- Notas (tabela da página 1) ----
/** Colunas de cada trimestre, conforme a composição configurada (pode mudar de um trimestre para outro). */
const periodos = computed(() =>
  TRIMESTRES.map((t) => ({ titulo: `${t}º Trimestre`, trimestre: t, colunas: colunasDoTrimestre(props.configNotas, t) })),
)

interface CelulaNota {
  texto: string
  classe: string
}
const abaixo = (n: number | null) => n !== null && n < props.configNotas.mediaAprovacao
const boletim = computed(() => montarBoletim(props.aluno.id, props.disciplinas, props.lancamentos, props.configNotas))
const linhasNotas = computed(() =>
  boletim.value.map((linha) => {
    const celulas: CelulaNota[] = linha.trimestres.flatMap((t, i) =>
      (periodos.value[i]?.colunas ?? []).map((coluna, c): CelulaNota => {
        const valor = t.valores[c] ?? null
        return {
          texto: formatarNota(valor, coluna.media ? 1 : 2),
          classe: coluna.media ? (abaixo(valor) ? 'fn-media fn-baixa' : 'fn-media') : '',
        }
      }),
    )
    const { soma, media, resultado } = linha.final
    celulas.push(
      { texto: formatarNota(soma, 1), classe: '' },
      { texto: formatarNota(media, 1), classe: abaixo(media) ? 'fn-media fn-baixa' : 'fn-media' },
      { texto: '', classe: '' },
      { texto: resultado === 'Aprovado' ? 'APROV.' : resultado === 'Reprovado' ? 'REPROV.' : '', classe: resultado === 'Reprovado' ? 'fn-baixa' : '' },
    )
    return { disciplina: linha.disciplina, celulas }
  }),
)
const frequencia = computed(() => {
  const { totalRegistradas, totalFaltas } = ficha.value
  return totalRegistradas ? ((totalRegistradas - totalFaltas) / totalRegistradas) * 100 : null
})
const aprovado = computed(() => aprovadoNoAno(boletim.value, frequencia.value))

// ---- Observações (página 2) ----
const observacoes = ref('')
const estado = ref<'' | 'salvando' | 'salvo' | 'erro'>('')

watch(
  () => [props.aluno.id, props.anoLetivo.ano] as const,
  async ([alunoId, ano]) => {
    estado.value = ''
    observacoes.value = await api.obterObservacoes(alunoId, ano)
  },
  { immediate: true },
)

async function salvarObservacoes() {
  estado.value = 'salvando'
  try {
    await api.salvarObservacoes(props.aluno.id, props.anoLetivo.ano, observacoes.value)
    estado.value = 'salvo'
  } catch {
    estado.value = 'erro'
  }
}
</script>

<template>
  <!-- Resumo só na tela: ajuda a entender por que as faltas estão como estão -->
  <p class="resumo-ficha nao-imprimir">
    <strong>{{ aluno.nome }}</strong> —
    {{ ficha.totalRegistradas }} {{ ficha.totalRegistradas === 1 ? 'dia com chamada' : 'dias com chamada' }} ·
    <span :class="{ destaque: ficha.totalFaltas > 0 }">{{ ficha.totalFaltas }} falta(s)</span> ·
    <span :class="{ destaque: ficha.totalPendentes > 0 }">
      {{ ficha.totalPendentes }} {{ ficha.totalPendentes === 1 ? 'dia letivo' : 'dias letivos' }} sem chamada (não contam)
    </span>
    <RouterLink
      v-if="ficha.totalPendentes > 0"
      :to="{ name: 'frequencia', params: { turmaId: turma.id } }"
    >
      ver dias sem chamada
    </RouterLink>
  </p>

  <!-- Página 1: frequência e notas -->
  <section class="ficha-pagina">
    <CabecalhoFicha :escola="escola" :turma="turma" :aluno="aluno" :ano="anoLetivo.ano" :emissao="emissao" />

    <table class="ff">
      <colgroup>
        <col class="ff-col-dia" />
        <col v-for="m in ficha.meses" :key="`${m.ano}-${m.mes}`" class="ff-col-mes" />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th>DIA</th>
          <th v-for="m in ficha.meses" :key="`${m.ano}-${m.mes}`">{{ m.sigla }}</th>
          <th class="ff-obs-titulo">
            <span>OBS</span>
            <span class="ff-aniversario">
              Aniversário <span class="ff-aniversario__data">{{ ficha.aniversario ?? '' }}</span>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(linha, i) in ficha.dias" :key="i">
          <td class="ff-dia">{{ String(i + 1).padStart(2, '0') }}</td>
          <td v-for="(celula, j) in linha" :key="j" :class="['ff-celula', celula.tipo]">{{ celula.texto }}</td>
          <td class="ff-obs"></td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td class="ff-rotulo-faltas">FALTAS</td>
          <td v-for="m in ficha.meses" :key="`${m.ano}-${m.mes}`" class="ff-celula ff-total">
            {{ m.registradas ? m.faltas : '' }}
          </td>
          <td class="ff-total-geral">
            <span>TOTAL GERAL</span>
            <span class="ff-total-geral__valor">{{ ficha.totalFaltas }}</span>
          </td>
        </tr>
      </tfoot>
    </table>

    <table class="fn">
      <colgroup>
        <col class="fn-col-disciplina" />
        <template v-for="p in periodos" :key="p.trimestre">
          <col v-for="c in p.colunas" :key="`${p.trimestre}-${c.chave}`" />
        </template>
        <col v-for="c in COLUNAS_FINAL" :key="`final-${c}`" />
      </colgroup>
      <thead>
        <tr>
          <th></th>
          <th v-for="p in periodos" :key="p.trimestre" :colspan="p.colunas.length" class="fn-periodo">{{ p.titulo }}</th>
          <th :colspan="COLUNAS_FINAL.length" class="fn-periodo">Final</th>
        </tr>
        <tr>
          <th class="fn-disciplina-titulo">DISCIPLINA</th>
          <template v-for="p in periodos" :key="p.trimestre">
            <th v-for="c in p.colunas" :key="`${p.trimestre}-${c.chave}`" class="fn-coluna" :title="c.titulo">{{ c.rotulo }}</th>
          </template>
          <th v-for="c in COLUNAS_FINAL" :key="`final-${c}`" class="fn-coluna">{{ c }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="linha in linhasNotas" :key="linha.disciplina">
          <td class="fn-disciplina">{{ linha.disciplina.toUpperCase() }}</td>
          <td v-for="(celula, n) in linha.celulas" :key="n" :class="['fn-nota', celula.classe]">{{ celula.texto }}</td>
        </tr>
      </tbody>
    </table>

    <div class="ff-resultado">
      <span>Aprovado(a) ( <b v-if="aprovado">X</b><template v-else>&nbsp;</template> )</span>
      <span>Reprovado(a) ( &nbsp; )</span>
      <span>Desistente ( &nbsp; )</span>
    </div>
  </section>

  <!-- Página 2: observações e assinaturas -->
  <section class="ficha-pagina">
    <CabecalhoFicha :escola="escola" :turma="turma" :aluno="aluno" :ano="anoLetivo.ano" :emissao="emissao" />

    <div class="fo">
      <div class="fo-titulo">
        <span>Observação</span>
        <small v-if="estado" class="fo-estado nao-imprimir">
          {{ { salvando: 'Salvando…', salvo: 'Salvo', erro: 'Erro ao salvar', '': '' }[estado] }}
        </small>
      </div>
      <textarea
        v-model="observacoes"
        class="fo-texto"
        :aria-label="`Observações sobre ${aluno.nome}`"
        placeholder="Clique e escreva as observações sobre o aluno. Salva sozinho ao sair do campo."
        @change="salvarObservacoes"
      ></textarea>
    </div>

    <div class="fs">
      <div>Coordenação</div>
      <div>Professor(a)</div>
    </div>
  </section>
</template>
