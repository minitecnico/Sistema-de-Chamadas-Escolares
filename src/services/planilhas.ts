import type { Workbook, Worksheet, Cell } from 'exceljs'
import {
  ABAS,
  COLUNAS,
  NOMES_ABAS,
  abaPeloNome,
  detectarAba,
  lerCsv,
  type Aba,
  type TabelaBruta,
} from '@/domain/importacao'
import { SIGLAS_STATUS, type Diario } from '@/domain/diario'
import { formatarData } from '@/domain/calendario'
import { dimensoesImagem, lerTexto } from '@/utils/arquivos'
import { ROTULOS_TURNO, TURNOS, type Cadastros, type Escola, type Rede, type Turma } from '@/types'

/**
 * Leitura e geração de planilhas Excel.
 * A biblioteca `exceljs` é carregada só quando estas funções são chamadas,
 * para não pesar no carregamento das outras telas.
 */

type ModuloExcel = typeof import('exceljs')

async function carregarExcel(): Promise<ModuloExcel> {
  const modulo = (await import('exceljs')) as ModuloExcel & { default?: ModuloExcel }
  return modulo.default ?? modulo
}

const COR_CABECALHO = 'FF1E5AA8'
const BORDA_FINA = { style: 'thin' as const, color: { argb: 'FFB8C4D0' } }
const BORDAS = { top: BORDA_FINA, left: BORDA_FINA, bottom: BORDA_FINA, right: BORDA_FINA }
const LINHAS_COM_VALIDACAO = 1000

async function paraBlob(workbook: Workbook): Promise<Blob> {
  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

function letraColuna(indice: number): string {
  let n = indice
  let letra = ''
  while (n > 0) {
    const resto = (n - 1) % 26
    letra = String.fromCharCode(65 + resto) + letra
    n = Math.floor((n - 1) / 26)
  }
  return letra
}

function estilizarCabecalho(celula: Cell) {
  celula.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  celula.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR_CABECALHO } }
  celula.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  celula.border = BORDAS
}

// ---------------------------------------------------------------------------
// Modelo de importação
// ---------------------------------------------------------------------------

function linhasDosCadastros(aba: Aba, dados: Cadastros): string[][] {
  const escolaPorId = new Map(dados.escolas.map((e) => [e.id, e]))
  const turmaPorId = new Map(dados.turmas.map((t) => [t.id, t]))
  let registros: Record<string, string | undefined>[]
  if (aba === 'escolas') {
    registros = dados.escolas.map(({ logo: _logo, ...e }) => ({ ...e }))
  } else if (aba === 'turmas') {
    registros = dados.turmas.map((t) => ({
      ...t,
      codigoEscola: escolaPorId.get(t.escolaId)?.codigo,
      turno: ROTULOS_TURNO[t.turno],
    }))
  } else {
    registros = dados.alunos.map((a) => {
      const turma = turmaPorId.get(a.turmaId)
      return {
        ...a,
        codigoEscola: escolaPorId.get(turma?.escolaId ?? '')?.codigo,
        turma: turma?.nome,
        dataNascimento: a.dataNascimento ? formatarData(a.dataNascimento) : '',
      }
    })
  }
  // Sempre na ordem das colunas do modelo.
  return registros.map((r) => COLUNAS[aba].map((c) => r[c.campo] ?? ''))
}

function criarAbaInstrucoes(workbook: Workbook, nomeRede: string) {
  const ws = workbook.addWorksheet('Instruções', { properties: { tabColor: { argb: 'FF2F855A' } } })
  ws.columns = [{ width: 26 }, { width: 14 }, { width: 26 }, { width: 70 }]

  ws.addRow([`Planilha de cadastro — ${nomeRede}`]).font = { bold: true, size: 14 }
  ws.addRow([])
  const passos = [
    '1. Preencha as abas Escolas, Turmas e Alunos, nesta ordem. Uma linha por registro.',
    '2. Colunas com * são obrigatórias. Não mude os títulos das colunas.',
    '3. Turmas e alunos se ligam à escola pelo "Código da escola" e à turma pelo nome exato da turma.',
    '4. Pode enviar só uma aba (ex.: só Alunos) se as escolas e turmas já estiverem cadastradas.',
    '5. Reenviar a planilha atualiza os dados: escola pelo código, turma pelo nome, aluno pela matrícula.',
    '6. Se alguma linha tiver erro, nada é importado e o sistema mostra a linha e o motivo.',
  ]
  for (const passo of passos) ws.addRow([passo])
  ws.addRow([])

  for (const aba of ABAS) {
    const titulo = ws.addRow([`Aba ${NOMES_ABAS[aba]}`])
    titulo.font = { bold: true, size: 12 }
    const cabecalho = ws.addRow(['Coluna', 'Obrigatória', 'Exemplo', 'Observação'])
    cabecalho.eachCell((c) => estilizarCabecalho(c))
    for (const coluna of COLUNAS[aba]) {
      const linha = ws.addRow([coluna.titulo, coluna.obrigatoria ? 'Sim' : 'Não', coluna.exemplo, coluna.ajuda])
      linha.eachCell((c) => {
        c.border = BORDAS
        c.alignment = { vertical: 'top', wrapText: true }
      })
    }
    ws.addRow([])
  }
}

