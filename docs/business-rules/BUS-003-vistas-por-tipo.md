---
title: Regras de Vistas por Tipo de Casa
id: BUS-003
doc_type: business-rule
doc_role: business-rule
doc_set: business-rules
order: 3
status: active
lang: pt-BR
---

# Regras de Vistas por Tipo de Casa

## Objetivo

Definir quais vistas podem ser criadas em cada tipo de casa e como funciona inserção, bloqueio e
remoção.

## Tipos de vista

1. Planta.
2. Vista frontal/posterior/lateral, conforme o tipo de casa.
3. Quadrado fechado.
4. Quadrado aberto.

Em cada círculo da planta, o tamanho do piloti fica na primeira linha. O nível aparece logo abaixo,
em fonte menor e na cor dos níveis, com apenas o valor numérico. Isso vale também para os apoios
intermediários e os quatro pilotis do banheiro.

A opção **Mostrar IDs dos pilotis na vista planta**, em **Configurações**, controla os
identificadores externos. Os círculos e os IDs visíveis ficam acima dos contraventamentos. O fundo
dos IDs acompanha a cor do piso da respectiva área. A preferência vale no Canvas, na Análise de
Campo, no editor de pilotis, no resumo e na prévia da listagem e no desenho dos PDFs da RAC,
inclusive os exportados em ZIP. Tamanho e nível permanecem visíveis nos dois estados da opção.

Na planta, o marcador da porta acompanha o vão de entrada. Quando há espaço, o traço de sua borda
interna prolonga a linha da fachada. O marcador pode cobrir uma pequena faixa do anel do piloti. Com
escada sobre o eixo do vão, o marcador fica junto à fachada, no início do acesso. A escada conserva
a posição e as dimensões dos degraus.

Na planta da Resiliente, os círculos dos pilotis do banheiro tangenciam o contorno no eixo curto do
anexo. No eixo longo, a posição dos apoios preserva o balanço nas duas pontas. A regra acompanha a
orientação do banheiro na planta.

Na miniatura do resumo da casa, os círculos ficam inteiros dentro dos respectivos contornos. O corpo
da casa e o banheiro são considerados separadamente. Na edição móvel de pilotis, o contorno do
banheiro também contém os círculos de `BA1` a `BA4`, com espaço para o anel de seleção.

## Regras de limite por tipo de casa

### Tipo 6

1. Planta: 1
2. Frontal: 1
3. Posterior: 1
4. Lateral: 2, diferenciadas no canvas como `Lateral Esquerda` e `Lateral Direita`
5. Quadrado aberto: 0

### Tipo 3

1. Planta: 1
2. Frontal: 0
3. Lateral: 2, diferenciadas no canvas como `Lateral Esquerda` e `Lateral Direita`
4. Quadrado fechado: 1
5. Quadrado aberto: 1

### Submenu de elevações da Emergencial

No menu **Casa TETO**, as quatro setas seguem a ordem fixa **← esquerda, ↑ cima, → direita, ↓
baixo** e correspondem às bordas da planta na posição original. Com a planta já girada no Canvas,
cada seta continua selecionando a mesma borda da planta. Por exemplo, **↑** seleciona a borda
superior original, mesmo quando ela aparece à direita na tela. Ao escolher uma seta com a planta
inserida, a elevação daquela borda é adicionada diretamente. Remover a elevação libera a vaga
daquela borda.

No **Tipo 3**, **Quadrado aberto** indica a fachada com porta e **Quadrado fechado** indica a
fachada oposta. No **Tipo 6**, essas fachadas são **Vista frontal** e **Vista posterior**. As
laterais esquerda e direita são identificadas do ponto de vista de quem está do lado de fora,
olhando de frente para a porta. Quando a orientação da porta é conhecida, o submenu, os títulos das
laterais e suas referências na planta seguem essa orientação mesmo sem a fachada da porta inserida.

| Tipo e lado da porta | ← Esquerda       | ↑ Cima           | → Direita        | ↓ Baixo          |
|----------------------|------------------|------------------|------------------|------------------|
| Tipo 3 à esquerda    | Quadrado aberto  | Lateral esquerda | Quadrado fechado | Lateral direita  |
| Tipo 3 à direita     | Quadrado fechado | Lateral direita  | Quadrado aberto  | Lateral esquerda |
| Tipo 6 em cima       | Lateral direita  | Vista frontal    | Lateral esquerda | Vista posterior  |
| Tipo 6 embaixo       | Lateral esquerda | Vista posterior  | Lateral direita  | Vista frontal    |

Se a casa estiver preparada sem planta, a primeira ação insere a planta usando a orientação já
definida. Para desenhos antigos sem uma orientação que possa ser recuperada, o menu pode solicitar a
escolha de lado ao inserir uma elevação.

### Resiliente de 18 m²

