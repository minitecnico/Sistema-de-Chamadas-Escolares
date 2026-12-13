import { describe, expect, it } from 'vitest'
import {
  coberturaDaTurma,
  frequenciaGeral,
  itensDeAtencao,
  saudacao,
  siglaTurma,
  situacaoDeHoje,
} from '@/domain/painel'
import type { AnoLetivo, Chamada, StatusPresenca, Turma } from '@/types'

// Março/2026: dia 2 é segunda-feira; 4 é feriado; 7 (sábado) é letivo extra.
const ano: AnoLetivo = {
  ano: 2026,
  inicio: '2026-03-02',
  fim: '2026-03-31',
  diasDaSemana: [1, 2, 3, 4, 5],
  periodosSemAula: [{ inicio: '2026-03-04', fim: '2026-03-04', motivo: 'Feriado municipal' }],
  diasLetivosExtras: [{ data: '2026-03-07', motivo: 'Sábado letivo' }],
}

function chamada(data: string, ...status: StatusPresenca[]): Chamada {
  return {
    turmaId: 't1',
    data,
    registradaEm: `${data}T10:15:00`,
    registros: status.map((s, i) => ({ alunoId: `a${i}`, status: s })),
  }
}

const turma: Turma = { id: 't1', escolaId: 'e1', nome: '5º Ano A', turno: 'manhã' }

describe('painel da Início', () => {
  it('saúda conforme a hora', () => {
    expect([saudacao(7), saudacao(12), saudacao(17), saudacao(18)]).toEqual([
      'Bom dia',
      'Boa tarde',
      'Boa tarde',
      'Boa noite',
    ])
  })

  it('monta a sigla da turma para o avatar', () => {
    expect(siglaTurma('5º Ano A')).toBe('5A')
    expect(siglaTurma('Turma 12')).toBe('12')
    expect(siglaTurma('Pré II')).toBe('PI')
  })

  it('dia com aula e sem chamada fica pendente; com chamada fica feita', () => {
    expect(situacaoDeHoje(ano, [], '2026-03-03').situacao).toBe('pendente')
    const feita = situacaoDeHoje(ano, [chamada('2026-03-03', 'presente')], '2026-03-03')
    expect(feita).toEqual({ situacao: 'feita', motivo: null, registradaEm: '2026-03-03T10:15:00' })
  })

  it('domingo, feriado e ano sem calendário aparecem como sem aula, com o motivo', () => {
    expect(situacaoDeHoje(ano, [], '2026-03-08')).toMatchObject({ situacao: 'sem-aula', motivo: 'Sem aula (domingo)' })
    expect(situacaoDeHoje(ano, [], '2026-03-04').motivo).toBe('Sem aula: Feriado municipal')
    expect(situacaoDeHoje(ano, [], '2026-03-07').situacao).toBe('pendente')
    expect(situacaoDeHoje(null, [], '2026-03-03').motivo).toBe('Ano letivo não configurado')
  })

  it('cobertura conta só dias letivos até hoje', () => {
    // Até sábado 07/03: dias 2, 3, 5, 6 e 7 (o feriado do dia 4 não entra).
    const cobertura = coberturaDaTurma(ano, ['2026-03-02', '2026-03-03', '2026-03-04'], '2026-03-07')
    expect(cobertura.diasComAula).toBe(5)
    expect(cobertura.pendentes).toEqual(['2026-03-05', '2026-03-06', '2026-03-07'])
    expect(cobertura.percentual).toBe(40)
  })

  it('frequência geral usa só chamadas salvas; justificada não é presença', () => {
    expect(frequenciaGeral([])).toBeNull()
    expect(frequenciaGeral([chamada('2026-03-02', 'presente', 'falta'), chamada('2026-03-03', 'presente', 'justificada')])).toBe(50)
  })

  it('ordena a atenção: calendário, turmas com mais pendências e alunos com menor frequência', () => {
    const outra: Turma = { ...turma, id: 't2', nome: '6º Ano A' }
    const itens = itensDeAtencao(
      true,
      [
        { turma, escola: 'Escola Um', cobertura: { diasComAula: 10, pendentes: ['2026-03-05'], percentual: 90 } },
        { turma: outra, escola: 'Escola Um', cobertura: { diasComAula: 10, pendentes: ['2026-03-05', '2026-03-06'], percentual: 80 } },
        { turma: { ...turma, id: 't3' }, escola: 'Escola Um', cobertura: { diasComAula: 10, pendentes: [], percentual: 100 } },
      ],
      [
        {
          aluno: { id: 'a1', nome: 'Aluno Teste', matricula: '1', turmaId: 't1' },
          presencas: 6,
          faltas: 3,
          justificadas: 1,
          aulasRegistradas: 10,
          percentual: 60,
        },
      ],
      () => '5º Ano A',
    )
    expect(itens.map((i) => i.chave)).toEqual(['ano-letivo', 'pendencia:t2', 'pendencia:t1', 'frequencia:a1'])
    expect(itens[1]).toMatchObject({
      nivel: 'pendente',
      titulo: '6º Ano A: 2 dias sem chamada',
      detalhe: 'Escola Um · último em 06/03/2026 · 80% dos dias registrados',
      progresso: 80,
    })
    expect(itens[3]).toMatchObject({
      nivel: 'atencao',
      detalhe: '5º Ano A · 60% de presença · 4 falta(s) em 10 aulas',
      progresso: 60,
    })
  })
})
