# Sistema de Chamadas Escolares

Aplicação web para professores registrarem a chamada (presença, falta e falta justificada) por turma e por dia.

- **Front-end:** Vue 3 + Vite + TypeScript, Pinia (estado), Vue Router e ExcelJS (planilhas)
- **Hospedagem:** Cloudflare Pages
- **CI/CD:** GitHub Actions (tipos, testes, build e deploy)
- **Backend:** ainda não definido. Sem `VITE_API_URL`, o app usa dados de demonstração salvos no navegador.

## Regras da chamada

- **Nenhum aluno começa presente.** Todos começam "sem marcar" e a chamada só é gravada quando o
  professor marca todos e clica em **Salvar chamada**. O botão "Marcar todos presentes" só preenche a
  tela; sem salvar, nada é registrado.
- **Dia letivo sem chamada fica pendente.** Não conta presença nem falta. A lista de turmas mostra
  quantos dias estão sem chamada; a tela de frequência mostra os mais recentes, com link para registrar.
- **Início (painel):** faixa de boas-vindas com ações rápidas; indicadores (chamadas de hoje, dias sem
  chamada, frequência geral, alunos abaixo de 75%); "Precisa de atenção" (turmas com dias sem chamada e
  alunos abaixo do mínimo, do mais urgente ao menos); "Turmas hoje" com a situação da chamada de cada turma.
- **Chamada da semana** (botão "Fazer chamada" da turma): grade alunos × dias da semana. O professor aperta
  "Todos presentes" (na semana ou no dia), toca só em quem faltou (P → F → J) e salva; cada dia salvo vira
  uma chamada e aparece no Diário de Classe. Dia não salvo continua pendente. Feriado aparece fechado, com
  o botão "Houve aula" para liberar.
- **Controle por turma** (tela de frequência): "Controlar a partir de" uma data (dias antes não ficam
  pendentes; o sistema sugere a data da primeira chamada) e "Revisar dias" para marcar, em lote, dias em
  que não houve aula na turma, com motivo obrigatório. Dá para desfazer. Chamada feita nesses dias continua valendo.
- **Frequência = presenças ÷ aulas com chamada registrada.** Dias esquecidos não inflam a frequência.
- **Não dá para fazer chamada** em data futura, fim de semana, feriado, recesso ou fora do ano letivo.
- **Ano letivo configurável** (menu "Ano letivo"): início e fim, dias da semana com aula, feriados,
  recessos e dias letivos extras (ex.: sábado letivo). A tela mostra o total de dias letivos e avisa
  se ficar abaixo dos 200 exigidos pela LDB.

## Cadastro em lote (planilha padrão)

Menu **Importar planilha**:

1. Baixe o modelo `.xlsx` (abas Instruções, Escolas, Turmas e Alunos, com listas de opções) ou os
   cadastros atuais para editar.
2. Preencha: uma linha por registro; colunas com * são obrigatórias.
3. Envie. O sistema confere tudo antes de gravar e mostra aba, linha e motivo de cada problema.
   Com qualquer erro, nada é importado.

Reenviar a planilha atualiza em vez de duplicar: escola pelo código, turma pelo nome dentro da escola,
aluno pela matrícula. Célula vazia mantém o valor já cadastrado. Também aceita `.csv` (uma aba por arquivo).

Para testar: `docs/exemplos/planilha-teste.xlsx` traz dados **fictícios** (2 escolas, 5 turmas, 165 alunos).

## Personalização

- **Configurações:** nome da rede/secretaria, logo (brasão) e cor principal do sistema.
- **Escolas:** dados de cada escola (código INEP, endereço, diretor) e a logo usada nos relatórios.

## Relatórios

- **Diário de Classe (ficha do aluno):** a folha do caderno em papel, já preenchida. Página 1: cabeçalho
  da escola (logo, CNPJ, endereço), professor(a), curso/série/turma, grade DIA 01–31 × meses do ano
  letivo com P/F/J vindos das chamadas, faltas por mês, total geral, aniversário e tabela de notas.
  Página 2: observações (digitadas no sistema, nas linhas da folha) e assinaturas. Um aluno ou a turma
  inteira (caderno), em A4 retrato. Disciplinas em Configurações; as colunas de nota seguem a composição das notas.
- **Notas** (`/notas`): lançamento por turma, disciplina e trimestre. A composição (notas cheias, atividades de crédito variável,
  recuperação, média para aprovação, igual ou diferente por trimestre) é configurada em **Configurações → Notas**
  (`/configuracoes/notas`). O padrão é o do sistema anterior: (Teste + E-Cerm + CV) ÷ 3, aprovação 6.

- **Diário de frequência mensal:** alunos × dias letivos do mês, com P/F/J, totais, % de frequência,
  dias sem chamada destacados e campos de assinatura. Sai com o cabeçalho da rede e da escola.
  Imprimir/PDF (A4 paisagem) ou exportar para Excel.
- **Frequência e dias sem chamada** por turma.

## Rodando localmente

Requer Node 22 (veja `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # testes (Vitest)
npm run type-check   # checagem de tipos
npm run build        # gera dist/
npm run pages:dev    # serve dist/ como o Cloudflare Pages serviria
```

Depois do primeiro `npm install`, faça commit do `package-lock.json`: o CI passa a usar `npm ci` e builds ficam reproduzíveis.

## Estrutura

```
.github/workflows/ci-deploy.yml  CI + deploy no Cloudflare Pages
public/
  _redirects                     fallback da SPA (todas as rotas -> index.html)
  _headers                       cabeçalhos de segurança e cache
src/
  types/        modelos de domínio (Turma, Aluno, Chamada, AnoLetivo)
  domain/       regras puras: calendário letivo, frequência, importação, diário (+ __tests__)
  services/     acesso a dados (api.ts) e planilhas Excel (planilhas.ts)
  stores/       estado com Pinia (+ __tests__)
  router/       rotas
  views/        telas (Turmas, Chamada, Frequência, Relatórios, Escolas, Importar, Configurações...)
  utils/        utilidades de navegador (download, logo, leitura de arquivo)
  components/   componentes reutilizáveis
  assets/       CSS global
docs/           guias do projeto
CLAUDE.md       instruções para o Claude Code neste repositório
wrangler.toml   configuração do Cloudflare Pages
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
