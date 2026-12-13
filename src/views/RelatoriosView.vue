<script setup lang="ts">
import { RouterLink } from 'vue-router'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'
</script>

<template>
  <CabecalhoPagina
    titulo="Relatórios"
    subtitulo="Todos saem com o cabeçalho da rede e da escola, prontos para imprimir, salvar em PDF ou exportar para Excel."
  />

  <ul class="grade-cartoes">
    <li>
      <RouterLink :to="{ name: 'diario-de-classe' }" class="cartao cartao-relatorio">
        <strong>Diário de Classe (ficha do aluno)</strong>
        <small>A folha do caderno, já preenchida: grade de frequência DIA × mês, faltas, aniversário, tabela de notas e observações. Um aluno ou a turma inteira.</small>
      </RouterLink>
    </li>
    <li>
      <RouterLink :to="{ name: 'diario' }" class="cartao cartao-relatorio">
        <strong>Diário de frequência mensal</strong>
        <small>Grade da turma com alunos × dias letivos do mês (P, F, J), totais, % de frequência e campos de assinatura.</small>
      </RouterLink>
    </li>
    <li>
      <RouterLink to="/" class="cartao cartao-relatorio">
        <strong>Frequência e dias sem chamada</strong>
        <small>Por turma: frequência acumulada de cada aluno e lista dos dias letivos sem chamada. Acesse pelo botão "Frequência" na turma.</small>
      </RouterLink>
    </li>
  </ul>
</template>