A Resiliente admite uma planta conjunta e até quatro elevações. No menu **Casa TETO**, as opções
**Lateral esquerda**, **Vista superior**, **Lateral direita** e **Vista inferior** seguem as bordas da
planta conforme a orientação salva. Na direção voltada para o anexo, a fachada da casa aparece
inteira nas quatro vistas. O contorno, o caimento do telhado e os dois pilotis do banheiro projetados
nessa direção têm traço descontínuo e preenchimento azul translúcido. A passagem para o banheiro
aparece em azul-claro. A direção oposta ao anexo mostra apenas a casa. Nas duas direções
transversais, casa e banheiro aparecem lado a lado, em uma elevação com um único título. As paredes
expostas do banheiro usam um azul acinzentado sólido equivalente ao da projeção sobre a fachada.
Remover uma vista libera a vaga daquela direção.

Na inserção pelo Canvas ou pela Análise de Campo, escolhem-se a posição do banheiro, um painel para
a porta de entrada e três painéis para as janelas do corpo principal. A porta e as janelas podem
ocupar qualquer fachada em painéis distintos. As faixas de ajuste e os painéis cobertos pelo
banheiro ficam indisponíveis. A lateral indicada pela agulha ao confirmar a revisão define o topo da
planta. A escada acompanha a porta.

O banheiro pode ser acoplado em um dos dez encaixes do seletor. Sua passagem abre para o interior da
casa. A planta mostra o contorno, a porta, a passagem e os pilotis. Em qualquer posição do anexo, a
numeração segue as duas linhas da planta da esquerda para a direita. `BA1` e `BA2` aparecem abaixo
dos círculos da primeira linha, e `BA3` e `BA4` aparecem acima dos círculos da segunda. As janelas
configuradas podem ser conferidas nas elevações e no 3D. Pia, vaso e box podem ser conferidos na
vista interna do 3D. Para trocar a posição do banheiro, da porta ou das janelas depois da inserção,
use `Redefinir Casa`.

Cada elevação mostra o terreno pelos níveis dos pilotis visíveis, piso e viga em faixas separadas e a
altura da cobertura na fachada observada. A planta tem uma referência por elevação inserida. Ao
reabrir desenhos com as peças separadas, as vistas da mesma direção são reunidas na posição do piso
da casa. Se só houver uma vista anterior naquela direção, seu piso serve de referência para o
desenho. Ao atualizar uma vista que mostrava apenas o banheiro, a fachada mais larga é afastada
apenas se avançar sobre uma planta que antes estava ao lado.

No Canvas em mobile na horizontal, a ação **Editar** da planta abre os 12 pilotis do corpo da casa e
os quatro do banheiro no mesmo painel. No desktop, a edição segue separada por parte. O piloti mestre
pertence ao corpo da casa.

Na restauração de desenhos salvos, as antigas linhas horizontais de nível projetadas para o banheiro
são descartadas. O contorno e os pilotis tracejados do anexo permanecem, inclusive na exportação em
PDF.

A exportação em PDF inclui as vistas desenhadas. Qualquer uma das quatro elevações atende à
recomendação de incluir uma elevação na RAC.

Os dez encaixes, os ajustes móveis e o caimento configurável seguem o [seletor visual da
Resiliente](../product-requirements/PRD-006-moradia-resiliente-18m2.prd.assets/visual-selector-spec.md).

## Regras de inserção

1. Se ainda houver vaga
    - Inserção é permitida.

2. Se limite já foi atingido
    - Inserção é bloqueada e o usuário recebe aviso.

3. Quando necessário
    - O sistema pede seleção de lado ou de instância antes de inserir.

4. Se existir apenas uma opção válida
    - Inserção acontece direto, sem etapa extra.

## Regras de remoção

1. Ao remover uma vista, a vaga correspondente deve ser liberada.

2. Após remoção, deve ser possível inserir novamente dentro dos limites.

3. A planta segue regra especial:
    - Só pode ser removida se não houver outras vistas ativas.

4. Remover a planta retira sua representação do Canvas e libera a vaga da vista. Preserva o tipo da
   casa, a orientação e os dados dos pilotis, incluindo mestre, alturas e níveis.

5. Se a casa já estiver definida, reinserir a planta usa diretamente a configuração existente, sem
   repetir a escolha do tipo, a orientação ou a definição inicial de níveis. A ausência da vista no
   Canvas não autoriza apagar a configuração nem reaplicar seus valores iniciais.

## Redefinir Casa

`Redefinir Casa` é uma ação separada da exclusão da planta. Ela remove as vistas vinculadas à casa,
limpa sua definição estrutural e a preparação da Análise de Campo e reabre o fluxo inicial de
definição. Os demais objetos do terreno permanecem no Canvas. Os bloqueios de edição da casa e da
construção continuam valendo.

O fluxo inicial respeita as preferências de configuração vigentes. Para retirar somente a planta e
reutilizar os pilotis e níveis já definidos, use a remoção da vista e sua reinserção.

