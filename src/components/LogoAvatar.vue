<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ nome: string; logo?: string | null; tamanho?: number }>(), {
  logo: null,
  tamanho: 48,
})

const iniciais = computed(() =>
  props.nome
    .split(/\s+/)
    .filter((p) => p.length > 2)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || props.nome.charAt(0).toUpperCase(),
)
</script>

<template>
  <img
    v-if="logo"
    :src="logo"
    :alt="`Logo de ${nome}`"
    class="avatar avatar--imagem"
    :style="{ width: `${tamanho}px`, height: `${tamanho}px` }"
  />
  <span
    v-else
    class="avatar"
    aria-hidden="true"
    :style="{ width: `${tamanho}px`, height: `${tamanho}px`, fontSize: `${tamanho * 0.36}px` }"
  >
    {{ iniciais }}
  </span>
</template>
