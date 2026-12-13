<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useChamadaStore } from '@/stores/chamada'
import { useIdentidadeStore } from '@/stores/identidade'
import { ROTULOS_TURNO, type Turma } from '@/types'
import { diaDaSemana, formatarData, FREQUENCIA_MINIMA, hoje, NOMES_DIAS } from '@/domain/calendario'
import { linhaDoTempo, type LinhaTempoTurma } from '@/domain/chamada'
import AlunoPresenca from '@/components/AlunoPresenca.vue'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
import ContadorResumo from '@/components/ContadorResumo.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const props = defineProps<{ turmaId: string; data?: string }>()

const router = useRouter()
const store = useChamadaStore()
const { alunos, presencas, data, resumo, carregando, salvo, erro, bloqueio, aviso, registradaEm, editando, salva, modoProva, podeMarcar } =
  storeToRefs(store)

const identidade = useIdentidadeStore()
const turma = ref<Turma | null>(null)
const escola = computed(() => identidade.escolaPorId(turma.value?.escolaId))
const linhaTempo = ref<LinhaTempoTurma | null>(null)
const busca = ref('')

watch(
  () => props.turmaId,
  async (id) => {
    turma.value = (await api.listarTurmas()).find((t) => t.id === id) ?? null
  },
  { immediate: true },
)

watch(
  () => [props.turmaId, props.data] as const,
  ([id, dia]) => store.carregar(id, dia ?? hoje()),
  { immediate: true },
)

// Atualiza "chamadas desde ..." ao abrir, salvar ou excluir.
watch(
  [() => props.turmaId, salva],
  async ([id]) => {
    linhaTempo.value = linhaDoTempo(await api.listarChamadas(id))
  },
  { immediate: true },
)

const diaSemana = computed(() => NOMES_DIAS[diaDaSemana(data.value)])
const hojeIso = hoje()

const listaFiltrada = computed(() => {
  const termo = busca.value.trim().toLocaleLowerCase('pt-BR')
  return alunos.value
    .map((aluno, i) => ({ aluno, numero: i + 1 }))
    .filter(({ aluno }) => !termo || aluno.nome.toLocaleLowerCase('pt-BR').includes(termo))
})

function trocarData(evento: Event) {
  const valor = (evento.target as HTMLInputElement).value
  if (valor) router.replace({ query: { data: valor } })
}

async function excluir() {
  const ok = window.confirm(
    `Enviar a chamada de ${formatarData(data.value)} para a lixeira?\n\nEla deixa de contar na frequência. Dá para restaurar depois em Configurações → Lixeira de chamadas.`,
  )
  if (ok) await store.excluir()
}

const formatarDataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <CabecalhoPagina
    :titulo="`Chamada${turma ? ` — ${turma.nome}` : ''}`"
    :voltar="{ to: '/', rotulo: 'Turmas' }"
    :subtitulo="turma ? [escola?.nome, ROTULOS_TURNO[turma.turno], turma.professor].filter(Boolean).join(' · ') : ''"
  >
    <template #acoes>
      <RouterLink :to="{ name: 'frequencia', params: { turmaId } }" class="botao">Frequência</RouterLink>
      <RouterLink :to="{ name: 'chamada-prova' }" class="botao">Modo prova</RouterLink>
      <RouterLink :to="{ name: 'chamada-semana', params: { turmaId }, query: { semana: data } }" class="botao">Semana</RouterLink>
    </template>
  </CabecalhoPagina>

  <div class="filtros filtros--simples">
    <label>
      Data
      <input type="date" :value="data" :max="hojeIso" @change="trocarData" />
    </label>
    <span class="dia-semana">{{ diaSemana }}, {{ formatarData(data) }}</span>
    <label class="filtros__busca">
      Buscar aluno
      <input v-model="busca" type="search" placeholder="Nome do aluno" />
    </label>
  </div>

  <p v-if="linhaTempo?.primeira" class="info linha-tempo">
    Chamadas desta turma desde {{ formatarData(linhaTempo.primeira) }} · {{ linhaTempo.total }} registrada(s)
  </p>

  <p v-if="bloqueio" class="aviso">{{ bloqueio }}</p>
  <p v-else-if="aviso" class="aviso">{{ aviso }}</p>
  <p v-if="modoProva" class="aviso aviso--prova">Chamada feita em MODO PROVA — turmas misturadas na sala.</p>

  <div v-if="salva && !editando" class="faixa-bloqueio">
    <span>
      🔒 Chamada salva e bloqueada para evitar alterações acidentais.
      <small v-if="registradaEm">Última alteração: {{ formatarDataHora(registradaEm) }}</small>
    </span>
    <span class="acoes">
      <button type="button" class="botao-perigo" @click="excluir">Excluir</button>
      <button type="button" class="primario" :disabled="!!bloqueio" @click="store.editar()">Editar chamada</button>
    </span>
  </div>
  <p v-else-if="!salva && !bloqueio" class="info">
    Chamada ainda não feita neste dia. Enquanto não for salva, o dia fica pendente e
    <strong>não conta presença para ninguém</strong>.
  </p>

  <div class="contadores">
    <ContadorResumo :valor="resumo.presentes" rotulo="Presentes" tom="verde" />
    <ContadorResumo :valor="resumo.faltas" rotulo="Faltas" tom="vermelho" />
    <ContadorResumo :valor="resumo.justificadas" rotulo="Justificadas" tom="amarelo" />
    <ContadorResumo :valor="resumo.pendentes" rotulo="Sem marcar" :tom="resumo.pendentes > 0 ? 'alerta' : null" />
    <ContadorResumo
      :valor="resumo.percentual === null ? '—' : `${resumo.percentual}%`"
      rotulo="Presença do dia"
      :tom="resumo.percentual !== null && resumo.percentual < FREQUENCIA_MINIMA ? 'alerta' : null"
    />
  </div>

  <p v-if="erro" class="erro">{{ erro }}</p>
  <p v-if="carregando" class="info">Carregando…</p>
  <EstadoVazio v-else-if="alunos.length === 0" icone="👥" titulo="Turma sem alunos">
    Cadastre pela <RouterLink to="/importar">planilha</RouterLink>.
  </EstadoVazio>

  <ul v-else class="lista-alunos">
    <AlunoPresenca
      v-for="{ aluno, numero } in listaFiltrada"
      :key="aluno.id"
      :aluno="aluno"
      :numero="numero"
      :status="presencas[aluno.id]"
      :desabilitado="!podeMarcar"
      @marcar="(status) => store.marcar(aluno.id, status)"
    />
  </ul>

  <footer v-if="alunos.length" class="rodape-acoes">
    <span class="rodape-acoes__texto">
      <template v-if="salvo">✓ Chamada salva e bloqueada.</template>
      <template v-else-if="editando && salva">Editando chamada salva.</template>
      <template v-else-if="editando">{{ resumo.faltas + resumo.justificadas }} falta(s) · {{ resumo.pendentes }} sem marcar</template>
      <template v-else>Chamada do dia</template>
    </span>
    <template v-if="editando && !bloqueio">
      <button v-if="salva" type="button" @click="store.cancelarEdicao()">Cancelar</button>
      <button type="button" @click="store.marcarTodosPresentes()">Marcar todos presentes</button>
      <button type="button" class="primario" :disabled="resumo.pendentes > 0" @click="store.salvar()">
        Salvar e bloquear
      </button>
    </template>
    <button v-else-if="salva && !bloqueio" type="button" class="primario" @click="store.editar()">Editar chamada</button>
  </footer>
</template>
