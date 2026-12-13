import { dataValida } from '@/domain/calendario'
import type { Aluno, Cadastros, Escola, Turma, Turno } from '@/types'

/**
 * Importação em lote a partir da planilha padrão (abas Escolas, Turmas e Alunos).
 * Funções puras: a leitura do arquivo (.xlsx/.csv) fica em `src/services/planilhas.ts`.
 *
 * Regras:
 * - Tudo ou nada: com qualquer erro, nada é importado.
 * - Reimportar atualiza em vez de duplicar. Chaves: código da escola; escola + nome da turma; matrícula.
 * - Célula vazia em campo opcional mantém o valor já cadastrado.
 */

export type Aba = 'escolas' | 'turmas' | 'alunos'

export const ABAS: Aba[] = ['escolas', 'turmas', 'alunos']

export const NOMES_ABAS: Record<Aba, string> = {
  escolas: 'Escolas',
  turmas: 'Turmas',
  alunos: 'Alunos',
}

export interface Coluna {
  campo: string
  titulo: string
  obrigatoria: boolean
  /** Largura da coluna no Excel. */
  largura: number
  exemplo: string
  ajuda: string
  /** Outros nomes aceitos no cabeçalho. */
  apelidos?: string[]
  tipo?: 'texto' | 'data'
}

export const COLUNAS: Record<Aba, Coluna[]> = {
  escolas: [
    { campo: 'codigo', titulo: 'Código da escola', obrigatoria: true, largura: 18, exemplo: '23000001', ajuda: 'Código INEP ou código interno. Não pode repetir.', apelidos: ['codigo', 'inep', 'codigo inep'] },
    { campo: 'nome', titulo: 'Nome da escola', obrigatoria: true, largura: 40, exemplo: 'Escola Municipal Modelo', ajuda: 'Nome completo, como deve sair nos relatórios.', apelidos: ['escola', 'nome'] },
    { campo: 'cnpj', titulo: 'CNPJ', obrigatoria: false, largura: 22, exemplo: '00.000.000/0001-00', ajuda: 'Sai no cabeçalho do Diário de Classe.' },
    { campo: 'municipio', titulo: 'Município', obrigatoria: false, largura: 22, exemplo: 'Cidade Exemplo', ajuda: '', apelidos: ['cidade'] },
    { campo: 'uf', titulo: 'UF', obrigatoria: false, largura: 6, exemplo: 'CE', ajuda: 'Sigla do estado.', apelidos: ['estado'] },
    { campo: 'endereco', titulo: 'Endereço', obrigatoria: false, largura: 40, exemplo: 'Rua das Flores, 100 - Centro', ajuda: '' },
    { campo: 'telefone', titulo: 'Telefone', obrigatoria: false, largura: 18, exemplo: '(85) 3333-0000', ajuda: '' },
    { campo: 'diretor', titulo: 'Diretor(a)', obrigatoria: false, largura: 30, exemplo: 'Maria da Silva', ajuda: '', apelidos: ['diretor', 'diretora', 'gestor', 'gestora'] },
  ],
  turmas: [
    { campo: 'codigoEscola', titulo: 'Código da escola', obrigatoria: true, largura: 18, exemplo: '23000001', ajuda: 'Mesmo código da aba Escolas (ou de escola já cadastrada).', apelidos: ['codigo', 'escola', 'inep'] },
    { campo: 'nome', titulo: 'Turma', obrigatoria: true, largura: 20, exemplo: '6º Ano A', ajuda: 'Nome da turma. Não pode repetir na mesma escola.', apelidos: ['nome da turma', 'nome'] },
    { campo: 'turno', titulo: 'Turno', obrigatoria: true, largura: 12, exemplo: 'Manhã', ajuda: 'Manhã, Tarde, Noite ou Integral (aceita também Matutino, Vespertino, Noturno).' },
    { campo: 'curso', titulo: 'Curso', obrigatoria: false, largura: 24, exemplo: 'Ensino Fundamental I', ajuda: 'Etapa de ensino.', apelidos: ['etapa de ensino', 'nivel'] },
    { campo: 'serie', titulo: 'Ano/Série', obrigatoria: false, largura: 14, exemplo: '6º ano', ajuda: '', apelidos: ['serie', 'ano', 'etapa'] },
    { campo: 'professor', titulo: 'Professor(a)', obrigatoria: false, largura: 30, exemplo: 'João Pereira', ajuda: 'Professor(a) responsável pela chamada.', apelidos: ['professor', 'professora', 'docente'] },
  ],
  alunos: [
    { campo: 'codigoEscola', titulo: 'Código da escola', obrigatoria: true, largura: 18, exemplo: '23000001', ajuda: 'Mesmo código da aba Escolas.', apelidos: ['codigo', 'escola', 'inep'] },
    { campo: 'turma', titulo: 'Turma', obrigatoria: true, largura: 20, exemplo: '6º Ano A', ajuda: 'Igual ao nome na aba Turmas.' },
    { campo: 'matricula', titulo: 'Matrícula', obrigatoria: true, largura: 16, exemplo: '2026000123', ajuda: 'Número de matrícula. Não pode repetir em toda a rede.', apelidos: ['numero de matricula', 'ra', 'codigo do aluno'] },
    { campo: 'nome', titulo: 'Nome do aluno', obrigatoria: true, largura: 40, exemplo: 'Ana Beatriz Souza', ajuda: 'Nome completo.', apelidos: ['aluno', 'aluna', 'nome', 'estudante'] },
    { campo: 'dataNascimento', titulo: 'Data de nascimento', obrigatoria: false, largura: 18, exemplo: '15/03/2014', ajuda: 'DD/MM/AAAA.', apelidos: ['nascimento', 'data nasc'], tipo: 'data' },
    { campo: 'responsavel', titulo: 'Responsável', obrigatoria: false, largura: 34, exemplo: 'Carla Souza', ajuda: '', apelidos: ['nome do responsavel', 'mae', 'pai'] },
    { campo: 'telefoneResponsavel', titulo: 'Telefone do responsável', obrigatoria: false, largura: 22, exemplo: '(85) 99999-0000', ajuda: '', apelidos: ['telefone', 'celular', 'contato'] },
  ],
}

