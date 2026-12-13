import { describe, expect, it } from 'vitest'
import {
  detectarAba,
  lerCsv,
  normalizarData,
  normalizarTurno,
  prepararImportacao,
  type TabelaBruta,
} from '@/domain/importacao'
import type { Cadastros } from '@/types'

function tabela(cabecalho: string[], ...linhas: string[][]): TabelaBruta {
  return { cabecalho, linhas: linhas.map((celulas, i) => ({ numero: i + 2, celulas })) }
}

const vazio: Cadastros = { escolas: [], turmas: [], alunos: [] }

function geradorDeIds() {
  let n = 0
  return () => `id${++n}`
}

const escolas = tabela(['Código da escola *', 'Nome da escola *', 'Município'], ['E1', 'Escola Um', 'Cidade'])
const turmas = tabela(['Código da escola', 'Turma', 'Turno'], ['E1', '6º Ano A', 'Matutino'])
const alunos = tabela(
  ['Código da escola', 'Turma', 'Matrícula', 'Nome do aluno', 'Data de nascimento'],
  ['E1', '6º ano a', '001', 'Ana', '15/03/2014'],
  ['E1', '6º Ano A', '002', 'Bruno', ''],
)

describe('importação por planilha', () => {
  it('importa escolas, turmas e alunos ligados entre si', () => {
    const r = prepararImportacao({ escolas, turmas, alunos }, vazio, geradorDeIds())

    expect(r.erros).toEqual([])
    expect(r.dados.escolas).toEqual([{ id: 'id1', codigo: 'E1', nome: 'Escola Um', municipio: 'Cidade' }])
    expect(r.dados.turmas[0]).toMatchObject({ escolaId: 'id1', nome: '6º Ano A', turno: 'manhã' })
    expect(r.dados.alunos).toHaveLength(2)
    expect(r.dados.alunos[0]).toMatchObject({ turmaId: 'id2', matricula: '001', dataNascimento: '2014-03-15' })
    expect(r.resumo.alunos).toEqual({ novos: 2, atualizados: 0 })
  })

  it('reimportar atualiza pela matrícula em vez de duplicar, mantendo campos vazios', () => {
    const primeira = prepararImportacao({ escolas, turmas, alunos }, vazio, geradorDeIds())
    const existentes = primeira.dados

    const novaPlanilha = tabela(
      ['Código da escola', 'Turma', 'Matrícula', 'Nome do aluno', 'Data de nascimento'],
      ['E1', '6º Ano A', '001', 'Ana Beatriz', ''],
    )
    const r = prepararImportacao({ alunos: novaPlanilha }, existentes, geradorDeIds())

    expect(r.erros).toEqual([])
    expect(r.resumo.alunos).toEqual({ novos: 0, atualizados: 1 })
    expect(r.dados.alunos[0]).toMatchObject({
      id: existentes.alunos[0]?.id,
      nome: 'Ana Beatriz',
      dataNascimento: '2014-03-15',
    })
  })

  it('aponta linha e motivo de cada erro e não importa nada', () => {
    const r = prepararImportacao(
      {
        escolas,
        turmas: tabela(['Código da escola', 'Turma', 'Turno'], ['E1', '7º Ano', 'madrugada'], ['E9', '8º Ano', 'Tarde']),
        alunos: tabela(
          ['Código da escola', 'Turma', 'Matrícula', 'Nome do aluno'],
          ['E1', 'Inexistente', '010', 'Carla'],
          ['', '', '', ''], // linha em branco: ignorada
        ),
      },
      vazio,
      geradorDeIds(),
    )

    expect(r.erros).toEqual([
      { aba: 'turmas', linha: 2, mensagem: expect.stringContaining('Turno "madrugada" inválido') },
      { aba: 'turmas', linha: 3, mensagem: expect.stringContaining('Escola "E9" não encontrada') },
      { aba: 'alunos', linha: 2, mensagem: expect.stringContaining('Turma "Inexistente" não encontrada') },
    ])
    expect(r.dados).toEqual(vazio)
  })

  it('acusa matrícula repetida e coluna obrigatória ausente', () => {
    const repetida = prepararImportacao(
      {
        escolas,
        turmas,
        alunos: tabela(
          ['Código da escola', 'Turma', 'Matrícula', 'Nome do aluno'],
          ['E1', '6º Ano A', '001', 'Ana'],
          ['E1', '6º Ano A', '001', 'Outra'],
        ),
      },
      vazio,
    )
    expect(repetida.erros[0]?.mensagem).toMatch(/repetida/)

    const semColuna = prepararImportacao({ escolas: tabela(['Nome da escola'], ['Escola']) }, vazio)
    expect(semColuna.erros[0]).toMatchObject({ linha: 1, mensagem: expect.stringContaining('Código da escola') })
  })

  it('planilha vazia gera aviso', () => {
    const r = prepararImportacao({ escolas: tabela(['Código da escola', 'Nome da escola']) }, vazio)
    expect(r.erros[0]?.mensagem).toMatch(/Nenhum dado/)
  })
})

describe('normalizações', () => {
  it('turnos e sinônimos', () => {
    expect(normalizarTurno('Matutino')).toBe('manhã')
    expect(normalizarTurno('VESPERTINO')).toBe('tarde')
    expect(normalizarTurno('Noturno')).toBe('noite')
    expect(normalizarTurno('Tempo Integral')).toBe('integral')
    expect(normalizarTurno('xyz')).toBeNull()
  })

  it('datas em vários formatos', () => {
    expect(normalizarData('5/3/2014')).toBe('2014-03-05')
    expect(normalizarData('2014-03-05')).toBe('2014-03-05')
    expect(normalizarData('41703')).toBe('2014-03-05')
    expect(normalizarData('31/02/2014')).toBeNull()
  })

  it('detecta a aba pelo cabeçalho', () => {
    expect(detectarAba(['Escola', 'Turma', 'Matrícula', 'Nome'])).toBe('alunos')
    expect(detectarAba(['Escola', 'Turma', 'Turno'])).toBe('turmas')
    expect(detectarAba(['Código', 'Nome da escola'])).toBe('escolas')
  })
})

describe('CSV', () => {
  it('lê separador ponto e vírgula, aspas e BOM', () => {
    const t = lerCsv('﻿Código da escola;Nome da escola\r\nE1;"Escola ""Um""; Centro"\r\n')
    expect(t.cabecalho).toEqual(['Código da escola', 'Nome da escola'])
    expect(t.linhas).toEqual([{ numero: 2, celulas: ['E1', 'Escola "Um"; Centro'] }])
  })

  it('lê separador vírgula', () => {
    expect(lerCsv('a,b\n1,2').linhas[0]?.celulas).toEqual(['1', '2'])
  })
})
