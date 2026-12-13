import type { Aluno, Chamada, StatusPresenca } from '@/types'

/**
 * Modo prova: turmas misturadas na mesma sala, uma lista só.
 * Na hora de salvar, separa os registros e gera uma chamada para cada turma.
 */
export function separarPorTurma(
  alunos: Aluno[],
  presencas: Record<string, StatusPresenca>,
  data: string,
  registradaEm: string,
): Chamada[] {
  const porTurma = new Map<string, Chamada>()
  for (const aluno of alunos) {
    const status = presencas[aluno.id]
    if (!status) continue
    const chamada =
      porTurma.get(aluno.turmaId) ??
      { turmaId: aluno.turmaId, data, registros: [], registradaEm, modoProva: true }
    chamada.registros.push({ alunoId: aluno.id, status })
    porTurma.set(aluno.turmaId, chamada)
  }
  return [...porTurma.values()]
}

export interface LinhaTempoTurma {
  /** Primeira aula com chamada registrada. */
  primeira: string | null
  ultima: string | null
  total: number
}

/** "Chamadas desta turma desde dd/mm · N registradas". */
export function linhaDoTempo(chamadas: Chamada[]): LinhaTempoTurma {
  const datas = chamadas.filter((c) => !c.excluidaEm).map((c) => c.data).sort()
  return { primeira: datas[0] ?? null, ultima: datas[datas.length - 1] ?? null, total: datas.length }
}

/** Contagem de uma chamada (para listas de chamadas recentes e lixeira). */
export function contarChamada(chamada: Chamada) {
  const presentes = chamada.registros.filter((r) => r.status === 'presente').length
  return { presentes, faltas: chamada.registros.length - presentes, total: chamada.registros.length }
}
