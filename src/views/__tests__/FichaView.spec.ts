import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import App from '@/App.vue'
import router from '@/router'

async function abrir(caminho: string) {
  await router.push(caminho)
  const tela = mount(App, { global: { plugins: [createPinia(), router] } })
  await flushPromises()
  await flushPromises()
  return tela
}

/** Tela inteira com os dados de demonstração: filtros → chamadas e notas → folha. */
describe('tela do Diário de Classe', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('scrollTo', vi.fn()) // o jsdom não implementa
  })

  it('endereço desconhecido cai no diário e a única escola já vem escolhida', async () => {
    const tela = await abrir('/qualquer-coisa')
    expect(router.currentRoute.value.name).toBe('diario-de-classe')
    expect(router.currentRoute.value.query.escola).toBe('e1')
    expect(tela.text()).toContain('Escolha a escola e a turma')
  })

  it('sem aluno escolhido, mostra o caderno da turma (2 páginas por aluno)', async () => {
    const tela = await abrir('/?escola=e1&turma=6a')
    expect(tela.findAll('.ficha-pagina')).toHaveLength(6)
  })

  it('folha do aluno traz faltas das chamadas e média das notas', async () => {
    const tela = await abrir('/?escola=e1&turma=6a&aluno=a2')
    expect(tela.findAll('.ficha-pagina')).toHaveLength(2)
    expect(tela.find('.ff-total-geral__valor').text()).toBe('2') // 1 falta + 1 justificada
    const matematica = tela.findAll('.fn tbody tr').find((l) => l.text().startsWith('MATEMÁTICA'))
    expect(matematica?.find('.fn-media').text()).toBe('6,3')
  })

  it('observação digitada é salva e volta ao reabrir', async () => {
    const tela = await abrir('/?escola=e1&turma=6a&aluno=a1')
    await tela.find('textarea').setValue('Participa bem das aulas.')
    await tela.find('textarea').trigger('change')
    await flushPromises()
    tela.unmount()
    const outra = await abrir('/?escola=e1&turma=6a&aluno=a1')
    expect(outra.find('textarea').element.value).toBe('Participa bem das aulas.')
  })
})
