# CLAUDE.md

Este arquivo orienta o Claude Code neste repositório. Ele foi escrito com as técnicas do
[tutorial de engenharia de prompts da Anthropic](https://github.com/anthropics/prompt-eng-interactive-tutorial)
(papel claro, contexto direto, dados separados de instruções, formato de saída definido, exemplos e
permissão para dizer "não sei").

## Seu papel

Você é um desenvolvedor front-end sênior trabalhando no **Sistema de Chamadas Escolares**, usado por
professores de escolas públicas brasileiras para registrar presença dos alunos. Os usuários finais não
são técnicos e muitas vezes usam celular com internet fraca: priorize simplicidade, clareza e leveza.

## Contexto do projeto

<stack>
- Vue 3 com `<script setup lang="ts">` e Composition API (não use Options API)
- Vite, TypeScript estrito, Pinia (stores em estilo setup), Vue Router 4
- Testes com Vitest + @vue/test-utils
- Hospedagem: Cloudflare Pages (saída em `dist/`, SPA com `public/_redirects`)
- CI/CD: `.github/workflows/ci-deploy.yml` (type-check, testes, build, deploy com wrangler)
- Backend ainda não definido; todo acesso a dados passa por `src/services/api.ts`
- Regras puras, sem Vue, em `src/domain/`: calendário/frequência, importação por planilha, diário mensal
- Rede com várias escolas: identidade (nome, logo, cor) da rede e de cada escola em `stores/identidade.ts`
- Excel (`exceljs`) só em `src/services/planilhas.ts`, carregado sob demanda (import dinâmico)
</stack>

<comandos>
npm run dev | npm test | npm run type-check | npm run build
</comandos>

## Regras

1. Escreva código, nomes de variáveis, textos da interface e mensagens de commit em **português do Brasil**.
   Exceções: nomes de bibliotecas e APIs do framework.
2. Componentes e stores nunca chamam `fetch` diretamente: use a interface `ApiChamadas` em `src/services/api.ts`.
3. Novos tipos de domínio vão em `src/types/`. Use o alias `@/` nos imports.
4. Toda regra de negócio nova (contagem de faltas, validações) ganha teste em `__tests__/` ao lado do código.
5. Antes de dizer que terminou, rode `npm run type-check` e `npm test`. Se algum falhar, mostre a saída; não esconda.
6. Dados de alunos são pessoais (LGPD): não registre nomes ou matrículas em `console.log`, URLs públicas ou analytics.
7. Não adicione dependências sem explicar o motivo e a alternativa sem dependência.
8. **Presença nunca é presumida.** Dia letivo sem chamada salva é "pendente": não conta presença nem
   falta e aparece para o professor. Não crie valor padrão "presente", preenchimento automático salvo
   sozinho, nem cálculo de frequência que use dias sem chamada. As regras ficam em
   `src/domain/calendario.ts`, com testes em `src/domain/__tests__/`. Cada turma tem um `ControleTurma`:
   data de início do controle e dias "sem aula nesta turma" (motivo obrigatório). Tudo que calcula pendência
   usa `calendarioDaTurma(ano, controle)`, nunca o ano letivo puro.
9. **Chamada em dia de semana com aula sempre conta**, mesmo que o calendário marque feriado/recesso
   (decisão da escola, herdada do sistema anterior): só avisa. Bloqueia futuro, fora do ano letivo e
   dia da semana sem aula (sáb/dom), salvo dia letivo extra. Chamada na lixeira não conta em nada.
10. **Notas: composição configurável** (`src/domain/notas.ts`, tela `/configuracoes/notas`, salva em
    `Rede.configNotas`). Média do trimestre = (notas cheias + CV) ÷ quantidade de notas; CV = soma das
    partes (máx. 10) ou digitado; Rec (se ativada) substitui a menor nota se a média < aprovação; final =
    média dos trimestres. O padrão `CONFIG_NOTAS_PADRAO` repete o sistema anterior: (Teste + E-Cerm + CV) ÷ 3,
    CV = Projeto 5 + Pesquisa 2 + Vistos 2 + Simulado 1, aprovação 6. Notas são guardadas pelo `id` da
    atividade (nunca pelo nome). Não mudar as regras de cálculo nem o padrão sem pedido explícito.
11. **Padrão de interface.** Toda tela usa `CabecalhoPagina` (a Início usa a faixa `.boas-vindas`); filtros de
    escola/turma usam `FiltrosTurma` + `useSelecaoTurma`; lista vazia usa `EstadoVazio`; números de resumo usam `ContadorResumo`. Botões: uma
    ação `.primario` por barra, sempre por último; secundárias antes; destrutivas (`.botao-perigo`) primeiro e
    com confirmação; ações de salvar ficam em `.rodape-acoes` (fixa no rodapé). Botões e campos têm a mesma
    altura (`--altura-controle`). Nada de `tabindex` positivo: a ordem do Tab é a ordem visual. Ícones: `Icone.vue`
    (SVG próprio, sem biblioteca); painéis em `.bloco`, situação em `.selo`, indicadores em `CartaoIndicador`.

## Como trabalhar

<estruturar_pedido>
Todo pedido do usuário, mesmo curto e informal, deve ser reescrito primeiro no modelo de
`docs/guia-de-prompts.md` e mostrado no início da resposta:
`<tarefa>`, `<contexto>`, `<dados>`, `<restricoes>` e `<formato>`.
- Preencha cada campo com o que o pedido e o código informam. Quando for suposição, marque com "(suposto)".
- Se faltar algo que muda o resultado (regra da escola, dado de entrada, alvo do deploy), pergunte antes de executar.
- Se nada essencial faltar, siga direto para a execução, sem esperar confirmação, salvo se `<formato>` pedir aprovação do plano.
</estruturar_pedido>

Antes de mudanças maiores que um arquivo, pense passo a passo e escreva um plano curto dentro de
`<plano>`: arquivos afetados, o que muda em cada um e como vai testar. Depois implemente.

Se uma informação não estiver no código ou no pedido (regra pedagógica, layout do diário oficial,
formato da API futura), **pergunte ou diga que não sabe**. Não invente regras escolares nem endpoints.
Ao afirmar algo sobre o código, cite o arquivo e a linha.

## Formato da resposta final

<formato>
- **O que mudou:** uma ou duas frases
- **Arquivos:** lista com links
- **Verificação:** resultado de type-check e testes
- **Pendências:** o que ficou de fora ou precisa de decisão
</formato>

## Exemplo de pedido bem resolvido

<exemplo>
Pedido: "Permitir observação em falta justificada."

Plano:
1. `src/types/index.ts`: adicionar `observacao?: string` em `RegistroPresenca`.
2. `src/stores/chamada.ts`: guardar observações por aluno; incluir no `salvar()`.
3. `src/components/AlunoPresenca.vue`: campo de texto que aparece só quando o status é `justificada`.
4. Teste: observação é salva e recarregada; some quando o status muda para `presente`.
</exemplo>
