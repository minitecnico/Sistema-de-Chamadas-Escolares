import type {
  Aluno,
  AnoLetivo,
  Cadastros,
  Chamada,
  ControleTurma,
  Escola,
  LancamentoNotas,
  Rede,
  Trimestre,
  Turma,
} from '@/types'

/**
 * Camada de acesso a dados. As telas e stores usam só esta interface,
 * então trocar o backend (Pages Functions + D1, Supabase etc.) não mexe nos componentes.
 */
export interface ApiChamadas {
  obterRede(): Promise<Rede>
  salvarRede(rede: Rede): Promise<void>

  listarEscolas(): Promise<Escola[]>
  salvarEscola(escola: Escola): Promise<void>
  /** Sem `escolaId`, lista as turmas de todas as escolas. */
  listarTurmas(escolaId?: string): Promise<Turma[]>
  /** Sem `turmaId`, lista os alunos de toda a rede. */
  listarAlunos(turmaId?: string): Promise<Aluno[]>
  /** Grava em lote (cria ou atualiza pelo id). */
  importarCadastros(dados: Cadastros): Promise<void>

  /** Chamadas da turma, sem as que estão na lixeira. */
  listarChamadas(turmaId: string): Promise<Chamada[]>
  /** Chamada da turma no dia (null se não existe ou está na lixeira). */
  buscarChamada(turmaId: string, data: string): Promise<Chamada | null>
  /** Cria ou substitui a chamada da turma no dia (tira da lixeira, se estiver). */
  salvarChamada(chamada: Chamada): Promise<void>
  /** Últimas chamadas de todas as turmas, mais recentes primeiro. */
  listarChamadasRecentes(limite: number): Promise<Chamada[]>
  /** Envia para a lixeira (recuperável). */
  excluirChamada(turmaId: string, data: string): Promise<void>
  restaurarChamada(turmaId: string, data: string): Promise<void>
  /** Apaga de vez (só da lixeira). */
  apagarChamada(turmaId: string, data: string): Promise<void>
  listarLixeira(): Promise<Chamada[]>

  obterAnoLetivo(): Promise<AnoLetivo | null>
  salvarAnoLetivo(anoLetivo: AnoLetivo): Promise<void>

  /** Controle de chamadas da turma no ano (início do controle e dias sem aula). null se nunca ajustado. */
  obterControleTurma(turmaId: string, ano: number): Promise<ControleTurma | null>
  salvarControleTurma(controle: ControleTurma): Promise<void>
  /** Controles de todas as turmas no ano (tela inicial). */
  listarControlesTurmas(ano: number): Promise<ControleTurma[]>

  /** Notas da turma numa disciplina e trimestre (null se ainda não lançadas). */
  obterNotas(turmaId: string, disciplina: string, ano: number, trimestre: Trimestre): Promise<LancamentoNotas | null>
  salvarNotas(lancamento: LancamentoNotas): Promise<void>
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