/** Tabela como lida do arquivo, antes de interpretar. */
export interface TabelaBruta {
  cabecalho: string[]
  /** `numero` = número da linha no arquivo (para mensagens de erro). */
  linhas: { numero: number; celulas: string[] }[]
}

export interface ErroImportacao {
  aba: Aba
  /** Linha no arquivo; 1 = cabeçalho; null = erro da aba inteira. */
  linha: number | null
  mensagem: string
}

export interface ResultadoImportacao {
  erros: ErroImportacao[]
  /** Registros a gravar (novos e atualizados). Vazio se houver erro. */
  dados: Cadastros
  resumo: Record<Aba, { novos: number; atualizados: number }>
}

function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase()
}

export function normalizarTurno(texto: string): Turno | null {
  const t = normalizarTexto(texto)
  if (['manha', 'matutino', 'm'].includes(t)) return 'manhã'
  if (['tarde', 'vespertino', 'v', 't'].includes(t)) return 'tarde'
  if (['noite', 'noturno', 'n'].includes(t)) return 'noite'
  if (['integral', 'tempo integral', 'i'].includes(t)) return 'integral'
  return null
}

/** Aceita AAAA-MM-DD, DD/MM/AAAA e número serial do Excel. Devolve AAAA-MM-DD ou null. */
export function normalizarData(texto: string): string | null {
  const t = texto.trim()
  if (dataValida(t)) return t
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t)
  if (br) {
    const iso = `${br[3]}-${br[2]!.padStart(2, '0')}-${br[1]!.padStart(2, '0')}`
    return dataValida(iso) ? iso : null
  }
  if (/^\d{4,5}$/.test(t)) {
    // Serial do Excel: dias desde 30/12/1899.
    const ms = Date.UTC(1899, 11, 30) + Number(t) * 86_400_000
    return new Date(ms).toISOString().slice(0, 10)
  }
  return null
}

