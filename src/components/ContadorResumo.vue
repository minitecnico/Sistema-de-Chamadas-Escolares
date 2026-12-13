<script setup lang="ts">
/** Número grande com rótulo, para os painéis de resumo (chamada, notas, frequência). */
defineProps<{
  valor: string | number
  rotulo: string
  /** Cor do cartão. `alerta` deixa só o número em vermelho. */
  tom?: 'verde' | 'vermelho' | 'amarelo' | 'alerta' | null
}>()
</script>

<template>
  <div :class="['contador', tom ? `contador--${tom}` : '']">
    <strong>{{ valor }}</strong>
    <span>{{ rotulo }}</span>
  </div>
</template>