/**
 * Gera o modelo de cadastro (.xlsx). Com `dados`, vem preenchido com os cadastros atuais
 * para edição e reenvio.
 */
export async function gerarModeloImportacao(nomeRede: string, dados?: Cadastros): Promise<Blob> {
  const ExcelJS = await carregarExcel()
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Sistema de Chamadas Escolares'
  workbook.created = new Date()

  criarAbaInstrucoes(workbook, nomeRede)

  for (const aba of ABAS) {
    const colunas = COLUNAS[aba]
    const ws = workbook.addWorksheet(NOMES_ABAS[aba], {
      views: [{ state: 'frozen', ySplit: 1 }],
    })
    ws.columns = colunas.map((c) => ({
      header: c.obrigatoria ? `${c.titulo} *` : c.titulo,
      key: c.campo,
      width: c.largura,
      // Texto evita que o Excel apague zeros à esquerda de códigos e matrículas.
      style: { numFmt: '@' },
    }))
    const cabecalho = ws.getRow(1)
    cabecalho.height = 30
    cabecalho.eachCell((c) => estilizarCabecalho(c))

    colunas.forEach((coluna, i) => {
      const celula = cabecalho.getCell(i + 1)
      celula.note = [coluna.ajuda, `Exemplo: ${coluna.exemplo}`].filter(Boolean).join('\n')
    })

    if (dados) {
      for (const linha of linhasDosCadastros(aba, dados)) ws.addRow(linha)
    }

    // Listas de opções: turno e código da escola.
    const indiceTurno = colunas.findIndex((c) => c.campo === 'turno')
    const indiceEscola = colunas.findIndex((c) => c.campo === 'codigoEscola')
    for (let linha = 2; linha <= LINHAS_COM_VALIDACAO; linha++) {
      if (indiceTurno >= 0) {
        ws.getCell(linha, indiceTurno + 1).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`"${TURNOS.map((t) => ROTULOS_TURNO[t]).join(',')}"`],
          showErrorMessage: true,
          errorTitle: 'Turno inválido',
          error: 'Escolha Manhã, Tarde, Noite ou Integral.',
        }
      }
      if (indiceEscola >= 0) {
        ws.getCell(linha, indiceEscola + 1).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`Escolas!$A$2:$A$${LINHAS_COM_VALIDACAO}`],
          // Aviso desligado: a escola pode já estar cadastrada no sistema e não estar na aba.
          showErrorMessage: false,
        }
      }
    }
  }

  return paraBlob(workbook)
}

// ---------------------------------------------------------------------------
// Leitura da planilha preenchida
// ---------------------------------------------------------------------------

/** Converte o valor de uma célula do exceljs em texto. */
function textoCelula(valor: unknown): string {
  if (valor === null || valor === undefined) return ''
  if (valor instanceof Date) return valor.toISOString().slice(0, 10)
  if (typeof valor === 'object') {
    const v = valor as { richText?: { text: string }[]; text?: unknown; result?: unknown }
    if (Array.isArray(v.richText)) return v.richText.map((parte) => parte.text).join('').trim()
    if (v.text !== undefined) return textoCelula(v.text)
    if (v.result !== undefined) return textoCelula(v.result)
    return ''
  }
  return String(valor).trim()
}

function tabelaDaAba(ws: Worksheet): TabelaBruta {
  const cabecalho: string[] = []
  ws.getRow(1).eachCell({ includeEmpty: true }, (celula, coluna) => {
    cabecalho[coluna - 1] = textoCelula(celula.value)
  })
  const linhas: TabelaBruta['linhas'] = []
  ws.eachRow({ includeEmpty: false }, (row, numero) => {
    if (numero === 1) return
    const celulas = cabecalho.map((_, i) => textoCelula(row.getCell(i + 1).value))
    linhas.push({ numero, celulas })
  })
  return { cabecalho: Array.from(cabecalho, (c) => c ?? ''), linhas }
}

export interface PlanilhaLida {
  tabelas: Partial<Record<Aba, TabelaBruta>>
  /** Abas ou arquivos que não foram reconhecidos. */
  ignoradas: string[]
}

