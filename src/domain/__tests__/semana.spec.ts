import { describe, expect, it } from 'vitest'
import { diasIncompletos, montarSemana, preencherPresentes, proximoStatus, segundaDaSemana } from '@/domain/semana'
import type { AnoLetivo } from '@/types'

// Março/2026: dia 2 é segunda-feira.
const ano: AnoLetivo = {
  ano: 2026,
  inicio: '2026-03-02',
  fim: '2026-12-18',
  diasDaSemana: [1, 2, 3, 4, 5],
  periodosSemAula: [{ inicio: '2026-03-04', fim: '2026-03-04', motivo: 'Feriado municipal' }],
  diasLetivosExtras: [{ data: '2026-03-07', motivo: 'Sábado letivo' }],
}

describe('chamada da semana', () => {
  it('segunda-feira da semana (domingo pertence à semana anterior)', () => {
    expect(segundaDaSemana('2026-03-05')).toBe('2026-03-02')
    expect(segundaDaSemana('2026-03-02')).toBe('2026-03-02')
    expect(segundaDaSemana('2026-03-08')).toBe('2026-03-02')
  })

  it('seg–sex sempre; sábado só se for letivo extra; feriado pode ser liberado; futuro fechado', () => {
    const dias = montarSemana('2026-03-02', ano, '2026-03-05', [])
    expect(dias.map((d) => [d.sigla, d.estado, d.liberavel])).toEqual([
      ['Seg', 'aberto', false],
      ['Ter', 'aberto', false],
      ['Qua', 'sem-aula', true],
      ['Qui', 'aberto', false],
      ['Sex', 'futuro', false],
      ['Sáb', 'futuro', false],
    ])
    expect(dias[2]?.motivo).toBe('Feriado municipal')
  })

  it('dia com chamada salva fica aberto mesmo sendo feriado (chamada sempre conta)', () => {
    const dias = montarSemana('2026-03-02', ano, '2026-03-06', ['2026-03-04'])
    expect(dias[2]).toMatchObject({ estado: 'aberto', liberavel: false })
  })

  it('toque alterna P → F → J → P', () => {
    expect(proximoStatus(undefined)).toBe('presente')
    expect(proximoStatus('presente')).toBe('falta')
    expect(proximoStatus('falta')).toBe('justificada')
    expect(proximoStatus('justificada')).toBe('presente')
  })

  it('"todos presentes" só preenche quem está sem marca', () => {
    const marcas = preencherPresentes({ '2026-03-02': { a: 'falta' } }, ['2026-03-02', '2026-03-03'], ['a', 'b'])
    expect(marcas).toEqual({
      '2026-03-02': { a: 'falta', b: 'presente' },
      '2026-03-03': { a: 'presente', b: 'presente' },
    })
  })

  it('aponta os dias com aluno sem marcar', () => {
    const marcas = { '2026-03-02': { a: 'presente' as const, b: 'falta' as const }, '2026-03-03': { a: 'presente' as const } }
    expect(diasIncompletos(marcas, ['2026-03-02', '2026-03-03'], ['a', 'b'])).toEqual([{ data: '2026-03-03', faltando: 1 }])
  })
})
