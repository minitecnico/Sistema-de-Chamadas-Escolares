import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api, REDE_PADRAO } from '@/services/api'
import type { Escola, Rede } from '@/types'

/** Identidade da rede e lista de escolas, usadas nos filtros e no cabeçalho da ficha. */
export const useIdentidadeStore = defineStore('identidade', () => {
  const rede = ref<Rede>({ ...REDE_PADRAO })
  const escolas = ref<Escola[]>([])

  async function carregar() {
    const [r, e] = await Promise.all([api.obterRede(), api.listarEscolas()])
    rede.value = r
    escolas.value = [...e].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }

  function escolaPorId(id: string | undefined): Escola | null {
    return escolas.value.find((e) => e.id === id) ?? null
  }

  return { rede, escolas, carregar, escolaPorId }
})
