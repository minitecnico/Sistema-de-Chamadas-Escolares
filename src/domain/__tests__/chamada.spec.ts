import { describe, expect, it } from 'vitest'
import { alertasFrequencia, permissaoChamada } from '@/domain/calendario'
import { contarChamada, linhaDoTempo, separarPorTurma } from '@/domain/chamada'
import { montarDiario } from '@/domain/diario'
import { montarFicha } from '@/domain/ficha'
import type { Aluno, AnoLetivo, Chamada } from '@/types'

const ano: AnoLetivo = {
  ano: 2026,
  inicio: '2026-02-02',
  fim: '2026-12-18',
  diasDaSemana: [1, 2, 3, 4, 5],
  periodosSemAula: [{ inicio: '2026-03-04', fim: '2026-03-04', motivo: 'Feriado municipal' }],
  diasLetivosExtras: [{ data: '2026-03-07', motivo: 'Sábado letivo' }],
}

const alunos: Aluno[] = [
  { id: 'a', nome: 'Ana', matricula: '1', turmaId: 't1' },
  { id: 'b', nome: 'Bruno', matricula: '2', turmaId: 't2' },
  { id: 'c', nome: 'Carla', matricula: '3', turmaId: 't1' },
]

const chamada = (data: string, registros: Chamada['registros'], turmaId = 't1'): Chamada => ({
  turmaId, data, registros, registradaEm: `${data}T10:00:00Z`,
})

describe('quando pode fazer chamada', () => {
  const HOJE = '2026-03-20'
  it('dia de semana normal: livre', () => {
    expect(permissaoChamada('2026-03-10', ano, HOJE)).toEqual({ bloqueio: null, aviso: null })
  })
  it('feriado em dia de semana: avisa mas deixa', () => {
    const p = permissaoChamada('2026-03-04', ano, HOJE)
    expect(p.bloqueio).toBeNull()
    expect(p.aviso).toMatch(/Feriado municipal/)
  })
  it('sábado e domingo: bloqueia, salvo sábado letivo', () => {
    expect(permissaoChamada('2026-03-08', ano, HOJE).bloqueio).toMatch(/Domingo/)
    expect(permissaoChamada('2026-03-14', ano, HOJE).bloqueio).toMatch(/Sábado/)
    expect(permissaoChamada('2026-03-07', ano, HOJE).bloqueio).toBeNull()
  })
  it('futuro, fora do ano letivo e sem calendário: bloqueia', () => {
    expect(permissaoChamada('2026-03-23', ano, HOJE).bloqueio).toMatch(/futura/)
    expect(permissaoChamada('2026-01-15', ano, HOJE).bloqueio).toMatch(/fora do ano letivo/)
    expect(permissaoChamada('2026-03-10', null, HOJE).bloqueio).toMatch(/Configure/)
  })
})

describe('chamada em feriado conta nos relatórios', () => {
  const chamadas = [chamada('2026-03-04', [{ alunoId: 'a', status: 'falta' }])]

  it('Diário mensal inclui a coluna do feriado com chamada', () => {
    const d = montarDiario({ alunos: [alunos[0]!], chamadas, anoLetivo: ano, ano: 2026, mes: 3, hoje: '2026-03-06' })
    expect(d.dias.find((x) => x.data === '2026-03-04')).toMatchObject({ situacao: 'registrada' })
    expect(d.linhas[0]?.faltas).toBe(1)
  })

  it('Diário de Classe mostra F no feriado e soma na falta', () => {
    const f = montarFicha({ aluno: alunos[0]!, chamadas, anoLetivo: ano, hoje: '2026-03-06' })
    expect(f.dias[3]?.[1]).toEqual({ tipo: 'falta', texto: 'F' })
    expect(f.totalFaltas).toBe(1)
  })
})

describe('modo prova', () => {
  it('uma lista com várias turmas vira uma chamada por turma', () => {
    const r = separarPorTurma(alunos, { a: 'presente', b: 'falta', c: 'justificada' }, '2026-03-10', 'agora')
    expect(r).toEqual([
      { turmaId: 't1', data: '2026-03-10', registradaEm: 'agora', modoProva: true, registros: [
        { alunoId: 'a', status: 'presente' }, { alunoId: 'c', status: 'justificada' },
      ] },
      { turmaId: 't2', data: '2026-03-10', registradaEm: 'agora', modoProva: true, registros: [
        { alunoId: 'b', status: 'falta' },
      ] },
    ])
  })
})

describe('linha do tempo, contagem e alertas', () => {
  it('desde quando há chamada na turma', () => {
    const t = linhaDoTempo([chamada('2026-03-10', []), chamada('2026-02-05', []), { ...chamada('2026-02-01', []), excluidaEm: 'x' }])
    expect(t).toEqual({ primeira: '2026-02-05', ultima: '2026-03-10', total: 2 })
  })

  it('conta presentes e faltas (justificada é falta)', () => {
    expect(contarChamada(chamada('2026-03-10', [
      { alunoId: 'a', status: 'presente' }, { alunoId: 'b', status: 'falta' }, { alunoId: 'c', status: 'justificada' },
    ]))).toEqual({ presentes: 1, faltas: 2, total: 3 })
  })

  it('alerta quem está abaixo de 75% com pelo menos 4 chamadas', () => {
    const dias = ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12']
    const chamadas = dias.map((d, i) =>
      chamada(d, [
        { alunoId: 'a', status: 'presente' },
        { alunoId: 'c', status: i < 2 ? 'falta' : 'presente' }, // 50%
      ]),
    )
    expect(alertasFrequencia(alunos, chamadas).map((f) => [f.aluno.nome, f.percentual])).toEqual([['Carla', 50]])
    expect(alertasFrequencia(alunos, chamadas.slice(0, 3))).toEqual([]) // só 3 chamadas: ainda não alerta
  })
})
