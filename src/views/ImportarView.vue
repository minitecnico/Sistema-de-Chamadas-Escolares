<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import { gerarModeloImportacao, lerArquivoPlanilha } from '@/services/planilhas'
import { ABAS, NOMES_ABAS, prepararImportacao, type ResultadoImportacao } from '@/domain/importacao'
import { baixarArquivo } from '@/utils/arquivos'
import type { Cadastros } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'

const identidade = useIdentidadeStore()
const { rede } = storeToRefs(identidade)

const gerando = ref<'vazio' | 'atual' | null>(null)
const lendo = ref(false)
const importando = ref(false)
const nomeArquivo = ref('')
const resultado = ref<ResultadoImportacao | null>(null)
const ignoradas = ref<string[]>([])
const erro = ref<string | null>(null)
const concluido = ref(false)

async function cadastrosAtuais(): Promise<Cadastros> {
  const [escolas, turmas, alunos] = await Promise.all([api.listarEscolas(), api.listarTurmas(), api.listarAlunos()])
  return { escolas, turmas, alunos }
}

async function baixarModelo(tipo: 'vazio' | 'atual') {
  gerando.value = tipo
  erro.value = null
  try {
    const dados = tipo === 'atual' ? await cadastrosAtuais() : undefined
    const arquivo = await gerarModeloImportacao(rede.value.nome, dados)
    baixarArquivo(arquivo, tipo === 'atual' ? 'cadastros-atuais.xlsx' : 'modelo-cadastro-escolar.xlsx')
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao gerar a planilha.'
  } finally {
    gerando.value = null
  }
}

async function escolherArquivo(evento: Event) {
  const input = evento.target as HTMLInputElement
  const arquivo = input.files?.[0]
  input.value = ''
  if (!arquivo) return
  nomeArquivo.value = arquivo.name
  resultado.value = null
  concluido.value = false
  erro.value = null
  lendo.value = true
  try {
    const [lida, existentes] = await Promise.all([lerArquivoPlanilha(arquivo), cadastrosAtuais()])
    ignoradas.value = lida.ignoradas
    resultado.value = prepararImportacao(lida.tabelas, existentes)
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Não foi possível ler a planilha.'
  } finally {
    lendo.value = false
  }
}

const podeImportar = computed(() => resultado.value !== null && resultado.value.erros.length === 0)

async function confirmar() {
  if (!resultado.value || !podeImportar.value) return
  importando.value = true
  erro.value = null
  try {
    await api.importarCadastros(resultado.value.dados)
    await identidade.carregar()
    concluido.value = true
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao gravar os dados.'
  } finally {
    importando.value = false
  }
}

function recomecar() {
  resultado.value = null
  concluido.value = false
  nomeArquivo.value = ''
  ignoradas.value = []
}
</script>

<template>
  <CabecalhoPagina titulo="Importar planilha" subtitulo="Cadastre escolas, turmas e alunos de uma vez, sem digitar um por um." />

  <p v-if="erro" class="erro">{{ erro }}</p>

  <ol class="passos">
    <li class="passo">
      <h2>Baixe o modelo</h2>
      <p>
        Planilha Excel com as abas <strong>Escolas</strong>, <strong>Turmas</strong> e <strong>Alunos</strong>,
        com instruções e listas de opções. Para corrigir dados já cadastrados, baixe os cadastros atuais, edite e envie de volta.
      </p>
      <div class="acoes">
        <button type="button" :disabled="gerando !== null" @click="baixarModelo('atual')">
          {{ gerando === 'atual' ? 'Gerando…' : 'Baixar cadastros atuais' }}
        </button>
        <button type="button" class="primario" :disabled="gerando !== null" @click="baixarModelo('vazio')">
          {{ gerando === 'vazio' ? 'Gerando…' : 'Baixar modelo em branco' }}
        </button>
      </div>
    </li>

    <li class="passo">
      <h2>Preencha</h2>
      <p>
        Uma linha por registro. Colunas com * são obrigatórias. Turmas e alunos se ligam à escola pelo
        <strong>código da escola</strong>. Reenviar atualiza: aluno pela matrícula, turma pelo nome, escola pelo código.
      </p>
    </li>

    <li class="passo">
      <h2>Envie e confira</h2>
      <p>Aceita .xlsx (todas as abas) ou .csv (uma aba por arquivo, separado por ponto e vírgula).</p>
      <label class="zona-arquivo">
        <input type="file" accept=".xlsx,.csv" class="oculto" @change="escolherArquivo" />
        <strong>{{ lendo ? 'Lendo planilha…' : 'Clique para escolher a planilha' }}</strong>
        <small v-if="nomeArquivo">{{ nomeArquivo }}</small>
      </label>
    </li>
  </ol>

  <section v-if="resultado && !concluido" class="painel-resultado">
    <template v-if="resultado.erros.length">
      <h2 class="erro">{{ resultado.erros.length }} problema(s) encontrado(s). Nada foi importado.</h2>
      <p>Corrija na planilha e envie de novo.</p>
      <div class="rolagem">
      <table class="tabela">
        <thead>
          <tr><th>Aba</th><th>Linha</th><th>Problema</th></tr>
        </thead>
        <tbody>
          <tr v-for="(e, i) in resultado.erros" :key="i">
            <td>{{ NOMES_ABAS[e.aba] }}</td>
            <td>{{ e.linha ?? '—' }}</td>
            <td>{{ e.mensagem }}</td>
          </tr>
        </tbody>
      </table>
      </div>
    </template>

    <template v-else>
      <h2>Tudo certo. Confira antes de gravar:</h2>
      <table class="tabela resumo-importacao">
        <thead>
          <tr><th></th><th>Novos</th><th>Atualizados</th></tr>
        </thead>
        <tbody>
          <tr v-for="aba in ABAS" :key="aba">
            <th>{{ NOMES_ABAS[aba] }}</th>
            <td>{{ resultado.resumo[aba].novos }}</td>
            <td>{{ resultado.resumo[aba].atualizados }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="ignoradas.length" class="info">Abas ignoradas (não reconhecidas): {{ ignoradas.join(', ') }}.</p>
      <div class="acoes">
        <button type="button" @click="recomecar">Cancelar</button>
        <button type="button" class="primario" :disabled="importando" @click="confirmar">
          {{ importando ? 'Gravando…' : 'Confirmar importação' }}
        </button>
      </div>
    </template>
  </section>

  <section v-if="concluido" class="painel-resultado sucesso">
    <h2>Importação concluída.</h2>
    <div class="acoes">
      <button type="button" @click="recomecar">Importar outra planilha</button>
      <RouterLink to="/escolas" class="botao">Ver escolas</RouterLink>
      <RouterLink to="/" class="botao primario">Ver turmas</RouterLink>
    </div>
  </section>
</template>
