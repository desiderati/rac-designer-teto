---
title: Análise de Campo no mobile
id: BUS-014
doc_type: business-rule
doc_role: business-rule
doc_set: business-rules
order: 14
status: active
lang: pt-BR
---

# Análise de Campo no mobile

## Entrada e disponibilidade

- Abaixo de 768 px, o aplicativo abre na listagem de construções antes de montar o Canvas.

- A partir de 768 px, permanece a entrada atual no editor. O mínimo suportado é de 360 px.

- O acesso explícito ao Canvas conserva os bloqueios de disponibilidade existentes.

- Na lista mobile de casas, o botão `Pilotis` abre a Análise de Campo para uma casa editável,
  inclusive quando ela já foi definida ou inserida no Canvas. Casa construída ou arquivada e
  construção concluída ou arquivada exibem o motivo do bloqueio.

No mobile horizontal nativo, a listagem usa cards mesmo acima de 767 px; as ações `Pilotis` e
`Redefinir Casa` permanecem disponíveis com os mesmos bloqueios. Essa apresentação não muda a regra
de entrada inicial por largura nem transforma desktop baixo em mobile. O contrato da listagem está
na [UI-005](../ui-definitions/UI-005-menus-laterais-canvas.md) e a composição da análise na
[UI-008](../ui-definitions/UI-008-analise-de-campo.md).

## Status da casa na listagem

- **Inicial**: a casa ainda não possui tipo/configuração definidos.

- **Definida**: possui configuração, inclusive preparação concluída na Análise de Campo.

- **Impressa**: possui configuração e RAC exportada, conforme o histórico existente.

- **Indefinida**: a casa não possui mais tipo definido, mas conserva evidência de definição,
  preparação ou impressão anterior. A Análise de Campo volta a ficar disponível, respeitando os
  bloqueios da casa e da construção. Esse estado não decorre da exclusão isolada da planta, que
  preserva a configuração da casa.

- **Construída** e **Arquivada** preservam os bloqueios atuais e têm precedência na apresentação.

Os filtros, a ordenação e os badges usam esses mesmos estados. O metadado opcional
`hasHouseBeenDefined` preserva a distinção entre Inicial e Indefinida após recarregar. Os registros
legados continuam aceitos sem migração; o histórico de impressão permanece preservado. O estado
interno `draft` é compatível com o transporte existente e não é exibido como Rascunho na listagem.

A [classificação de apresentação](../../client/src/components/construction-site/lib/house-status.ts)
usa o tipo e os metadados da casa, não apenas a presença da planta no Canvas. Remover e reinserir a
planta segue a [regra de vistas](BUS-003-vistas-por-tipo.md): conserva mestre, alturas, níveis e
orientação, sem repetir o setup inicial. `Redefinir Casa` é a ação explícita que limpa essa
definição e a preparação da Análise de Campo para começar uma nova configuração.

## Configuração e retomada

1. Na primeira definição, a pessoa escolhe as alturas disponíveis, se essa etapa estiver habilitada,
   e o modelo da casa. Na Emergencial, escolhe o painel da porta e revisa a seleção no mesmo seletor
   usado pelo Canvas. O quadrado esquerdo ou direito define o Tipo 3, e a diagonal direita da
   fachada superior ou inferior define o Tipo 6. A perspectiva da prévia define em qual desses lados
   a porta aparece no Canvas. A planta da Emergencial é inserida na horizontal. Na Resiliente,
   escolhe a porta, as três janelas, os ajustes, o banheiro e o caimento no [seletor em seis
   etapas](../product-requirements/PRD-006-moradia-resiliente-18m2.prd.assets/visual-selector-spec.md)
   compartilhado com o Canvas. A revisão usa a orientação indicada pela agulha e avança para os
   níveis. [Regras de vistas por modelo](BUS-003-vistas-por-tipo.md)

2. O setup permanece em rascunho até concluir todas as etapas aplicáveis. Cancelar antes disso não
   grava uma preparação parcial. Na Emergencial, a preferência de níveis permite pular a etapa dos
   cantos. Na Resiliente, o assistente sempre percorre os quatro cantos e os quatro apoios do
   banheiro antes de salvar. A [regra de níveis](BUS-004-piloti-nivel.md#inserção-inicial-da-casa)
   detalha a escolha do mestre e o cálculo dos demais níveis.

3. Depois do setup, a tela mostra a planta ilustrativa e os controles de pilotis abaixo. Selecionar
   um piloti na planta ou nos controles abre seus ajustes. A prévia não permite arraste ou zoom e
   não cria vistas no documento real. O cabeçalho identifica o piloti selecionado; durante o setup,
   mostra o nome da família.

4. Uma preparação concluída abre diretamente nessa tela. Os ajustes efetivamente confirmados são
   salvos por construção e casa; a casa ativa e o documento de outra casa são preservados.

5. Mestre, níveis, alturas e contraventamentos mantêm as regras do editor. Para adicionar um
   contraventamento, o destino é escolhido na planta, entre os pilotis válidos.

6. Os salvamentos confirmados são agrupados em janelas de 10 segundos para exibir um único toast,
   com a duração padrão de sucesso. A gravação não espera essa janela. Falhas preservam a
   configuração em tela e oferecem nova tentativa. Voltar preserva os ajustes salvos.

## Primeira inclusão no Canvas

A casa preparada é inserida sem repetir modais, defaults ou cálculos iniciais. A planta deve
reproduzir orientação, mestre, níveis, alturas e contraventamentos confirmados, inclusive remoções
explícitas de reforços automáticos. Na Resiliente, a planta também reproduz o lado do banheiro, a
passagem interna e o painel escolhido para a porta. Os apoios do banheiro aparecem como **BA1–BA4**
na planta. A configuração salva das janelas é usada nas elevações e no 3D.

O estado `fieldAnalysis.prepared` e as definições pendentes são consumidos somente quando a inclusão
é salva com sucesso. A casa passa a `inserted`, sem pendências. Falha de gravação restaura o
documento anterior e conserva a preparação para nova tentativa.

O metadado é opcional e usa o transporte atual do documento. Os dados estruturais permanecem nos
campos canônicos; registros sem o metadado usam o fluxo nativo de inclusão da casa. A prévia e as
definições de contraventamento não persistem instâncias Fabric. Autosaves anteriores são concluídos
antes da análise e suspensos enquanto ela está aberta.