function nomesAceitos(coluna: Coluna): string[] {
  return [coluna.titulo, ...(coluna.apelidos ?? [])].map(normalizarTexto)
}

/** Descobre a aba pelo cabeçalho (usado em CSV e em abas com nome diferente). */
export function detectarAba(cabecalho: string[]): Aba | null {
  const normalizado = cabecalho.map(normalizarTexto)
  if (normalizado.some((c) => nomesAceitos(COLUNAS.alunos[2]!).includes(c))) return 'alunos'
  if (normalizado.includes('turno')) return 'turmas'
  if (normalizado.some((c) => c === 'nome da escola' || c === 'diretor a')) return 'escolas'
  return null
}

export function abaPeloNome(nome: string): Aba | null {
  const n = normalizarTexto(nome)
  return ABAS.find((aba) => n === aba) ?? null
}

type Linha = { numero: number; valores: Record<string, string> }

function interpretarTabela(aba: Aba, tabela: TabelaBruta, erros: ErroImportacao[]): Linha[] {
  const colunas = COLUNAS[aba]
  const usadas = new Set<string>()
  const campoPorIndice = tabela.cabecalho.map((titulo) => {
    const t = normalizarTexto(titulo)
    // Primeiro o título exato, depois apelidos — e cada campo só uma vez.
    const coluna =
      colunas.find((c) => !usadas.has(c.campo) && normalizarTexto(c.titulo) === t) ??
      colunas.find((c) => !usadas.has(c.campo) && nomesAceitos(c).includes(t))
    if (coluna) usadas.add(coluna.campo)
    return coluna?.campo ?? null
  })

  const faltando = colunas.filter((c) => c.obrigatoria && !usadas.has(c.campo))
  for (const coluna of faltando) {
    erros.push({ aba, linha: 1, mensagem: `Coluna obrigatória "${coluna.titulo}" não encontrada no cabeçalho.` })
  }
  if (faltando.length) return []

  return tabela.linhas
    .map(({ numero, celulas }) => {
      const valores: Record<string, string> = {}
      campoPorIndice.forEach((campo, i) => {
        if (campo) valores[campo] = (celulas[i] ?? '').trim()
      })
      return { numero, valores }
    })
    .filter((l) => Object.values(l.valores).some((v) => v !== ''))
}

/** Copia só os campos preenchidos (vazio mantém o valor existente). */
function preenchidos<T extends object>(campos: Partial<T>): Partial<T> {
  return Object.fromEntries(
    Object.entries(campos).filter(([, v]) => v !== undefined && v !== ''),
  ) as Partial<T>
}

