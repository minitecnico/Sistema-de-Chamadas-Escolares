import { describe, expect, it } from 'vitest'
import { formatarDataLonga } from '@/domain/calendario'
import { formatarAniversario, mesesDoAnoLetivo, montarFicha } from '@/domain/ficha'
import type { Aluno, AnoLetivo, Chamada } from '@/types'

const anoLetivo: AnoLetivo = {
  ano: 2026,
  inicio: '2026-02-02',
  fim: '2026-12-18',
  diasDaSemana: [1, 2, 3, 4, 5],
  periodosSemAula: [{ inicio: '2026-03-04', fim: '2026-03-04', motivo: 'Feriado' }],
  diasLetivosExtras: [],
}

const aluno: Aluno = { id: 'a', nome: 'Aluno Teste', matricula: '1', turmaId: 't', dataNascimento: '2015-01-16' }

const chamada = (data: string, status: 'presente' | 'falta' | 'justificada'): Chamada => ({
  turmaId: 't',
  data,
  registradaEm: `${data}T10:00:00Z`,
  registros: [{ alunoId: 'a', status }],
})

describe('Diário de Classe individual', () => {
  const ficha = montarFicha({
    aluno,
    anoLetivo,
    hoje: '2026-03-06',
    chamadas: [
      chamada('2026-03-02', 'presente'),
      chamada('2026-03-03', 'falta'),
      chamada('2026-03-05', 'justificada'),
    ],
  })
  const mar = 1 // FEV = 0, MAR = 1
  const celula = (dia: number, mes = mar) => ficha.dias[dia - 1]?.[mes]

  it('colunas de FEV a DEZ, como no caderno', () => {
    expect(ficha.meses.map((m) => m.sigla)).toEqual([
      'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ',
    ])
    expect(ficha.dias).toHaveLength(31)
  })

  it('preenche P, F e J a partir das chamadas salvas', () => {
    expect(celula(2)).toEqual({ tipo: 'presente', texto: 'P' })
    expect(celula(3)).toEqual({ tipo: 'falta', texto: 'F' })
    expect(celula(5)).toEqual({ tipo: 'justificada', texto: 'J' })
  })

  it('distingue dia sem chamada, feriado, fim de semana, futuro e dia inexistente', () => {
    expect(celula(6)?.tipo).toBe('pendente')
    expect(celula(4)?.tipo).toBe('sem-aula') // feriado
    expect(celula(7)?.tipo).toBe('sem-aula') // sábado
    expect(celula(9)?.tipo).toBe('futura')
    expect(celula(30, 0)?.tipo).toBe('inexistente') // 30 de fevereiro
  })

  it('soma faltas por mês e total geral (falta + justificada)', () => {
    expect(ficha.meses[mar]?.faltas).toBe(2)
    expect(ficha.totalFaltas).toBe(2)
  })

  it('conta dias com chamada e dias sem chamada por mês', () => {
    expect(ficha.meses[mar]).toMatchObject({ registradas: 3, pendentes: 1 })
    expect(ficha.meses[0]?.pendentes).toBe(20) // fevereiro/2026: 20 dias úteis, nenhum com chamada
    expect(ficha.totalRegistradas).toBe(3)
  })

  it('aniversário no formato do caderno', () => {
    expect(ficha.aniversario).toBe('16/janeiro')
    expect(formatarAniversario(undefined)).toBeNull()
  })

  it('ano letivo que atravessa o ano', () => {
    expect(mesesDoAnoLetivo({ ...anoLetivo, inicio: '2026-11-01', fim: '2027-02-28' })).toEqual([
      { ano: 2026, mes: 11 }, { ano: 2026, mes: 12 }, { ano: 2027, mes: 1 }, { ano: 2027, mes: 2 },
    ])
  })

  it('data de emissão por extenso', () => {
    expect(formatarDataLonga('2026-04-06')).toBe('segunda-feira, 6 de abril de 2026')
  })
})