  const enviar = (caminho: string, metodo: 'PUT' | 'POST' | 'DELETE', corpo?: unknown) =>
    requisitar<void>(caminho, { method: metodo, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
  const caminhoChamada = (turmaId: string, data: string) => `/turmas/${turmaId}/chamadas/${data}`

  return {
    obterRede: async () => (await buscarOuNulo<Rede>('/rede')) ?? { ...REDE_PADRAO },
    salvarRede: (rede) => enviar('/rede', 'PUT', rede),

    listarEscolas: () => requisitar<Escola[]>('/escolas'),
    salvarEscola: (escola) => enviar(`/escolas/${escola.id}`, 'PUT', escola),
    listarTurmas: (escolaId) =>
      requisitar<Turma[]>(escolaId ? `/escolas/${escolaId}/turmas` : '/turmas'),
    listarAlunos: (turmaId) =>
      requisitar<Aluno[]>(turmaId ? `/turmas/${turmaId}/alunos` : '/alunos'),
    importarCadastros: (dados) => enviar('/importacoes', 'POST', dados),

    listarChamadas: (turmaId) => requisitar<Chamada[]>(`/turmas/${turmaId}/chamadas`),
    buscarChamada: (turmaId, data) => buscarOuNulo<Chamada>(`/turmas/${turmaId}/chamadas/${data}`),
    salvarChamada: (chamada) => enviar(caminhoChamada(chamada.turmaId, chamada.data), 'PUT', chamada),
    listarChamadasRecentes: (limite) => requisitar<Chamada[]>(`/chamadas/recentes?limite=${limite}`),
    excluirChamada: (turmaId, data) => enviar(caminhoChamada(turmaId, data), 'DELETE'),
    restaurarChamada: (turmaId, data) => enviar(`${caminhoChamada(turmaId, data)}/restaurar`, 'POST'),
    apagarChamada: (turmaId, data) => enviar(`${caminhoChamada(turmaId, data)}/definitivo`, 'DELETE'),
    listarLixeira: () => requisitar<Chamada[]>('/chamadas/lixeira'),

    obterAnoLetivo: () => buscarOuNulo<AnoLetivo>('/ano-letivo'),
    salvarAnoLetivo: (anoLetivo) => enviar('/ano-letivo', 'PUT', anoLetivo),

    obterControleTurma: (turmaId, ano) => buscarOuNulo<ControleTurma>(`/turmas/${turmaId}/controle/${ano}`),
    salvarControleTurma: (c) => enviar(`/turmas/${c.turmaId}/controle/${c.ano}`, 'PUT', c),
    listarControlesTurmas: (ano) => requisitar<ControleTurma[]>(`/controles/${ano}`),

    obterNotas: (turmaId, disciplina, ano, trimestre) =>
      buscarOuNulo<LancamentoNotas>(
        `/turmas/${turmaId}/notas/${ano}/${trimestre}?disciplina=${encodeURIComponent(disciplina)}`,
      ),
    salvarNotas: (l) =>
      enviar(`/turmas/${l.turmaId}/notas/${l.ano}/${l.trimestre}?disciplina=${encodeURIComponent(l.disciplina)}`, 'PUT', l),
    listarNotasTurma: (turmaId, ano) => requisitar<LancamentoNotas[]>(`/turmas/${turmaId}/notas/${ano}`),

    obterObservacoes: async (alunoId, ano) =>
      (await buscarOuNulo<{ texto: string }>(`/alunos/${alunoId}/observacoes/${ano}`))?.texto ?? '',
    salvarObservacoes: (alunoId, ano, texto) =>
      enviar(`/alunos/${alunoId}/observacoes/${ano}`, 'PUT', { texto }),
  }
}

// ---------- Implementação de demonstração (localStorage) ----------

const CADASTROS_DEMO: Cadastros = {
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

/** Ano letivo de exemplo: confira e ajuste o calendário da sua rede na tela "Ano letivo". */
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

const CHAVES = {
  chamadas: 'chamadas-demo',
  anoLetivo: 'ano-letivo-demo',
  cadastros: 'cadastros-demo',
  rede: 'rede-demo',
  observacoes: 'observacoes-demo',
  notas: 'notas-demo',
  controles: 'controles-demo',
}

/** Junta listas pelo id: itens de `novos` substituem os de mesmo id. */
function mesclarPorId<T extends { id: string }>(atuais: T[], novos: T[]): T[] {
  const mapa = new Map(atuais.map((item) => [item.id, item]))
  for (const item of novos) mapa.set(item.id, item)
  return [...mapa.values()]
}

export function criarApiDemo(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): ApiChamadas {
  function ler<T>(chave: string, padrao: T): T {
    const salvo = storage.getItem(chave)
    return salvo ? (JSON.parse(salvo) as T) : structuredClone(padrao)
  }
  const gravar = (chave: string, valor: unknown) => storage.setItem(chave, JSON.stringify(valor))

  const lerChamadas = () => ler<Record<string, Chamada>>(CHAVES.chamadas, {})
  const lerCadastros = () => ler<Cadastros>(CHAVES.cadastros, CADASTROS_DEMO)
  const chave = (turmaId: string, data: string) => `${turmaId}:${data}`

  return {
    obterRede: async () => ler<Rede>(CHAVES.rede, REDE_PADRAO),
    salvarRede: async (rede) => gravar(CHAVES.rede, rede),

    listarEscolas: async () => lerCadastros().escolas,
    salvarEscola: async (escola) => {
      const cadastros = lerCadastros()
      gravar(CHAVES.cadastros, { ...cadastros, escolas: mesclarPorId(cadastros.escolas, [escola]) })
    },
    listarTurmas: async (escolaId) =>
      lerCadastros().turmas.filter((t) => !escolaId || t.escolaId === escolaId),
    listarAlunos: async (turmaId) =>
      lerCadastros().alunos.filter((a) => !turmaId || a.turmaId === turmaId),
    importarCadastros: async (dados) => {
      const atuais = lerCadastros()
      gravar(CHAVES.cadastros, {
        escolas: mesclarPorId(atuais.escolas, dados.escolas),
        turmas: mesclarPorId(atuais.turmas, dados.turmas),
        alunos: mesclarPorId(atuais.alunos, dados.alunos),
      })
    },

    listarChamadas: async (turmaId) =>
      Object.values(lerChamadas()).filter((c) => c.turmaId === turmaId && !c.excluidaEm),
    buscarChamada: async (turmaId, data) => {
      const chamada = lerChamadas()[chave(turmaId, data)]
      return chamada && !chamada.excluidaEm ? chamada : null
    },
    salvarChamada: async (chamada) => {
      const todas = lerChamadas()
      todas[chave(chamada.turmaId, chamada.data)] = { ...chamada, excluidaEm: null }
      gravar(CHAVES.chamadas, todas)
    },
    listarChamadasRecentes: async (limite) =>
      Object.values(lerChamadas())
        .filter((c) => !c.excluidaEm)
        .sort((a, b) => b.data.localeCompare(a.data) || b.registradaEm.localeCompare(a.registradaEm))
        .slice(0, limite),
    excluirChamada: async (turmaId, data) => {
      const todas = lerChamadas()
      const chamada = todas[chave(turmaId, data)]
      if (chamada) {
        chamada.excluidaEm = new Date().toISOString()
        gravar(CHAVES.chamadas, todas)
      }
    },
    restaurarChamada: async (turmaId, data) => {
      const todas = lerChamadas()
      const chamada = todas[chave(turmaId, data)]
      if (chamada) {
        chamada.excluidaEm = null
        gravar(CHAVES.chamadas, todas)
      }
    },
    apagarChamada: async (turmaId, data) => {
      const todas = lerChamadas()
      if (todas[chave(turmaId, data)]?.excluidaEm) {
        delete todas[chave(turmaId, data)]
        gravar(CHAVES.chamadas, todas)
      }
    },
    listarLixeira: async () =>
      Object.values(lerChamadas())
        .filter((c) => !!c.excluidaEm)
        .sort((a, b) => (b.excluidaEm ?? '').localeCompare(a.excluidaEm ?? '')),

    obterAnoLetivo: async () => ler<AnoLetivo>(CHAVES.anoLetivo, ANO_LETIVO_DEMO),
    salvarAnoLetivo: async (anoLetivo) => gravar(CHAVES.anoLetivo, anoLetivo),

    obterControleTurma: async (turmaId, ano) =>
      ler<Record<string, ControleTurma>>(CHAVES.controles, {})[`${turmaId}|${ano}`] ?? null,
    salvarControleTurma: async (c) => {
      const todos = ler<Record<string, ControleTurma>>(CHAVES.controles, {})
      todos[`${c.turmaId}|${c.ano}`] = c
      gravar(CHAVES.controles, todos)
    },
    listarControlesTurmas: async (ano) =>
      Object.values(ler<Record<string, ControleTurma>>(CHAVES.controles, {})).filter((c) => c.ano === ano),

    obterNotas: async (turmaId, disciplina, ano, trimestre) =>
      ler<Record<string, LancamentoNotas>>(CHAVES.notas, {})[`${turmaId}|${disciplina}|${ano}|${trimestre}`] ?? null,
    salvarNotas: async (l) => {
      const todas = ler<Record<string, LancamentoNotas>>(CHAVES.notas, {})
      todas[`${l.turmaId}|${l.disciplina}|${l.ano}|${l.trimestre}`] = l
      gravar(CHAVES.notas, todas)
    },
    listarNotasTurma: async (turmaId, ano) =>
      Object.values(ler<Record<string, LancamentoNotas>>(CHAVES.notas, {})).filter(
        (l) => l.turmaId === turmaId && l.ano === ano,
      ),

    obterObservacoes: async (alunoId, ano) =>
      ler<Record<string, string>>(CHAVES.observacoes, {})[`${alunoId}:${ano}`] ?? '',
    salvarObservacoes: async (alunoId, ano, texto) => {
      const todas = ler<Record<string, string>>(CHAVES.observacoes, {})
      todas[`${alunoId}:${ano}`] = texto
      gravar(CHAVES.observacoes, todas)
    },
  }
}

const baseUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '')

export const api: ApiChamadas = baseUrl ? criarApiHttp(baseUrl) : criarApiDemo()
