---
title: Moradia Resiliente de 18 m² com banheiro
id: PRD-006
doc_type: prd
doc_role: product-requirements
doc_set: product-requirements
status: implemented
version: "1.0.0"
owners: [ ]
lang: pt-BR
---

# Moradia Resiliente de 18 m² com banheiro

## 1. Visão geral

A equipe de campo precisa registrar, em cada RAC, qual moradia a família receberá, onde ficará o
banheiro e quais painéis terão aberturas. Este PRD foi elaborado após a implementação e descreve o
comportamento entregue no commit `cfb401bf`, com validação local. A referência do modelo é o manual
*Moradia Resiliente de 18 m² com banheiro e telha ecológica*, versão RS de julho de 2026.

A evolução integra ao Canvas e à Análise de Campo um seletor em perspectiva com dez encaixes
candidatos de banheiro, ajustes móveis nas paredes curtas e escolha do caimento da cobertura. [Anexo
do seletor visual](PRD-006-moradia-resiliente-18m2.prd.assets/visual-selector-spec.md)

## 2. Objetivos

- Permitir a escolha entre a Emergencial (Tipo 3 ou Tipo 6) e a Resiliente, tanto no Canvas quanto
  na Análise de Campo.

- Levar as escolhas feitas com a família até a planta, as elevações, o 3D e a RAC em PDF, sem exigir
  que a equipe refaça a configuração ao retomar o desenho.

## 3. Histórias de usuário e critérios de aceite

### US-001 · Definir a casa e suas aberturas

Como responsável pelo levantamento, quero escolher o modelo, a entrada e as janelas de acordo com a
implantação da casa no terreno.

- [x] Escolher *Emergencial* abre os tipos 3 e 6. Escolher *Resiliente* permite posicionar o
  banheiro, selecionar um painel para a porta e três painéis distintos para as janelas da casa.

- [x] Ao mover o banheiro, as janelas que continuam válidas permanecem selecionadas. Se faltar uma
  janela, o assistente aguarda a escolha de outro painel antes de continuar.

- [x] A orientação da casa pode mudar sem trocar os painéis escolhidos. A escada acompanha a porta,
  inclusive quando ela fica numa lateral.

### US-002 · Preparar a fundação em campo

Como monitor, quero registrar os níveis do corpo principal e do banheiro para que a equipe
identifique cada apoio na planta.

- [x] Na primeira definição da Resiliente, a etapa de níveis abre apenas quando ativada em
  **Configurações** e percorre os quatro cantos do corpo principal. O mestre é um desses cantos. Os
  apoios do banheiro recebem os valores iniciais automaticamente.

- [x] A casa preparada apresenta doze pilotis no corpo principal e quatro no banheiro. No celular, é
  possível reabrir a preparação e editar o nível de um apoio específico do banheiro. No Canvas,
  abrir um apoio na planta limita a navegação da modal à sua parte. No modo banheiro, o minimapa
  mostra quatro pontos e a opção de mestre fica indisponível.

### US-003 · Conferir a casa antes de emitir a RAC

Como líder de construção, quero reconhecer na RAC a mesma implantação que a equipe registrou.

- [x] Com a planta inserida, é possível abrir o 3D e adicionar até três elevações da casa principal
  e três do banheiro, nas faces expostas. O comando **Mostrar interior** permite conferir a passagem
  entre a casa e o banheiro, a pia, o vaso e o chuveiro.

- A planta da RAC identifica a porta, a passagem interna e os quatro pilotis do banheiro como
  **BA1–BA4**. As elevações e o 3D mostram as janelas. A vista interna do 3D também mostra as louças
  e o box. [Regras de representação](../business-rules/BUS-003-vistas-por-tipo.md)

- [x] Ao salvar e reabrir, a porta, as três janelas, o lado do banheiro e os níveis são preservados.
  O PDF gerado pelo editor e o gerado pela listagem usam a configuração salva.

## 4. Requisitos funcionais

1. O corpo principal mede 6,10 × 3,00 m. O banheiro de 2,44 × 1,22 m ocupa um dos dez encaixes
   distribuídos pelas quatro fachadas conforme o [catálogo do
   seletor](PRD-006-moradia-resiliente-18m2.prd.assets/visual-selector-spec.md#encaixes-do-banheiro).
   O piso se alinha ao da casa. A passagem tem acesso interno e a janela própria do banheiro dá para
   o exterior.

2. Qualquer uma das quatro fachadas admite a entrada e as janelas nos painéis disponíveis. Cada
   abertura ocupa um painel distinto. Faixas de ajuste e painéis encobertos pelo banheiro ficam
   indisponíveis. A janela do banheiro é adicional às três janelas do corpo principal.

3. Cancelar a configuração inicial descarta as escolhas em andamento. Uma preparação concluída em
   campo é reutilizada no Canvas. Para alterar os painéis ou o encaixe após a inserção, a pessoa usa
   **Redefinir Casa**. [Regras de vistas e
   redefinição](../business-rules/BUS-003-vistas-por-tipo.md)

4. Uma RAC existente de Emergencial conserva o tipo e as vistas ao reabrir. Uma tentativa de
   gravação de um aplicativo antigo que desconheça a Resiliente deve preservar a construção que já
   contém esse modelo.

## 5. Escopo e limites

O modelo descrito é a Resiliente de 18 m² com banheiro e cobertura ecológica. A versão especial de
15,5 m² fica fora deste escopo. O 3D e o PDF identificam como esquemáticas as alturas de parede, as
dimensões dos vãos e a passagem interna.

## 6. Verificação e documentos associados

O aceite no navegador incluiu uma Resiliente com banheiro à esquerda e entrada à direita, reaberta
com os 16 apoios e exportada em PDF pelos dois caminhos. O cenário de campo conferiu a edição de um
apoio do banheiro após a recarga no celular. [Teste do editor e do
PDF](../../e2e/resilient-house.spec.ts) · [Teste da Análise de
Campo](../../e2e/house-field-analysis.spec.ts)

- [Desenho da solução implementada](PRD-006-moradia-resiliente-18m2.prd.assets/solution-design.md)

- [Plano original e resultado da
  execução](PRD-006-moradia-resiliente-18m2.prd.assets/implementation-plan.md)

- [Especificação aprovada do seletor visual e do
  caimento](PRD-006-moradia-resiliente-18m2.prd.assets/visual-selector-spec.md)
