// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gerarModeloImportacao, lerArquivoPlanilha } from '@/services/planilhas'
import { prepararImportacao } from '@/domain/importacao'

const vazio = { escolas: [], turmas: [], alunos: [] }

function arquivo(conteudo: Uint8Array, nome: string): File {
  return new File([conteudo], nome)
}

describe('lerArquivoPlanilha', () => {
  it('lê a planilha de teste (salva pelo openpyxl, com comentários) sem erros', async () => {
    const conteudo = readFileSync(new URL('../../../docs/exemplos/planilha-teste.xlsx', import.meta.url))
    const { tabelas } = await lerArquivoPlanilha(arquivo(conteudo, 'planilha-teste.xlsx'))
    const resultado = prepararImportacao(tabelas, vazio)

    expect(resultado.erros).toEqual([])
    expect(resultado.resumo.escolas.novos).toBe(2)
    expect(resultado.resumo.turmas.novos).toBe(5)
    expect(resultado.resumo.alunos.novos).toBe(165)
    expect(resultado.dados.alunos.find((a) => a.matricula === '2026000001')?.dataNascimento).toBe('2015-03-07')
  })

  it('continua lendo o modelo gerado pelo próprio sistema', async () => {
    const modelo = await gerarModeloImportacao('Rede Teste')
    const { tabelas } = await lerArquivoPlanilha(arquivo(new Uint8Array(await modelo.arrayBuffer()), 'modelo.xlsx'))
    expect(Object.keys(tabelas).sort()).toEqual(['alunos', 'escolas', 'turmas'])
  })
})
