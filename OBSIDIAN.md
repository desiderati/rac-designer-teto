# OBSIDIAN.md

Este arquivo é o ponto de entrada versionado da base de conhecimento do repositório.

## Como usar

- Leia este arquivo antes de análise, implementação, revisão documental ou consolidação de
  conhecimento quando o repositório usar `OBSIDIAN.md`.

- Use `docs/` como diretório padrão da base de conhecimento versionada quando o repositório mantiver
  uma base de conhecimento versionada.

- Use `.obsidian/` apenas para metadados locais do aplicativo, nunca como base de conhecimento do
  repositório.

- Atualize este arquivo com links curados, não com listas exaustivas nem despejos de documentação.

## Base de conhecimento canônica

A base de conhecimento versionada padrão do repositório, quando existir, fica em:

- `docs/`

Substitua essa referência apenas quando o repositório já tiver uma localização canônica mais forte e
claramente estabelecida.

## Navegação inicial

- [Arquitetura atual do RAC Designer
  TETO](docs/architecture-diagrams/TECH-001-arquitetura-atual.md), para módulos, camadas, protocolos
  e persistência, com fontes Mermaid e imagens aprovadas

- [Estratégia de Testes Frontend](docs/engineering-playbook/PLAY-104-frontend-testing.md), para
  distinguir checagem de tipos, testes de comportamento e regressão completa

- [docs/README.md](docs/README.md), para o índice versionado do diretório de documentação

- [docs/product-requirements/README.md](docs/product-requirements/README.md), para o índice de PRDs
  do projeto

- [docs/product-requirements/PRD-002-gerenciamento-de-monitores.prd.md](docs/product-requirements/PRD-002-gerenciamento-de-monitores.prd.md),
  para o escopo implementado de monitores por Construção TETO

- [docs/architecture-decisions/](docs/architecture-decisions/), quando houver decisões arquiteturais
  duráveis registradas

- [docs/architecture-decisions/ADR-001-fronteira-editor-runtime-fabric.md](docs/architecture-decisions/ADR-001-fronteira-editor-runtime-fabric.md),
  para a decisão vigente de fronteira do editor RAC com o runtime Fabric

- [docs/architecture-decisions/ADR-002-formato-canonico-projeto-rac.md](docs/architecture-decisions/ADR-002-formato-canonico-projeto-rac.md),
  para a decisão vigente sobre o formato canônico inicial de importação/exportação do projeto RAC

- [docs/architecture-decisions/ADR-003-backend-remoto-local-first-manus.md](docs/architecture-decisions/ADR-003-backend-remoto-local-first-manus.md),
  para a decisão proposta de backend remoto global com Manus Auth e banco nativo Manus

- [docs/product-requirements/PRD-004-autenticacao-sincronizacao-remota.prd.md](docs/product-requirements/PRD-004-autenticacao-sincronizacao-remota.prd.md),
  para o escopo proposto de autenticação e sincronização remota global

- [docs/product-requirements/PRD-004-autenticacao-sincronizacao-remota.prd.assets/technical-spec.md](docs/product-requirements/PRD-004-autenticacao-sincronizacao-remota.prd.assets/technical-spec.md),
  para o contrato técnico inicial associado ao PRD-004

- [docs/product-requirements/PRD-004-autenticacao-sincronizacao-remota.prd.assets/backend-alternatives.md](docs/product-requirements/PRD-004-autenticacao-sincronizacao-remota.prd.assets/backend-alternatives.md),
  para a comparação de alternativas de backend na iniciativa remota

- [docs/product-requirements/PRD-005-rodada-pos-release-rac.prd.assets/exclusao-fisica-construcao-arquivada-plan.md](docs/product-requirements/PRD-005-rodada-pos-release-rac.prd.assets/exclusao-fisica-construcao-arquivada-plan.md),
  para o plano executado de exclusão física local em Construções TETO, casas e monitores

- [docs/product-requirements/PRD-005-rodada-pos-release-rac.prd.assets/manual-validation-checklist.md](docs/product-requirements/PRD-005-rodada-pos-release-rac.prd.assets/manual-validation-checklist.md),
  para o checklist manual da rodada pós-release RAC

- [PRD-006 — Moradia Resiliente de 18
  m²](docs/product-requirements/PRD-006-moradia-resiliente-18m2.prd.md), para a entrega inicial e o
  acesso à especificação aprovada do seletor visual

