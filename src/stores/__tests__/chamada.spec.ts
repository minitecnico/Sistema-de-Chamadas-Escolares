import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useChamadaStore } from '@/stores/chamada'
import { criarApiDemo, type ApiChamadas } from '@/services/api'

function storageEmMemoria() {
  const dados = new Map<string, string>()
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, v),
  }
}

// 2026-03-10 é terça-feira, dia letivo no ano de demonstração.
const HOJE = '2026-03-20'

describe('store de chamada', () => {
  let api: ApiChamadas

  beforeEach(() => {
    setActivePinia(createPinia())
    api = criarApiDemo(storageEmMemoria())
  })

  function criarStore() {
    const store = useChamadaStore()
    store.usarApi(api)
    store.definirHoje(() => HOJE)
    return store
  }

  it('carrega os alunos com todos pendentes, nenhum presente por padrão', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-10')

    expect(store.alunos).toHaveLength(3)
    expect(store.presencas).toEqual({})
    expect(store.resumo).toMatchObject({ presentes: 0, pendentes: 3 })
    expect(store.bloqueio).toBeNull()
  })

  it('conta presenças, faltas e justificadas', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-10')

    store.marcar('a1', 'presente')
    store.marcar('a2', 'falta')
    store.marcar('a3', 'justificada')

    expect(store.resumo).toMatchObject({ presentes: 1, faltas: 1, justificadas: 1, pendentes: 0 })
  })

  it('salva com horário e recarrega a chamada do mesmo dia', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-10')
    store.marcarTodosPresentes()
    store.marcar('a2', 'falta')
    await store.salvar()

    expect(store.salvo).toBe(true)
    expect(store.registradaEm).not.toBeNull()

    await store.carregar('6a', '2026-03-10')
    expect(store.presencas).toEqual({ a1: 'presente', a2: 'falta', a3: 'presente' })
  })

  it('"Todos presentes" sem salvar não gera chamada', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-10')
    store.marcarTodosPresentes()

    expect(await api.listarChamadas('6a')).toEqual([])
  })

  it('não salva com aluno pendente', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-10')
    store.marcar('a1', 'presente')
    await store.salvar()

    expect(store.salvo).toBe(false)
    expect(store.erro).toMatch(/todos os alunos/)
    expect(await api.listarChamadas('6a')).toEqual([])
  })

  it('bloqueia data futura', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-23')
    store.marcar('a1', 'presente')
    await store.salvar()

    expect(store.bloqueio).toMatch(/futura/)
    expect(store.presencas).toEqual({})
    expect(await api.listarChamadas('6a')).toEqual([])
  })

  it('bloqueia fim de semana', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-14') // sábado
    expect(store.bloqueio).toMatch(/Sábado/)
    store.marcarTodosPresentes()
    expect(store.presencas).toEqual({})
  })

  it('feriado em dia de semana só avisa: se houve aula, a chamada conta (regra da escola)', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-02-17') // Carnaval, terça-feira
    expect(store.bloqueio).toBeNull()
    expect(store.aviso).toMatch(/Carnaval/)

    store.marcarTodosPresentes()
    await store.salvar()
    expect(store.salvo).toBe(true)
    expect(await api.listarChamadas('6a')).toHaveLength(1)
  })

  it('chamada salva fica bloqueada; editar reabre e cancelar desfaz', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-10')
    store.marcarTodosPresentes()
    await store.salvar()
    expect(store.editando).toBe(false)

    store.marcar('a1', 'falta') // ignorado: bloqueada
    expect(store.presencas.a1).toBe('presente')

    store.editar()
    store.marcar('a1', 'falta')
    expect(store.presencas.a1).toBe('falta')

    store.cancelarEdicao()
    expect(store.presencas.a1).toBe('presente')
    expect(store.editando).toBe(false)

    // Reabrir a tela também começa bloqueada.
    await store.carregar('6a', '2026-03-10')
    expect(store.editando).toBe(false)
  })

  it('excluir manda para a lixeira; restaurar volta; refazer a chamada também tira da lixeira', async () => {
    const store = criarStore()
    await store.carregar('6a', '2026-03-10')
    store.marcarTodosPresentes()
    await store.salvar()

    await store.excluir()
    expect(await api.listarChamadas('6a')).toEqual([])
    expect(await api.listarLixeira()).toHaveLength(1)
    expect(store.editando).toBe(true)
    expect(store.presencas).toEqual({})

    await api.restaurarChamada('6a', '2026-03-10')
    expect(await api.listarChamadas('6a')).toHaveLength(1)
    expect(await api.listarLixeira()).toEqual([])

    await api.excluirChamada('6a', '2026-03-10')
    await api.apagarChamada('6a', '2026-03-10')
    expect(await api.listarLixeira()).toEqual([])
    expect(await api.listarChamadas('6a')).toEqual([])
  })

  it('chamadas recentes de todas as turmas, mais recentes primeiro', async () => {
    const store = criarStore()
    for (const [turma, data] of [['6a', '2026-03-09'], ['7b', '2026-03-11'], ['6a', '2026-03-10']] as const) {
      await store.carregar(turma, data)
      store.marcarTodosPresentes()
      await store.salvar()
    }
    const recentes = await api.listarChamadasRecentes(2)
    expect(recentes.map((c) => `${c.turmaId}@${c.data}`)).toEqual(['7b@2026-03-11', '6a@2026-03-10'])
  })
})
