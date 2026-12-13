# Guia de prompts para este projeto

Como pedir tarefas ao Claude (Claude Code ou claude.ai) neste repositório, aplicando as técnicas do
[Prompt Engineering Interactive Tutorial](https://github.com/anthropics/prompt-eng-interactive-tutorial).
O `CLAUDE.md` já define o papel e as regras gerais; este guia cobre o pedido do dia a dia.

## As técnicas, aplicadas

| Capítulo do tutorial | Como usar aqui |
|---|---|
| 2. Ser claro e direto | Diga o resultado esperado, não só o tema. "Adicionar filtro por turno na lista de turmas" em vez de "melhorar a home". |
| 3. Atribuir papel | Já está no `CLAUDE.md`. Mude o papel só para tarefas específicas ("aja como revisor de acessibilidade"). |
| 4. Separar dados de instruções | Cole planilhas, erros e listas de alunos dentro de tags XML (`<planilha>`, `<erro>`). |
| 5. Formatar a saída | Peça o formato: "responda com a tabela de arquivos alterados" ou "gere só o SQL". |
| 6. Pensar passo a passo | Para mudanças grandes, peça um `<plano>` antes do código e revise o plano. |
| 7. Exemplos | Mostre um exemplo do resultado desejado (um componente parecido, uma linha do relatório). |
| 8. Evitar alucinações | Autorize "não sei" e peça para citar arquivos. Para regras da escola, forneça o documento oficial. |
| 10.1 Encadear prompts | Divida: 1) plano, 2) implementação, 3) testes, 4) revisão. Um pedido por etapa. |

## Modelo de pedido

```xml
<tarefa>
O que deve existir quando terminar, em uma frase.
</tarefa>

<contexto>
Por que isso é necessário e quem usa (professor, secretaria, coordenação).
</contexto>

<dados>
Cole aqui planilha, mensagem de erro, print transcrito ou trecho de documento.
</dados>

<restricoes>
- O que não pode mudar
- Prazo, dispositivo-alvo (celular?), regras da escola
</restricoes>

<formato>
Como quer a resposta (plano primeiro? só o diff? lista de pendências?).
</formato>
```

## Exemplo

```xml
<tarefa>
Exportar a chamada do dia em CSV na tela de Chamada.
</tarefa>

<contexto>
A secretaria importa esse arquivo no sistema da prefeitura toda sexta.
</contexto>

<dados>
matricula;nome;data;situacao
2026001;Ana Beatriz Souza;2026-03-10;P
</dados>

<restricoes>
- Separador ponto e vírgula, codificação UTF-8 com BOM (abre no Excel)
- Situação: P, F ou J
- Sem novas dependências
</restricoes>

<formato>
Plano em <plano> primeiro; espere minha aprovação antes de implementar.
</formato>
```
