import { diaDaSemana, motivoSemAula, permissaoChamada, SIGLAS_DIAS, somarDias } from '@/domain/calendario'
import type { AnoLetivo, StatusPresenca } from '@/types'

/**
 * Chamada da semana: o professor abre a semana, marca "todos presentes" (ação dele, nunca
 * padrão do sistema), troca só as faltas e salva. Cada dia salvo vira uma chamada normal e
 * aparece no Diário de Classe. Dia não salvo continua pendente (presença nunca é presumida).
 */

/** Segunda-feira da semana da data. */
export function segundaDaSemana(data: string): string {
  const dia = diaDaSemana(data)
  return somarDias(data, dia === 0 ? -6 : 1 - dia)
}

/**
 * - aberto: pode fazer a chamada
 * - futuro: ainda não chegou
 * - sem-aula: fim de semana, feriado, recesso, dia sem aula da turma ou fora do ano letivo
 */
export type EstadoDia = 'aberto' | 'futuro' | 'sem-aula'

export interface DiaDaSemana {
  data: string
  sigla: string
  /** "07" */
  dia: string
  estado: EstadoDia
  /** Por que não há aula (só em `sem-aula`). */
  motivo: string | null
  /** Calendário diz sem aula, mas a chamada é permitida se houve aula (regra da escola). */
  liberavel: boolean
}

/**
 * Dias da semana para a grade: segunda a sexta sempre; sábado e domingo só se forem dia
 * letivo extra ou já tiverem chamada. Dia com chamada salva fica sempre aberto (ela conta).
 */
export function montarSemana(
  segunda: string,
  calendario: AnoLetivo | null,
  hojeIso: string,
  datasComChamada: Iterable<string>,
): DiaDaSemana[] {
  const feitas = new Set(datasComChamada)
  const dias: DiaDaSemana[] = []
  for (let i = 0; i < 7; i++) {
    const data = somarDias(segunda, i)
    const base = { data, sigla: SIGLAS_DIAS[diaDaSemana(data)] ?? '', dia: data.slice(8, 10) }
    const extra = calendario?.diasLetivosExtras.some((e) => e.data === data) ?? false
    if (i >= 5 && !extra && !feitas.has(data)) continue
    const permissao = permissaoChamada(data, calendario, hojeIso)
    if (feitas.has(data)) {
      dias.push({ ...base, estado: 'aberto', motivo: null, liberavel: false })
    } else if (data > hojeIso) {
      dias.push({ ...base, estado: 'futuro', motivo: null, liberavel: false })
    } else if (permissao.bloqueio) {
      dias.push({ ...base, estado: 'sem-aula', motivo: permissao.bloqueio, liberavel: false })
    } else if (permissao.aviso && calendario) {
      dias.push({ ...base, estado: 'sem-aula', motivo: motivoSemAula(data, calendario), liberavel: true })
    } else {
      dias.push({ ...base, estado: 'aberto', motivo: null, liberavel: false })
    }
  }
  return dias
}

/** marcas[data][alunoId] = status */
export type MarcasSemana = Record<string, Record<string, StatusPresenca>>

/** Toque na célula: sem marca → P → F → J → P. */
export function proximoStatus(atual: StatusPresenca | undefined): StatusPresenca {
  if (atual === 'presente') return 'falta'
  if (atual === 'falta') return 'justificada'
  return 'presente'
}

/** "Todos presentes": marca presente só quem ainda está sem marca; faltas já marcadas ficam. */
export function preencherPresentes(marcas: MarcasSemana, datas: string[], alunoIds: string[]): MarcasSemana {
  const novas = { ...marcas }
  for (const data of datas) {
    const dia = { ...novas[data] }
    for (const id of alunoIds) dia[id] ??= 'presente'
    novas[data] = dia
  }
  return novas
}

/** Dias com aluno sem marcar (impedem salvar: chamada só vale completa). */
export function diasIncompletos(marcas: MarcasSemana, datas: string[], alunoIds: string[]) {
  return datas
    .map((data) => ({ data, faltando: alunoIds.filter((id) => !marcas[data]?.[id]).length }))
    .filter((d) => d.faltando > 0)
}
