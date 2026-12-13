import {
  chamadasPendentes,
  diasLetivos,
  diaDaSemana,
  FREQUENCIA_MINIMA,
  formatarData,
  motivoSemAula,
  NOMES_DIAS,
  permissaoChamada,
  type FrequenciaAluno,
} from '@/domain/calendario'
import type { AnoLetivo, Chamada, Turma } from '@/types'

/**
 * Regras do painel da Início. Nada aqui presume presença: dia sem chamada salva é
 * "pendente" e não entra em nenhum percentual (regra 8 do CLAUDE.md).
 */

export function saudacao(hora: number): string {
  if (hora < 12) return 'Bom dia'
  if (hora < 18) return 'Boa tarde'
  return 'Boa noite'
}

/** Sigla curta para o avatar da turma: "5º Ano A" → "5A", "Pré II" → "PI". */
export function siglaTurma(nome: string): string {
  const numero = nome.match(/\d+/)?.[0] ?? ''
  const palavras = nome.replace(/\d+\s*[ºª°]?/g, ' ').split(/\s+/).filter(Boolean)
  const ultima = palavras[palavras.length - 1] ?? ''
  if (numero) return (numero + (ultima.length === 1 ? ultima : '')).toUpperCase()
  return palavras.slice(0, 2).map((p) => p.charAt(0)).join('').toUpperCase() || nome.slice(0, 2).toUpperCase()
}

export type SituacaoHoje = 'feita' | 'pendente' | 'sem-aula'

export interface TurmaHoje {
  situacao: SituacaoHoje
  /** Por que não há aula hoje (só em `sem-aula`). */
  motivo: string | null
  /** Quando a chamada de hoje foi salva (só em `feita`). */
  registradaEm: string | null
}

/**
 * Situação da chamada de hoje na turma. Feriado em dia de semana com aula aparece como
 * "sem aula", mas a chamada continua liberada (regra 9): o botão de chamada não some.
 */
export function situacaoDeHoje(calendario: AnoLetivo | null, chamadas: Chamada[], hojeIso: string): TurmaHoje {
  const feita = chamadas.find((c) => c.data === hojeIso)
  if (feita) return { situacao: 'feita', motivo: null, registradaEm: feita.registradaEm }
  if (!calendario) return { situacao: 'sem-aula', motivo: 'Ano letivo não configurado', registradaEm: null }

  const permissao = permissaoChamada(hojeIso, calendario, hojeIso)
  if (!permissao.bloqueio && !permissao.aviso) return { situacao: 'pendente', motivo: null, registradaEm: null }

  const motivo = motivoSemAula(hojeIso, calendario)
  const texto =
    motivo === 'dia da semana sem aula'
      ? `Sem aula (${NOMES_DIAS[diaDaSemana(hojeIso)]?.toLowerCase()})`
      : motivo === 'fora do ano letivo'
        ? 'Fora do ano letivo'
        : `Sem aula: ${motivo}`
  return { situacao: 'sem-aula', motivo: texto, registradaEm: null }
}

export interface CoberturaTurma {
  /** Dias letivos do calendário da turma até hoje. */
  diasComAula: number
  /** Desses, quantos ainda não têm chamada salva. */
  pendentes: string[]
  /** % dos dias letivos com chamada salva; null se ainda não houve dia letivo. */
  percentual: number | null
}

export function coberturaDaTurma(calendario: AnoLetivo, datasComChamada: string[], hojeIso: string): CoberturaTurma {
  const diasComAula = diasLetivos(calendario, hojeIso).length
  const pendentes = chamadasPendentes(calendario, datasComChamada, hojeIso)
  const percentual = diasComAula ? Math.round(((diasComAula - pendentes.length) / diasComAula) * 100) : null
  return { diasComAula, pendentes, percentual }
}

/** Presenças ÷ registros de todas as chamadas salvas, em %. Justificada não é presença. */
export function frequenciaGeral(chamadas: Chamada[]): number | null {
  let total = 0
  let presentes = 0
  for (const chamada of chamadas) {
    for (const registro of chamada.registros) {
      total++
      if (registro.status === 'presente') presentes++
    }
  }
  return total ? Math.round((presentes / total) * 1000) / 10 : null
}

export type NivelAtencao = 'pendente' | 'atencao'

export interface ItemAtencao {
  chave: string
  nivel: NivelAtencao
  titulo: string
  detalhe: string
  /** 0–100 para a barra; null = sem barra. */
  progresso: number | null
  turmaId: string | null
  /** Para onde o item leva: frequência da turma, chamada da semana ou ano letivo. */
  destino: 'frequencia' | 'semana' | 'ano-letivo'
}

export interface TurmaNoPainel {
  turma: Turma
  escola: string
  cobertura: CoberturaTurma | null
}

const porcentagem = (n: number) => `${n.toLocaleString('pt-BR')}%`

/**
 * O que pede ação, do mais urgente ao menos: ano letivo sem configurar, turmas com dias
 * sem chamada (mais dias primeiro) e alunos abaixo da frequência mínima (menor % primeiro).
 */
export function itensDeAtencao(
  semAnoLetivo: boolean,
  turmas: TurmaNoPainel[],
  alertas: FrequenciaAluno[],
  nomeDaTurma: (turmaId: string) => string,
): ItemAtencao[] {
  const itens: ItemAtencao[] = []
  if (semAnoLetivo) {
    itens.push({
      chave: 'ano-letivo',
      nivel: 'pendente',
      titulo: 'Ano letivo não configurado',
      detalhe: 'Sem o calendário não dá para fazer chamadas nem saber quais dias faltam.',
      progresso: null,
      turmaId: null,
      destino: 'ano-letivo',
    })
  }

  const comPendencia = turmas
    .filter((t) => (t.cobertura?.pendentes.length ?? 0) > 0)
    .sort((a, b) => (b.cobertura?.pendentes.length ?? 0) - (a.cobertura?.pendentes.length ?? 0))
  for (const { turma, escola, cobertura } of comPendencia) {
    if (!cobertura) continue
    const total = cobertura.pendentes.length
    const ultimo = cobertura.pendentes[cobertura.pendentes.length - 1]
    itens.push({
      chave: `pendencia:${turma.id}`,
      nivel: 'pendente',
      titulo: `${turma.nome}: ${total} ${total === 1 ? 'dia sem chamada' : 'dias sem chamada'}`,
      detalhe: [
        escola,
        ultimo ? `último em ${formatarData(ultimo)}` : null,
        cobertura.percentual !== null ? `${porcentagem(cobertura.percentual)} dos dias registrados` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      progresso: cobertura.percentual,
      turmaId: turma.id,
      destino: 'semana',
    })
  }

  for (const alerta of alertas) {
    const { aluno, percentual, faltas, justificadas, aulasRegistradas } = alerta
    if (percentual === null) continue
    itens.push({
      chave: `frequencia:${aluno.id}`,
      nivel: 'atencao',
      titulo: `${aluno.nome} abaixo de ${FREQUENCIA_MINIMA}%`,
      detalhe: `${nomeDaTurma(aluno.turmaId)} · ${porcentagem(percentual)} de presença · ${faltas + justificadas} falta(s) em ${aulasRegistradas} aulas`,
      progresso: percentual,
      turmaId: aluno.turmaId,
      destino: 'frequencia',
    })
  }
  return itens
}
