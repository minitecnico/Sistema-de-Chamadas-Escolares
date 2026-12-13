import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useChamadaStore } from '@/stores/chamada'
import { criarApiDemo, type ApiChamadas } from '@/services/api'
import { montarFicha } from '@/domain/ficha'

function storageEmMemoria() {
  const dados = new Map<string, string>()
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, v),
  }
}

/** Caminho completo: professor salva a chamada → Diário de Classe mostra a falta. */
describe('chamada salva aparece no Diário de Classe', () => {
  let api: ApiChamadas

  beforeEach(() => {
    setActivePinia(createPinia())
    api = criarApiDemo(storageEmMemoria())
  })

  it('falta e falta justificada entram em FALTAS e no TOTAL GERAL', async () => {
    const store = useChamadaStore()
    store.usarApi(api)
    store.definirHoje(() => '2026-03-20')

    for (const [data, statusA2] of [['2026-03-10', 'falta'], ['2026-03-11', 'justificada'], ['2026-04-06', 'falta']] as const) {
      store.definirHoje(() => (data > '2026-03-20' ? data : '2026-03-20'))
      await store.carregar('6a', data)
      store.marcarTodosPresentes()
      store.marcar('a2', statusA2)
      await store.salvar()
      expect(store.salvo).toBe(true)
    }

    const [anoLetivo, alunos, chamadas] = await Promise.all([
      api.obterAnoLetivo(),
      api.listarAlunos('6a'),
      api.listarChamadas('6a'),
    ])
    const bruno = alunos.find((a) => a.id === 'a2')!
    const ficha = montarFicha({ aluno: bruno, chamadas, anoLetivo: anoLetivo!, hoje: '2026-04-30' })

    const mar = ficha.meses.find((m) => m.sigla === 'MAR')
    const abr = ficha.meses.find((m) => m.sigla === 'ABR')
    expect(ficha.dias[9]?.[1]).toEqual({ tipo: 'falta', texto: 'F' }) // 10/03
    expect(mar).toMatchObject({ faltas: 2, registradas: 2 })
    expect(abr).toMatchObject({ faltas: 1, registradas: 1 })
    expect(ficha.totalFaltas).toBe(3)

    const ana = alunos.find((a) => a.id === 'a1')!
    expect(montarFicha({ aluno: ana, chamadas, anoLetivo: anoLetivo!, hoje: '2026-04-30' }).totalFaltas).toBe(0)
  })
})
