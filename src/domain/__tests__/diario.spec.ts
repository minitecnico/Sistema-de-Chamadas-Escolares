import { describe, expect, it } from 'vitest'
import { agruparPorMes, montarDiario } from '@/domain/diario'
import type { Aluno, AnoLetivo, Chamada } from '@/types'

const anoLetivo: AnoLetivo = {
  ano: 2026,
  inicio: '2026-02-02',
  fim: '2026-12-18',
  diasDaSemana: [1, 2, 3, 4, 5],
  periodosSemAula: [{ inicio: '2026-03-04', fim: '2026-03-04', motivo: 'Feriado' }],
  diasLetivosExtras: [],
}

const alunos: Aluno[] = [
  { id: 'b', nome: 'Bruno', matricula: '2', turmaId: 't' },
  { id: 'a', nome: 'Ana', matricula: '1', turmaId: 't' },
]

const chamadas: Chamada[] = [
  {
    turmaId: 't',
    data: '2026-03-02',
    registradaEm: '2026-03-02T10:00:00Z',
    registros: [
      { alunoId: 'a', status: 'presente' },
      { alunoId: 'b', status: 'falta' },
    ],
  },
  {
    turmaId: 't',
    data: '2026-03-03',
    registradaEm: '2026-03-03T10:00:00Z',
    registros: [
      { alunoId: 'a', status: 'presente' },
      { alunoId: 'b', status: 'justificada' },
    ],
  },
]

describe('diário de frequência mensal', () => {
  const diario = montarDiario({ alunos, chamadas, anoLetivo, ano: 2026, mes: 3, hoje: '2026-03-06' })

  it('tem só os dias letivos do mês (sem fins de semana nem feriados)', () => {
    expect(diario.dias).toHaveLength(21) // 22 dias úteis em março/2026 menos o feriado
    expect(diario.dias.map((d) => d.dia).slice(0, 4)).toEqual([2, 3, 5, 6])
    expect(diario.titulo).toBe('Março de 2026')
  })

  it('classifica os dias em registrado, pendente e futuro', () => {
    expect(diario.dias.slice(0, 5).map((d) => d.situacao)).toEqual([
      'registrada', 'registrada', 'pendente', 'pendente', 'futura',
    ])
    expect(diario.totais).toMatchObject({ registradas: 2, pendentes: 2, futuras: 17 })
  })

  it('ordena por nome e numera', () => {
    expect(diario.linhas.map((l) => [l.numero, l.aluno.nome])).toEqual([[1, 'Ana'], [2, 'Bruno']])
  })

  it('dias pendentes ficam sem marca e não entram na frequência', () => {
    const [ana, bruno] = diario.linhas
    expect(ana?.marcas.slice(0, 4)).toEqual(['presente', 'presente', null, null])
    expect(ana?.percentual).toBe(100)
    expect(bruno).toMatchObject({ presencas: 0, faltas: 1, justificadas: 1, percentual: 0 })
  })
})

describe('agrupar datas por mês', () => {
  it('mês mais recente primeiro, dias em ordem, com dia da semana', () => {
    const meses = agruparPorMes(['2026-03-02', '2026-02-27', '2026-02-02', '2026-03-03'])
    expect(meses.map((m) => [m.chave, m.titulo, m.dias.length])).toEqual([
      ['2026-03', 'Março de 2026', 2],
      ['2026-02', 'Fevereiro de 2026', 2],
    ])
    expect(meses[1]?.dias).toEqual([
      { data: '2026-02-02', dia: '02', semana: 'Seg' },
      { data: '2026-02-27', dia: '27', semana: 'Sex' },
    ])
  })
  it('lista vazia', () => {
    expect(agruparPorMes([])).toEqual([])
  })
})
