<script setup lang="ts">
import { ROTULOS_TURNO, type Escola, type Turma } from '@/types'

/**
 * Caixa de filtros com Escola e Turma. Campos extras (disciplina, mês, aluno...) entram no
 * slot padrão e botões no slot `acoes`; tudo fica alinhado na mesma grade.
 */
defineProps<{
  escolas: Escola[]
  turmas: Turma[]
  escolaId: string
  turmaId: string
}>()
const emit = defineEmits<{ filtrar: [campo: 'escola' | 'turma', valor: string] }>()

const valor = (evento: Event) => (evento.target as HTMLSelectElement).value
</script>

<template>
  <div class="filtros">
    <label>
      Escola
      <select :value="escolaId" @change="emit('filtrar', 'escola', valor($event))">
        <option value="">Selecione…</option>
        <option v-for="e in escolas" :key="e.id" :value="e.id">{{ e.nome }}</option>
      </select>
    </label>
    <label>
      Turma
      <select :value="turmaId" :disabled="!escolaId" @change="emit('filtrar', 'turma', valor($event))">
        <option value="">{{ escolaId ? 'Selecione…' : 'Escolha a escola' }}</option>
        <option v-for="t in turmas" :key="t.id" :value="t.id">{{ t.nome }} ({{ ROTULOS_TURNO[t.turno] }})</option>
      </select>
    </label>
    <slot />
    <div v-if="$slots.acoes" class="filtros__acoes">
      <slot name="acoes" />
    </div>
  </div>
</template>
