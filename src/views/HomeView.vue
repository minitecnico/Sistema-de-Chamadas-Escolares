<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import { alertasFrequencia, calendarioDaTurma, FREQUENCIA_MINIMA, formatarData, hoje, type FrequenciaAluno } from '@/domain/calendario'
import { contarChamada } from '@/domain/chamada'
import {
  coberturaDaTurma,
  frequenciaGeral,
  itensDeAtencao,
  saudacao,
  siglaTurma,
  situacaoDeHoje,
  type CoberturaTurma,
  type ItemAtencao,
  type TurmaHoje,
} from '@/domain/painel'
import { ROTULOS_TURNO, type Chamada, type Turma } from '@/types'
import CartaoIndicador from '@/components/CartaoIndicador.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Icone from '@/components/Icone.vue'

interface TurmaDoPainel {
  turma: Turma
  escola: string
  cobertura: CoberturaTurma | null
  hoje: TurmaHoje
}

const identidade = useIdentidadeStore()
const { escolas } = storeToRefs(identidade)

const hojeIso = hoje()
const turmas = ref<TurmaDoPainel[]>([])
const chamadas = ref<Chamada[]>([])
const recentes = ref<Chamada[]>([])
const alertas = ref<FrequenciaAluno[]>([])
const totalAlunos = ref(0)
const semAnoLetivo = ref(false)
const carregando = ref(true)
const erro = ref<string | null>(null)

