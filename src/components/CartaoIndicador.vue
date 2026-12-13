<script setup lang="ts">
import Icone, { type NomeIcone } from '@/components/Icone.vue'

/** Indicador do painel: ícone, rótulo curto, número grande e uma linha de contexto. */
defineProps<{
  icone: NomeIcone
  rotulo: string
  valor: string | number
  detalhe?: string
  /** Cor do ícone e do número quando pede atenção. */
  tom?: 'verde' | 'vermelho' | 'amarelo' | null
}>()
</script>

<template>
  <div :class="['indicador', tom ? `indicador--${tom}` : '']">
    <span class="indicador__icone"><Icone :nome="icone" :tamanho="22" /></span>
    <div class="indicador__textos">
      <span class="indicador__rotulo">{{ rotulo }}</span>
      <strong class="indicador__valor">{{ valor }}</strong>
      <small v-if="detalhe" class="indicador__detalhe">{{ detalhe }}</small>
    </div>
  </div>
</template>
