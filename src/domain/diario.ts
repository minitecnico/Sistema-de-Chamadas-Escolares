import { diaDaSemana, diasLetivos, SIGLAS_DIAS } from '@/domain/calendario'
import type { Aluno, AnoLetivo, Chamada, StatusPresenca } from '@/types'

export const NOMES_MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
] as const

const INICIAIS_DIAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const


export interface MesDeDatas {
  /** AAAA-MM */
  chave: string
  /** Ex.: "Março de 2026" */
  titulo: string
  dias: { data: string; dia: string; semana: string }[]
}

/**
 * Agrupa datas (AAAA-MM-DD) por mês para listas compactas (ex.: dias sem chamada).
 * Meses do mais recente para o mais antigo; dias em ordem crescente dentro do mês.
 */
export function agruparPorMes(datas: string[]): MesDeDatas[] {
  const meses = new Map<string, MesDeDatas>()
  for (const data of [...datas].sort()) {
    const chave = data.slice(0, 7)
    let mes = meses.get(chave)
    if (!mes) {
      const [ano, numero] = chave.split('-').map(Number)
      mes = { chave, titulo: `${NOMES_MESES[(numero ?? 1) - 1]} de ${ano}`, dias: [] }
      meses.set(chave, mes)
    }
    mes.dias.push({ data, dia: data.slice(8, 10), semana: SIGLAS_DIAS[diaDaSemana(data)] ?? '' })
  }
  return [...meses.values()].reverse()
}

export const SIGLAS_STATUS: Record<StatusPresenca, string> = {
  presente: 'P',
  falta: 'F',
  justificada: 'J',
}

/**
 * - registrada: há chamada salva
 * - pendente: dia letivo já passado sem chamada (não conta presença nem falta)
 * - futura: dia letivo depois de hoje
 */
export type SituacaoDia = 'registrada' | 'pendente' | 'futura'

export interface DiaDiario {
  data: string
  dia: number
  /** Inicial do dia da semana (D, S, T, Q, Q, S, S). */
  semana: string
  situacao: SituacaoDia
  /** Chamada feita no Modo prova. */
  prova: boolean
}

export interface LinhaDiario {
  numero: number
  aluno: Aluno
  /** Uma marca por dia de `dias`; null = sem registro. */
  marcas: (StatusPresenca | null)[]
  presencas: number
  faltas: number
  justificadas: number
  /** Presenças / aulas registradas, em %. null se ainda não há registro. */
  percentual: number | null
}

export interface Diario {
  ano: number
  /** 1 a 12 */
  mes: number
  titulo: string
  dias: DiaDiario[]
  linhas: LinhaDiario[]
  totais: { diasLetivos: number; registradas: number; pendentes: number; futuras: number }
}

export interface EntradaDiario {
  alunos: Aluno[]
  chamadas: Chamada[]
  anoLetivo: AnoLetivo
  ano: number
  mes: number
  hoje: string
}

export function montarDiario({ alunos, chamadas, anoLetivo, ano, mes, hoje }: EntradaDiario): Diario {
  const prefixo = `${ano}-${String(mes).padStart(2, '0')}-`
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
  const chamadaPorData = new Map(chamadas.map((c) => [c.data, c]))

  // Dias letivos do mês + dias em que houve chamada mesmo com o calendário marcando
  // feriado/recesso (regra da escola: chamada em dia de semana sempre conta).
  const letivos = diasLetivos(anoLetivo, ultimoDia).filter((d) => d.startsWith(prefixo))
  const comChamada = chamadas.map((c) => c.data).filter((d) => d.startsWith(prefixo) && d <= hoje)
  const datas = [...new Set([...letivos, ...comChamada])].sort()

  const dias: DiaDiario[] = datas.map((data) => ({
    data,
    dia: Number(data.slice(8, 10)),
    semana: INICIAIS_DIAS[diaDaSemana(data)] ?? '',
    situacao: chamadaPorData.has(data) ? 'registrada' : data > hoje ? 'futura' : 'pendente',
    prova: chamadaPorData.get(data)?.modoProva === true,
  }))

  const ordenados = [...alunos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const linhas: LinhaDiario[] = ordenados.map((aluno, i) => {
    const marcas = dias.map(
      (d) => chamadaPorData.get(d.data)?.registros.find((r) => r.alunoId === aluno.id)?.status ?? null,
    )
    const presencas = marcas.filter((m) => m === 'presente').length
    const faltas = marcas.filter((m) => m === 'falta').length
    const justificadas = marcas.filter((m) => m === 'justificada').length
    const aulas = presencas + faltas + justificadas
    return {
      numero: i + 1,
      aluno,
      marcas,
      presencas,
      faltas,
      justificadas,
      percentual: aulas ? Math.round((presencas / aulas) * 1000) / 10 : null,
    }
  })

  return {
    ano,
    mes,
    titulo: `${NOMES_MESES[mes - 1] ?? ''} de ${ano}`,
    dias,
    linhas,
    totais: {
      diasLetivos: dias.length,
      registradas: dias.filter((d) => d.situacao === 'registrada').length,
      pendentes: dias.filter((d) => d.situacao === 'pendente').length,
      futuras: dias.filter((d) => d.situacao === 'futura').length,
    },
  }
}
