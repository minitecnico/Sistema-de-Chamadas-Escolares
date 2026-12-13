<script setup lang="ts">
import type { Escola, Rede } from '@/types'

defineProps<{ rede: Rede; escola: Escola | null; titulo: string; detalhes?: string[] }>()
</script>

<template>
  <header class="cab-relatorio">
    <img v-if="rede.logo" :src="rede.logo" alt="" class="cab-relatorio__logo" />
    <div class="cab-relatorio__textos">
      <p class="cab-relatorio__rede">{{ rede.nome }}</p>
      <p v-if="escola" class="cab-relatorio__escola">{{ escola.nome }}</p>
      <p v-if="escola" class="cab-relatorio__detalhe">
        Código {{ escola.codigo }}
        <template v-if="escola.endereco"> · {{ escola.endereco }}</template>
        <template v-if="escola.municipio"> · {{ escola.municipio }}{{ escola.uf ? `/${escola.uf}` : '' }}</template>
        <template v-if="escola.telefone"> · {{ escola.telefone }}</template>
      </p>
      <h1 class="cab-relatorio__titulo">{{ titulo }}</h1>
      <p v-for="linha in detalhes ?? []" :key="linha" class="cab-relatorio__detalhe">{{ linha }}</p>
    </div>
    <img v-if="escola?.logo" :src="escola.logo" alt="" class="cab-relatorio__logo" />
  </header>
</template>
