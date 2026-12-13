<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '@/services/api'
import {
  calcularFrequencia,
  calendarioDaTurma,
  chamadasPendentes,
  desfazerSemAula,
  diasLetivos,
  formatarData,
  FREQUENCIA_MINIMA,
  hoje,
  marcarSemAula,
  MOTIVOS_SEM_AULA,
  novoControle,
  sugerirInicioControle,
  validarInicioControle,
} from '@/domain/calendario'
import { agruparPorMes } from '@/domain/diario'
import type { Aluno, AnoLetivo, Chamada, ControleTurma, Turma } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import ContadorResumo from '@/components/ContadorResumo.vue'

const props = defineProps<{ turmaId: string }>()

const turma = ref<Turma | null>(null)
const alunos = ref<Aluno[]>([])
const chamadas = ref<Chamada[]>([])
const anoLetivo = ref<AnoLetivo | null>(null)
const controle = ref<ControleTurma | null>(null)
const carregando = ref(true)
const erro = ref<string | null>(null)
const mensagem = ref<string | null>(null)
const hojeIso = hoje()

watch(
  () => props.turmaId,
  async (id) => {
    carregando.value = true
    erro.value = null
    try {
      const [turmas, lista, feitas, ano] = await Promise.all([
        api.listarTurmas(),
        api.listarAlunos(id),
        api.listarChamadas(id),
        api.obterAnoLetivo(),
      ])
      turma.value = turmas.find((t) => t.id === id) ?? null
      alunos.value = lista
      chamadas.value = feitas
      anoLetivo.value = ano
      controle.value = ano ? ((await api.obterControleTurma(id, ano.ano)) ?? novoControle(id, ano.ano)) : null
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao carregar a frequência.'
    } finally {
      carregando.value = false
    }
  },
  { immediate: true },
)

const calendario = computed(() => (anoLetivo.value ? calendarioDaTurma(anoLetivo.value, controle.value) : null))
const datasComChamada = computed(() => chamadas.value.map((c) => c.data))
const diasAteHoje = computed(() => (calendario.value ? diasLetivos(calendario.value, hojeIso).length : 0))
const pendentes = computed(() =>
  calendario.value ? chamadasPendentes(calendario.value, datasComChamada.value, hojeIso) : [],
)
/** Os mais recentes primeiro: são os que o professor ainda lembra. */
const recentes = computed(() => [...pendentes.value].reverse().slice(0, 5))
const sugestaoInicio = computed(() =>
  calendario.value && !controle.value?.inicioControle
    ? sugerirInicioControle(calendario.value, datasComChamada.value, hojeIso)
    : null,
)
const frequencia = computed(() =>
  [...calcularFrequencia(alunos.value, chamadas.value)].sort((a, b) => a.aluno.nome.localeCompare(b.aluno.nome, 'pt-BR')),
)

async function gravar(novo: ControleTurma, aviso: string) {
  erro.value = null
  try {
    await api.salvarControleTurma(novo)
    controle.value = novo
    mensagem.value = aviso
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao salvar.'
  }
}

// ---- Início do controle ----
const editandoInicio = ref(false)
const inicioDigitado = ref('')
const erroInicio = computed(() =>
  anoLetivo.value ? validarInicioControle(inicioDigitado.value || null, anoLetivo.value, hojeIso) : null,
)

function editarInicio() {
  inicioDigitado.value = controle.value?.inicioControle ?? anoLetivo.value?.inicio ?? ''
  editandoInicio.value = true
}

async function salvarInicio(data: string | null) {
  if (!controle.value || !anoLetivo.value) return
  const inicio = data && data > anoLetivo.value.inicio ? data : null
  await gravar({ ...controle.value, inicioControle: inicio }, inicio
    ? `✓ Chamadas controladas a partir de ${formatarData(inicio)}.`
    : '✓ Chamadas controladas desde o início do ano letivo.')
  editandoInicio.value = false
}

// ---- Revisão em lote: marcar dias como "sem aula nesta turma" ----
const revisando = ref(false)
const selecionados = ref<string[]>([])
const motivo = ref('')
const mesesPendentes = computed(() => agruparPorMes(pendentes.value))