- [docs/business-rules/README.md](docs/business-rules/README.md), para o índice de regras de negócio
  duráveis do editor RAC

- [docs/business-rules/BUS-002-toolbar.md](docs/business-rules/BUS-002-toolbar.md), para regras de
  segurança e ações destrutivas da toolbar

- [docs/business-rules/BUS-010-status-casa.md](docs/business-rules/BUS-010-status-casa.md), para a
  regra vigente de status da casa, incluindo exclusão definitiva de casa arquivada

- [docs/business-rules/BUS-011-status-construcao.md](docs/business-rules/BUS-011-status-construcao.md),
  para a regra vigente de status da Construção TETO, incluindo exclusão física em cascata

- [docs/ui-definitions/README.md](docs/ui-definitions/README.md), para definições duráveis de
  comportamento visual

- [docs/ui-definitions/UI-001-texto-overflow-e-areas-impressas.md](docs/ui-definitions/UI-001-texto-overflow-e-areas-impressas.md),
  para validação de textos em áreas dimensionadas e tratamento obrigatório de overflow

- [docs/ui-definitions/UI-002-tabelas-largura-proporcional-colunas.md](docs/ui-definitions/UI-002-tabelas-largura-proporcional-colunas.md),
  para proporção de colunas em tabelas usando o tamanho máximo dos campos como referência

- [docs/ui-definitions/UI-003-acoes-responsivas-de-formularios.md](docs/ui-definitions/UI-003-acoes-responsivas-de-formularios.md),
  para o posicionamento e a largura da ação principal nos formulários do gerenciador

- [docs/engineering-playbook/PLAY-006-ports-and-adapters.md](docs/engineering-playbook/PLAY-006-ports-and-adapters.md),
  para a disciplina de continuidade de Ports and Adapters no editor RAC

- quando o repositório adotar acervos versionados de bug analysis ou incidentes em `.agents`,
  referenciar aqui os casos relevantes ou índices curados desses acervos

- quando o repositório adotar `.agents/refactorings/` como acervo versionado seletivo de frentes
  duráveis de refatoração, referenciar aqui os casos relevantes ou índices curados desse acervo

- registros locais de code review, quando existirem, permanecem locais e não devem entrar neste
  índice

- adicionar runbooks, decisões técnicas e notas recorrentes relevantes quando o repositório mantiver
  uma base de conhecimento versionada

- apontar para `README.md` quando ele for um complemento útil para leitores humanos

## Contratos e diagnóstico

- [Design System: RAC Designer TETO](DESIGN.md), para a identidade visual e os contratos
  compartilhados do gerenciador e do editor

- [UI-007 — Modais e ações
  compartilhadas](docs/ui-definitions/UI-007-modais-e-acoes-compartilhadas.md), para rolagem
  exclusiva do conteúdo, ordem das ações, Resumo da Casa responsivo e exceções de cada família

- [UI-008 — Análise de Campo](docs/ui-definitions/UI-008-analise-de-campo.md), para planta
  expansível, grupos por largura do card e paridade do editor inline

- [Contrato de referências de fotos e
  salvamento](docs/architecture-diagrams/TECH-002-contrato-fotos-privadas.md), para compatibilidade
  entre upload, validação e persistência e visibilidade dos erros da casa

- [UI-006 - Editores flutuantes e teclado no
  mobile](docs/ui-definitions/UI-006-editores-flutuantes-e-teclado-mobile.md), para foco, viewport
  visual, arrasto desktop nos dois eixos e acesso aos campos e ações em telas baixas

- [Diagnóstico da publicação Manus](docs/OPS-001-diagnostico-publicacao-manus.md), para localizar
  bloqueios e separar resultado do workflow, código servido e aceite no aparelho

## Regras de curadoria

- manter links para documentos versionados

- preferir notas curadas a histórico bruto

- evitar duplicar texto de changelog

- não indexar a camada operacional efêmera de `.agents`, incluindo registros locais de code review,
  mas permitir referências seletivas a bug analysis, incidentes e `.agents/refactorings/` quando o
  repositório tratar esses registros como fontes documentais duráveis, com `.agents/refactorings/`
  restrito às frentes fechadas como `durável`

- manter o índice pequeno, estável e navegável
