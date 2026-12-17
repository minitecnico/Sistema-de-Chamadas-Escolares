import type {
  Aluno,
  AnoLetivo,
  Chamada,
  ControleTurma,
  Escola,
  LancamentoNotas,
  Rede,
  Turma,
} from '@/types'

/**
 * Camada de acesso a dados. As telas e stores usam só esta interface,
 * então trocar o backend (Pages Functions + D1, Supabase etc.) não mexe nos componentes.
 */
export interface ApiChamadas {
  obterRede(): Promise<Rede>
  listarEscolas(): Promise<Escola[]>
  listarTurmas(escolaId: string): Promise<Turma[]>
  listarAlunos(turmaId: string): Promise<Aluno[]>

  /** Chamadas da turma, sem as que estão na lixeira. */
  listarChamadas(turmaId: string): Promise<Chamada[]>
  obterAnoLetivo(): Promise<AnoLetivo | null>
  /** Controle de chamadas da turma no ano (início do controle e dias sem aula). null se nunca ajustado. */
  obterControleTurma(turmaId: string, ano: number): Promise<ControleTurma | null>
  /** Todas as notas da turma no ano (todas as disciplinas e trimestres). */
  listarNotasTurma(turmaId: string, ano: number): Promise<LancamentoNotas[]>

  /** Observações do Diário de Classe do aluno no ano (página 2 da ficha). */
  obterObservacoes(alunoId: string, ano: number): Promise<string>
  salvarObservacoes(alunoId: string, ano: number, texto: string): Promise<void>
}

export const REDE_PADRAO: Rede = {
  nome: 'Secretaria Municipal de Educação',
  logo: null,
  corPrimaria: '#1e5aa8',
}

// ---------- Implementação HTTP (quando VITE_API_URL estiver definida) ----------

