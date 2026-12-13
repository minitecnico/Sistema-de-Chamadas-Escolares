<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink, useRouter } from 'vue-router'
import { api } from '@/services/api'
import { calendarioDaTurma, dataValida, formatarData, hoje, somarDias } from '@/domain/calendario'
import { SIGLAS_STATUS } from '@/domain/diario'
import {
  diasIncompletos,
  montarSemana,
  preencherPresentes,
  proximoStatus,
  segundaDaSemana,
  type DiaDaSemana,
  type MarcasSemana,
} from '@/domain/semana'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ROTULOS_TURNO, type Aluno, type AnoLetivo, type Chamada, type Turma } from '@/types'

const props = defineProps<{ turmaId: string; semana?: string }>()

const router = useRouter()
const hojeIso = hoje()
const semanaAtual = segundaDaSemana(hojeIso)
const segunda = computed(() => segundaDaSemana(props.semana && dataValida(props.semana) ? props.semana : hojeIso))

const turma = ref<Turma | null>(null)
const alunos = ref<Aluno[]>([])
const calendario = ref<AnoLetivo | null>(null)
const chamadas = ref<Chamada[]>([])
const carregando = ref(true)
const salvando = ref(false)
const erro = ref<string | null>(null)
const mensagem = ref<string | null>(null)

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
      alunos.value = [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      calendario.value = ano ? calendarioDaTurma(ano, await api.obterControleTurma(id, ano.ano)) : null
      chamadas.value = feitas
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao carregar a turma.'
    } finally {
      carregando.value = false
    }
  },
  { immediate: true },
)

const salvasPorData = computed(() => new Map(chamadas.value.map((c) => [c.data, c])))
const dias = computed(() => montarSemana(segunda.value, calendario.value, hojeIso, salvasPorData.value.keys()))
const alunoIds = computed(() => alunos.value.map((a) => a.id))

// ---- Edição da semana ----
const marcas = ref<MarcasSemana>({})
/** Dias mexidos que serão salvos. */
const alterados = ref<string[]>([])
/** Dias já salvos que o professor destravou para corrigir. */
const editando = ref<string[]>([])
/** Dias que o calendário marca sem aula, mas o professor confirmou que houve aula. */
const liberados = ref<string[]>([])

/** Começa só com o que já está salvo: nada é preenchido sozinho. */
function reiniciar() {
  marcas.value = Object.fromEntries(
    [...salvasPorData.value.values()]
      .filter((c) => dias.value.some((d) => d.data === c.data))
      .map((c) => [c.data, Object.fromEntries(c.registros.map((r) => [r.alunoId, r.status]))]),
  )
  alterados.value = []
  editando.value = []
  liberados.value = []
}
watch([segunda, chamadas], reiniciar, { immediate: true })

const salva = (data: string) => salvasPorData.value.has(data)

function podeEditar(d: DiaDaSemana): boolean {
  if (d.estado === 'futuro') return false
  if (d.estado === 'sem-aula' && !liberados.value.includes(d.data)) return false
  return !salva(d.data) || editando.value.includes(d.data)
}
const diasEditaveis = computed(() => dias.value.filter(podeEditar).map((d) => d.data))
/** Dias com aula na semana que ainda não têm chamada salva. */
const pendentesNaSemana = computed(() => dias.value.filter((d) => d.estado === 'aberto' && !salva(d.data)).length)

function marcarAlterado(datas: string[]) {
  alterados.value = [...new Set([...alterados.value, ...datas])]
  mensagem.value = null
}

function tocar(d: DiaDaSemana, alunoId: string) {
  if (!podeEditar(d)) return
  const dia = marcas.value[d.data] ?? {}
  marcas.value = { ...marcas.value, [d.data]: { ...dia, [alunoId]: proximoStatus(dia[alunoId]) } }
  marcarAlterado([d.data])
}

function todosPresentes(datas: string[]) {
  if (!datas.length) return
  marcas.value = preencherPresentes(marcas.value, datas, alunoIds.value)
  marcarAlterado(datas)
}

const incompletos = computed(() => diasIncompletos(marcas.value, alterados.value, alunoIds.value))
const rotuloDia = (data: string) => {
  const d = dias.value.find((x) => x.data === data)
  return d ? `${d.sigla} ${d.dia}` : formatarData(data)
}

async function salvar() {
  if (!alterados.value.length || incompletos.value.length) return
  salvando.value = true
  erro.value = null
  try {
    const registradaEm = new Date().toISOString()
    for (const data of alterados.value) {
      const dia = marcas.value[data] ?? {}
      await api.salvarChamada({
        turmaId: props.turmaId,
        data,
        registros: alunos.value.flatMap((a) => (dia[a.id] ? [{ alunoId: a.id, status: dia[a.id]! }] : [])),
        registradaEm,
        modoProva: salvasPorData.value.get(data)?.modoProva ?? false,
      })
    }
    const total = alterados.value.length
    chamadas.value = await api.listarChamadas(props.turmaId)
    mensagem.value = `✓ ${total} ${total === 1 ? 'dia salvo' : 'dias salvos'} no Diário de Classe.`
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao salvar a semana.'
  } finally {
    salvando.value = false
  }
}

const confirmarSaida = () => !alterados.value.length || window.confirm('Há chamadas não salvas nesta semana. Sair mesmo assim?')
onBeforeRouteLeave(confirmarSaida)

function irPara(novaSegunda: string) {
  if (!confirmarSaida()) return
  router.replace({ query: novaSegunda === semanaAtual ? {} : { semana: novaSegunda } })
}

