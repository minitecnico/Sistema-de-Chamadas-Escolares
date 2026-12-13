import type { AtividadeNota, ConfigNotas, LancamentoNotas, Rede, Trimestre } from '@/types'

/**
 * Notas por trimestre. A composição é configurável (tela Configurar notas); o padrão
 * repete as regras do sistema anterior (repositório "hello"):
 *
 * - Nota cheia (ex.: TESTE e E-CERM) vale 10 e entra sozinha na média.
 * - Atividades de crédito variável (ex.: PROJETO 5 + PESQUISA 2 + VISTOS 2 + SIMULADO 1) somam o crédito
 *   variável, limitado a 10. Um CV digitado direto substitui a soma.
 * - Média do trimestre = (notas cheias + CV) ÷ quantidade de notas, com 1 casa decimal.
 *   Nota não lançada conta 0. No padrão: (TESTE + E-CERM + CV) ÷ 3.
 * - Recuperação (se ativada): com a média abaixo da aprovação, a nota da recuperação
 *   SUBSTITUI a MENOR das notas da média, desde que seja maior que ela.
 * - Média final = média dos trimestres lançados. Aprovado com média ≥ média de aprovação.
 */

export const NOTA_MAXIMA = 10
export const TRIMESTRES: Trimestre[] = [1, 2, 3]

/** CV digitado direto (substitui a soma das atividades do crédito variável). */
export const CHAVE_CV = 'cv'
/** Nota da recuperação do trimestre. */
export const CHAVE_REC = 'rec'

const COMPOSICAO_PADRAO: AtividadeNota[] = [
  { id: 'teste', nome: 'Teste', max: 10, credito: false },
  { id: 'ecerm', nome: 'E-Cerm', max: 10, credito: false },
  { id: 'projeto', nome: 'Projeto', max: 5, credito: true },
  { id: 'pesquisa', nome: 'Pesquisa e apresentação', max: 2, credito: true },
  { id: 'vistos', nome: 'Vistos', max: 2, credito: true },
  { id: 'simulado', nome: 'Simulado', max: 1, credito: true },
]

const copiarComposicao = (lista: AtividadeNota[]) => lista.map((a) => ({ ...a }))

export const CONFIG_NOTAS_PADRAO: ConfigNotas = {
  mediaAprovacao: 6,
  recuperacao: true,
  mesmaComposicao: true,
  composicoes: TRIMESTRES.map(() => copiarComposicao(COMPOSICAO_PADRAO)),
}

/** Cópia independente (para editar sem mexer no original). */
export function copiarConfigNotas(config: ConfigNotas): ConfigNotas {
  return { ...config, composicoes: config.composicoes.map(copiarComposicao) }
}

/** Configuração da rede, completada com o padrão quando falta algo. */
export function configNotasDaRede(rede: Rede): ConfigNotas {
  const salva = rede.configNotas
  if (!salva?.composicoes?.length) return copiarConfigNotas(CONFIG_NOTAS_PADRAO)
  const primeira = salva.composicoes[0] ?? []
  return {
    mediaAprovacao: salva.mediaAprovacao ?? CONFIG_NOTAS_PADRAO.mediaAprovacao,
    recuperacao: salva.recuperacao ?? true,
    mesmaComposicao: salva.mesmaComposicao ?? true,
    composicoes: TRIMESTRES.map((_, i) => copiarComposicao(salva.composicoes[i] ?? primeira)),
  }
}

/** Atividades que valem no trimestre. */
export function composicaoDoTrimestre(config: ConfigNotas, trimestre: Trimestre): AtividadeNota[] {
  const indice = config.mesmaComposicao ? 0 : trimestre - 1
  return config.composicoes[indice] ?? config.composicoes[0] ?? []
}

export const notasCheias = (atividades: AtividadeNota[]) => atividades.filter((a) => !a.credito)
export const partesDoCv = (atividades: AtividadeNota[]) => atividades.filter((a) => a.credito)

