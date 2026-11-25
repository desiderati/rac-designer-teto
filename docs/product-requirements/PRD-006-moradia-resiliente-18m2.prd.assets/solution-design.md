---
title: Desenho de solução da Moradia Resiliente de 18 m²
doc_type: solution-design
doc_role: solution-design
doc_set: product-requirements
parent_id: PRD-006
status: implemented
lang: pt-BR
---

# Desenho de solução da Moradia Resiliente de 18 m²

Registro retrospectivo da implementação `cfb401bf`. O
[PRD-006](../PRD-006-moradia-resiliente-18m2.prd.md) descreve o que o monitor configura. Este
desenho explica como a escolha chega à planta, às elevações, ao 3D e à RAC em PDF, preservando os
desenhos existentes da Emergencial.

## Definição persistida e validação na primeira entrega

O cadastro e o desenho usam `houseType`. Os valores `tipo3` e `tipo6` identificam as variantes da
Emergencial. Para `resiliente18`, `drawingDocument.house.houseDefinition` guarda `model`,
`bathroomDock`, `doorPanel` e `windows`. O encaixe aceita `rear`, `left` e `right`. Cada abertura do
corpo principal identifica um painel pela fachada e pelo número, como `right-1`. Em registros da
Resiliente que omitem `doorPanel`, a entrada ocupa `front-1`.

A mesma validação atende ao cliente e à API. A porta e as três janelas exigem quatro painéis
distintos, livres da passagem e do encaixe. A faixa de ajuste das fachadas curtas também fica
indisponível. A orientação da fachada frontal é independente do painel da porta. Ao girar a casa em
180°, os identificadores conservam o significado relativo à fachada. [Definição e
validação](../../../client/src/shared/types/resilient-house.ts) · [Orientação em
planta](../../../client/src/shared/lib/resilient-plan.ts)

## Geometria e fundação na primeira entrega

As coordenadas locais usam centímetros e têm origem no centro do corpo principal de 6,10 × 3,00 m. O
banheiro de 2,44 × 1,22 m fica centralizado na traseira ou em uma das laterais, com os pisos na
mesma cota. A geometria recorta as duas paredes que se encontram na passagem. A janela própria do
banheiro fica na parede externa, e pia, vaso sanitário e chuveiro acompanham o encaixe.

O corpo tem 12 pilotis em três linhas de quatro. O módulo acrescenta `bathroom_1` a `bathroom_4`,
com níveis independentes. Na definição inicial da Resiliente, o monitor percorre os quatro cantos do
corpo e os quatro pilotis do banheiro. O mestre pertence a um dos cantos do corpo. Na elevação, as
duas fundações determinam a extensão do terreno, inclusive após editar o nível de um apoio do anexo.
A posição e os degraus da escada derivam do painel de entrada e dos níveis junto à porta.
[Assistente de
níveis](../../../client/src/components/rac-editor/@modals/ui/editors/NivelDefinitionEditor.tsx) ·
[Estratégia de desenho
2D](../../../client/src/components/rac-editor/@canvas/lib/factory/house/resilient-house.strategy.ts)

## Planta, 3D e PDF

A estratégia do Fabric projeta a geometria em uma planta e quatro elevações. A miniatura da casa e a
cena em Three.js partem da mesma definição. No 3D, o corpo e o banheiro têm coberturas próprias.
Cada cobertura é uma superfície ondulada contínua. O relevo e as emendas representam visualmente as
telhas ecológicas. A quantidade de peças para montagem vem do manual. A opção **Mostrar interior**
revela a passagem com porta sanfonada e os equipamentos do banheiro. O visualizador e o PDF
identificam como esquemáticas as alturas de parede, os vãos e a passagem interna. [Malhas da
Resiliente](../../../client/src/components/rac-editor/@viewer-3d/ui/ResilientHouseMeshes.tsx) ·
[Modelo do relatório](../../../client/src/components/rac-editor/lib/rac-pdf-report-model.ts)

Na planta superior, os segmentos de parede mostram as aberturas da porta e da passagem interna. Os
pilotis do banheiro são identificados como **BA1–BA4**. No 3D, as vigas periféricas do piso da casa
e do banheiro tangenciam as faces externas dos pilotis e usam a mesma cor-base dos apoios.
[Estratégia da
planta](../../../client/src/components/rac-editor/@canvas/lib/factory/house/resilient-house.strategy.ts)
· [Regra das vistas](../../business-rules/BUS-003-vistas-por-tipo.md)

Ao reabrir o mesmo desenho, o visualizador e o PDF usam o enquadramento salvo no documento. A
redefinição da casa e o reinício do Canvas gravam `cameraPose: null` para que a próxima inserção
seja enquadrada pela nova entrada, mesmo ao reutilizar o ID da casa. A cor de parede e a preferência
de ocultar elementos abaixo do terreno são preservadas. O teste de navegador verifica a cena após a
reabertura, baixa a RAC pelo Canvas e pela listagem e confere o reenquadramento depois do reinício.
[Teste de inserção, exportação e reinício](../../../e2e/resilient-house.spec.ts)

## Integridade na sincronização

O servidor confere a correspondência entre o cadastro, o tipo no desenho e a definição da
Resiliente. Ao reiniciar o Canvas dessa casa, o editor grava a remoção do modelo e a limpeza do
desenho em uma única alteração. Assim, a fila recebe um documento válido em cada versão.

Ao salvar uma construção que já contém ou passa a conter uma Resiliente, a API exige que o cliente
declare suporte ao modelo. O servidor verifica a construção armazenada mesmo quando o cliente omite
a casa no envio. Pendências de versões antigas mantêm essa origem ao reabrir a fila, para preservar
a edição local e permitir resolver o conflito. [Contrato da API](../../../server/routers.ts) ·
[Proteção de escrita](../../../server/db-house-model.test.ts) · [Retomada da fila
offline](../../../client/src/bootstrap/useRemoteConstructionSiteSessionStorage.test.tsx)

## Evolução aprovada do seletor

O seletor em perspectiva introduz um encaixe discreto em cada parede curta e quatro em cada parede
longa. A definição gravada usa `bathroomDock` para a parede, `bathroomSlot` para a posição,
`adjustments` para as duas posições de ajuste e `roofSlope` para o caimento efetivo. A geometria
compartilhada alimenta a planta, as elevações, o 3D e o PDF. Canvas, Análise de Campo e API validam
as escolhas e verificam o acesso à entrada com os níveis dos pilotis.

A revisão adota como topo da planta a lateral longa indicada pela agulha na perspectiva. A
orientação usa o mapeamento de fachadas existente e o assistente segue para os níveis. A redefinição
no Canvas reaproveita as escolhas e a orientação salvas como ponto de partida. A nova implantação é
gravada em uma única alteração depois de confirmar os níveis. [Especificação e critérios de
aceite](visual-selector-spec.md)
