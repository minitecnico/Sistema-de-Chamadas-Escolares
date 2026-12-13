<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useIdentidadeStore } from '@/stores/identidade'
import SeletorLogo from '@/components/SeletorLogo.vue'
import CabecalhoRelatorio from '@/components/CabecalhoRelatorio.vue'
import { disciplinasDaRede } from '@/domain/ficha'
import type { Escola, Rede } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'

const identidade = useIdentidadeStore()
const { rede, escolas } = storeToRefs(identidade)

const form = ref<Rede>({ ...rede.value })
const disciplinasTexto = ref('')
const salvo = ref(false)

function preencherModelo() {
  disciplinasTexto.value = disciplinasDaRede(rede.value).join('\n')
}
preencherModelo()
const erro = ref<string | null>(null)

onMounted(async () => {
  await identidade.carregar()
  form.value = { ...rede.value }
  preencherModelo()
})

// Pré-visualiza a cor no sistema enquanto edita.
watch(
  () => form.value.corPrimaria,
  (cor) => document.documentElement.style.setProperty('--cor-primaria', cor),
)

// Sem salvar, volta à cor gravada ao sair da tela.
onBeforeUnmount(() => document.documentElement.style.setProperty('--cor-primaria', rede.value.corPrimaria))

const escolaExemplo = (): Escola =>
  escolas.value[0] ?? { id: 'exemplo', codigo: '00000000', nome: 'Escola de exemplo', municipio: 'Município' }

async function salvar() {
  salvo.value = false
  erro.value = null
  if (!form.value.nome.trim()) {
    erro.value = 'Informe o nome da rede/secretaria.'
    return
  }
  try {
    const lista = (texto: string, separador: RegExp) =>
      texto.split(separador).map((item) => item.trim()).filter(Boolean)
    await identidade.salvarRede({
      ...form.value,
      nome: form.value.nome.trim(),
      disciplinas: lista(disciplinasTexto.value, /\n/),
    })
    preencherModelo()
    salvo.value = true
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao salvar.'
  }
}
</script>

<template>
  <CabecalhoPagina titulo="Configurações" subtitulo="Identidade da rede de ensino. A logo de cada escola é configurada em Escolas." />

  <form class="formulario estreito" @submit.prevent="salvar">
    <fieldset>
      <legend>Rede de ensino</legend>
      <label class="largo">
        Nome da rede / secretaria *
        <input v-model="form.nome" placeholder="Ex.: Secretaria Municipal de Educação de ..." />
      </label>
      <label>
        Cor principal
        <input v-model="form.corPrimaria" type="color" class="seletor-cor" />
      </label>
    </fieldset>

    <fieldset>
      <legend>Logo da rede</legend>
      <SeletorLogo v-model="form.logo" rotulo="Brasão da prefeitura ou logo da secretaria" />
    </fieldset>

    <fieldset>
      <legend>Modelo do Diário de Classe</legend>
      <p class="info">
        Disciplinas da tabela de notas da ficha do aluno. Vazio volta ao padrão. As colunas de cada trimestre
        seguem a composição das notas: <RouterLink to="/configuracoes/notas">Configurar notas</RouterLink>.
      </p>
      <label class="largo">
        Disciplinas (uma por linha)
        <textarea v-model="disciplinasTexto" rows="9" class="campo-texto"></textarea>
      </label>
    </fieldset>

    <fieldset>
      <legend>Pré-visualização do cabeçalho dos relatórios</legend>
      <div class="previa-relatorio">
        <CabecalhoRelatorio
          :rede="form"
          :escola="escolaExemplo()"
          titulo="Diário de Frequência — Março de 2026"
          :detalhes="['Turma: 6º Ano A · Turno: Manhã']"
        />
      </div>
    </fieldset>

    <p v-if="erro" class="erro">{{ erro }}</p>
    <footer class="rodape-acoes">
      <span class="rodape-acoes__texto"><span v-if="salvo" class="ok">✓ Configurações salvas.</span></span>
      <button type="submit" class="primario">Salvar configurações</button>
    </footer>
  </form>

  <section class="atalhos">
    <h2>Outras configurações</h2>
    <ul class="grade-cartoes">
      <li><RouterLink to="/configuracoes/notas" class="cartao"><strong>Notas</strong><small>Atividades, CV e média para aprovação</small></RouterLink></li>
      <li><RouterLink to="/ano-letivo" class="cartao"><strong>Ano letivo</strong><small>Calendário, feriados e recessos</small></RouterLink></li>
      <li><RouterLink to="/escolas" class="cartao"><strong>Escolas</strong><small>Dados e logo de cada escola</small></RouterLink></li>
      <li><RouterLink to="/importar" class="cartao"><strong>Importar planilha</strong><small>Escolas, turmas e alunos em lote</small></RouterLink></li>
    </ul>
  </section>
</template>