/** Quantas notas entram na média: cada nota cheia + 1 se houver CV. */
export function divisorDaMedia(atividades: AtividadeNota[]): number {
  return notasCheias(atividades).length + (partesDoCv(atividades).length ? 1 : 0)
}

export type Notas = Record<string, number>

const temValor = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v)
const arredondar = (n: number) => Math.round(n * 10) / 10
/** Nota lançada antes de mudar o valor da atividade não passa do novo máximo. */
const limitar = (v: number, max: number) => Math.min(Math.max(v, 0), max)

/** Crédito variável: valor digitado ou soma das suas atividades (máx. 10). null se nada lançado ou sem CV. */
export function creditoVariavel(notas: Notas, atividades: AtividadeNota[]): number | null {
  const partes = partesDoCv(atividades)
  if (!partes.length) return null
  const digitado = notas[CHAVE_CV]
  if (temValor(digitado)) return limitar(digitado, NOTA_MAXIMA)
  const valores = partes.flatMap((a) => (temValor(notas[a.id]) ? [limitar(notas[a.id]!, a.max)] : []))
  if (!valores.length) return null
  return Math.min(NOTA_MAXIMA, valores.reduce((soma, v) => soma + v, 0))
}

/** Notas que entram na média, na ordem: notas cheias e depois o CV (não lançada = 0). */
function notasDaMedia(notas: Notas, atividades: AtividadeNota[]): number[] {
  const cheias = notasCheias(atividades).map((a) => (temValor(notas[a.id]) ? limitar(notas[a.id]!, NOTA_MAXIMA) : 0))
  return partesDoCv(atividades).length ? [...cheias, creditoVariavel(notas, atividades) ?? 0] : cheias
}

/** O aluno tem alguma nota da composição atual (notas de atividades removidas não contam). */
function temNotaLancada(notas: Notas, atividades: AtividadeNota[], config: ConfigNotas): boolean {
  const chaves = atividades.map((a) => a.id)
  if (partesDoCv(atividades).length) chaves.push(CHAVE_CV)
  if (config.recuperacao) chaves.push(CHAVE_REC)
  return chaves.some((c) => temValor(notas[c]))
}

/** Média do trimestre (1 casa). null se o aluno não tem nenhuma nota lançada. */
export function mediaTrimestre(notas: Notas | undefined, config: ConfigNotas, trimestre: Trimestre): number | null {
  const atividades = composicaoDoTrimestre(config, trimestre)
  const divisor = divisorDaMedia(atividades)
  if (!notas || !divisor || !temNotaLancada(notas, atividades, config)) return null
  const valores = notasDaMedia(notas, atividades)
  const soma = valores.reduce((a, b) => a + b, 0)
  const base = soma / divisor
  const rec = notas[CHAVE_REC]
  if (config.recuperacao && temValor(rec) && base < config.mediaAprovacao) {
    const menor = Math.min(...valores)
    if (rec > menor) return arredondar((soma - menor + limitar(rec, NOTA_MAXIMA)) / divisor)
  }
  return arredondar(base)
}

export type Resultado = 'Aprovado' | 'Reprovado'

export interface NotasFinais {
  /** Soma das médias dos trimestres lançados. */
  soma: number | null
  /** Média dos trimestres lançados (1 casa). */
  media: number | null
  /** Resultado só quando os 3 trimestres estão lançados. */
  resultado: Resultado | null
}

export function notasFinais(medias: (number | null)[], mediaAprovacao: number): NotasFinais {
  const lancadas = medias.filter((m): m is number => m !== null)
  if (!lancadas.length) return { soma: null, media: null, resultado: null }
  const soma = arredondar(lancadas.reduce((a, b) => a + b, 0))
  const media = arredondar(soma / lancadas.length)
  const completo = lancadas.length === TRIMESTRES.length
  return { soma, media, resultado: completo ? (media >= mediaAprovacao ? 'Aprovado' : 'Reprovado') : null }
}

