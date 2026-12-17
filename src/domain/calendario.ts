import type { AnoLetivo, ControleTurma } from '@/types'

/**
 * Regra central do sistema: presença NUNCA é presumida.
 * Um dia letivo sem chamada salva é "pendente" — não conta como presença nem como falta,
 * e aparece destacado na grade.
 */

const DIA_MS = 86_400_000

/** Data local de hoje em AAAA-MM-DD. */
export function hoje(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function paraData(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

function somarDias(iso: string, dias: number): string {
  return new Date(paraData(iso).getTime() + dias * DIA_MS).toISOString().slice(0, 10)
}

function diaDaSemana(iso: string): number {
  return paraData(iso).getUTCDay()
}

/** Ex.: "segunda-feira, 6 de abril de 2026". */
export function formatarDataLonga(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T12:00:00Z`))
}

/** Devolve por que não há aula na data, ou null se for dia letivo. */
export function motivoSemAula(data: string, ano: AnoLetivo): string | null {
  if (data < ano.inicio || data > ano.fim) return 'fora do ano letivo'
  if (ano.diasLetivosExtras.some((e) => e.data === data)) return null
  const periodo = ano.periodosSemAula.find((p) => data >= p.inicio && data <= p.fim)
  if (periodo) return periodo.motivo.trim() || 'período sem aula'
  if (!ano.diasDaSemana.includes(diaDaSemana(data))) return 'dia da semana sem aula'
  return null
}

export function ehDiaLetivo(data: string, ano: AnoLetivo): boolean {
  return motivoSemAula(data, ano) === null
}

/**
 * Calendário do ano ajustado para a turma: dias antes do início do controle e dias
 * marcados "sem aula nesta turma" deixam de ser letivos para ela (não ficam pendentes).
 * Chamada salva nesses dias continua contando (regra da escola).
 */
export function calendarioDaTurma(ano: AnoLetivo, controle: ControleTurma | null | undefined): AnoLetivo {
  if (!controle) return ano
  const inicio = controle.inicioControle && controle.inicioControle > ano.inicio ? controle.inicioControle : null
  const dispensados = new Set(controle.diasSemAula.map((d) => d.data))
  const periodos = [...ano.periodosSemAula]
  if (inicio) periodos.push({ inicio: ano.inicio, fim: somarDias(inicio, -1), motivo: 'antes do início do controle de chamadas' })
  for (const d of controle.diasSemAula) periodos.push({ inicio: d.data, fim: d.data, motivo: `sem aula na turma: ${d.motivo}` })
  return {
    ...ano,
    periodosSemAula: periodos,
    diasLetivosExtras: ano.diasLetivosExtras.filter((e) => !dispensados.has(e.data) && (!inicio || e.data >= inicio)),
  }
}
