<script setup lang="ts">
import { watch } from 'vue'
import { RouterView } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useIdentidadeStore } from '@/stores/identidade'

const { rede } = storeToRefs(useIdentidadeStore())

watch(
  () => rede.value.corPrimaria,
  (cor) => document.documentElement.style.setProperty('--cor-primaria', cor),
  { immediate: true },
)
watch(
  () => rede.value.nome,
  (nome) => (document.title = `Diário de Classe — ${nome}`),
  { immediate: true },
)
</script>

<template>
  <main class="faixa conteudo">
    <RouterView />
  </main>
</template>
