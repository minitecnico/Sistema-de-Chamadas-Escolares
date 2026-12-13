<script setup lang="ts">
import { computed } from 'vue'
import { descreverFormula, formatarNota, partesDoCv } from '@/domain/notas'
import type { AtividadeNota } from '@/types'

/** Explica a conta da média ao professor. Usado no lançamento de notas e na configuração. */
const props = defineProps<{
  atividades: AtividadeNota[]
  mediaAprovacao: number
  recuperacao: boolean
  /** Lançamento: lembra que o CV pode ser digitado direto. */
  cvDigitavel?: boolean
}>()

const linhas = computed(() => descreverFormula(props.atividades))
const media = computed(() => (Number.isFinite(props.mediaAprovacao) ? formatarNota(props.mediaAprovacao) : '—'))
const temCv = computed(() => partesDoCv(props.atividades).length > 0)
</script>

<template>
  <div class="formula">
    <p v-for="linha in linhas" :key="linha" class="formula__conta">{{ linha }}</p>
    <ul class="formula__regras">
      <li>Aprovado com média ≥ <strong>{{ media }}</strong>. Nota não lançada conta 0.</li>
      <li v-if="recuperacao">Abaixo de {{ media }}, a recuperação substitui a menor nota, se for maior.</li>
      <li v-if="cvDigitavel && temCv">O CV é somado sozinho; digite no campo CV para substituir a soma.</li>
    </ul>
  </div>
</template>
