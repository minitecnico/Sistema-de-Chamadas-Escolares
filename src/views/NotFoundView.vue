<script setup lang="ts">
import { RouterLink } from 'vue-router'
import EstadoVazio from '@/components/EstadoVazio.vue'
</script>

<template>
  <EstadoVazio icone="🧭" titulo="Página não encontrada">
    O endereço não existe ou mudou.
    <template #acoes>
      <RouterLink to="/" class="botao primario">Voltar para as turmas</RouterLink>
    </template>
  </EstadoVazio>
</template>
