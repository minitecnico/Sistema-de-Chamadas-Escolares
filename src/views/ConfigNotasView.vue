<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useIdentidadeStore } from '@/stores/identidade'
import {
  CONFIG_NOTAS_PADRAO,
  NOTA_MAXIMA,
  TRIMESTRES,
  composicaoDoTrimestre,
  configNotasDaRede,
  copiarConfigNotas,
  novoIdAtividade,
  validarConfigNotas,
} from '@/domain/notas'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import FormulaNotas from '@/components/FormulaNotas.vue'
import type { AtividadeNota, ConfigNotas, Trimestre } from '@/types'

const identidade = useIdentidadeStore()
const { rede } = storeToRefs(identidade)

const form = ref<ConfigNotas>(configNotasDaRede(rede.value))
/** Configuração gravada, para saber se há alteração não salva. */
const gravada = ref(JSON.stringify(form.value))
const alterado = computed(() => JSON.stringify(form.value) !== gravada.value)
const aba = ref<Trimestre>(1)
const salvando = ref(false)
const salvo = ref(false)
const erro = ref<string | null>(null)

function recarregar() {
  form.value = configNotasDaRede(rede.value)
  gravada.value = JSON.stringify(form.value)
}

onMounted(async () => {
  await identidade.carregar()
  recarregar()
})

onBeforeRouteLeave(() => !alterado.value || window.confirm('Há alterações não salvas. Sair mesmo assim?'))

/** Trimestre exibido na tabela: com a mesma composição, sempre o 1º. */
const trimestreAtual = computed<Trimestre>(() => (form.value.mesmaComposicao ? 1 : aba.value))
const atividades = computed(() => composicaoDoTrimestre(form.value, trimestreAtual.value))
const validacao = computed(() => validarConfigNotas(form.value))

function alternarMesma(evento: Event) {
  const mesma = (evento.target as HTMLInputElement).checked
  if (!mesma) {
    // Cada trimestre começa com a composição que valia para os três.
    const base = form.value.composicoes[0] ?? []
    form.value.composicoes = TRIMESTRES.map(() => base.map((a) => ({ ...a })))
    aba.value = 1
  }
  form.value.mesmaComposicao = mesma
}

function idsUsados(): string[] {
  return form.value.composicoes.flat().map((a) => a.id)
}

function adicionar(credito: boolean) {
  const nova: AtividadeNota = { id: novoIdAtividade(idsUsados()), nome: '', max: credito ? 1 : NOTA_MAXIMA, credito }
  const lista = atividades.value
  // Notas cheias antes das atividades do crédito variável, como na tabela de lançamento.
  const posicao = credito ? lista.length : lista.filter((a) => !a.credito).length
  lista.splice(posicao, 0, nova)
}

function mudarTipo(atividade: AtividadeNota, valor: string) {
  atividade.credito = valor === 'cv'
  if (!atividade.credito) atividade.max = NOTA_MAXIMA
  else if (atividade.max === NOTA_MAXIMA) atividade.max = 1
}

function mover(indice: number, direcao: -1 | 1) {
  const lista = atividades.value
  const destino = indice + direcao
  if (destino < 0 || destino >= lista.length) return
  const [item] = lista.splice(indice, 1)
  if (item) lista.splice(destino, 0, item)
}

function remover(indice: number) {
  const atividade = atividades.value[indice]
  if (!atividade) return
  const nome = atividade.nome.trim() || 'esta atividade'
  if (!window.confirm(`Remover "${nome}"? As notas já lançadas nela deixam de contar na média (não são apagadas).`)) return
  atividades.value.splice(indice, 1)
}

function copiarParaOutros() {
  if (!window.confirm(`Usar a composição do ${aba.value}º trimestre também nos outros dois?`)) return
  const base = atividades.value
  form.value.composicoes = TRIMESTRES.map(() => base.map((a) => ({ ...a })))
}

function restaurarPadrao() {
  if (!window.confirm('Voltar à composição padrão (Teste, E-Cerm e CV; média 6)?')) return
  form.value = copiarConfigNotas(CONFIG_NOTAS_PADRAO)
  aba.value = 1
}