/** Coluna da tabela de notas do Diário de Classe, dentro de um trimestre. */
export interface ColunaTrimestre {
  chave: string
  rotulo: string
  /** Nome completo (dica ao passar o mouse). */
  titulo: string
  media?: boolean
}

/** Colunas do trimestre na ficha: notas cheias, CV (se houver), Rec (se ativada) e Média. */
export function colunasDoTrimestre(config: ConfigNotas, trimestre: Trimestre): ColunaTrimestre[] {
  const atividades = composicaoDoTrimestre(config, trimestre)
  const colunas: ColunaTrimestre[] = notasCheias(atividades).map((a) => ({ chave: a.id, rotulo: a.nome, titulo: a.nome }))
  if (partesDoCv(atividades).length) {
    colunas.push({ chave: CHAVE_CV, rotulo: 'CV', titulo: `Crédito variável: ${partesDoCv(atividades).map((a) => a.nome).join(' + ')}` })
  }
  if (config.recuperacao) colunas.push({ chave: CHAVE_REC, rotulo: 'Rec', titulo: 'Recuperação do trimestre' })
  colunas.push({ chave: 'media', rotulo: 'Média', titulo: 'Média do trimestre', media: true })
  return colunas
}

/** Uma linha da tabela de notas do Diário de Classe (uma disciplina). */
export interface LinhaBoletim {
  disciplina: string
  /** valores na mesma ordem de `colunasDoTrimestre(config, t)`. */
  trimestres: { valores: (number | null)[]; media: number | null }[]
  final: NotasFinais
}

export function montarBoletim(
  alunoId: string,
  disciplinas: string[],
  lancamentos: LancamentoNotas[],
  config: ConfigNotas,
): LinhaBoletim[] {
  return disciplinas.map((disciplina) => {
    const trimestres = TRIMESTRES.map((t) => {
      const notas = lancamentos.find((l) => l.disciplina === disciplina && l.trimestre === t)?.notas[alunoId]
      const atividades = composicaoDoTrimestre(config, t)
      const media = mediaTrimestre(notas, config, t)
      const valores = colunasDoTrimestre(config, t).map((coluna) => {
        if (coluna.media) return media
        if (!notas) return null
        if (coluna.chave === CHAVE_CV) return creditoVariavel(notas, atividades)
        return notas[coluna.chave] ?? null
      })
      return { valores, media }
    })
    return { disciplina, trimestres, final: notasFinais(trimestres.map((t) => t.media), config.mediaAprovacao) }
  })
}

/**
 * Aprovado no ano (caixa "Aprovado(a)" da ficha): todas as disciplinas com resultado
 * Aprovado e frequência ≥ mínimo. Reprovação não é marcada automaticamente: depende de
 * recuperação final e conselho de classe.
 */
export function aprovadoNoAno(boletim: LinhaBoletim[], frequencia: number | null, minimo = 75): boolean {
  return (
    boletim.length > 0 &&
    boletim.every((l) => l.final.resultado === 'Aprovado') &&
    frequencia !== null &&
    frequencia >= minimo
  )
}

/** Explicação da conta, para mostrar ao professor. Ex.: "Média = (Teste + E-Cerm + CV) ÷ 3". */
export function descreverFormula(atividades: AtividadeNota[]): string[] {
  const partes = partesDoCv(atividades)
  const termos = [...notasCheias(atividades).map((a) => a.nome || '?'), ...(partes.length ? ['CV'] : [])]
  if (!termos.length) return ['Nenhuma atividade cadastrada.']
  const linhas = [termos.length === 1 ? `Média = ${termos[0]}` : `Média = (${termos.join(' + ')}) ÷ ${termos.length}`]
  if (partes.length) {
    const soma = partes.reduce((s, a) => s + (Number(a.max) || 0), 0)
    linhas.push(
      `CV = ${partes.map((a) => `${a.nome || '?'} (${formatarNota(Number(a.max) || 0)})`).join(' + ')}` +
        ` = ${formatarNota(soma)}${soma > NOTA_MAXIMA ? ', limitado a 10' : ''}`,
    )
  }
  return linhas
}

