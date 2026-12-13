import { describe, expect, it } from 'vitest'
import {
  aprovadoNoAno,
  colunasDoTrimestre,
  composicaoDoTrimestre,
  CONFIG_NOTAS_PADRAO,
  configNotasDaRede,
  copiarConfigNotas,
  creditoVariavel,
  descreverFormula,
  divisorDaMedia,
  formatarNota,
  mediaTrimestre,
  montarBoletim,
  notasFinais,
  novoIdAtividade,
  sanitizarNota,
  validarConfigNotas,
} from '@/domain/notas'
import type { AtividadeNota, ConfigNotas, LancamentoNotas } from '@/types'

const PADRAO = CONFIG_NOTAS_PADRAO
const COMPOSICAO = composicaoDoTrimestre(PADRAO, 1)
const media = (notas: Record<string, number> | undefined, config: ConfigNotas = PADRAO) => mediaTrimestre(notas, config, 1)

/** Configuração com a mesma lista de atividades nos 3 trimestres. */
function configCom(atividades: AtividadeNota[], extra: Partial<ConfigNotas> = {}): ConfigNotas {
  return { ...PADRAO, composicoes: [atividades, atividades, atividades], ...extra }
}
const nota = (id: string, nome = id): AtividadeNota => ({ id, nome, max: 10, credito: false })
const parte = (id: string, max: number): AtividadeNota => ({ id, nome: id, max, credito: true })

describe('padrão = regras do sistema anterior', () => {
  it('Teste e E-Cerm como notas, Projeto 5 + Pesquisa 2 + Vistos 2 + Simulado 1 no CV, média 6', () => {
    expect(PADRAO.mediaAprovacao).toBe(6)
    expect(divisorDaMedia(COMPOSICAO)).toBe(3)
    expect(descreverFormula(COMPOSICAO)).toEqual([
      'Média = (Teste + E-Cerm + CV) ÷ 3',
      'CV = Projeto (5) + Pesquisa e apresentação (2) + Vistos (2) + Simulado (1) = 10',
    ])
  })
  it('rede sem configuração usa o padrão, com as mesmas chaves das notas já lançadas', () => {
    const config = configNotasDaRede({ nome: 'Rede', logo: null, corPrimaria: '#000' })
    expect(composicaoDoTrimestre(config, 3).map((a) => a.id)).toEqual(['teste', 'ecerm', 'projeto', 'pesquisa', 'vistos', 'simulado'])
  })
})

describe('crédito variável (CV)', () => {
  it('soma projeto + pesquisa + vistos + simulado', () => {
    expect(creditoVariavel({ projeto: 4, pesquisa: 2, vistos: 1.5, simulado: 1 }, COMPOSICAO)).toBe(8.5)
  })
  it('CV digitado substitui a soma', () => {
    expect(creditoVariavel({ projeto: 4, cv: 9 }, COMPOSICAO)).toBe(9)
  })
  it('sem nada lançado é null', () => {
    expect(creditoVariavel({ teste: 8 }, COMPOSICAO)).toBeNull()
  })
  it('parte não passa do valor configurado (nota lançada antes de mudar o valor)', () => {
    expect(creditoVariavel({ projeto: 8 }, COMPOSICAO)).toBe(5)
  })
})

describe('média do trimestre = (TESTE + E-CERM + CV) ÷ 3', () => {
  it('cálculo simples', () => {
    // CV = 5 + 2 + 1 + 0 = 8 → (8 + 7 + 8) ÷ 3 = 7,67 → 7,7
    expect(media({ teste: 8, ecerm: 7, projeto: 5, pesquisa: 2, vistos: 1, simulado: 0 })).toBe(7.7)
  })
  it('nota não lançada conta 0 (como no sistema anterior)', () => {
    expect(media({ teste: 9 })).toBe(3)
  })
  it('sem nenhuma nota: null', () => {
    expect(media({})).toBeNull()
    expect(media(undefined)).toBeNull()
  })
})

describe('recuperação', () => {
  it('abaixo de 6: substitui a menor nota se for maior', () => {
    // notas 4, 5, 6 → média 5; rec 8 substitui o 4 → (8+5+6)/3 = 6,3
    expect(media({ teste: 4, ecerm: 5, cv: 6, rec: 8 })).toBe(6.3)
  })
  it('rec menor que a menor nota não muda nada', () => {
    expect(media({ teste: 4, ecerm: 5, cv: 6, rec: 3 })).toBe(5)
  })
  it('média já ≥ 6: recuperação é ignorada', () => {
    expect(media({ teste: 6, ecerm: 7, cv: 8, rec: 10 })).toBe(7)
  })
  it('recuperação desativada não muda a média', () => {
    expect(media({ teste: 4, ecerm: 5, cv: 6, rec: 8 }, { ...PADRAO, recuperacao: false })).toBe(5)
  })
})