function criarApiHttp(baseUrl: string): ApiChamadas {
  async function requisitar<T>(caminho: string, init?: RequestInit): Promise<T> {
    const resposta = await fetch(`${baseUrl}${caminho}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    })
    if (!resposta.ok) throw new Error(`Erro ${resposta.status} em ${caminho}`)
    if (resposta.status === 204) return undefined as T
    return (await resposta.json()) as T
  }

  /** GET de um recurso único: 404 significa "ainda não existe". */
  async function buscarOuNulo<T>(caminho: string): Promise<T | null> {
    const resposta = await fetch(`${baseUrl}${caminho}`)
    if (resposta.status === 404) return null
    if (!resposta.ok) throw new Error(`Erro ${resposta.status} em ${caminho}`)
    return (await resposta.json()) as T
  }

  return {
    obterRede: async () => (await buscarOuNulo<Rede>('/rede')) ?? { ...REDE_PADRAO },
    listarEscolas: () => requisitar<Escola[]>('/escolas'),
    listarTurmas: (escolaId) => requisitar<Turma[]>(`/escolas/${escolaId}/turmas`),
    listarAlunos: (turmaId) => requisitar<Aluno[]>(`/turmas/${turmaId}/alunos`),

    listarChamadas: (turmaId) => requisitar<Chamada[]>(`/turmas/${turmaId}/chamadas`),
    obterAnoLetivo: () => buscarOuNulo<AnoLetivo>('/ano-letivo'),
    obterControleTurma: (turmaId, ano) => buscarOuNulo<ControleTurma>(`/turmas/${turmaId}/controle/${ano}`),
    listarNotasTurma: (turmaId, ano) => requisitar<LancamentoNotas[]>(`/turmas/${turmaId}/notas/${ano}`),

    obterObservacoes: async (alunoId, ano) =>
      (await buscarOuNulo<{ texto: string }>(`/alunos/${alunoId}/observacoes/${ano}`))?.texto ?? '',
    salvarObservacoes: (alunoId, ano, texto) =>
      requisitar<void>(`/alunos/${alunoId}/observacoes/${ano}`, { method: 'PUT', body: JSON.stringify({ texto }) }),
  }
}

// ---------- Implementação de demonstração (localStorage) ----------

const CADASTROS_DEMO: { escolas: Escola[]; turmas: Turma[]; alunos: Aluno[] } = {
  escolas: [
    {
      id: 'e1',
      codigo: '0001',
      nome: 'Escola Municipal Modelo',
      cnpj: '00.000.000/0001-00',
      endereco: 'Rua Exemplo, 100 - Centro',
      municipio: 'Município Exemplo',
      uf: 'BA',
      diretor: 'Diretora Exemplo',
    },
  ],
  turmas: [
    { id: '6a', escolaId: 'e1', nome: '6º Ano A', turno: 'manhã', curso: 'Ensino Fundamental II', serie: '6º ano', professor: 'Professora Exemplo' },
    { id: '7b', escolaId: 'e1', nome: '7º Ano B', turno: 'tarde', curso: 'Ensino Fundamental II', serie: '7º ano', professor: 'Professor Exemplo' },
  ],
  alunos: [
    { id: 'a1', nome: 'Ana Beatriz Souza', matricula: '2026001', turmaId: '6a', dataNascimento: '2014-01-16' },
    { id: 'a2', nome: 'Bruno Henrique Lima', matricula: '2026002', turmaId: '6a' },
    { id: 'a3', nome: 'Carla Mendes', matricula: '2026003', turmaId: '6a' },
    { id: 'a4', nome: 'Daniel Oliveira', matricula: '2026004', turmaId: '7b' },
    { id: 'a5', nome: 'Eduarda Santos', matricula: '2026005', turmaId: '7b' },
  ],
}

/** Ano letivo de exemplo: troque pelo calendário da sua rede. */
const ANO_LETIVO_DEMO: AnoLetivo = {
  ano: 2026,
  inicio: '2026-02-02',
  fim: '2026-12-18',
  diasDaSemana: [1, 2, 3, 4, 5],
  periodosSemAula: [
    { inicio: '2026-02-16', fim: '2026-02-18', motivo: 'Carnaval' },
    { inicio: '2026-04-03', fim: '2026-04-03', motivo: 'Sexta-feira Santa' },
    { inicio: '2026-04-21', fim: '2026-04-21', motivo: 'Tiradentes' },
    { inicio: '2026-05-01', fim: '2026-05-01', motivo: 'Dia do Trabalho' },
    { inicio: '2026-06-04', fim: '2026-06-04', motivo: 'Corpus Christi' },
    { inicio: '2026-07-13', fim: '2026-07-24', motivo: 'Recesso escolar' },
    { inicio: '2026-09-07', fim: '2026-09-07', motivo: 'Independência' },
    { inicio: '2026-10-12', fim: '2026-10-12', motivo: 'Nossa Senhora Aparecida' },
    { inicio: '2026-11-02', fim: '2026-11-02', motivo: 'Finados' },
    { inicio: '2026-11-20', fim: '2026-11-20', motivo: 'Consciência Negra' },
  ],
  diasLetivosExtras: [],
}

/** Chamadas fictícias do 6º Ano A, só para a grade não aparecer vazia na demonstração. */
const CHAMADAS_DEMO: Chamada[] = (
  [
    ['2026-03-02', 'presente', 'presente', 'presente'],
    ['2026-03-03', 'presente', 'falta', 'presente'],
    ['2026-03-04', 'presente', 'presente', 'justificada'],
    ['2026-03-05', 'falta', 'presente', 'presente'],
    ['2026-03-06', 'presente', 'justificada', 'presente'],
  ] as const
).map(([data, ana, bruno, carla]) => ({
  turmaId: '6a',
  data,
  registradaEm: `${data}T12:00:00Z`,
  registros: [
    { alunoId: 'a1', status: ana },
    { alunoId: 'a2', status: bruno },
    { alunoId: 'a3', status: carla },
  ],
}))

/** Notas fictícias (composição padrão). */
const NOTAS_DEMO: LancamentoNotas[] = [
  {
    turmaId: '6a',
    disciplina: 'Matemática',
    ano: 2026,
    trimestre: 1,
    notas: {
      a1: { teste: 8, ecerm: 7, projeto: 5, pesquisa: 2, vistos: 1, simulado: 1 },
      a2: { teste: 4, ecerm: 5, cv: 6, rec: 8 },
    },
    atualizadoEm: '2026-04-30T12:00:00Z',
  },
]

const CHAVE_OBSERVACOES = 'observacoes-demo'

export function criarApiDemo(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): ApiChamadas {
  const lerObservacoes = () => JSON.parse(storage.getItem(CHAVE_OBSERVACOES) ?? '{}') as Record<string, string>

  return {
    obterRede: async () => ({ ...REDE_PADRAO }),
    listarEscolas: async () => CADASTROS_DEMO.escolas,
    listarTurmas: async (escolaId) => CADASTROS_DEMO.turmas.filter((t) => t.escolaId === escolaId),
    listarAlunos: async (turmaId) => CADASTROS_DEMO.alunos.filter((a) => a.turmaId === turmaId),

    listarChamadas: async (turmaId) => CHAMADAS_DEMO.filter((c) => c.turmaId === turmaId),
    obterAnoLetivo: async () => ANO_LETIVO_DEMO,
    obterControleTurma: async () => null,
    listarNotasTurma: async (turmaId, ano) => NOTAS_DEMO.filter((l) => l.turmaId === turmaId && l.ano === ano),

    obterObservacoes: async (alunoId, ano) => lerObservacoes()[`${alunoId}:${ano}`] ?? '',
    salvarObservacoes: async (alunoId, ano, texto) => {
      const todas = lerObservacoes()
      todas[`${alunoId}:${ano}`] = texto
      storage.setItem(CHAVE_OBSERVACOES, JSON.stringify(todas))
    },
  }
}

const baseUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '')

export const api: ApiChamadas = baseUrl ? criarApiHttp(baseUrl) : criarApiDemo()
