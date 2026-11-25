---
title: PRDs do Projeto
doc_type: index
doc_role: index
doc_set: product-requirements
status: active
lang: pt-BR
---

# PRDs do Projeto

Este diretório reúne os PRDs canônicos do `RAC Designer TETO`.

## Convenção de nomes

- Markdown primário: `PRD-{id_number}-{slug}.prd.md`
- JSON derivado opcional: `PRD-{id_number}-{slug}.prd.assets/derived/*.json`
- Sidecar de assets: `PRD-{id_number}-{slug}.prd.assets/`

## Regras

1. O Markdown é a fonte humana principal.

2. O JSON derivado no sidecar só existe quando houver valor real para automação, validação
   estrutural ou consumo por outro agente.

3. Diagramas, evidências, exportações brutas, scripts e derivados auxiliares ficam no sidecar
   `*.prd.assets/`.

4. O PRD não substitui `work-items`; estado operacional de execução continua fora deste diretório.

## Índice atual

- [PRD-001-evolucao-multicasa.prd.md](./PRD-001-evolucao-multicasa.prd.md)
- [PRD-002-gerenciamento-de-monitores.prd.md](./PRD-002-gerenciamento-de-monitores.prd.md)
- [PRD-003-sobre-a-casa-na-edicao-da-casa.prd.md](./PRD-003-sobre-a-casa-na-edicao-da-casa.prd.md)
- [PRD-004-autenticacao-sincronizacao-remota.prd.md](./PRD-004-autenticacao-sincronizacao-remota.prd.md)
- [PRD-005-rodada-pos-release-rac.prd.md](./PRD-005-rodada-pos-release-rac.prd.md)
- [PRD-006 — Moradia Resiliente de 18 m²](./PRD-006-moradia-resiliente-18m2.prd.md)

## Artefatos auxiliares versionados

- [PRD-001 JSON
  estruturado](./PRD-001-evolucao-multicasa.prd.assets/derived/prd-001-structured.json)

- [PRD-001 multi-house persistence
  plan](./PRD-001-evolucao-multicasa.prd.assets/derived/multi_house_persistence_plan.md)

- [PRD-004 technical spec](./PRD-004-autenticacao-sincronizacao-remota.prd.assets/technical-spec.md)

- [PRD-004 backend
  alternatives](./PRD-004-autenticacao-sincronizacao-remota.prd.assets/backend-alternatives.md)

- [PRD-005 plano de exclusão
  física](./PRD-005-rodada-pos-release-rac.prd.assets/exclusao-fisica-construcao-arquivada-plan.md)

- [PRD-005 checklist de validação
  manual](./PRD-005-rodada-pos-release-rac.prd.assets/manual-validation-checklist.md)

- PRD-006 — [Desenho da solução](./PRD-006-moradia-resiliente-18m2.prd.assets/solution-design.md) e
  [plano de implementação e
  execução](./PRD-006-moradia-resiliente-18m2.prd.assets/implementation-plan.md). A [especificação
  do seletor visual](./PRD-006-moradia-resiliente-18m2.prd.assets/visual-selector-spec.md) registra
  a evolução aprovada para integração, incluindo encaixes do banheiro, ajustes e caimento da
  cobertura. O anexo dá acesso ao mockup publicado.
