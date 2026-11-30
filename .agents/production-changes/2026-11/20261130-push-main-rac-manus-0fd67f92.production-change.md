---
title: "Push da main da RAC com publicação adiada no Manus"
status: concluído
post_execution_audit: true
environment: prod
executed_at: "2026-11-30T15:45:27Z"
authorized_by: "Operador neste chat"
executor: "Codex"
---

# Push da main da RAC com publicação adiada no Manus

## Resumo

- A `main` de `desiderati/rac-designer-teto` recebeu os 37 commits autorizados por fast-forward.
- O run automático terminou às 15:46:59 UTC com conclusão `failure`. O Manus adiou a publicação por encontrar alterações
  locais no checkout WebDev.

## Pré-classificação

- `Prod/state-changing`. A atualização de `refs/heads/main` no GitHub aciona o workflow de publicação no Manus de
  produção.
- A política Git permitiu o envio. A árvore local estava limpa e o remoto correspondia à base esperada.

## Autorização

- Confirmação explícita do operador nesta conversa, antes do envio.
- “Autorizo o push sem force dos 37 commits até 0fd67f92 para a main de desiderati/rac-designer-teto e o disparo da
  publicação em produção no Manus. Verifique o SHA remoto e acompanhe o workflow. Se o remoto mudar ou a publicação
  falhar ou for adiada, pare sem reexecutar nem fazer rollback.”

## Mudança executada

- Push normal de `0fd67f925ca91f3297ac79a21209dbe2e6503602` para `refs/heads/main` do GitHub.
- O próprio evento `push` disparou a primeira tentativa do workflow Publish Manus website.

## Evidência e validação

- Fonte do gatilho e da condição de adiamento em `.github/workflows/publish-manus.yml`. O GitHub confirmou o workflow
  ativo no preflight.
- Antes do push, a leitura ao vivo de `refs/heads/main` retornou `cbe28c01d4291ea0d5d18e88164ba8a73c6a6ac4`. Após o push
  e após o término do run, retornou o SHA autorizado `0fd67f925ca91f3297ac79a21209dbe2e6503602`.
- [Run 46453979140](https://github.com/desiderati/rac-designer-teto/actions/runs/46453979140). SHA do evento conferido.
  A sessão WebDev e a solicitação ao Manus passaram. A etapa Wait for Manus publication terminou com
  `DEFERRED_DIRTY_CHECKOUT`.
- A evidência do workflow indica adiamento, sem confirmação de checkpoint ou de publicação desta versão. O conteúdo do
  checkout do Manus e o site servido ficaram fora da inspeção.

## Risco e reversão

- A condição de parada foi acionada pelo adiamento. A operação encerrou sem reexecução, rollback ou alteração do
  checkout WebDev.
- A base anterior consta no histórico do Git. Nenhuma reversão foi autorizada ou executada.

## Pendências

- Os 37 commits estão no GitHub. A publicação desta versão no Manus segue adiada.