export function prepararImportacao(
  tabelas: Partial<Record<Aba, TabelaBruta>>,
  existentes: Cadastros,
  gerarId: () => string = () => crypto.randomUUID(),
): ResultadoImportacao {
  const erros: ErroImportacao[] = []
  const resumo = {
    escolas: { novos: 0, atualizados: 0 },
    turmas: { novos: 0, atualizados: 0 },
    alunos: { novos: 0, atualizados: 0 },
  }

  const linhas: Record<Aba, Linha[]> = {
    escolas: tabelas.escolas ? interpretarTabela('escolas', tabelas.escolas, erros) : [],
    turmas: tabelas.turmas ? interpretarTabela('turmas', tabelas.turmas, erros) : [],
    alunos: tabelas.alunos ? interpretarTabela('alunos', tabelas.alunos, erros) : [],
  }

  // ---- Escolas ----
  const escolasPorCodigo = new Map(existentes.escolas.map((e) => [normalizarCodigo(e.codigo), e]))
  const escolasNovas = new Map<string, Escola>()
  const vistosEscola = new Set<string>()
  for (const { numero, valores: v } of linhas.escolas) {
    const codigoOriginal = (v.codigo ?? '').trim()
    const codigo = normalizarCodigo(codigoOriginal)
    const nome = v.nome ?? ''
    if (!codigo) { erros.push({ aba: 'escolas', linha: numero, mensagem: 'Código da escola vazio.' }); continue }
    if (!nome) { erros.push({ aba: 'escolas', linha: numero, mensagem: 'Nome da escola vazio.' }); continue }
    if (vistosEscola.has(codigo)) { erros.push({ aba: 'escolas', linha: numero, mensagem: `Código "${codigoOriginal}" repetido na planilha.` }); continue }
    vistosEscola.add(codigo)

    const existente = escolasPorCodigo.get(codigo)
    const campos = preenchidos<Escola>({
      nome, cnpj: v.cnpj, municipio: v.municipio, uf: v.uf?.toUpperCase(), endereco: v.endereco,
      telefone: v.telefone, diretor: v.diretor,
    })
    const escola: Escola = existente
      ? { ...existente, ...campos }
      : { id: gerarId(), codigo: codigoOriginal, nome, ...campos }
    resumo.escolas[existente ? 'atualizados' : 'novos']++
    escolasPorCodigo.set(codigo, escola)
    escolasNovas.set(escola.id, escola)
  }

  // ---- Turmas ----
  const chaveTurma = (escolaId: string, nome: string) => `${escolaId}|${normalizarTexto(nome)}`
  const turmasPorChave = new Map(existentes.turmas.map((t) => [chaveTurma(t.escolaId, t.nome), t]))
  const turmasNovas = new Map<string, Turma>()
  const vistosTurma = new Set<string>()
  for (const { numero, valores: v } of linhas.turmas) {
    const escola = escolasPorCodigo.get(normalizarCodigo(v.codigoEscola ?? ''))
    if (!escola) { erros.push({ aba: 'turmas', linha: numero, mensagem: `Escola "${v.codigoEscola ?? ''}" não encontrada. Cadastre-a na aba Escolas.` }); continue }
    const nome = v.nome ?? ''
    if (!nome) { erros.push({ aba: 'turmas', linha: numero, mensagem: 'Nome da turma vazio.' }); continue }
    const turno = normalizarTurno(v.turno ?? '')
    if (!turno) { erros.push({ aba: 'turmas', linha: numero, mensagem: `Turno "${v.turno ?? ''}" inválido. Use Manhã, Tarde, Noite ou Integral.` }); continue }
    const chave = chaveTurma(escola.id, nome)
    if (vistosTurma.has(chave)) { erros.push({ aba: 'turmas', linha: numero, mensagem: `Turma "${nome}" repetida na mesma escola.` }); continue }
    vistosTurma.add(chave)

    const existente = turmasPorChave.get(chave)
    const campos = preenchidos<Turma>({ turno, curso: v.curso, serie: v.serie, professor: v.professor })
    const turma: Turma = existente
      ? { ...existente, ...campos }
      : { id: gerarId(), escolaId: escola.id, nome, turno, ...campos }
    resumo.turmas[existente ? 'atualizados' : 'novos']++
    turmasPorChave.set(chave, turma)
    turmasNovas.set(turma.id, turma)
  }

  // ---- Alunos ----
  const alunosPorMatricula = new Map(existentes.alunos.map((a) => [normalizarCodigo(a.matricula), a]))
  const alunosNovos = new Map<string, Aluno>()
  const vistosAluno = new Set<string>()
  for (const { numero, valores: v } of linhas.alunos) {
    const escola = escolasPorCodigo.get(normalizarCodigo(v.codigoEscola ?? ''))
    if (!escola) { erros.push({ aba: 'alunos', linha: numero, mensagem: `Escola "${v.codigoEscola ?? ''}" não encontrada.` }); continue }
    const turma = turmasPorChave.get(chaveTurma(escola.id, v.turma ?? ''))
    if (!turma) { erros.push({ aba: 'alunos', linha: numero, mensagem: `Turma "${v.turma ?? ''}" não encontrada na escola ${escola.codigo}. Cadastre-a na aba Turmas.` }); continue }
    const matriculaOriginal = (v.matricula ?? '').trim()
    const matricula = normalizarCodigo(matriculaOriginal)
    const nome = v.nome ?? ''
    if (!matricula) { erros.push({ aba: 'alunos', linha: numero, mensagem: 'Matrícula vazia.' }); continue }
    if (!nome) { erros.push({ aba: 'alunos', linha: numero, mensagem: 'Nome do aluno vazio.' }); continue }
    if (vistosAluno.has(matricula)) { erros.push({ aba: 'alunos', linha: numero, mensagem: `Matrícula "${matriculaOriginal}" repetida na planilha.` }); continue }
    vistosAluno.add(matricula)

    let dataNascimento: string | undefined
    if (v.dataNascimento) {
      const data = normalizarData(v.dataNascimento)
      if (!data) { erros.push({ aba: 'alunos', linha: numero, mensagem: `Data de nascimento "${v.dataNascimento}" inválida. Use DD/MM/AAAA.` }); continue }
      dataNascimento = data
    }

    const existente = alunosPorMatricula.get(matricula)
    const campos = preenchidos<Aluno>({
      nome, turmaId: turma.id, dataNascimento,
      responsavel: v.responsavel, telefoneResponsavel: v.telefoneResponsavel,
    })
    const aluno: Aluno = existente
      ? { ...existente, ...campos }
      : { id: gerarId(), matricula: matriculaOriginal, nome, turmaId: turma.id, ...campos }
    resumo.alunos[existente ? 'atualizados' : 'novos']++
    alunosNovos.set(aluno.id, aluno)
  }

  const total = ABAS.reduce((soma, aba) => soma + linhas[aba].length, 0)
  if (total === 0 && erros.length === 0) {
    erros.push({ aba: 'escolas', linha: null, mensagem: 'Nenhum dado encontrado. Preencha as abas Escolas, Turmas e/ou Alunos do modelo.' })
  }

  if (erros.length) {
    return { erros, dados: { escolas: [], turmas: [], alunos: [] }, resumo }
  }
  return {
    erros,
    dados: {
      escolas: [...escolasNovas.values()],
      turmas: [...turmasNovas.values()],
      alunos: [...alunosNovos.values()],
    },
    resumo,
  }
}

