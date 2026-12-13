<script setup lang="ts">
import type { Aluno, Escola, Turma } from '@/types'

defineProps<{
  escola: Escola | null
  turma: Turma
  aluno: Aluno
  ano: number
  emissao: string
}>()
</script>

<template>
  <header class="fh">
    <div class="fh-caixa fh-escola">
      <img v-if="escola?.logo" :src="escola.logo" alt="" class="fh-escola__logo" />
      <div class="fh-escola__textos">
        <p class="fh-escola__nome">
          {{ escola?.nome.toUpperCase() }}<template v-if="escola?.cnpj"> - CNPJ {{ escola.cnpj }}</template>
        </p>
        <p class="fh-escola__endereco">
          {{ [escola?.endereco, escola?.municipio && `${escola.municipio}${escola.uf ? `/${escola.uf}` : ''}`].filter(Boolean).join(' – ') }}
        </p>
      </div>
    </div>

    <div class="fh-caixa fh-diario">
      <div class="fh-diario__titulo">
        Diário de Classe <span class="fh-diario__ano">{{ ano }}</span>
      </div>
      <small>PROFESSOR(a)</small>
      <strong>{{ turma.professor ?? '' }}</strong>
    </div>

    <div class="fh-caixa fh-campo">
      <span class="fh-rotulo">Aluno(a)</span>
      <span class="fh-valor">{{ aluno.nome }}</span>
    </div>
    <div class="fh-caixa fh-campo fh-curso">
      <span class="fh-rotulo">Curso | Série | Turma</span>
      <span class="fh-valor">{{ turma.curso ?? '' }}</span>
      <span class="fh-valor">{{ turma.serie ?? '' }}</span>
      <span class="fh-valor">{{ turma.nome }}</span>
    </div>
    <div class="fh-caixa fh-campo fh-emissao">
      <span class="fh-rotulo">Data de Emissão</span>
      <span class="fh-valor fh-valor--pequeno">{{ emissao }}</span>
    </div>

    <div class="fh-aluno">
      <span class="fh-aluno__rotulo">ALUNO(a)</span>
      <strong>{{ aluno.nome.toUpperCase() }}</strong>
    </div>
  </header>
</template>
