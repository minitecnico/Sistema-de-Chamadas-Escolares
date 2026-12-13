/** Dispara o download de um arquivo gerado no navegador. */
export function baixarArquivo(conteudo: Blob, nome: string) {
  const url = URL.createObjectURL(conteudo)
  const link = document.createElement('a')
  link.href = url
  link.download = nome
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function carregarImagem(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível ler a imagem. Use PNG, JPG ou SVG.'))
    img.src = src
  })
}

/**
 * Reduz a logo para no máximo `tamanhoMax` px e converte para PNG (data URL).
 * Mantém o arquivo leve para salvar e para embutir nos relatórios.
 */
export async function prepararLogo(arquivo: File, tamanhoMax = 320): Promise<string> {
  if (arquivo.size > 5 * 1024 * 1024) throw new Error('A imagem passa de 5 MB. Use um arquivo menor.')
  const url = URL.createObjectURL(arquivo)
  try {
    const img = await carregarImagem(url)
    const largura = img.naturalWidth || tamanhoMax
    const altura = img.naturalHeight || tamanhoMax
    const escala = Math.min(1, tamanhoMax / Math.max(largura, altura))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(largura * escala))
    canvas.height = Math.max(1, Math.round(altura * escala))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Seu navegador não conseguiu processar a imagem.')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Largura e altura de uma imagem em data URL. */
export async function dimensoesImagem(dataUrl: string): Promise<{ largura: number; altura: number }> {
  const img = await carregarImagem(dataUrl)
  return { largura: img.naturalWidth, altura: img.naturalHeight }
}

/** Lê texto tentando UTF-8 e, se falhar, Windows-1252 (CSV salvo pelo Excel em português). */
export async function lerTexto(arquivo: File): Promise<string> {
  const bytes = await arquivo.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