async function salvar() {
  erro.value = null
  if (validacao.value.erros.length) {
    erro.value = 'Corrija os itens em vermelho antes de salvar.'
    return
  }
  salvando.value = true
  try {
    const config = copiarConfigNotas(form.value)
    config.composicoes = config.composicoes.map((lista) => lista.map((a) => ({ ...a, nome: a.nome.trim() })))
    if (config.mesmaComposicao) {
      const base = config.composicoes[0] ?? []
      config.composicoes = TRIMESTRES.map(() => base.map((a) => ({ ...a })))
    }
    await identidade.salvarRede({ ...rede.value, configNotas: config })
    recarregar()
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
    titulo="Configurar notas"
    :voltar="{ to: '/configuracoes', rotulo: 'Configurações' }"
    subtitulo="Quais atividades compõem a média do trimestre. Vale para todas as escolas, turmas e disciplinas da rede."
  >
    <template #acoes>
      <RouterLink to="/notas" class="botao">Lançar notas</RouterLink>
    </template>
  </CabecalhoPagina>

  <form class="formulario estreito" @submit.prevent="salvar">
    <fieldset>
      <legend>Regras gerais</legend>
      <label class="compacto">
        Média para aprovação
        <input v-model.number="form.mediaAprovacao" type="number" min="0.5" max="10" step="0.5" />
      </label>
      <label class="checkbox">
        <input v-model="form.recuperacao" type="checkbox" />
        Recuperação do trimestre
      </label>
      <label class="checkbox">
        <input :checked="form.mesmaComposicao" type="checkbox" @change="alternarMesma" />
        Mesma composição nos 3 trimestres
      </label>
    </fieldset>

    <fieldset>
      <legend>Atividades{{ form.mesmaComposicao ? '' : ` do ${trimestreAtual}º trimestre` }}</legend>

      <div v-if="!form.mesmaComposicao" class="chips" role="tablist">
        <button
          v-for="t in TRIMESTRES"
          :key="t"
          type="button"
          role="tab"
          :aria-selected="aba === t"
          :class="['chip', { ativo: aba === t }]"
          @click="aba = t"
        >
          {{ t }}º trimestre
        </button>
        <button type="button" class="botao-icone" @click="copiarParaOutros">Copiar para os outros trimestres</button>
      </div>

      <p class="info">
        <strong>Nota cheia</strong> vale 10 e entra sozinha na média (ex.: Teste).
        <strong>Crédito variável</strong> é uma atividade menor que soma no CV (ex.: Projeto vale 5); o CV vai até 10 e
        entra na média como uma nota.
      </p>

      <div class="rolagem largura-total cartao-tabela">
        <table class="tabela tabela-atividades">
          <thead>
            <tr>
              <th>Ordem</th>
              <th>Nome</th>
              <th>Tipo</th>
              <th>Vale</th>
              <th><span class="oculto">Remover</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(a, i) in atividades" :key="a.id">
              <td class="tabela-atividades__ordem">
                <button type="button" class="botao-icone" :disabled="i === 0" :aria-label="`Subir ${a.nome}`" @click="mover(i, -1)">↑</button>
                <button
                  type="button"
                  class="botao-icone"
                  :disabled="i === atividades.length - 1"
                  :aria-label="`Descer ${a.nome}`"
                  @click="mover(i, 1)"
                >↓</button>
              </td>
              <td>
                <input v-model="a.nome" :aria-label="`Nome da atividade ${i + 1}`" placeholder="Ex.: Prova" maxlength="40" />
              </td>
              <td>
                <select
                  :value="a.credito ? 'cv' : 'nota'"
                  :aria-label="`Tipo de ${a.nome}`"
                  @change="mudarTipo(a, ($event.target as HTMLSelectElement).value)"
                >
                  <option value="nota">Nota cheia (vale 10)</option>
                  <option value="cv">Crédito variável (soma no CV)</option>
                </select>
              </td>
              <td>
                <input
                  v-if="a.credito"
                  v-model.number="a.max"
                  type="number"
                  min="0.5"
                  max="10"
                  step="0.5"
                  class="campo-nota"
                  :aria-label="`Quanto vale ${a.nome}`"
                />
                <span v-else>10</span>
              </td>
              <td>
                <button type="button" class="botao-icone botao-perigo" :aria-label="`Remover ${a.nome}`" @click="remover(i)">✕</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="acoes largura-total">
        <button type="button" @click="adicionar(false)">+ Nota cheia</button>
        <button type="button" @click="adicionar(true)">+ Crédito variável</button>
      </div>
    </fieldset>

    <fieldset>
      <legend>Como fica a conta{{ form.mesmaComposicao ? '' : ` (${trimestreAtual}º trimestre)` }}</legend>
      <FormulaNotas
        :atividades="atividades"
        :media-aprovacao="form.mediaAprovacao"
        :recuperacao="form.recuperacao"
      />
      <ul v-if="validacao.erros.length" class="lista-validacao erro">
        <li v-for="e in validacao.erros" :key="e">{{ e }}</li>
      </ul>
      <ul v-if="validacao.avisos.length" class="lista-validacao aviso">
        <li v-for="a in validacao.avisos" :key="a">{{ a }}</li>
      </ul>
      <p class="info">
        Mudar a composição recalcula as médias já lançadas. Renomear não perde notas; remover uma atividade só tira as
        notas dela da conta.
      </p>
    </fieldset>

    <p v-if="erro" class="erro">{{ erro }}</p>
    <footer class="rodape-acoes">
      <span class="rodape-acoes__texto">
        <template v-if="alterado">Alterações não salvas.</template>
        <span v-else-if="salvo" class="ok">✓ Configuração salva.</span>
      </span>
      <button type="button" @click="restaurarPadrao">Restaurar padrão</button>
      <button type="submit" class="primario" :disabled="salvando || !alterado">
        {{ salvando ? 'Salvando…' : 'Salvar configuração' }}
      </button>
    </footer>
  </form>
</template>