## Regras do fluxo inicial

1. Escolha de tipo de casa inicia configuração das primeiras vistas.
2. Definição de níveis faz parte da preparação inicial.
3. Após confirmar, o sistema cria a planta. As vistas elevadas podem ser inseridas depois.
4. Se o fluxo inicial for cancelado, o estado parcial deve ser limpo.

### Orientação da porta da Emergencial

O Canvas e a Análise de Campo usam o mesmo seletor visual. Escolher um painel do quadrado lateral
define o Tipo 3. Escolher o painel da diagonal direita em uma das fachadas longas define o Tipo 6. A
etapa **Revisão Geral** antecede a confirmação da escolha.

Ao confirmar a configuração da Emergencial, o painel escolhido e a perspectiva da prévia definem o
lado da porta no Canvas. Nas perspectivas opostas à inicial, a porta passa para a borda oposta. A
planta nova entra na horizontal, com a porta à esquerda ou à direita no Tipo 3 e na borda superior
ou inferior no Tipo 6.

Nas preparações antigas dos tipos 3 e 6, quando a perspectiva e a posição da porta estão salvas e
ainda não há vistas inseridas, a miniatura do **Resumo da Casa** mostra o lado da porta que será
usado na primeira inserção da planta. Consultar o resumo preserva a preparação salva.

## Regras de consistência

1. Importação, desfazer/refazer e reconstrução não podem violar limites por tipo.
2. Contagem de vistas deve permanecer correta após qualquer operação.
3. Rótulos e comportamento devem continuar coerentes com o tipo de casa ativo.

## Estabilidade durante o ciclo do desenho

1. Nos tipos 3 e 6, inserir, remover ou reinserir elevações não pode deslocar a porta nem os
   marcadores de vista em relação ao corpo da planta.

2. A porta mantém o lado escolhido e a posição ao longo desse lado. Seu centro permanece sobre a
   borda do corpo da planta; etiquetas e marcadores externos não redefinem essa borda.

3. A planta mostra somente os marcadores correspondentes às elevações ativas. Remover uma elevação
   retira seu marcador; reinseri-la restaura o marcador no lado correspondente.

4. Salvar e reabrir preserva essas relações, os 12 pilotis e as transformações das vistas. A
   reabertura não pode depender de inserir outra elevação para corrigir a geometria.

## Regras de identificação no canvas

1. Cada vista elevada mantém referência interna pela ordem de inserção no canvas.

2. A vista elevada exibe apenas uma etiqueta superior com o nome da vista, logo acima da própria vista.
    - Exemplo: `Frontal`.

3. A planta exibe o marcador triangular correspondente a cada vista elevada inserida.

4. A porta aparece na planta no lado escolhido na configuração inicial da casa, mesmo antes de
   inserir a vista elevada correspondente. Inserir ou remover essa vista não oculta a porta.

5. O marcador triangular fica pareado com o lado da planta associado à vista.

6. A base do triângulo deve ficar paralela ao lado da planta.

7. A ponta do triângulo deve apontar para o lado da planta correspondente.

8. O triângulo não deve exibir número interno.

9. O texto do nome deve ficar paralelo à base do triângulo.

10. O nome da vista deve ficar do lado externo da base:
    - Superior: acima da base.
    - Inferior: abaixo da base.
    - Esquerdo: à esquerda da base.
    - Direito: à direita da base.

## Referências de regressão

- [Exclusão de objetos e
  vistas](../../client/src/components/rac-editor/@canvas/hooks/useCanvasActions.ts) e [remoção no
  agregado](../../client/src/domain/house/house.aggregate.ts): retiram a vista sem limpar a
  definição estrutural.

- [Inserção de
  vistas](../../client/src/components/rac-editor/@canvas/hooks/useCanvasHouseViewActions.ts) e
  [decisão de inserção](../../client/src/domain/house/use-cases/house-views-layout.use-case.ts):
  reutilizam os dados atuais e inserem a planta diretamente quando há vaga.

- [Ação Redefinir Casa](../../client/src/components/rac-editor/hooks/useRacEditorController.ts) e
  [sessão da construção](../../client/src/components/rac-editor/lib/construction-site-session.ts):
  limpam a definição antes de reabrir o fluxo inicial.

- [Matriz do ciclo e
  orientação](../../client/src/components/rac-editor/@canvas/ui/adapters/house-orientation-lifecycle.smoke.test.ts):
  geometria, lados e reabertura do documento para os tipos 3 e 6.

- [E2E do ciclo e viewer 3D](../../e2e/house-lifecycle-3d.spec.ts): inserção, remoção, persistência
  local e conferência do viewer pela interface.

- [PLAY-104 — Estratégia de testes](../engineering-playbook/PLAY-104-frontend-testing.md): divisão
  da cobertura e limites da evidência automatizada.