const titulo = computed(() => {
  const fim = dias.value[dias.value.length - 1]?.data ?? segunda.value
  return `${formatarData(segunda.value).slice(0, 5)} a ${formatarData(fim)}`
})
</script>

<template>
  <CabecalhoPagina
    :titulo="`Chamada da semana${turma ? ` — ${turma.nome}` : ''}`"
    :voltar="{ to: '/', rotulo: 'Turmas' }"
    :subtitulo="turma ? [ROTULOS_TURNO[turma.turno], turma.professor].filter(Boolean).join(' · ') : ''"
  >
    <template #acoes>
      <RouterLink :to="{ name: 'frequencia', params: { turmaId } }" class="botao">Frequência</RouterLink>
      <RouterLink :to="{ name: 'chamada', params: { turmaId } }" class="botao">Chamada de um dia</RouterLink>
    </template>
  </CabecalhoPagina>

  <p v-if="erro" class="erro">{{ erro }}</p>
  <p v-if="carregando" class="info">Carregando…</p>

  <template v-else>
    <p v-if="!calendario" class="aviso">
      Configure o <RouterLink to="/ano-letivo">ano letivo</RouterLink> antes de fazer chamadas.
    </p>

    <div class="semana-nav">
      <button type="button" class="botao-icone" aria-label="Semana anterior" @click="irPara(somarDias(segunda, -7))">◀</button>
      <strong class="semana-nav__titulo">{{ titulo }}</strong>
      <button
        type="button"
        class="botao-icone"
        aria-label="Próxima semana"
        :disabled="segunda >= semanaAtual"
        @click="irPara(somarDias(segunda, 7))"
      >▶</button>
      <button v-if="segunda !== semanaAtual" type="button" @click="irPara(semanaAtual)">Esta semana</button>
      <button type="button" class="semana-nav__todos" :disabled="!diasEditaveis.length" @click="todosPresentes(diasEditaveis)">
        ✓ Todos presentes na semana
      </button>
    </div>

    <p class="info">
      Toque no quadrado para trocar: <b>P</b> → <b>F</b> → <b>J</b>. Só conta o que for salvo; dia não salvo continua
      pendente. <template v-if="pendentesNaSemana">Faltam {{ pendentesNaSemana }} dia(s) nesta semana.</template>
    </p>

    <EstadoVazio v-if="alunos.length === 0" icone="👥" titulo="Turma sem alunos">
      Cadastre pela <RouterLink to="/importar">planilha</RouterLink>.
    </EstadoVazio>

    <div v-else class="rolagem cartao-tabela">
      <table class="tabela tabela-semana">
        <thead>
          <tr>
            <th class="fixa fixa--numero">Nº</th>
            <th class="fixa fixa--nome">Aluno</th>
            <th v-for="d in dias" :key="d.data" :class="['semana-dia', d.estado, { hoje: d.data === hojeIso }]">
              <span class="semana-dia__titulo">{{ d.sigla }} <b>{{ d.dia }}</b></span>
              <small v-if="d.estado === 'futuro'">—</small>
              <template v-else-if="d.estado === 'sem-aula' && !liberados.includes(d.data)">
                <small class="semana-dia__motivo" :title="d.motivo ?? ''">{{ d.motivo }}</small>
                <button v-if="d.liberavel" type="button" class="botao-icone" @click="liberados.push(d.data)">Houve aula</button>
              </template>
              <template v-else-if="salva(d.data) && !editando.includes(d.data)">
                <small>🔒 Salva</small>
                <button type="button" class="botao-icone" @click="editando.push(d.data)">Editar</button>
              </template>
              <button v-else type="button" class="botao-icone" @click="todosPresentes([d.data])">✓ Todos</button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(aluno, i) in alunos" :key="aluno.id">
            <td class="fixa fixa--numero">{{ i + 1 }}</td>
            <td class="fixa fixa--nome tabela-semana__nome">{{ aluno.nome }}</td>
            <td v-for="d in dias" :key="d.data" :class="['semana-celula', d.estado, { hoje: d.data === hojeIso }]">
              <button
                v-if="podeEditar(d)"
                type="button"
                :class="['marca-presenca', marcas[d.data]?.[aluno.id] ?? 'vazia']"
                :aria-label="`${aluno.nome}, ${d.sigla} ${d.dia}: ${marcas[d.data]?.[aluno.id] ?? 'sem marcar'}`"
                @click="tocar(d, aluno.id)"
              >
                {{ marcas[d.data]?.[aluno.id] ? SIGLAS_STATUS[marcas[d.data]![aluno.id]!] : '·' }}
              </button>
              <span v-else-if="marcas[d.data]?.[aluno.id]" :class="['marca-presenca', 'fixada', marcas[d.data]![aluno.id]]">
                {{ SIGLAS_STATUS[marcas[d.data]![aluno.id]!] }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer v-if="alunos.length" class="rodape-acoes">
      <span class="rodape-acoes__texto">
        <span v-if="incompletos.length" class="erro">
          Falta marcar: {{ incompletos.map((d) => `${rotuloDia(d.data)} (${d.faltando})`).join(' · ') }}
        </span>
        <template v-else-if="alterados.length">
          {{ alterados.length }} {{ alterados.length === 1 ? 'dia pronto' : 'dias prontos' }} para salvar
        </template>
        <span v-else-if="mensagem" class="ok">{{ mensagem }}</span>
      </span>
      <button v-if="alterados.length" type="button" @click="reiniciar">Descartar</button>
      <button
        type="button"
        class="primario"
        :disabled="!alterados.length || incompletos.length > 0 || salvando"
        @click="salvar"
      >
        {{ salvando ? 'Salvando…' : 'Salvar semana' }}
      </button>
    </footer>
  </template>
</template>
