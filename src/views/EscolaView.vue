<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useIdentidadeStore } from '@/stores/identidade'
import SeletorLogo from '@/components/SeletorLogo.vue'
import type { Escola } from '@/types'
import CabecalhoPagina from '@/components/CabecalhoPagina.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const identidade = useIdentidadeStore()

const nova = computed(() => props.id === 'nova')
const form = ref<Escola>({ id: crypto.randomUUID(), codigo: '', nome: '', logo: null })
const tentouSalvar = ref(false)
const erroApi = ref<string | null>(null)
const salvando = ref(false)

onMounted(async () => {
  await identidade.carregar()
  if (!nova.value) {
    const existente = identidade.escolaPorId(props.id)
    if (existente) form.value = { ...existente }
    else erroApi.value = 'Escola não encontrada.'
  }
})

const erros = computed(() => {
  const lista: string[] = []
  const codigo = form.value.codigo.trim().toUpperCase()
  if (!codigo) lista.push('Informe o código da escola.')
  else if (identidade.escolas.some((e) => e.id !== form.value.id && e.codigo.trim().toUpperCase() === codigo)) {
    lista.push('Já existe outra escola com esse código.')
  }
  if (!form.value.nome.trim()) lista.push('Informe o nome da escola.')
  return lista
})

async function salvar() {
  tentouSalvar.value = true
  erroApi.value = null
  if (erros.value.length) return
  salvando.value = true
  try {
    await identidade.salvarEscola({
      ...form.value,
      codigo: form.value.codigo.trim(),
      nome: form.value.nome.trim(),
      uf: form.value.uf?.trim().toUpperCase(),
    })
    router.push({ name: 'escolas' })
  } catch (e) {
    erroApi.value = e instanceof Error ? e.message : 'Erro ao salvar a escola.'
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <CabecalhoPagina :titulo="nova ? 'Nova escola' : form.nome || 'Escola'" :voltar="{ to: '/escolas', rotulo: 'Escolas' }" />

  <form class="formulario estreito" @submit.prevent="salvar">
    <fieldset>
      <legend>Identificação</legend>
      <label>Código (INEP ou interno) * <input v-model="form.codigo" required /></label>
      <label class="largo">Nome da escola * <input v-model="form.nome" required /></label>
      <label>CNPJ <input v-model="form.cnpj" placeholder="00.000.000/0001-00" /></label>
    </fieldset>

    <fieldset>
      <legend>Contato</legend>
      <label class="largo">Endereço <input v-model="form.endereco" /></label>
      <label>Município <input v-model="form.municipio" /></label>
      <label>UF <input v-model="form.uf" maxlength="2" size="3" /></label>
      <label>Telefone <input v-model="form.telefone" type="tel" /></label>
      <label>Diretor(a) <input v-model="form.diretor" /></label>
    </fieldset>

    <fieldset>
      <legend>Identidade visual</legend>
      <SeletorLogo v-model="form.logo" rotulo="Logo da escola (aparece nos relatórios)" />
    </fieldset>

    <ul v-if="tentouSalvar && erros.length" class="erro">
      <li v-for="e in erros" :key="e">{{ e }}</li>
    </ul>
    <p v-if="erroApi" class="erro">{{ erroApi }}</p>

    <footer class="rodape-acoes">
      <span class="rodape-acoes__texto">Campos com * são obrigatórios.</span>
      <RouterLink to="/escolas" class="botao">Cancelar</RouterLink>
      <button type="submit" class="primario" :disabled="salvando">{{ salvando ? 'Salvando…' : 'Salvar escola' }}</button>
    </footer>
  </form>
</template>
