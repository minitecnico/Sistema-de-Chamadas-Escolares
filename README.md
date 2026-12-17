# Diário de Classe

Ficha individual do aluno, igual ao caderno em papel, pronta para imprimir ou salvar em PDF (A4 retrato, frente e verso).
Recorte do Sistema de Chamadas Escolares: só a tela do diário, para ser levada a outro projeto.

- **Página 1:** cabeçalho da escola, professor(a), curso/série/turma, grade DIA 01–31 × meses com P/F/J, faltas por mês,
  total geral, aniversário e tabela de notas por trimestre.
- **Página 2:** observações (digitadas na tela, salvam ao sair do campo) e assinaturas.
- Um aluno ou a turma inteira (caderno completo).

O diário **não lança** chamadas nem notas: ele lê esses dados da API. A única coisa que grava são as observações.

## Levar para outro projeto

Requer Vue 3, Pinia e Vue Router, com o alias `@/` apontando para `src/`. Copie:

| Arquivo | Para quê |
| --- | --- |
| `src/views/FichaView.vue` | a tela (filtros, legenda, botão de imprimir) |
| `src/components/` | `FichaAluno` (as duas páginas), `CabecalhoFicha`, `FiltrosTurma`, `CabecalhoPagina`, `EstadoVazio` |
| `src/domain/` | regras puras: `ficha.ts` (grade), `notas.ts` (médias), `calendario.ts` (dias letivos) |
| `src/composables/useSelecaoTurma.ts`, `src/stores/identidade.ts` | escola e turma escolhidas na URL; rede e escolas |
| `src/types/index.ts` | formato dos dados |
| `src/services/api.ts` | acesso a dados: adapte ao seu backend |
| `src/assets/main.css` | estilos. `.ficha-pagina`, `.fh*`, `.ff*`, `.fn*`, `.fo*`, `.fs`, `@page ficha` e o bloco `@media print` são da folha |

Depois registre a rota (veja `src/router/index.ts`):

```ts
{ path: '/diario-de-classe', name: 'diario-de-classe', component: () => import('@/views/FichaView.vue') }
```

O `main.css` também estiliza `body`, `button`, `input`, `select`, `a` e títulos. Se o outro projeto já tem estilos próprios,
copie só as classes usadas. No projeto de destino, menus e barras precisam da classe `nao-imprimir` para não saírem no papel.

Se a sua tela já tem os dados, dá para usar só o componente `FichaAluno.vue`: ele recebe tudo por props e só chama a API
para ler e salvar as observações.

## Dados que a API precisa entregar

Interface `ApiChamadas`, em `src/services/api.ts`. Com `VITE_API_URL` definida, usa estes caminhos; sem ela, usa dados fictícios.

| Método | Caminho | Retorno |
| --- | --- | --- |
| GET | `/rede` | `Rede` (cor, disciplinas, composição das notas) |
| GET | `/escolas` | `Escola[]` |
| GET | `/escolas/:id/turmas` | `Turma[]` |
| GET | `/turmas/:id/alunos` | `Aluno[]` |
| GET | `/turmas/:id/chamadas` | `Chamada[]`, sem as excluídas |
| GET | `/turmas/:id/controle/:ano` | `ControleTurma` ou 404 |
| GET | `/turmas/:id/notas/:ano` | `LancamentoNotas[]` |
| GET | `/ano-letivo` | `AnoLetivo` ou 404 |
| GET e PUT | `/alunos/:id/observacoes/:ano` | `{ texto }` ou 404 |

## Regras

- **Presença nunca é presumida.** Dia letivo sem chamada aparece como `·` e não conta presença nem falta.
- Chamada salva em feriado ou recesso conta normalmente.
- Falta justificada (J) entra no total de faltas.
- Média do trimestre no padrão: (Teste + E-Cerm + CV) ÷ 3, aprovação 6. Muda por `Rede.configNotas`.
- "Aprovado(a)" só é marcado com todas as disciplinas aprovadas nos 3 trimestres e frequência de pelo menos 75%.

## Rodando localmente

Requer Node 22 (veja `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # testes (Vitest)
npm run type-check   # checagem de tipos
npm run build        # gera dist/
```

## Deploy (Cloudflare Pages + GitHub Actions)

O workflow publica `main` em produção e cada PR/branch em uma URL de preview.

Configuração, feita uma vez:

1. Crie o projeto no Cloudflare Pages (modo *Direct Upload*):
   ```bash
   npx wrangler login
   npx wrangler pages project create sistema-de-chamadas-escolares --production-branch=main
   ```
2. Crie um API Token no Cloudflare com a permissão **Account → Cloudflare Pages → Edit**.
3. No GitHub, em *Settings → Secrets and variables → Actions*:
   - Secrets: `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`
   - Variáveis (opcionais): `CF_PAGES_PROJECT` (se usar outro nome de projeto) e `VITE_API_URL` (quando houver backend)

Não conecte o repositório pelo painel do Pages (Git integration) ao mesmo tempo: o deploy aqui é feito só pelo Actions.