describe('composição configurada', () => {
  it('três notas e sem CV: média = (P1 + P2 + P3) ÷ 3', () => {
    const config = configCom([nota('p1'), nota('p2'), nota('p3')])
    expect(media({ p1: 6, p2: 7, p3: 8 }, config)).toBe(7)
    expect(creditoVariavel({ p1: 6 }, composicaoDoTrimestre(config, 1))).toBeNull()
  })
  it('uma nota + CV: divide por 2', () => {
    const config = configCom([nota('prova'), parte('trabalho', 6), parte('caderno', 4)])
    // CV = 5 + 4 = 9 → (7 + 9) ÷ 2 = 8
    expect(media({ prova: 7, trabalho: 5, caderno: 4 }, config)).toBe(8)
  })
  it('média para aprovação configurada vale na recuperação e no resultado final', () => {
    const config = configCom([nota('p1'), nota('p2')], { mediaAprovacao: 7 })
    // média 6,5 < 7 → rec 9 substitui o 6 → (9 + 7) ÷ 2 = 8
    expect(media({ p1: 6, p2: 7, rec: 9 }, config)).toBe(8)
    expect(notasFinais([6.5, 6.5, 6.5], 7).resultado).toBe('Reprovado')
    expect(notasFinais([6.5, 6.5, 6.5], 6).resultado).toBe('Aprovado')
  })
  it('composição diferente em cada trimestre', () => {
    const config: ConfigNotas = {
      ...PADRAO,
      mesmaComposicao: false,
      composicoes: [[nota('p1')], [nota('p1'), nota('p2')], [nota('p1')]],
    }
    expect(mediaTrimestre({ p1: 8, p2: 4 }, config, 1)).toBe(8)
    expect(mediaTrimestre({ p1: 8, p2: 4 }, config, 2)).toBe(6)
    // com "mesma composição", vale a do 1º trimestre
    expect(mediaTrimestre({ p1: 8, p2: 4 }, { ...config, mesmaComposicao: true }, 2)).toBe(8)
  })
  it('renomear não perde nota; atividade removida deixa de contar', () => {
    const renomeada = configCom([nota('teste', 'Prova mensal'), nota('ecerm')])
    expect(media({ teste: 8, ecerm: 6 }, renomeada)).toBe(7)
    const removida = configCom([nota('ecerm')])
    expect(media({ teste: 8, ecerm: 6 }, removida)).toBe(6)
    expect(media({ teste: 8 }, removida)).toBeNull()
  })
})

describe('validação da configuração', () => {
  it('o padrão é válido e sem avisos', () => {
    expect(validarConfigNotas(PADRAO)).toEqual({ erros: [], avisos: [] })
  })
  it('bloqueia lista vazia, nome vazio, repetido ou reservado e média fora de 0–10', () => {
    expect(validarConfigNotas(configCom([])).erros).toContain('cadastre pelo menos uma atividade.')
    const { erros } = validarConfigNotas(
      configCom([nota('a', ''), nota('b', 'Prova'), nota('c', 'prova'), nota('d', 'CV')], { mediaAprovacao: 11 }),
    )
    expect(erros).toEqual([
      'A média para aprovação deve ficar entre 0 e 10.',
      'há atividade sem nome.',
      'o nome "prova" está repetido.',
      '"CV" é reservado; use outro nome.',
    ])
  })
  it('avisa quando as atividades de crédito variável não somam 10; com trimestres separados, diz qual', () => {
    const config: ConfigNotas = {
      ...PADRAO,
      mesmaComposicao: false,
      composicoes: [COMPOSICAO, [nota('t'), parte('x', 3)], COMPOSICAO],
    }
    expect(validarConfigNotas(config)).toEqual({
      erros: [],
      avisos: ['2º trimestre: as atividades de crédito variável somam 3; nem com tudo certo o aluno chega a 10 no CV.'],
    })
  })
})