function alternarMes(datas: string[]) {
  const todos = datas.every((d) => selecionados.value.includes(d))
  selecionados.value = todos
    ? selecionados.value.filter((d) => !datas.includes(d))
    : [...new Set([...selecionados.value, ...datas])]
}

function fecharRevisao() {
  revisando.value = false
  selecionados.value = []
  motivo.value = ''
}

async function marcarSelecionados() {
  if (!controle.value || !selecionados.value.length || !motivo.value.trim()) return
  const total = selecionados.value.length
  await gravar(
    marcarSemAula(controle.value, selecionados.value, motivo.value, new Date().toISOString()),
    `✓ ${total} ${total === 1 ? 'dia marcado' : 'dias marcados'} como sem aula.`,
  )
  fecharRevisao()
}

async function desfazer(data: string) {
  if (!controle.value) return
  await gravar(desfazerSemAula(controle.value, data), `✓ ${formatarData(data)} voltou a exigir chamada.`)
}
</script>

<template>
  <CabecalhoPagina
    :titulo="`Frequência${turma ? ` — ${turma.nome}` : ''}`"
    :voltar="{ to: '/', rotulo: 'Turmas' }"
    subtitulo="Frequência = presenças ÷ aulas com chamada registrada. Dias sem chamada não contam."
  >
    <template #acoes>
      <RouterLink :to="{ name: 'chamada-semana', params: { turmaId } }" class="botao primario">Fazer chamada</RouterLink>
    </template>
  </CabecalhoPagina>
  <p v-if="erro" class="erro">{{ erro }}</p>
  <p v-if="carregando" class="info">Carregando…</p>

  <template v-else>
    <p v-if="!anoLetivo" class="aviso">
      Configure o <RouterLink to="/ano-letivo">ano letivo</RouterLink> para ver os dias pendentes.
    </p>

    <div class="contadores">
      <ContadorResumo :valor="diasAteHoje" rotulo="Dias com aula até hoje" />
      <ContadorResumo :valor="chamadas.length" rotulo="Chamadas feitas" tom="verde" />
      <ContadorResumo :valor="pendentes.length" rotulo="Dias sem chamada" :tom="pendentes.length > 0 ? 'vermelho' : null" />
    </div>

    <p v-if="mensagem" class="ok" role="status">{{ mensagem }}</p>

    <section v-if="anoLetivo && controle" class="cartao pendencias">
      <!-- Sugestão: a turma começou a usar o sistema depois do início do ano -->
      <div v-if="sugestaoInicio" class="pendencias__sugestao">
        <span>
          A primeira chamada desta turma foi em <strong>{{ formatarData(sugestaoInicio) }}</strong>. Os dias antes disso
          provavelmente são de antes de usar o sistema.
        </span>
        <button type="button" class="primario" @click="salvarInicio(sugestaoInicio)">
          Controlar a partir de {{ formatarData(sugestaoInicio) }}
        </button>
      </div>

      <header class="pendencias__cabecalho">
        <div>
          <h2 v-if="pendentes.length">⚠ {{ pendentes.length }} {{ pendentes.length === 1 ? 'dia' : 'dias' }} sem chamada</h2>
          <h2 v-else>✓ Nenhum dia sem chamada</h2>
          <p class="info">Dia sem chamada não conta presença nem falta. Faça a chamada ou marque que não houve aula.</p>
        </div>
        <button v-if="pendentes.length && !revisando" type="button" @click="revisando = true">Revisar dias</button>
      </header>

      <ul v-if="pendentes.length && !revisando" class="pendencias__recentes" aria-label="Dias sem chamada mais recentes">
        <li v-for="d in recentes" :key="d">
          <RouterLink :to="{ name: 'chamada-semana', params: { turmaId }, query: { semana: d } }" class="botao">
            {{ formatarData(d).slice(0, 5) }}
          </RouterLink>
        </li>
        <li v-if="pendentes.length > recentes.length" class="info">e mais {{ pendentes.length - recentes.length }}</li>
      </ul>

      <!-- Revisão em lote -->
      <div v-if="revisando" class="pendencias__revisao">
        <p class="info">Selecione os dias em que <strong>não houve aula</strong> nesta turma. Eles deixam de ficar pendentes.</p>
        <details v-for="(mes, i) in mesesPendentes" :key="mes.chave" class="pendencias__mes" :open="i === 0">
          <summary>
            <span>{{ mes.titulo }}</span>
            <span class="badge alerta">{{ mes.dias.length }}</span>
          </summary>
          <button type="button" class="botao-icone" @click="alternarMes(mes.dias.map((d) => d.data))">
            {{ mes.dias.every((d) => selecionados.includes(d.data)) ? 'Desmarcar o mês' : 'Selecionar o mês' }}
          </button>
          <ul class="pendencias__dias">
            <li v-for="d in mes.dias" :key="d.data">
              <label :class="['dia-selecao', { ativo: selecionados.includes(d.data) }]">
                <input v-model="selecionados" type="checkbox" :value="d.data" class="oculto" />
                <strong>{{ d.dia }}</strong>
                <small>{{ d.semana }}</small>
              </label>
            </li>
          </ul>
        </details>

        <footer class="rodape-acoes">
          <span class="rodape-acoes__texto">
            {{ selecionados.length }} {{ selecionados.length === 1 ? 'dia selecionado' : 'dias selecionados' }}
          </span>
          <input
            v-model="motivo"
            list="motivos-sem-aula"
            placeholder="Motivo (obrigatório)"
            aria-label="Motivo de não ter havido aula"
            class="pendencias__motivo"
          />
          <datalist id="motivos-sem-aula">
            <option v-for="m in MOTIVOS_SEM_AULA" :key="m" :value="m" />
          </datalist>
          <button type="button" @click="fecharRevisao">Cancelar</button>
          <button
            type="button"
            class="primario"
            :disabled="!selecionados.length || !motivo.trim()"
            @click="marcarSelecionados"
          >
            Marcar sem aula
          </button>
        </footer>
      </div>

      <!-- Início do controle -->
      <div class="pendencias__inicio">
        <template v-if="!editandoInicio">
          <span class="info">
            Chamadas controladas desde
            <strong>{{ formatarData(controle.inicioControle ?? anoLetivo.inicio) }}</strong>
            {{ controle.inicioControle ? '' : '(início do ano letivo)' }}
          </span>
          <button type="button" class="botao-icone" @click="editarInicio">Alterar</button>
        </template>
        <template v-else>
          <label>
            Controlar a partir de
            <input v-model="inicioDigitado" type="date" :min="anoLetivo.inicio" :max="hojeIso" />
          </label>
          <span v-if="erroInicio" class="erro">{{ erroInicio }}</span>
          <button type="button" @click="editandoInicio = false">Cancelar</button>
          <button type="button" class="primario" :disabled="!!erroInicio" @click="salvarInicio(inicioDigitado || null)">
            Salvar
          </button>
        </template>
      </div>
    </section>

    <details v-if="controle?.diasSemAula.length" class="cartao recolhivel">
      <summary>Dias sem aula nesta turma ({{ controle.diasSemAula.length }})</summary>
      <ul class="lista-simples">
        <li v-for="d in controle.diasSemAula" :key="d.data">
          <span><strong>{{ formatarData(d.data) }}</strong> · {{ d.motivo }}</span>
          <button type="button" class="botao-icone" @click="desfazer(d.data)">Desfazer</button>
        </li>
      </ul>
    </details>

    <section class="secao">
      <h2>Por aluno</h2>
      <div class="rolagem cartao-tabela">
        <table class="tabela tabela-frequencia">
          <thead>
            <tr>
              <th>Aluno</th>
              <th>Presenças</th>
              <th>Faltas</th>
              <th>Justificadas</th>
              <th>Frequência</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in frequencia" :key="f.aluno.id">
              <td class="tabela-frequencia__nome">{{ f.aluno.nome }}</td>
              <td>{{ f.presencas }}</td>
              <td>{{ f.faltas }}</td>
              <td>{{ f.justificadas }}</td>
              <td>
                <span v-if="f.percentual === null" class="info">—</span>
                <span v-else :class="['badge', f.percentual < FREQUENCIA_MINIMA ? 'alerta' : 'ok']">
                  {{ f.percentual.toLocaleString('pt-BR') }}%
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </template>
</template>
