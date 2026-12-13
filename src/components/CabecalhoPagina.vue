<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

/** Topo padrão de todas as telas: link de voltar, título, subtítulo e botões de ação. */
defineProps<{
  titulo: string
  voltar?: { to: RouteLocationRaw; rotulo: string }
  subtitulo?: string
}>()
</script>

<template>
  <header class="cabecalho-pagina">
    <div class="cabecalho-pagina__textos">
      <RouterLink v-if="voltar" :to="voltar.to" class="voltar">← {{ voltar.rotulo }}</RouterLink>
      <h1>{{ titulo }}</h1>
      <p v-if="subtitulo || $slots.default" class="subtitulo">
        <slot>{{ subtitulo }}</slot>
      </p>
    </div>
    <div v-if="$slots.acoes" class="acoes">
      <slot name="acoes" />
    </div>
  </header>
</template>
