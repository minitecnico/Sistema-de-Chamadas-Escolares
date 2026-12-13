<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '@/services/api'
import { diasLetivos, NOMES_DIAS, validarAnoLetivo } from '@/domain/calendario'
import type { AnoLetivo, PeriodoSemAula } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'

function anoEmBranco(): AnoLetivo {
  const ano = new Date().getFullYear()
  return {
    ano,
    inicio: `${ano}-02-01`,
    fim: `${ano}-12-15`,
    diasDaSemana: [1, 2, 3, 4, 5],
    periodosSemAula: [],
    diasLetivosExtras: [],
  }
}

const form = ref<AnoLetivo>(anoEmBranco())
const carregando = ref(true)
const tentouSalvar = ref(false)
const salvo = ref(false)
const erroApi = ref<string | null>(null)

onMounted(async () => {
  try {
    form.value = (await api.obterAnoLetivo()) ?? anoEmBranco()
  } catch (e) {
    erroApi.value = e instanceof Error ? e.message : 'Erro ao carregar o ano letivo.'
  } finally {
    carregando.value = false
  }
})

const erros = computed(() => validarAnoLetivo(form.value))
const totalDiasLetivos = computed(() => (erros.value.length ? null : diasLetivos(form.value).length))

function alternarDia(dia: number) {
  const dias = form.value.diasDaSemana
  form.value.diasDaSemana = dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia].sort((a, b) => a - b)
}

/** Feriado de um dia: ao escolher o início, o fim vazio recebe a mesma data. */
function preencherFim(periodo: PeriodoSemAula) {
  if (!periodo.fim) periodo.fim = periodo.inicio
}

function adicionarPeriodo() {
  form.value.periodosSemAula.push({ inicio: '', fim: '', motivo: '' })
}

function adicionarExtra() {
  form.value.diasLetivosExtras.push({ data: '', motivo: '' })
}

async function salvar() {
  tentouSalvar.value = true
  salvo.value = false
  erroApi.value = null
  if (erros.value.length) return
  try {
    form.value.periodosSemAula.sort((a, b) => a.inicio.localeCompare(b.inicio))
    await api.salvarAnoLetivo(form.value)
    salvo.value = true
  } catch (e) {
    erroApi.value = e instanceof Error ? e.message : 'Erro ao salvar o ano letivo.'
  }
}
</script>

<template>
  <CabecalhoPagina titulo="Ano letivo" subtitulo="Período das aulas, dias da semana com aula, feriados e dias letivos extras." />
  <p v-if="carregando" class="info">Carregando…</p>

  <form v-else class="formulario estreito" @submit.prevent="salvar">
    <fieldset>
      <legend>Período</legend>
      <label>Ano <input v-model.number="form.ano" type="number" min="2000" max="2100" /></label>
      <label>Início das aulas <input v-model="form.inicio" type="date" /></label>
      <label>Fim das aulas <input v-model="form.fim" type="date" /></label>
    </fieldset>

    <fieldset>
      <legend>Dias da semana com aula</legend>
      <label v-for="(nome, dia) in NOMES_DIAS" :key="dia" class="checkbox">
        <input type="checkbox" :checked="form.diasDaSemana.includes(dia)" @change="alternarDia(dia)" />
        {{ nome }}
      </label>
    </fieldset>

    <fieldset>
      <legend>Feriados, recessos e férias</legend>
      <p class="info">Para um feriado de um dia, use a mesma data no início e no fim.</p>
      <div v-for="(periodo, i) in form.periodosSemAula" :key="i" class="linha-item">
        <input v-model="periodo.inicio" type="date" aria-label="Início" @change="preencherFim(periodo)" />
        <input v-model="periodo.fim" type="date" aria-label="Fim" />
        <input v-model="periodo.motivo" type="text" placeholder="Motivo (ex.: Recesso de julho)" />
        <button type="button" class="botao-perigo" @click="form.periodosSemAula.splice(i, 1)">Remover</button>
      </div>
      <button type="button" @click="adicionarPeriodo">+ Período sem aula</button>
    </fieldset>

    <fieldset>
      <legend>Dias letivos extras</legend>
      <p class="info">Dias com aula fora da semana normal, como sábados letivos.</p>
      <div v-for="(extra, i) in form.diasLetivosExtras" :key="i" class="linha-item">
        <input v-model="extra.data" type="date" aria-label="Data" />
        <input v-model="extra.motivo" type="text" placeholder="Motivo (ex.: Sábado letivo)" />
        <button type="button" class="botao-perigo" @click="form.diasLetivosExtras.splice(i, 1)">Remover</button>
      </div>
      <button type="button" @click="adicionarExtra">+ Dia letivo extra</button>
    </fieldset>

    <p v-if="totalDiasLetivos !== null" class="info">
      Total: <strong>{{ totalDiasLetivos }} dias letivos</strong> no ano.
      <span v-if="totalDiasLetivos < 200" class="destaque">
        A LDB exige no mínimo 200 dias letivos.
      </span>
    </p>

    <ul v-if="tentouSalvar && erros.length" class="erro">
      <li v-for="e in erros" :key="e">{{ e }}</li>
    </ul>
    <p v-if="erroApi" class="erro">{{ erroApi }}</p>

    <footer class="rodape-acoes">
      <span class="rodape-acoes__texto"><span v-if="salvo" class="ok">✓ Ano letivo salvo.</span></span>
      <button type="submit" class="primario">Salvar ano letivo</button>
    </footer>
  </form>
</template>
