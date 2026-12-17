import { ehDiaLetivo } from '@/domain/calendario'
import type { Aluno, AnoLetivo, Chamada, Rede, StatusPresenca } from '@/types'

const NOMES_MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
] as const

const SIGLAS_STATUS: Record<StatusPresenca, string> = {
  presente: 'P',
  falta: 'F',
  justificada: 'J',
}

/**
 * Diário de Classe individual (ficha do aluno): grade DIA 01–31 × meses do ano letivo,
 * preenchida a partir das chamadas salvas. Mesmo layout do caderno em papel.
 */

const DISCIPLINAS_PADRAO = [
  'Artes',
  'Ciências',
  'Educação Física',
  'Filosofia',
  'Geografia',
  'História',
  'Inglês',
  'Língua Portuguesa',
  'Matemática',
]

/** Colunas de cada trimestre vêm da composição das notas: ver `colunasDoTrimestre` em domain/notas.ts. */
export const COLUNAS_FINAL = ['Soma', 'Média', 'Rec', 'Resultado']

export function disciplinasDaRede(rede: Rede): string[] {
  return rede.disciplinas?.length ? rede.disciplinas : DISCIPLINAS_PADRAO
}

/**
 * - presente / falta / justificada: chamada salva
 * - pendente: dia letivo já passado sem chamada (não conta presença nem falta)
 * - futura: dia letivo ainda por vir
 * - sem-aula: fim de semana, feriado, recesso, fora do ano letivo
 * - inexistente: dia que não existe no mês (ex.: 30 de fevereiro)
 * - vazio: houve chamada, mas o aluno não estava na lista (ex.: matriculado depois)
 */
export type TipoCelula =
  | 'presente'
  | 'falta'
  | 'justificada'
  | 'pendente'
  | 'futura'
  | 'sem-aula'
  | 'inexistente'
  | 'vazio'

export interface CelulaFicha {
  tipo: TipoCelula
  texto: string
}

export interface MesFicha {
  ano: number
  /** 1 a 12 */
  mes: number
  sigla: string
  /** Faltas + faltas justificadas no mês. */
  faltas: number
  /** Dias do mês com chamada salva para o aluno. */
  registradas: number
  /** Dias letivos já passados sem chamada salva. */
  pendentes: number
}

export interface Ficha {
  meses: MesFicha[]
  /** dias[dia - 1][índice do mês] */
  dias: CelulaFicha[][]
  totalFaltas: number
  totalRegistradas: number
  totalPendentes: number
  /** Ex.: "16/janeiro". */
  aniversario: string | null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Meses do início ao fim do ano letivo (ex.: fevereiro a dezembro). */
export function mesesDoAnoLetivo(anoLetivo: AnoLetivo): { ano: number; mes: number }[] {
  const meses: { ano: number; mes: number }[] = []
  let ano = Number(anoLetivo.inicio.slice(0, 4))
  let mes = Number(anoLetivo.inicio.slice(5, 7))
  const anoFim = Number(anoLetivo.fim.slice(0, 4))
  const mesFim = Number(anoLetivo.fim.slice(5, 7))
  while ((ano < anoFim || (ano === anoFim && mes <= mesFim)) && meses.length < 24) {
    meses.push({ ano, mes })
    mes++
    if (mes > 12) {
      mes = 1
      ano++
    }
  }
  return meses
}

export function formatarAniversario(dataNascimento: string | undefined): string | null {
  if (!dataNascimento) return null
  const mes = NOMES_MESES[Number(dataNascimento.slice(5, 7)) - 1]
  if (!mes) return null
  return `${dataNascimento.slice(8, 10)}/${mes.toLowerCase()}`
}

export interface EntradaFicha {
  aluno: Aluno
  chamadas: Chamada[]
  anoLetivo: AnoLetivo
  hoje: string
}

export function montarFicha({ aluno, chamadas, anoLetivo, hoje }: EntradaFicha): Ficha {
  const chamadaPorData = new Map(chamadas.map((c) => [c.data, c]))
  const base = mesesDoAnoLetivo(anoLetivo)

  const dias: CelulaFicha[][] = Array.from({ length: 31 }, (_, i) =>
    base.map(({ ano, mes }): CelulaFicha => {
      const dia = i + 1
      const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
      if (dia > ultimoDia) return { tipo: 'inexistente', texto: '' }
      const data = `${ano}-${pad(mes)}-${pad(dia)}`
      const chamada = chamadaPorData.get(data)
      const status = chamada?.registros.find((r) => r.alunoId === aluno.id)?.status
      // Chamada salva vale mesmo se o calendário marcar feriado/recesso (regra da escola).
      if (status) return { tipo: status, texto: SIGLAS_STATUS[status] }
      if (!ehDiaLetivo(data, anoLetivo)) return { tipo: 'sem-aula', texto: '' }
      if (data > hoje) return { tipo: 'futura', texto: '' }
      if (!chamada) return { tipo: 'pendente', texto: '·' }
      return { tipo: 'vazio', texto: '' }
    }),
  )

  const REGISTRADAS: TipoCelula[] = ['presente', 'falta', 'justificada']
  const contar = (j: number, tipos: TipoCelula[]) =>
    dias.filter((linha) => {
      const tipo = linha[j]?.tipo
      return tipo !== undefined && tipos.includes(tipo)
    }).length

  const meses: MesFicha[] = base.map(({ ano, mes }, j) => ({
    ano,
    mes,
    sigla: (NOMES_MESES[mes - 1] ?? '').slice(0, 3).toUpperCase(),
    faltas: contar(j, ['falta', 'justificada']),
    registradas: contar(j, REGISTRADAS),
    pendentes: contar(j, ['pendente']),
  }))

  return {
    meses,
    dias,
    totalFaltas: meses.reduce((soma, m) => soma + m.faltas, 0),
    totalRegistradas: meses.reduce((soma, m) => soma + m.registradas, 0),
    totalPendentes: meses.reduce((soma, m) => soma + m.pendentes, 0),
    aniversario: formatarAniversario(aluno.dataNascimento),
  }
}