interface LeitorXlsxInterno {
  _processWorksheetRelsEntry(stream: unknown, model: ModeloInterno, sheetNo: number): Promise<void>
}
interface ModeloInterno {
  worksheetRels: Record<number, { Type: string }[]>
}

/**
 * A importação não usa os comentários das células. Planilhas salvas por outros programas
 * (ex.: openpyxl) guardam os comentários num caminho que o exceljs 4.4 não encontra, e a
 * leitura inteira quebrava. Aqui as ligações de comentário são descartadas antes da montagem.
 */
function ignorarComentarios(workbook: Workbook) {
  const leitor = workbook.xlsx as unknown as LeitorXlsxInterno
  const original = leitor._processWorksheetRelsEntry.bind(leitor)
  leitor._processWorksheetRelsEntry = async (stream, model, sheetNo) => {
    await original(stream, model, sheetNo)
    model.worksheetRels[sheetNo] = (model.worksheetRels[sheetNo] ?? []).filter(
      (ligacao) => !/\/(comments|vmlDrawing)$/.test(ligacao.Type),
    )
  }
}

/** Lê .xlsx (abas Escolas/Turmas/Alunos) ou .csv (tipo descoberto pelo cabeçalho). */
export async function lerArquivoPlanilha(arquivo: File): Promise<PlanilhaLida> {
  const nome = arquivo.name.toLowerCase()

  if (nome.endsWith('.csv')) {
    const tabela = lerCsv(await lerTexto(arquivo))
    const aba = detectarAba(tabela.cabecalho)
    if (!aba) throw new Error('Não reconheci o CSV. Use os mesmos títulos de coluna do modelo.')
    return { tabelas: { [aba]: tabela }, ignoradas: [] }
  }

  if (!nome.endsWith('.xlsx')) {
    throw new Error('Formato não suportado. Envie .xlsx (Excel) ou .csv. Arquivos .xls antigos: salve como .xlsx.')
  }

  const ExcelJS = await carregarExcel()
  const workbook = new ExcelJS.Workbook()
  ignorarComentarios(workbook)
  await workbook.xlsx.load(await arquivo.arrayBuffer())

  const tabelas: Partial<Record<Aba, TabelaBruta>> = {}
  const ignoradas: string[] = []
  workbook.eachSheet((ws) => {
    if (abaPeloNome(ws.name) === null && /instru/i.test(ws.name)) return
    const tabela = tabelaDaAba(ws)
    const aba = abaPeloNome(ws.name) ?? detectarAba(tabela.cabecalho)
    if (aba && !tabelas[aba]) tabelas[aba] = tabela
    else ignoradas.push(ws.name)
  })
  return { tabelas, ignoradas }
}

// ---------------------------------------------------------------------------
// Diário de frequência em Excel
// ---------------------------------------------------------------------------

export interface CabecalhoDiario {
  rede: Rede
  escola: Escola | null
  turma: Turma
}

const CORES_STATUS = { P: 'FF2F855A', F: 'FFC53030', J: 'FFB7791F' } as const

