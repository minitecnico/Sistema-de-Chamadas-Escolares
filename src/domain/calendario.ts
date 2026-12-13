import type { Aluno, AnoLetivo, Chamada, ControleTurma } from '@/types'

/**
 * Regra central do sistema: presença NUNCA é presumida.
 * Um dia letivo sem chamada salva é "pendente" — não conta como presença nem como falta,
 * e aparece para o professor até ser registrado.
 */

const DIA_MS = 86_400_000

/** Frequência mínima exigida pela LDB (Lei 9.394/96, art. 24, VI). */
export const FREQUENCIA_MINIMA = 75

export const NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const
export const SIGLAS_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const

/** Data local de hoje em AAAA-MM-DD. */
export function hoje(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function paraData(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

export function dataValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const d = paraData(iso)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}

export function somarDias(iso: string, dias: number): string {
  return new Date(paraData(iso).getTime() + dias * DIA_MS).toISOString().slice(0, 10)
}

export function diaDaSemana(iso: string): number {
  return paraData(iso).getUTCDay()
}

export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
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

export interface PermissaoChamada {
  /** Motivo que impede registrar a chamada, ou null. */
  bloqueio: string | null
  /** Aviso que não impede (ex.: calendário marca feriado, mas houve aula). */
  aviso: string | null
}

/**
 * Pode registrar chamada nesta data?
 * Regra da escola: chamada feita em dia de semana com aula SEMPRE conta, mesmo que o
 * calendário marque feriado/recesso (só avisa). Bloqueia data futura, fora do ano letivo
 * e dia da semana sem aula (ex.: sábado/domingo), salvo dia letivo extra.
 */
export function permissaoChamada(data: string, ano: AnoLetivo | null, hojeIso: string): PermissaoChamada {
  if (!dataValida(data)) return { bloqueio: 'Data inválida.', aviso: null }
  if (data > hojeIso) return { bloqueio: 'Não é possível fazer chamada de uma data futura.', aviso: null }
  if (!ano) return { bloqueio: 'Configure o ano letivo antes de fazer chamadas.', aviso: null }
  if (data < ano.inicio || data > ano.fim) {
    return { bloqueio: 'Não há aula neste dia (fora do ano letivo).', aviso: null }
  }
  const extra = ano.diasLetivosExtras.some((e) => e.data === data)
  const dia = diaDaSemana(data)
  if (!extra && !ano.diasDaSemana.includes(dia)) {
    return { bloqueio: `Não há aula neste dia (${NOMES_DIAS[dia] ?? 'sem aula'}).`, aviso: null }
  }
  const motivo = motivoSemAula(data, ano)
  if (motivo) {
    return {
      bloqueio: null,
      aviso: `O calendário marca este dia como "${motivo}". Se houve aula, faça a chamada normalmente: ela conta na frequência.`,
    }
  }
  return { bloqueio: null, aviso: null }
}

/** Dias letivos do início do ano até `ate` (inclusive), limitado ao fim do ano letivo. */
export function diasLetivos(ano: AnoLetivo, ate: string = ano.fim): string[] {
  if (validarAnoLetivo(ano).length > 0 || !dataValida(ate)) return []
  const limite = ate < ano.fim ? ate : ano.fim
  const dias: string[] = []
  for (let d = ano.inicio; d <= limite; d = somarDias(d, 1)) {
    if (ehDiaLetivo(d, ano)) dias.push(d)
  }
  return dias
}

/** Dias letivos até `ate` que ainda não têm chamada salva. */
export function chamadasPendentes(ano: AnoLetivo, datasComChamada: Iterable<string>, ate: string): string[] {
  const feitas = new Set(datasComChamada)
  return diasLetivos(ano, ate).filter((d) => !feitas.has(d))
}

// ---------- Controle de chamadas da turma ----------

/** Sugestões de motivo para "Sem aula nesta turma" (o professor pode digitar outro). */
export const MOTIVOS_SEM_AULA = ['Professor(a) ausente', 'Evento da escola', 'Paralisação', 'Atividade fora da escola']

export function novoControle(turmaId: string, ano: number): ControleTurma {
  return { turmaId, ano, inicioControle: null, diasSemAula: [] }
}

/**
 * Calendário do ano ajustado para a turma: dias antes do início do controle e dias
 * marcados "sem aula nesta turma" deixam de ser letivos para ela (não ficam pendentes).
 * Chamada salva nesses dias continua contando (regra da escola), só gera aviso.
 * Limitação: dia letivo extra (ex.: sábado) dispensado passa a bloquear a chamada; desfaça a
 * marcação para registrar.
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

/** Marca dias como "sem aula nesta turma". Motivo obrigatório; datas já marcadas são ignoradas. */
export function marcarSemAula(controle: ControleTurma, datas: string[], motivo: string, agora: string): ControleTurma {
  const texto = motivo.trim()
  if (!texto) throw new Error('Informe o motivo.')
  const existentes = new Set(controle.diasSemAula.map((d) => d.data))
  const novos = [...new Set(datas)].filter((d) => dataValida(d) && !existentes.has(d))
  return {
    ...controle,
    diasSemAula: [...controle.diasSemAula, ...novos.map((data) => ({ data, motivo: texto, marcadoEm: agora }))].sort(
      (a, b) => a.data.localeCompare(b.data),
    ),
  }
}

export function desfazerSemAula(controle: ControleTurma, data: string): ControleTurma {
  return { ...controle, diasSemAula: controle.diasSemAula.filter((d) => d.data !== data) }
}

/**
 * Sugere controlar a partir da primeira chamada quando há muitos dias pendentes antes dela
 * (sinal de que a turma começou a usar o sistema no meio do ano). null se não fizer sentido.
 */
export function sugerirInicioControle(
  calendario: AnoLetivo,
  datasComChamada: string[],
  hojeIso: string,
  minimoPendentes = 5,
): string | null {
  const primeira = [...datasComChamada].sort()[0]
  if (!primeira) return null
  const antes = chamadasPendentes(calendario, datasComChamada, hojeIso).filter((d) => d < primeira)
  return antes.length >= minimoPendentes ? primeira : null
}

/** Erro da data de início do controle, ou null se válida (vazia = desde o início do ano). */
export function validarInicioControle(inicio: string | null, ano: AnoLetivo, hojeIso: string): string | null {
  if (!inicio) return null
  if (!dataValida(inicio)) return 'Data inválida.'
  if (inicio < ano.inicio || inicio > ano.fim) return 'A data deve estar dentro do ano letivo.'
  if (inicio > hojeIso) return 'A data não pode ser no futuro.'
  return null
}

export interface FrequenciaAluno {
  aluno: Aluno
  presencas: number
  faltas: number
  justificadas: number
  /** Aulas em que o aluno aparece numa chamada salva. Dias sem chamada não entram. */
  aulasRegistradas: number
  /** Presenças / aulas registradas, em %. null se ainda não há chamada. */
  percentual: number | null
}

export function calcularFrequencia(alunos: Aluno[], chamadas: Chamada[]): FrequenciaAluno[] {
  return alunos.map((aluno) => {
    let presencas = 0
    let faltas = 0
    let justificadas = 0
    for (const chamada of chamadas) {
      const registro = chamada.registros.find((r) => r.alunoId === aluno.id)
      if (registro?.status === 'presente') presencas++
      else if (registro?.status === 'falta') faltas++
      else if (registro?.status === 'justificada') justificadas++
    }
    const aulasRegistradas = presencas + faltas + justificadas
    const percentual = aulasRegistradas ? Math.round((presencas / aulasRegistradas) * 1000) / 10 : null
    return { aluno, presencas, faltas, justificadas, aulasRegistradas, percentual }
  })
}

/**
 * Alunos abaixo da frequência mínima. Ignora quem tem poucas chamadas registradas
 * (padrão: menos de 4), para não alarmar no começo do ano.
 */
export function alertasFrequencia(
  alunos: Aluno[],
  chamadas: Chamada[],
  minimo = FREQUENCIA_MINIMA,
  minimoAulas = 4,
): FrequenciaAluno[] {
  return calcularFrequencia(alunos, chamadas)
    .filter((f) => f.percentual !== null && f.aulasRegistradas >= minimoAulas && f.percentual < minimo)
    .sort((a, b) => (a.percentual ?? 0) - (b.percentual ?? 0))
}

export function validarAnoLetivo(ano: AnoLetivo): string[] {
  const erros: string[] = []
  if (!dataValida(ano.inicio) || !dataValida(ano.fim)) {
    erros.push('Informe datas válidas de início e fim do ano letivo.')
  } else if (ano.inicio > ano.fim) {
    erros.push('O início do ano letivo deve ser antes do fim.')
  }
  if (ano.diasDaSemana.length === 0) erros.push('Marque pelo menos um dia da semana com aula.')
  ano.periodosSemAula.forEach((p, i) => {
    if (!dataValida(p.inicio) || !dataValida(p.fim)) erros.push(`Período sem aula ${i + 1}: informe as datas.`)
    else if (p.inicio > p.fim) erros.push(`Período sem aula ${i + 1}: o início está depois do fim.`)
  })
  ano.diasLetivosExtras.forEach((e, i) => {
    if (!dataValida(e.data)) erros.push(`Dia letivo extra ${i + 1}: informe a data.`)
  })
  return erros
}
