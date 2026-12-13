export type Turno = 'manhã' | 'tarde' | 'noite' | 'integral'

export const TURNOS: Turno[] = ['manhã', 'tarde', 'noite', 'integral']

export const ROTULOS_TURNO: Record<Turno, string> = {
  manhã: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
  integral: 'Integral',
}

/** Identidade da rede de ensino (ex.: Secretaria Municipal de Educação). */
export interface Rede {
  nome: string
  /** Imagem em data URL (PNG). */
  logo: string | null
  corPrimaria: string
  /** Disciplinas do Diário de Classe (tabela de notas). */
  disciplinas?: string[]
  /** Composição das notas (atividades, CV, média para aprovação). Ausente = padrão do sistema anterior. */
  configNotas?: ConfigNotas
}

/** Uma atividade avaliada no trimestre. */
export interface AtividadeNota {
  /** Chave das notas salvas. Não muda ao renomear, para não perder notas lançadas. */
  id: string
  nome: string
  /** Quanto vale. Nota cheia vale sempre 10. */
  max: number
  /** true = parte do crédito variável (CV); false = nota cheia, entra sozinha na média. */
  credito: boolean
}

/** Como a média do trimestre é calculada. Configurada para a rede inteira. */
export interface ConfigNotas {
  mediaAprovacao: number
  /** Recuperação do trimestre substitui a menor nota quando a média fica abaixo da aprovação. */
  recuperacao: boolean
  /** true = a composição do 1º trimestre vale para os três. */
  mesmaComposicao: boolean
  /** Uma lista de atividades por trimestre (índice 0 = 1º trimestre). */
  composicoes: AtividadeNota[][]
}

export interface Escola {
  id: string
  /** Código INEP ou código interno da rede. Chave da planilha de importação. */
  codigo: string
  nome: string
  cnpj?: string
  municipio?: string
  uf?: string
  endereco?: string
  telefone?: string
  diretor?: string
  /** Imagem em data URL (PNG). */
  logo?: string | null
}

export interface Turma {
  id: string
  escolaId: string
  nome: string
  turno: Turno
  /** Ex.: Ensino Fundamental I */
  curso?: string
  serie?: string
  professor?: string
}

export interface Aluno {
  id: string
  nome: string
  matricula: string
  turmaId: string
  /** AAAA-MM-DD */
  dataNascimento?: string
  responsavel?: string
  telefoneResponsavel?: string
}

export type StatusPresenca = 'presente' | 'falta' | 'justificada'

export interface RegistroPresenca {
  alunoId: string
  status: StatusPresenca
}

export interface Chamada {
  turmaId: string
  /** Data da aula no formato AAAA-MM-DD */
  data: string
  registros: RegistroPresenca[]
  /** Momento em que o professor salvou a chamada (ISO 8601). */
  registradaEm: string
  /** Feita no Modo prova (turmas misturadas na mesma sala). */
  modoProva?: boolean
  /** Na lixeira desde este momento (ISO 8601). Chamada na lixeira não conta em nada. */
  excluidaEm?: string | null
}

/** Intervalo sem aula: feriado (início = fim), recesso, férias etc. */
export interface PeriodoSemAula {
  inicio: string
  fim: string
  motivo: string
}

/** Dia com aula fora dos dias da semana habituais (ex.: sábado letivo). */
export interface DiaLetivoExtra {
  data: string
  motivo: string
}

export interface AnoLetivo {
  ano: number
  inicio: string
  fim: string
  /** Dias da semana com aula: 0 = domingo ... 6 = sábado */
  diasDaSemana: number[]
  periodosSemAula: PeriodoSemAula[]
  diasLetivosExtras: DiaLetivoExtra[]
}

/** Dia letivo em que a turma não teve aula (ex.: professor ausente). Não conta em nada. */
export interface DiaSemAulaTurma {
  data: string
  /** Obrigatório: fica registrado para a coordenação. */
  motivo: string
  /** Momento em que foi marcado (ISO 8601). */
  marcadoEm: string
}

/**
 * Controle de chamadas de uma turma no ano. Ajusta o calendário só desta turma:
 * dias antes de `inicioControle` e dias em `diasSemAula` não ficam pendentes.
 */
export interface ControleTurma {
  turmaId: string
  ano: number
  /** Início do uso do sistema nesta turma (AAAA-MM-DD). null = desde o início do ano letivo. */
  inicioControle: string | null
  diasSemAula: DiaSemAulaTurma[]
}

/** Conjunto de cadastros, usado na importação em lote. */
export interface Cadastros {
  escolas: Escola[]
  turmas: Turma[]
  alunos: Aluno[]
}

export type Trimestre = 1 | 2 | 3

/**
 * Notas de uma turma numa disciplina e trimestre. Chaves das notas: `id` de cada `AtividadeNota`,
 * mais `cv` (CV digitado) e `rec` (recuperação). Ver domain/notas.ts.
 */
export interface LancamentoNotas {
  turmaId: string
  disciplina: string
  ano: number
  trimestre: Trimestre
  /** notas[alunoId][chave] = valor */
  notas: Record<string, Record<string, number>>
  atualizadoEm: string
}
