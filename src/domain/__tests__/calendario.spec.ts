import { describe, expect, it } from 'vitest'
import { calendarioDaTurma, ehDiaLetivo, motivoSemAula } from '@/domain/calendario'
import type { AnoLetivo, ControleTurma } from '@/types'

// Março/2026: dia 2 é segunda-feira.
const ano: AnoLetivo = {
  ano: 2026,
  inicio: '2026-03-02',
  fim: '2026-03-31',
  diasDaSemana: [1, 2, 3, 4, 5],
  periodosSemAula: [
    { inicio: '2026-03-04', fim: '2026-03-04', motivo: 'Feriado municipal' },
    { inicio: '2026-03-16', fim: '2026-03-20', motivo: 'Recesso' },
  ],
  diasLetivosExtras: [{ data: '2026-03-07', motivo: 'Sábado letivo' }],
}

describe('calendário do ano letivo', () => {
  it('dia útil comum é letivo', () => {
    expect(ehDiaLetivo('2026-03-02', ano)).toBe(true)
  })

  it('fim de semana, feriado, recesso e datas fora do ano não são letivos', () => {
    expect(motivoSemAula('2026-03-08', ano)).toBe('dia da semana sem aula')
    expect(motivoSemAula('2026-03-04', ano)).toBe('Feriado municipal')
    expect(motivoSemAula('2026-03-18', ano)).toBe('Recesso')
    expect(motivoSemAula('2026-04-01', ano)).toBe('fora do ano letivo')
  })

  it('sábado letivo extra conta como dia letivo', () => {
    expect(ehDiaLetivo('2026-03-07', ano)).toBe(true)
  })
})

describe('calendário ajustado à turma', () => {
  const controle: ControleTurma = {
    turmaId: 't',
    ano: 2026,
    inicioControle: '2026-03-09',
    diasSemAula: [{ data: '2026-03-10', motivo: 'Professor(a) ausente', marcadoEm: '2026-03-13T10:00:00Z' }],
  }

  it('sem controle, vale o calendário do ano', () => {
    expect(calendarioDaTurma(ano, null)).toEqual(ano)
  })

  it('dias antes do início do controle não são letivos (nem o sábado letivo)', () => {
    const calendario = calendarioDaTurma(ano, controle)
    expect(ehDiaLetivo('2026-03-06', calendario)).toBe(false)
    expect(ehDiaLetivo('2026-03-07', calendario)).toBe(false)
    expect(ehDiaLetivo('2026-03-09', calendario)).toBe(true)
  })

  it('dia sem aula na turma deixa de ser letivo e mostra o motivo', () => {
    const calendario = calendarioDaTurma(ano, controle)
    expect(motivoSemAula('2026-03-10', calendario)).toBe('sem aula na turma: Professor(a) ausente')
    expect(ehDiaLetivo('2026-03-11', calendario)).toBe(true)
  })
})