describe('final do ano', () => {
  it('soma, média e resultado com os 3 trimestres', () => {
    expect(notasFinais([7, 6.5, 5.5], 6)).toEqual({ soma: 19, media: 6.3, resultado: 'Aprovado' })
    expect(notasFinais([5, 5.5, 6], 6)).toEqual({ soma: 16.5, media: 5.5, resultado: 'Reprovado' })
  })
  it('ano em andamento: média parcial, sem resultado', () => {
    expect(notasFinais([8, null, null], 6)).toEqual({ soma: 8, media: 8, resultado: null })
    expect(notasFinais([null, null, null], 6)).toEqual({ soma: null, media: null, resultado: null })
  })
})

describe('boletim do Diário de Classe', () => {
  const lanc = (disciplina: string, trimestre: 1 | 2 | 3, notas: Record<string, number>): LancamentoNotas => ({
    turmaId: 't', disciplina, ano: 2026, trimestre, notas: { a: notas }, atualizadoEm: '',
  })
  const lancamentos = [
    lanc('Matemática', 1, { teste: 8, ecerm: 7, cv: 9 }),
    lanc('Matemática', 2, { teste: 6, ecerm: 6, projeto: 3, vistos: 2 }),
    lanc('Matemática', 3, { teste: 9, ecerm: 9, cv: 9 }),
    lanc('Artes', 1, { teste: 10, ecerm: 10, cv: 10 }),
  ]

  it('colunas do padrão: Teste, E-Cerm, CV, Rec, Média', () => {
    expect(colunasDoTrimestre(PADRAO, 1).map((c) => c.rotulo)).toEqual(['Teste', 'E-Cerm', 'CV', 'Rec', 'Média'])
  })

  it('colunas seguem a composição de cada trimestre', () => {
    const config: ConfigNotas = {
      ...PADRAO,
      recuperacao: false,
      mesmaComposicao: false,
      composicoes: [[nota('p1', 'P1'), nota('p2', 'P2')], COMPOSICAO, [nota('p1', 'P1')]],
    }
    expect(colunasDoTrimestre(config, 1).map((c) => c.rotulo)).toEqual(['P1', 'P2', 'Média'])
    expect(colunasDoTrimestre(config, 2).map((c) => c.rotulo)).toEqual(['Teste', 'E-Cerm', 'CV', 'Média'])
  })

  it('preenche cada disciplina e trimestre', () => {
    const [artes, mat] = montarBoletim('a', ['Artes', 'Matemática'], lancamentos, PADRAO)
    expect(mat?.trimestres[0]).toEqual({ valores: [8, 7, 9, null, 8], media: 8 })
    expect(mat?.trimestres[1]).toMatchObject({ valores: [6, 6, 5, null, 5.7], media: 5.7 })
    expect(mat?.final).toEqual({ soma: 22.7, media: 7.6, resultado: 'Aprovado' })
    expect(artes?.final.resultado).toBeNull() // só 1 trimestre lançado
  })

  it('aprovado no ano só com todas as disciplinas aprovadas e frequência ≥ 75%', () => {
    const b = montarBoletim('a', ['Matemática'], lancamentos, PADRAO)
    expect(aprovadoNoAno(b, 90)).toBe(true)
    expect(aprovadoNoAno(b, 70)).toBe(false)
    expect(aprovadoNoAno(montarBoletim('a', ['Matemática', 'Artes'], lancamentos, PADRAO), 90)).toBe(false)
  })
})

describe('utilitários', () => {
  it('cópia da configuração é independente', () => {
    const copia = copiarConfigNotas(PADRAO)
    copia.composicoes[0]![0]!.nome = 'Outro'
    expect(composicaoDoTrimestre(PADRAO, 1)[0]?.nome).toBe('Teste')
  })
  it('id de atividade nova não repete', () => {
    const id = novoIdAtividade(['teste'])
    expect(id).toMatch(/^atv-/)
    expect(['teste', 'cv', 'rec']).not.toContain(id)
  })
  it('digitação aceita vírgula, 2 casas e limita ao máximo', () => {
    expect(sanitizarNota('8,075', 10)).toBe('8.07')
    expect(sanitizarNota('12', 10)).toBe('10')
    expect(sanitizarNota('3', 2)).toBe('2')
    expect(sanitizarNota('a7', 10)).toBe('7')
  })
  it('formata em pt-BR', () => {
    expect(formatarNota(7.5)).toBe('7,5')
    expect(formatarNota(null)).toBe('')
  })
})
