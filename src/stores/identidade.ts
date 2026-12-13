import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api, REDE_PADRAO } from '@/services/api'
import type { Escola, Rede } from '@/types'

/** Identidade visual e cadastro de escolas, compartilhados por todas as telas. */
export const useIdentidadeStore = defineStore('identidade', () => {
  const rede = ref<Rede>({ ...REDE_PADRAO })
  const escolas = ref<Escola[]>([])
  const carregado = ref(false)

  async function carregar() {
    const [r, e] = await Promise.all([api.obterRede(), api.listarEscolas()])
    rede.value = r
    escolas.value = [...e].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    carregado.value = true
  }

  async function salvarRede(nova: Rede) {
    await api.salvarRede(nova)
    rede.value = { ...nova }
  }

  async function salvarEscola(escola: Escola) {
    await api.salvarEscola(escola)
    await carregar()
  }

  function escolaPorId(id: string | undefined): Escola | null {
    return escolas.value.find((e) => e.id === id) ?? null
  }

  return { rede, escolas, carregado, carregar, salvarRede, salvarEscola, escolaPorId }
})