async function carregar() {
  try {
    const [lista, anoLetivo, alunos, ultimas] = await Promise.all([
      api.listarTurmas(),
      api.obterAnoLetivo(),
      api.listarAlunos(),
      api.listarChamadasRecentes(6),
      identidade.carregar(),
    ])
    semAnoLetivo.value = !anoLetivo
    recentes.value = ultimas
    totalAlunos.value = alunos.length
    const controles = anoLetivo ? await api.listarControlesTurmas(anoLetivo.ano) : []
    const porTurma = await Promise.all(lista.map((t) => api.listarChamadas(t.id)))
    chamadas.value = porTurma.flat()
    turmas.value = lista
      .map((turma, i) => {
        const daTurma = porTurma[i] ?? []
        const calendario = anoLetivo
          ? calendarioDaTurma(anoLetivo, controles.find((c) => c.turmaId === turma.id))
          : null
        return {
          turma,
          escola: identidade.escolaPorId(turma.escolaId)?.nome ?? '',
          cobertura: calendario ? coberturaDaTurma(calendario, daTurma.map((c) => c.data), hojeIso) : null,
          hoje: situacaoDeHoje(calendario, daTurma, hojeIso),
        }
      })
      .sort((a, b) => a.escola.localeCompare(b.escola, 'pt-BR') || a.turma.nome.localeCompare(b.turma.nome, 'pt-BR'))
    alertas.value = alertasFrequencia(alunos, chamadas.value)
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao carregar o painel.'
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

const nomeDaTurma = (id: string) => turmas.value.find((t) => t.turma.id === id)?.turma.nome ?? '—'

// ---- Faixa de boas-vindas ----
const titulo = `${saudacao(new Date().getHours())}, professor(a)`
const dataCurta = (() => {
  const texto = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${hojeIso}T12:00:00Z`))
  return texto.charAt(0).toUpperCase() + texto.slice(1)
})()

const atencao = computed(() => itensDeAtencao(semAnoLetivo.value, turmas.value, alertas.value, nomeDaTurma))
const resumoAtencao = computed(() => {
  const n = atencao.value.length
  if (carregando.value) return 'Carregando…'
  return n ? `${n} ${n === 1 ? 'item pede' : 'itens pedem'} atenção` : 'Tudo em dia'
})

/** Com uma turma só, "Fazer chamada" vai direto; com várias, desce até a lista. */
const destinoChamada = computed<RouteLocationRaw | null>(() =>
  turmas.value.length === 1
    ? { name: 'chamada-semana', params: { turmaId: turmas.value[0]!.turma.id } }
    : null,
)

// ---- Indicadores ----
const comAulaHoje = computed(() => turmas.value.filter((t) => t.hoje.situacao !== 'sem-aula'))
const feitasHoje = computed(() => comAulaHoje.value.filter((t) => t.hoje.situacao === 'feita').length)
const faltamHoje = computed(() => comAulaHoje.value.length - feitasHoje.value)
const diasSemChamada = computed(() => turmas.value.reduce((soma, t) => soma + (t.cobertura?.pendentes.length ?? 0), 0))
const turmasComPendencia = computed(() => turmas.value.filter((t) => t.cobertura?.pendentes.length).length)
const frequencia = computed(() => frequenciaGeral(chamadas.value))

// ---- Precisa de atenção ----
const LIMITE_ATENCAO = 5
const verTodaAtencao = ref(false)
const atencaoVisivel = computed(() =>
  verTodaAtencao.value ? atencao.value : atencao.value.slice(0, LIMITE_ATENCAO),
)

function destinoDoItem(item: ItemAtencao): RouteLocationRaw {
  if (item.destino === 'ano-letivo' || !item.turmaId) return { name: 'ano-letivo' }
  if (item.destino === 'semana') return { name: 'chamada-semana', params: { turmaId: item.turmaId } }
  return { name: 'frequencia', params: { turmaId: item.turmaId } }
}

// ---- Turmas hoje ----
const filtroEscola = ref('')
const busca = ref('')
const turmasFiltradas = computed(() => {
  const termo = busca.value.trim().toLocaleLowerCase('pt-BR')
  return turmas.value.filter(
    ({ turma }) =>
      (!filtroEscola.value || turma.escolaId === filtroEscola.value) &&
      (!termo || `${turma.nome} ${turma.professor ?? ''}`.toLocaleLowerCase('pt-BR').includes(termo)),
  )
})

const hora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''

const SELO_HOJE = {
  feita: { classe: 'selo--verde', texto: 'Feita' },
  pendente: { classe: 'selo--amarelo', texto: 'Pendente' },
  'sem-aula': { classe: 'selo--neutro', texto: 'Sem aula' },
} as const

// ---- Últimas chamadas ----
async function excluirChamada(c: Chamada) {
  const nome = nomeDaTurma(c.turmaId)
  if (!window.confirm(`Enviar a chamada de ${nome} em ${formatarData(c.data)} para a lixeira?\nEla deixa de contar na frequência (dá para restaurar).`)) return
  await api.excluirChamada(c.turmaId, c.data)
  await carregar()
}
</script>

<template>
  <section class="boas-vindas">
    <div class="boas-vindas__textos">
      <h1>{{ titulo }}</h1>
      <p>{{ dataCurta }} · {{ resumoAtencao }}</p>
    </div>
    <div class="acoes boas-vindas__acoes">
      <RouterLink to="/notas" class="botao"><Icone nome="notas" /> Lançar notas</RouterLink>
      <RouterLink :to="{ name: 'diario-de-classe' }" class="botao"><Icone nome="relatorios" /> Diário de Classe</RouterLink>
      <RouterLink v-if="destinoChamada" :to="destinoChamada" class="botao primario">
        <Icone nome="chamada" /> Fazer chamada
      </RouterLink>
      <a v-else href="#turmas" class="botao primario"><Icone nome="chamada" /> Fazer chamada</a>
    </div>
  </section>

  <p v-if="erro" class="erro">{{ erro }}</p>

  <EstadoVazio v-if="!carregando && escolas.length === 0" icone="🏫" titulo="Nenhuma escola cadastrada">
    Cadastre escolas, turmas e alunos de uma vez pela planilha padrão.
    <template #acoes>
      <RouterLink to="/importar" class="botao primario">Importar planilha</RouterLink>
    </template>
  </EstadoVazio>

  <template v-else>
    <div class="indicadores">
      <CartaoIndicador
        icone="chamada"
        rotulo="Chamadas de hoje"
        :valor="comAulaHoje.length ? `${feitasHoje} de ${comAulaHoje.length}` : '—'"
        :detalhe="
          !comAulaHoje.length
            ? 'Hoje não há aula'
            : faltamHoje
              ? `${faltamHoje} ${faltamHoje === 1 ? 'turma ainda sem chamada' : 'turmas ainda sem chamada'}`
              : 'Todas as turmas com chamada'
        "
        :tom="comAulaHoje.length ? (faltamHoje ? 'amarelo' : 'verde') : null"
      />
      <CartaoIndicador
        icone="calendario"
        rotulo="Dias sem chamada"
        :valor="semAnoLetivo ? '—' : diasSemChamada"
        :detalhe="
          semAnoLetivo
            ? 'Configure o ano letivo'
            : diasSemChamada
              ? `em ${turmasComPendencia} ${turmasComPendencia === 1 ? 'turma' : 'turmas'} · não contam presença`
              : 'Tudo registrado'
        "
        :tom="diasSemChamada ? 'vermelho' : null"
      />
      <CartaoIndicador
        icone="frequencia"
        rotulo="Frequência geral"
        :valor="frequencia === null ? '—' : `${frequencia.toLocaleString('pt-BR')}%`"
        detalhe="presenças ÷ chamadas salvas"
        :tom="frequencia !== null && frequencia < FREQUENCIA_MINIMA ? 'vermelho' : null"
      />
      <CartaoIndicador
        icone="alunos"
        :rotulo="`Abaixo de ${FREQUENCIA_MINIMA}%`"
        :valor="alertas.length"
        :detalhe="`de ${totalAlunos} ${totalAlunos === 1 ? 'aluno' : 'alunos'} da rede`"
        :tom="alertas.length ? 'amarelo' : null"
      />
    </div>

    <div class="painel-inicio">
      <div class="painel-inicio__coluna">
        <section class="bloco">
          <header class="bloco__cabecalho">
            <h2><Icone nome="alerta" /> Precisa de atenção</h2>
            <span v-if="atencao.length" class="selo selo--vermelho">{{ atencao.length }}</span>
          </header>
          <p v-if="carregando" class="bloco__vazio info">Carregando…</p>
          <p v-else-if="!atencao.length" class="bloco__vazio ok">
            Nada pendente: chamadas em dia e nenhum aluno abaixo de {{ FREQUENCIA_MINIMA }}%.
          </p>
          <ul v-else class="lista-atencao">
            <li v-for="item in atencaoVisivel" :key="item.chave">
              <RouterLink :to="destinoDoItem(item)" class="item-atencao">
                <span class="item-atencao__titulo">{{ item.titulo }}</span>
                <span class="item-atencao__situacao">
                  <span class="rotulo-mini">Situação</span>
                  <span :class="['selo', item.nivel === 'pendente' ? 'selo--vermelho' : 'selo--amarelo']">
                    {{ item.nivel === 'pendente' ? 'Pendente' : 'Atenção' }}
                  </span>
                </span>
                <span class="item-atencao__detalhe">{{ item.detalhe }}</span>
                <span
                  v-if="item.progresso !== null"
                  :class="['barra', `barra--${item.nivel}`]"
                  aria-hidden="true"
                >
                  <span :style="{ width: `${item.progresso}%` }" />
                </span>
              </RouterLink>
            </li>
          </ul>
          <button
            v-if="atencao.length > LIMITE_ATENCAO"
            type="button"
            class="bloco__rodape"
            @click="verTodaAtencao = !verTodaAtencao"
          >
            {{ verTodaAtencao ? 'Mostrar menos' : `Ver todos (${atencao.length})` }}
          </button>
        </section>

        <section class="bloco">
          <header class="bloco__cabecalho">
            <h2><Icone nome="chamada" /> Últimas chamadas</h2>
            <RouterLink :to="{ name: 'lixeira' }" class="bloco__link">Lixeira</RouterLink>
          </header>
          <p v-if="!recentes.length" class="bloco__vazio info">Nenhuma chamada registrada ainda.</p>
          <ul v-else class="lista-simples">
            <li v-for="c in recentes" :key="`${c.turmaId}:${c.data}`">
              <RouterLink :to="{ name: 'chamada', params: { turmaId: c.turmaId }, query: { data: c.data } }">
                <strong>{{ nomeDaTurma(c.turmaId) }}</strong> · {{ formatarData(c.data) }}
              </RouterLink>
              <span class="lista-simples__detalhe">
                {{ contarChamada(c).presentes }} P · {{ contarChamada(c).faltas }} F
                <span v-if="c.modoProva" class="etiqueta">prova</span>
              </span>
              <button
                type="button"
                class="botao-icone botao-perigo"
                title="Enviar para a lixeira"
                :aria-label="`Enviar para a lixeira a chamada de ${formatarData(c.data)}`"
                @click="excluirChamada(c)"
              >
                <Icone nome="lixeira" />
              </button>
            </li>
          </ul>
        </section>
      </div>

      <section id="turmas" class="bloco">
        <header class="bloco__cabecalho">
          <h2><Icone nome="alunos" /> Turmas hoje</h2>
          <span class="info">{{ turmasFiltradas.length }} de {{ turmas.length }}</span>
        </header>
        <div v-if="escolas.length > 1 || turmas.length > 6" class="bloco__filtros">
          <select v-if="escolas.length > 1" v-model="filtroEscola" aria-label="Escola">
            <option value="">Todas as escolas</option>
            <option v-for="escola in escolas" :key="escola.id" :value="escola.id">{{ escola.nome }}</option>
          </select>
          <input v-model="busca" type="search" placeholder="Buscar turma ou professor(a)" aria-label="Buscar turma" />
        </div>
        <p v-if="carregando" class="bloco__vazio info">Carregando…</p>
        <p v-else-if="!turmasFiltradas.length" class="bloco__vazio info">Nenhuma turma encontrada.</p>
        <ul v-else class="lista-turmas">
          <li v-for="{ turma, escola, hoje: situacao } in turmasFiltradas" :key="turma.id" class="linha-turma">
            <span class="linha-turma__sigla" aria-hidden="true">{{ siglaTurma(turma.nome) }}</span>
            <div class="linha-turma__textos">
              <p>
                <strong>{{ turma.nome }}</strong>
                <span class="linha-turma__escola">{{ escola }}</span>
              </p>
              <small>{{ [ROTULOS_TURNO[turma.turno], turma.professor].filter(Boolean).join(' · ') }}</small>
            </div>
            <div class="linha-turma__situacao" :title="situacao.motivo ?? undefined">
              <span class="rotulo-mini">Hoje</span>
              <span :class="['selo', SELO_HOJE[situacao.situacao].classe]">
                {{ SELO_HOJE[situacao.situacao].texto }}
                <template v-if="situacao.registradaEm"> {{ hora(situacao.registradaEm) }}</template>
              </span>
            </div>
            <div class="linha-turma__acoes">
              <RouterLink
                :to="{ name: 'frequencia', params: { turmaId: turma.id } }"
                class="botao botao-icone"
                title="Frequência"
                :aria-label="`Frequência de ${turma.nome}`"
              >
                <Icone nome="frequencia" />
              </RouterLink>
              <RouterLink :to="{ name: 'chamada-semana', params: { turmaId: turma.id } }" class="botao primario">
                Chamada
              </RouterLink>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </template>
</template>