/** Lê CSV (separador ; ou , detectado pelo cabeçalho; aceita aspas). */
export function lerCsv(texto: string): TabelaBruta {
  const conteudo = texto.replace(/^﻿/, '')
  const primeiraLinha = conteudo.split(/\r?\n/, 1)[0] ?? ''
  const contar = (c: string) => primeiraLinha.split(c).length - 1
  const separador = contar(';') >= contar(',') ? ';' : ','

  const linhas: string[][] = []
  let linha: string[] = []
  let campo = ''
  let entreAspas = false
  for (let i = 0; i < conteudo.length; i++) {
    const c = conteudo.charAt(i)
    if (entreAspas) {
      if (c === '"' && conteudo.charAt(i + 1) === '"') { campo += '"'; i++ }
      else if (c === '"') entreAspas = false
      else campo += c
    } else if (c === '"') entreAspas = true
    else if (c === separador) { linha.push(campo); campo = '' }
    else if (c === '\n') { linha.push(campo); linhas.push(linha); linha = []; campo = '' }
    else if (c !== '\r') campo += c
  }
  if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha) }

  const [cabecalho = [], ...resto] = linhas
  return {
    cabecalho: cabecalho.map((c) => c.trim()),
    linhas: resto.map((celulas, i) => ({ numero: i + 2, celulas: celulas.map((c) => c.trim()) })),
  }
}
