import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api } from '@/services/api'
import { useIdentidadeStore } from '@/stores/identidade'
import type { Turma } from '@/types'

export const textoDaQuery = (valor: unknown) => (typeof valor === 'string' ? valor : '')

interface Opcoes {
  /**
   * Campos da URL que dependem da turma (ex.: `aluno`): somem quando a escola ou a turma muda.
   */
  dependentesDaTurma?: string[]
  /** Chamado antes de trocar qualquer filtro; `false` cancela (ex.: notas não salvas). */
  podeTrocar?: () => boolean
}

/**
 * Escola e turma escolhidas nos filtros, guardadas na URL (?escola=&turma=) para o link
 * poder ser compartilhado e o "voltar" do navegador funcionar. Usado em Notas e relatórios.
 */
export function useSelecaoTurma(opcoes: Opcoes = {}) {
  const rota = useRoute()
  const router = useRouter()
  const identidade = useIdentidadeStore()
  const { escolas } = storeToRefs(identidade)

  const escolaId = computed(() => textoDaQuery(rota.query.escola))
  const turmaId = computed(() => textoDaQuery(rota.query.turma))
  const turmas = ref<Turma[]>([])
  const escola = computed(() => identidade.escolaPorId(escolaId.value))
  const turma = computed(() => turmas.value.find((t) => t.id === turmaId.value) ?? null)
  const erroEscolas = ref<string | null>(null)

  /** Troca um filtro da URL. Mudar a escola limpa a turma; mudar escola ou turma limpa os dependentes. */
  function filtrar(campo: string, valor: string) {
    if (opcoes.podeTrocar && !opcoes.podeTrocar()) return
    const query = { ...rota.query, [campo]: valor || undefined }
    if (campo === 'escola') delete query.turma
    if (campo === 'escola' || campo === 'turma') for (const d of opcoes.dependentesDaTurma ?? []) delete query[d]
    router.replace({ query })
  }

  onMounted(async () => {
    try {
      await identidade.carregar()
      const unica = escolas.value[0]
      if (!escolaId.value && escolas.value.length === 1 && unica) filtrar('escola', unica.id)
    } catch (e) {
      erroEscolas.value = e instanceof Error ? e.message : 'Erro ao carregar as escolas.'
    }
  })

  watch(
    escolaId,
    async (id) => {
      turmas.value = id ? [...(await api.listarTurmas(id))].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) : []
    },
    { immediate: true },
  )

  return { escolas, escolaId, turmaId, turmas, escola, turma, filtrar, erroEscolas }
}
