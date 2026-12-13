import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api as apiPadrao, type ApiChamadas } from '@/services/api'
import { calendarioDaTurma, hoje, permissaoChamada } from '@/domain/calendario'
import type { Aluno, AnoLetivo, Chamada, RegistroPresenca, StatusPresenca } from '@/types'

/**
 * Estado da tela de chamada.
 * - Nenhum aluno começa presente: todos começam "sem marcar".
 * - A chamada só existe depois que o professor marca todos e salva.
 * - Chamada salva fica bloqueada; "Editar" reabre e "Cancelar" volta ao que estava salvo.
 */
export const useChamadaStore = defineStore('chamada', () => {
  let api: ApiChamadas = apiPadrao
  let obterHoje: () => string = hoje

  const turmaId = ref<string | null>(null)
  const data = ref(hoje())
  const alunos = ref<Aluno[]>([])
  const presencas = ref<Record<string, StatusPresenca>>({})
  const anoLetivo = ref<AnoLetivo | null>(null)
  const salva = ref<Chamada | null>(null)
  const editando = ref(true)
  const carregando = ref(false)
  const salvo = ref(false)
  const erro = ref<string | null>(null)

  const registradaEm = computed(() => salva.value?.registradaEm ?? null)
  const modoProva = computed(() => salva.value?.modoProva === true)

  const permissao = computed(() => permissaoChamada(data.value, anoLetivo.value, obterHoje()))
  /** Motivo que impede registrar chamada na data escolhida, ou null se pode. */
  const bloqueio = computed(() => permissao.value.bloqueio)
  /** Aviso que não impede (ex.: calendário marca feriado). */
  const aviso = computed(() => permissao.value.aviso)
  const podeMarcar = computed(() => editando.value && !bloqueio.value)

  const resumo = computed(() => {
    const valores = alunos.value.map((a) => presencas.value[a.id])
    const presentes = valores.filter((s) => s === 'presente').length
    const marcados = valores.filter((s) => s !== undefined).length
    return {
      total: alunos.value.length,
      presentes,
      faltas: valores.filter((s) => s === 'falta').length,
      justificadas: valores.filter((s) => s === 'justificada').length,
      pendentes: alunos.value.length - marcados,
      /** % de presença do dia entre os já marcados. */
      percentual: marcados ? Math.round((presentes / marcados) * 100) : null,
    }
  })

  /** Permite injetar outra implementação de dados (usado nos testes). */
  function usarApi(nova: ApiChamadas) {
    api = nova
  }

  /** Permite fixar a data de "hoje" (usado nos testes). */
  function definirHoje(fn: () => string) {
    obterHoje = fn
  }

  function aplicarSalva(chamada: Chamada | null) {
    salva.value = chamada
    // Só o que foi salvo de verdade. Dia sem chamada começa vazio, nunca "presente".
    presencas.value = Object.fromEntries((chamada?.registros ?? []).map((r) => [r.alunoId, r.status]))
    editando.value = chamada === null
  }

  async function carregar(novaTurmaId: string, novaData = data.value) {
    carregando.value = true
    erro.value = null
    salvo.value = false
    try {
      turmaId.value = novaTurmaId
      data.value = novaData
      const [lista, existente, ano] = await Promise.all([
        api.listarAlunos(novaTurmaId),
        api.buscarChamada(novaTurmaId, novaData),
        api.obterAnoLetivo(),
      ])
      alunos.value = [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      // Calendário da turma: avisa se o dia foi marcado "sem aula" ou é anterior ao controle.
      anoLetivo.value = ano ? calendarioDaTurma(ano, await api.obterControleTurma(novaTurmaId, ano.ano)) : null
      aplicarSalva(existente)
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao carregar a chamada.'
    } finally {
      carregando.value = false
    }
  }

  function marcar(alunoId: string, status: StatusPresenca) {
    if (!podeMarcar.value) return
    presencas.value = { ...presencas.value, [alunoId]: status }
    salvo.value = false
  }

  /** Atalho de preenchimento. Só vale depois que o professor salvar. */
  function marcarTodosPresentes() {
    if (!podeMarcar.value) return
    presencas.value = Object.fromEntries(alunos.value.map((a) => [a.id, 'presente' as const]))
    salvo.value = false
  }

  /** Reabre uma chamada salva para correção. */
  function editar() {
    if (bloqueio.value) return
    editando.value = true
    salvo.value = false
  }

  /** Desfaz as alterações e volta ao que estava salvo. */
  function cancelarEdicao() {
    if (!salva.value) return
    aplicarSalva(salva.value)
    erro.value = null
  }

  async function salvar() {
    if (!turmaId.value) return
    erro.value = null
    if (bloqueio.value) {
      erro.value = bloqueio.value
      return
    }
    if (!editando.value) return
    if (resumo.value.pendentes > 0) {
      erro.value = 'Marque a presença de todos os alunos antes de salvar.'
      return
    }
    const registros: RegistroPresenca[] = alunos.value.flatMap((a) => {
      const status = presencas.value[a.id]
      return status ? [{ alunoId: a.id, status }] : []
    })
    const chamada: Chamada = {
      turmaId: turmaId.value,
      data: data.value,
      registros,
      registradaEm: new Date().toISOString(),
      modoProva: false,
    }
    try {
      await api.salvarChamada(chamada)
      aplicarSalva(chamada)
      salvo.value = true
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao salvar a chamada.'
    }
  }

  /** Envia a chamada do dia para a lixeira (pode ser restaurada). */
  async function excluir() {
    if (!turmaId.value || !salva.value) return
    try {
      await api.excluirChamada(turmaId.value, data.value)
      aplicarSalva(null)
      salvo.value = false
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Erro ao excluir a chamada.'
    }
  }

  return {
    turmaId,
    data,
    alunos,
    presencas,
    anoLetivo,
    salva,
    editando,
    carregando,
    salvo,
    erro,
    registradaEm,
    modoProva,
    bloqueio,
    aviso,
    podeMarcar,
    resumo,
    usarApi,
    definirHoje,
    carregar,
    marcar,
    marcarTodosPresentes,
    editar,
    cancelarEdicao,
    salvar,
    excluir,
  }
})
