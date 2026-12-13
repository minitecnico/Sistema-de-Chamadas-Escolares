<script setup lang="ts">
/** Mensagem centralizada para tela sem conteúdo (nada escolhido, lista vazia...). */
defineProps<{
  titulo: string
  /** Emoji ou símbolo curto. */
  icone?: string
}>()
</script>

<template>
  <div class="vazio">
    <span v-if="icone" class="vazio__icone" aria-hidden="true">{{ icone }}</span>
    <h2>{{ titulo }}</h2>
    <p v-if="$slots.default"><slot /></p>
    <div v-if="$slots.acoes" class="acoes vazio__acoes">
      <slot name="acoes" />
    </div>
  </div>
</template>
