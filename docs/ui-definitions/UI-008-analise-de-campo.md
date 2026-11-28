---
title: Análise de Campo
id: UI-008
doc_type: ui-definition
doc_role: ui-definition
doc_set: ui-definitions
order: 8
status: active
lang: pt-BR
created: 2026-10-24
updated: 2026-10-27
tags: [design-system, pilotis, responsividade]
---

# Análise de Campo

## Contexto e escopo

Definir a composição responsiva da Análise de Campo com o tema TETO compartilhado, fluxo vertical e
comportamento nativo de preparação, salvamento e retomada da casa.

As regras de composição de modais ficam na [UI-007](UI-007-modais-e-acoes-compartilhadas.md). O
editor lateral do Canvas fica na [UI-005](UI-005-menus-laterais-canvas.md). A Análise de Campo é uma
tela com planta e editor inline; não adota o painel lateral com abas do Canvas.

## Planta e espaço disponível

- A planta ocupa a largura disponível entre as laterais do conteúdo, com proporção preservada.
  Evitar um teto adicional que a mantenha estreita quando a área útil crescer.

- Manter título do piloti, navegação entre pilotis e acesso às vistas conforme a tela existente. A
  seleção na planta atualiza os controles do mesmo piloti; não criar uma seleção independente.

- Exibir o tamanho e o nível dentro de cada círculo, com o nível menor logo abaixo. Preservar o
  destaque azul da seleção, o mestre em tom de madeira, a porta, os contraventamentos e o desenho do
  desnível. Os IDs externos acompanham a preferência em **Configurações** e ficam ao lado dos
  círculos em telas estreitas.

- Após os controles, manter apenas os recuos normais da tela. Não reservar espaço para uma barra de
  confirmação ausente nem impor uma altura mínima ao card que crie espaço inferior vazio.

## Composição do editor inline

O card mantém a chave `Definir como Mestre?` acima da separação dos grupos. A largura de referência
é a **largura interna do card**, medida pelo container CSS; não escolher a disposição apenas pela
largura da janela.

| Largura interna | Composição                                                                  |
|-----------------|-----------------------------------------------------------------------------|
| Acima de 605 px | Nível, tamanhos e contraventamento lado a lado.                             |
| De 408 a 605 px | Nível na primeira linha; tamanhos e contraventamento lado a lado abaixo.    |
| Até 407 px      | Três grupos empilhados; contraventamento em quatro colunas na última linha. |

Na composição larga, o grupo de nível ocupa a faixa de 190 a 240 px. Tamanhos ocupam 264 px e
contraventamentos 136 px; o espaço entre grupos se adapta à área restante. Quando o nível ocupa uma
linha própria, o controle fica centralizado com largura de até 240 px e os espaços laterais se
ajustam à largura do card. O tamanho dos botões permanece estável durante o redimensionamento.

Os botões de tamanho e contraventamento do editor inline mantêm 60 × 60 px. Tamanhos usam quatro
colunas; contraventamentos usam duas na composição larga/intermediária e quatro quando empilhados.
Essa geometria não substitui a dos botões do painel lateral ou do editor flutuante do Canvas.

## Nível e comandos

- Manter o indicador AUTO e o nome `Nível do Piloti` centralizados no grupo.

- Posicionar `−` e `+` nas extremidades da linha, alinhados à largura útil do slider; o valor fica
  centralizado. Evitar agrupar os três no centro ou acumular um recuo adicional dentro do grupo.

- O número e a unidade permanecem em uma linha, inclusive nos limites e com duas casas decimais. O
  grupo largo precisa conservar largura suficiente para valores como `0,40 m` e `1,50 m`.

- Preservar os limites atuais do slider, regras de mestre e nível automático, alturas elegíveis e
  condições de contraventamento. Aparência compartilhada não autoriza duplicar ou reescrever essas
  regras no componente visual.

As alterações continuam passando pelos comandos e pelo salvamento existentes. A tela preserva
rascunho, erro, nova tentativa e retomada após reload. Não acrescentar Cancelar/Confirmar ao editor
inline para fazê-lo parecer o editor do Canvas.

## Acesso e exceções

`Pilotis` abre a Análise de Campo nos cards. A listagem usa esses mesmos cards quando a política
nativa reconhece mobile horizontal, inclusive acima de 767 px. `Redefinir Casa` acompanha essa
disponibilidade, mantendo seus bloqueios e confirmação. A compactação dos menus por falta de altura
no desktop é somente uma apresentação e não altera a tabela para cards nem habilita automaticamente
essas ações de mobile.

No assistente inicial, escolha **Emergencial** ou **Resiliente** e configure a casa no seletor
visual do modelo. A confirmação já entrega a orientação ao assistente. Na retomada de uma casa
Emergencial antiga com tipo definido e sem lado recuperável, o assistente pode pedir o lado da
porta. As modais do assistente seguem a UI-007. A edição de uma análise já preparada acontece na
própria página.

As etapas de altura e de nível dos cantos são desativadas por padrão e podem ser ativadas
separadamente em **Configurações**. Os quatro apoios do banheiro recebem os valores iniciais
automaticamente e são editáveis na planta após a preparação. Para a configuração da Emergencial,
consulte a
[BUS-003](../business-rules/BUS-003-vistas-por-tipo.md#orientação-da-porta-da-emergencial).

Para a Resiliente, o [seletor
visual](../product-requirements/PRD-006-moradia-resiliente-18m2.prd.assets/visual-selector-spec.md)
define a configuração de porta, janelas, ajustes, banheiro e caimento antes da preparação dos
pilotis. O anexo detalha a interação por teclado e em telas pequenas.

## Critérios de paridade

1. Redimensionar através de 605/606 e 407/408 px **internos do card**, com a mesma casa e piloti.

2. Conferir proporção e expansão da planta, recuos laterais e ausência de reserva inferior vazia.

3. Conferir valores de nível nos extremos e intermediários, sem quebra de linha ou aproximação
   indevida dos botões `−`/`+`; testar seus limites e o slider.

4. Selecionar pilotis na planta, alternar mestre, tamanho e contraventamento e conferir o destino
   escolhido na mesma planta. Preservar os bloqueios existentes.

5. Preparar, sair, retomar e recarregar a análise; inserir a casa no Canvas e conferir o documento
   persistido. Não aceitar somente uma captura estática como prova desse ciclo.

## Fontes duráveis

- [Tela de Análise de
  Campo](../../client/src/components/construction-site/ui/HouseFieldAnalysisScreen.tsx).

- [Planta da
  análise](../../client/src/components/rac-editor/@canvas/ui/HouseFieldAnalysisPreview.tsx).

- [Editor de pilotis
  compartilhado](../../client/src/components/rac-editor/@modals/ui/editors/piloti/PilotiEditor.tsx).

- [Geometria e container
  queries](../../client/src/components/rac-editor/@modals/ui/editors/piloti/PilotiEditor.css).

- [Composição inline](../../client/src/components/rac-editor/@modals/ui/editors/FloatingEditor.tsx).

- [Regras de preparação](../../client/src/components/construction-site/lib/house-field-analysis.ts).

- [Ciclo real da análise](../../e2e/house-field-analysis.spec.ts).
