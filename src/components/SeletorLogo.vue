<script setup lang="ts">
import { ref } from 'vue'
import { prepararLogo } from '@/utils/arquivos'

defineProps<{ rotulo: string }>()
const logo = defineModel<string | null | undefined>({ required: true })
const erro = ref<string | null>(null)

async function escolher(evento: Event) {
  const input = evento.target as HTMLInputElement
  const arquivo = input.files?.[0]
  if (!arquivo) return
  erro.value = null
  try {
    logo.value = await prepararLogo(arquivo)
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao ler a imagem.'
  } finally {
    input.value = ''
  }
}
</script>

<template>
  <div class="seletor-logo">
    <span class="rotulo">{{ rotulo }}</span>
    <div class="seletor-logo__area">
      <img v-if="logo" :src="logo" alt="Logo atual" class="seletor-logo__previa" />
      <div v-else class="seletor-logo__vazio">Sem logo</div>
      <div class="seletor-logo__acoes">
        <button v-if="logo" type="button" class="botao-perigo" @click="logo = null">Remover</button>
        <label class="botao">
          {{ logo ? 'Trocar imagem' : 'Escolher imagem' }}
          <input
            type="file"
            accept="image/png,image/jpeg,image/svg+xml,image/webp"
            class="oculto"
            @change="escolher"
          />
        </label>
        <small>PNG, JPG ou SVG. Fundo transparente fica melhor nos relatórios.</small>
      </div>
    </div>
    <p v-if="erro" class="erro">{{ erro }}</p>
  </div>
</template>
