<script setup lang="ts">
import type { Aluno, StatusPresenca } from '@/types'

defineProps<{
  aluno: Aluno
  status?: StatusPresenca
  desabilitado?: boolean
  numero?: number
  /** Etiqueta extra (ex.: nome da turma no Modo prova). */
  etiqueta?: string
}>()
const emit = defineEmits<{ marcar: [status: StatusPresenca] }>()

const opcoes: { valor: StatusPresenca; rotulo: string; titulo: string }[] = [
  { valor: 'presente', rotulo: 'P', titulo: 'Presente' },
  { valor: 'falta', rotulo: 'F', titulo: 'Falta' },
  { valor: 'justificada', rotulo: 'J', titulo: 'Falta justificada' },
]
</script>

<template>
  <li :class="['aluno', status ?? 'pendente']">
    <span v-if="numero" class="aluno__numero">{{ numero }}</span>
    <div class="aluno__nome">
      <strong>{{ aluno.nome }}</strong>
      <small>
        <template v-if="etiqueta">{{ etiqueta }} · </template>Matrícula {{ aluno.matricula }}
      </small>
    </div>
    <div class="opcoes" role="group" :aria-label="`Presença de ${aluno.nome}`">
      <button
        v-for="opcao in opcoes"
        :key="opcao.valor"
        type="button"
        :class="['opcao', opcao.valor, { ativo: status === opcao.valor }]"
        :aria-pressed="status === opcao.valor"
        :title="opcao.titulo"
        :disabled="desabilitado"
        @click="emit('marcar', opcao.valor)"
      >
        {{ opcao.rotulo }}
      </button>
    </div>
  </li>
</template>