export interface ValidacaoConfigNotas {
  /** Impedem salvar. */
  erros: string[]
  /** Só alertam. */
  avisos: string[]
}

export function validarConfigNotas(config: ConfigNotas): ValidacaoConfigNotas {
  const erros: string[] = []
  const avisos: string[] = []
  const media = config.mediaAprovacao
  if (typeof media !== 'number' || !Number.isFinite(media) || media <= 0 || media > NOTA_MAXIMA) {
    erros.push('A média para aprovação deve ficar entre 0 e 10.')
  }
  const usados = config.mesmaComposicao ? [1 as Trimestre] : TRIMESTRES
  for (const t of usados) {
    const prefixo = config.mesmaComposicao ? '' : `${t}º trimestre: `
    const atividades = composicaoDoTrimestre(config, t)
    if (!atividades.length) {
      erros.push(`${prefixo}cadastre pelo menos uma atividade.`)
      continue
    }
    const nomes = new Set<string>()
    for (const a of atividades) {
      const nome = a.nome.trim()
      if (!nome) erros.push(`${prefixo}há atividade sem nome.`)
      else if (nomes.has(nome.toLocaleLowerCase('pt-BR'))) erros.push(`${prefixo}o nome "${nome}" está repetido.`)
      else if (['cv', 'rec', 'média', 'media'].includes(nome.toLocaleLowerCase('pt-BR'))) {
        erros.push(`${prefixo}"${nome}" é reservado; use outro nome.`)
      }
      nomes.add(nome.toLocaleLowerCase('pt-BR'))
      if (a.credito && (typeof a.max !== 'number' || !Number.isFinite(a.max) || a.max <= 0 || a.max > NOTA_MAXIMA)) {
        erros.push(`${prefixo}"${nome || 'atividade sem nome'}" deve valer mais de 0 e até 10.`)
      }
    }
    const partes = partesDoCv(atividades)
    const soma = Math.round(partes.reduce((s, a) => s + (Number(a.max) || 0), 0) * 100) / 100
    if (partes.length && soma !== NOTA_MAXIMA) {
      avisos.push(
        soma > NOTA_MAXIMA
          ? `${prefixo}as atividades de crédito variável somam ${formatarNota(soma)}; o CV fica limitado a 10.`
          : `${prefixo}as atividades de crédito variável somam ${formatarNota(soma)}; nem com tudo certo o aluno chega a 10 no CV.`,
      )
    }
  }
  return { erros: [...new Set(erros)], avisos }
}

/** Identificador para atividade nova (nunca colide com `cv`, `rec` nem com os existentes). */
export function novoIdAtividade(existentes: string[]): string {
  let id = ''
  do id = `atv-${Math.random().toString(36).slice(2, 8)}`
  while (existentes.includes(id))
  return id
}

/** Limpa a digitação: aceita vírgula ou ponto, até 2 casas, limita ao máximo. */
export function sanitizarNota(texto: string, max: number): string {
  let v = texto.replace(',', '.').replace(/[^0-9.]/g, '')
  const ponto = v.indexOf('.')
  if (ponto !== -1) v = `${v.slice(0, ponto)}.${v.slice(ponto + 1).replace(/\./g, '').slice(0, 2)}`
  if (max > 0 && v !== '' && v !== '.' && Number(v) > max) v = String(max)
  return v
}

/** Texto digitado → número (vazio ou inválido = sem nota). */
export function lerNota(texto: string | undefined): number | undefined {
  if (texto === undefined || texto.trim() === '' || texto === '.') return undefined
  const n = Number(texto.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

/** 7.5 → "7,5"; 10 → "10". */
export function formatarNota(n: number | null | undefined, casas = 2): string {
  if (n === null || n === undefined) return ''
  return n.toLocaleString('pt-BR', { maximumFractionDigits: casas })
}
