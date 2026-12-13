import { describe, expect, it } from 'vitest'
import {
  calcularFrequencia,
  calendarioDaTurma,
  chamadasPendentes,
  desfazerSemAula,
  marcarSemAula,
  novoControle,
  permissaoChamada,
  sugerirInicioControle,
  validarInicioControle,
  dataValida,
  diasLetivos,
  ehDiaLetivo,
  motivoSemAula,
  validarAnoLetivo,
} from '@/domain/calendario'
import type { Aluno, AnoLetivo, Chamada } from '@/types'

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

const alunos: Aluno[] = [
  { id: 'a1', nome: 'Ana', matricula: '1', turmaId: 't' },
  { id: 'a2', nome: 'Bruno', matricula: '2', turmaId: 't' },
]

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

  it('conta os dias letivos até uma data', () => {
    // 02, 03, 05, 06 e o sábado 07
    expect(diasLetivos(ano, '2026-03-07')).toEqual([
      '2026-03-02',
      '2026-03-03',
      '2026-03-05',
      '2026-03-06',
      '2026-03-07',
    ])
  })

  it('ano letivo inválido não gera dias (evita laço infinito)', () => {
    expect(diasLetivos({ ...ano, inicio: '' })).toEqual([])
  })

  it('valida datas', () => {
    expect(dataValida('2026-02-30')).toBe(false)
    expect(dataValida('2026-02-28')).toBe(true)
    expect(validarAnoLetivo({ ...ano, inicio: '2026-04-01' })).toHaveLength(1)
    expect(validarAnoLetivo({ ...ano, diasDaSemana: [] })).toHaveLength(1)
    expect(validarAnoLetivo(ano)).toEqual([])
  })
})

describe('chamada nunca é presumida', () => {
  const chamadas: Chamada[] = [
    {
      turmaId: 't',
      data: '2026-03-02',
      registradaEm: '2026-03-02T10:00:00Z',
      registros: [
        { alunoId: 'a1', status: 'presente' },
        { alunoId: 'a2', status: 'falta' },
      ],
    },
  ]

  it('dias letivos sem chamada ficam pendentes', () => {
    expect(chamadasPendentes(ano, ['2026-03-02'], '2026-03-06')).toEqual([
      '2026-03-03',
      '2026-03-05',
      '2026-03-06',
    ])
  })

  it('não lista como pendente dia futuro', () => {
    expect(chamadasPendentes(ano, [], '2026-03-02')).toEqual(['2026-03-02'])
  })

  it('frequência considera só as chamadas salvas, não os dias esquecidos', () => {
    // Há vários dias letivos até 06/03, mas só uma chamada foi feita.
    const [ana, bruno] = calcularFrequencia(alunos, chamadas)
    expect(ana).toMatchObject({ presencas: 1, faltas: 0, aulasRegistradas: 1, percentual: 100 })
    expect(bruno).toMatchObject({ presencas: 0, faltas: 1, aulasRegistradas: 1, percentual: 0 })
  })

  it('sem nenhuma chamada, frequência é desconhecida (null), não 100%', () => {
    const [ana] = calcularFrequencia(alunos, [])
    expect(ana?.percentual).toBeNull()
    expect(ana?.presencas).toBe(0)
  })
})

describe('controle de chamadas da turma', () => {
  const ate = '2026-03-13'
  const pendentes = (controle = novoControle('t', 2026), feitas: string[] = []) =>
    chamadasPendentes(calendarioDaTurma(ano, controle), feitas, ate)

  it('sem ajuste, todos os dias letivos passados sem chamada ficam pendentes', () => {
    expect(pendentes()).toEqual(['2026-03-02', '2026-03-03', '2026-03-05', '2026-03-06', '2026-03-07',
      '2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13'])
  })

  it('dias antes do início do controle não ficam pendentes (nem o sábado letivo)', () => {
    const controle = { ...novoControle('t', 2026), inicioControle: '2026-03-09' }
    expect(pendentes(controle)).toEqual(['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13'])
  })

  it('dia marcado "sem aula nesta turma" sai das pendências e mostra o motivo', () => {
    const controle = marcarSemAula(
      { ...novoControle('t', 2026), inicioControle: '2026-03-09' },
      ['2026-03-10', '2026-03-11'],
      ' Professor(a) ausente ',
      '2026-03-13T10:00:00Z',
    )
    expect(pendentes(controle)).toEqual(['2026-03-09', '2026-03-12', '2026-03-13'])
    expect(motivoSemAula('2026-03-10', calendarioDaTurma(ano, controle))).toBe('sem aula na turma: Professor(a) ausente')
    expect(pendentes(desfazerSemAula(controle, '2026-03-10'))).toContain('2026-03-10')
  })

  it('chamada feita num dia marcado sem aula continua valendo (só avisa)', () => {
    const controle = marcarSemAula(novoControle('t', 2026), ['2026-03-10'], 'Evento da escola', '')
    const permissao = permissaoChamada('2026-03-10', calendarioDaTurma(ano, controle), ate)
    expect(permissao.bloqueio).toBeNull()
    expect(permissao.aviso).toContain('Evento da escola')
  })

  it('motivo é obrigatório e data já marcada não duplica', () => {
    expect(() => marcarSemAula(novoControle('t', 2026), ['2026-03-10'], '  ', '')).toThrow('Informe o motivo.')
    const uma = marcarSemAula(novoControle('t', 2026), ['2026-03-10'], 'A', '')
    expect(marcarSemAula(uma, ['2026-03-10'], 'B', '').diasSemAula).toHaveLength(1)
  })

  it('sugere controlar a partir da 1ª chamada quando há muitos dias pendentes antes dela', () => {
    expect(sugerirInicioControle(ano, ['2026-03-12', '2026-03-13'], ate)).toBe('2026-03-12')
    expect(sugerirInicioControle(ano, ['2026-03-05'], ate)).toBeNull() // só 2 dias antes
    expect(sugerirInicioControle(ano, [], ate)).toBeNull()
  })

  it('início do controle precisa estar no ano letivo e não pode ser futuro', () => {
    expect(validarInicioControle(null, ano, ate)).toBeNull()
    expect(validarInicioControle('2026-03-09', ano, ate)).toBeNull()
    expect(validarInicioControle('2026-02-01', ano, ate)).toBe('A data deve estar dentro do ano letivo.')
    expect(validarInicioControle('2026-03-20', ano, ate)).toBe('A data não pode ser no futuro.')
  })
})