export async function exportarDiarioExcel(diario: Diario, cab: CabecalhoDiario): Promise<Blob> {
  const ExcelJS = await carregarExcel()
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Sistema de Chamadas Escolares'

  const totalColunas = 2 + diario.dias.length + 4
  const ultimaLetra = letraColuna(totalColunas)
  const ws = workbook.addWorksheet('Diário', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    views: [{ state: 'frozen', xSplit: 2, ySplit: 7 }],
  })

  ws.getColumn(1).width = 5
  ws.getColumn(2).width = 36
  for (let i = 0; i < diario.dias.length; i++) ws.getColumn(3 + i).width = 4.2
  for (let i = 0; i < 3; i++) ws.getColumn(3 + diario.dias.length + i).width = 5
  ws.getColumn(totalColunas).width = 8

  // Cabeçalho institucional (linhas 1 a 5). A logo ocupa as colunas A-B.
  const logo = cab.escola?.logo ?? cab.rede.logo
  if (logo) {
    const { largura, altura } = await dimensoesImagem(logo)
    const alturaFinal = 70
    const imagem = workbook.addImage({ base64: logo, extension: 'png' })
    ws.addImage(imagem, {
      tl: { col: 0.2, row: 0.2 },
      ext: { width: Math.round((largura / altura) * alturaFinal), height: alturaFinal },
    })
  }
  const textos: [string, Partial<import('exceljs').Font>][] = [
    [cab.rede.nome, { size: 11, color: { argb: 'FF486581' } }],
    [cab.escola?.nome ?? '', { size: 14, bold: true }],
    [`DIÁRIO DE FREQUÊNCIA — ${diario.titulo.toUpperCase()}`, { size: 12, bold: true }],
    [
      [
        `Turma: ${cab.turma.nome}`,
        `Turno: ${ROTULOS_TURNO[cab.turma.turno]}`,
        cab.turma.serie ? `Ano/Série: ${cab.turma.serie}` : '',
        cab.turma.professor ? `Professor(a): ${cab.turma.professor}` : '',
      ].filter(Boolean).join('   ·   '),
      { size: 10 },
    ],
    [
      cab.escola ? `Código: ${cab.escola.codigo}${cab.escola.municipio ? `   ·   ${cab.escola.municipio}${cab.escola.uf ? `/${cab.escola.uf}` : ''}` : ''}` : '',
      { size: 9, color: { argb: 'FF627D98' } },
    ],
  ]
  textos.forEach(([texto, fonte], i) => {
    const linha = i + 1
    ws.mergeCells(`C${linha}:${ultimaLetra}${linha}`)
    const celula = ws.getCell(`C${linha}`)
    celula.value = texto
    celula.font = fonte
    celula.alignment = { vertical: 'middle' }
  })

  // Cabeçalho da tabela (linha 7).
  const linhaCabecalho = 7
  const titulos = [
    'Nº',
    'Aluno',
    ...diario.dias.map((d) => `${d.dia}\n${d.semana}`),
    'P',
    'F',
    'J',
    '%',
  ]
  const cabecalho = ws.getRow(linhaCabecalho)
  cabecalho.values = titulos
  cabecalho.height = 30
  cabecalho.eachCell((c) => estilizarCabecalho(c))

  // Linhas dos alunos.
  diario.linhas.forEach((l, i) => {
    const row = ws.getRow(linhaCabecalho + 1 + i)
    row.values = [
      l.numero,
      l.aluno.nome,
      ...l.marcas.map((m, j) => {
        if (m) return SIGLAS_STATUS[m]
        return diario.dias[j]?.situacao === 'pendente' ? '·' : ''
      }),
      l.presencas,
      l.faltas,
      l.justificadas,
      l.percentual === null ? '—' : l.percentual / 100,
    ]
    row.eachCell({ includeEmpty: true }, (c, coluna) => {
      c.border = BORDAS
      c.alignment = { horizontal: coluna === 2 ? 'left' : 'center', vertical: 'middle' }
      const indiceDia = coluna - 3
      const dia = diario.dias[indiceDia]
      if (dia?.situacao === 'pendente') {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE8E8' } }
      }
      const texto = typeof c.value === 'string' ? c.value : ''
      if (texto === 'P' || texto === 'F' || texto === 'J') {
        c.font = { bold: true, color: { argb: CORES_STATUS[texto] } }
      }
    })
    const celulaPercentual = row.getCell(totalColunas)
    celulaPercentual.numFmt = '0.0%'
    if (l.percentual !== null && l.percentual < 75) {
      celulaPercentual.font = { bold: true, color: { argb: 'FFC53030' } }
    }
    if (i % 2 === 1) {
      row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F7FA' } }
      row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F7FA' } }
    }
  })

  // Rodapé: legenda, totais e assinaturas.
  let linha = linhaCabecalho + diario.linhas.length + 2
  const rodape = [
    'Legenda: P = presente · F = falta · J = falta justificada · "·" = dia letivo sem chamada registrada (não conta presença nem falta) · % = presenças ÷ aulas registradas.',
    `Dias letivos no mês: ${diario.totais.diasLetivos}   ·   Chamadas registradas: ${diario.totais.registradas}   ·   Sem chamada: ${diario.totais.pendentes}   ·   A realizar: ${diario.totais.futuras}`,
    `Emitido em ${new Date().toLocaleString('pt-BR')}`,
  ]
  for (const texto of rodape) {
    ws.mergeCells(`A${linha}:${ultimaLetra}${linha}`)
    const celula = ws.getCell(`A${linha}`)
    celula.value = texto
    celula.font = { size: 9, color: { argb: 'FF486581' } }
    celula.alignment = { wrapText: true }
    linha++
  }

  linha += 2
  const colunasAssinatura = [2, Math.max(3, Math.floor(totalColunas / 2) - 2), Math.max(4, totalColunas - 6)]
  const rotulos = ['Professor(a)', 'Coordenação pedagógica', 'Direção']
  colunasAssinatura.forEach((coluna, i) => {
    ws.getCell(linha, coluna).value = '______________________________'
    ws.getCell(linha + 1, coluna).value = rotulos[i] ?? ''
  })

  ws.pageSetup.printArea = `A1:${ultimaLetra}${linha + 1}`
  ws.pageSetup.printTitlesRow = `${linhaCabecalho}:${linhaCabecalho}`

  return paraBlob(workbook)
}
