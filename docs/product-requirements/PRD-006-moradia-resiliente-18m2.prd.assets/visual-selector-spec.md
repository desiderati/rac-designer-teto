---
title: Seletor visual da Moradia Resiliente de 18 m²
doc_type: technical-spec
doc_role: technical-spec
doc_set: product-requirements
parent_id: PRD-006
status: approved
version: "1.1.0"
lang: pt-BR
created: 2026-11-25
---

# Seletor visual da Moradia Resiliente de 18 m²

## Escopo

Especificação aprovada para a evolução do seletor da Resiliente no editor RAC e na Análise de Campo.
O mockup normal v11 foi aprovado e publicado. O mockup compacto em paisagem v12 é a referência para
telas baixas. O seletor foi integrado ao Canvas e à Análise de Campo e validado localmente. O
[PRD-006](../PRD-006-moradia-resiliente-18m2.prd.md) e o [desenho da solução
implementada](solution-design.md) registram a entrega anterior.

[Mockup normal v11 publicado no ChatGPT
Sites](https://seletor-resiliente-18m2.acousticstork4.chatgpt.site/)

A pessoa escolhe **Emergencial** ou **Resiliente** ao inserir a casa. Na Resiliente, configura uma
porta externa, três janelas do corpo principal, um painel de ajuste em cada parede curta, um
banheiro com passagem interna e o caimento da cobertura. O editor e a Análise de Campo devem aplicar
as mesmas regras.

## Porta, janelas e ajuste

- A porta ocupa um painel padrão livre em qualquer uma das quatro paredes. A projeção tracejada
  começa na base do vão, ocupa a largura da porta e avança para fora. A projeção aparece nas vistas
  que mostram a face externa da porta. A validação considera toda a área de escada e acesso.

- As três janelas do corpo principal ocupam painéis padrão distintos e livres. O contador mostra a
  quantidade de janelas escolhidas até **3/3**. Com três selecionadas, é preciso desmarcar uma
  janela antes de escolher outro painel. A janela externa do banheiro integra o módulo e fica fora
  dessa contagem.

- Cada parede curta mede **3,00 m** e tem dois painéis padrão de **1,22 m** e um ajuste de **56
  cm**. O ajuste pode ocupar qualquer uma das três posições, independentemente em cada parede curta.
  Porta e janelas usam apenas os painéis padrão.

- O banheiro trava o ajuste da parede curta onde está anexado. Mover o banheiro para outra parede
  libera o ajuste anterior. Uma mudança de ajuste preserva as aberturas escolhidas e mantém livres a
  escada e o acesso.

## Encaixes do banheiro

O corpo da casa mede **6,10 × 3,00 m**. O banheiro encosta na parede pelo lado de **2,44 m**, avança
**1,22 m** para fora e se comunica com o interior da casa por uma passagem no mesmo nível.

O seletor oferece **dez posições candidatas** nas quatro paredes.

- Cada parede longa tem cinco painéis padrão de **1,22 m**. Há quatro encaixes, alinhados aos pares
  **1–2**, **2–3**, **3–4** e **4–5**.

- Cada parede curta tem um encaixe candidato. O painel de ajuste deve ficar em uma das pontas dessa
  parede, e o banheiro alinha com a extremidade do lado do ajuste. Com o ajuste no meio, bloquear o
  encaixe nessa parede.

- O banheiro e a porta podem ocupar a mesma parede longa quando houver painéis livres e acesso
  desobstruído. Por exemplo, a porta pode ficar no painel 1 e o banheiro nos painéis 4–5. Na parede
  curta, o anexo deixa **56 cm**, insuficientes para a porta de **80 cm**.

## Validação de conflitos

- Bloquear qualquer encaixe que sobreponha, mesmo parcialmente, um painel de porta ou janela. O
  bloqueio considera a largura inteira do painel, ainda que o vão da abertura fique livre. O simples
  contato na borda de dois painéis é permitido.

- Aplicar a mesma regra ao mover porta ou janela para um painel tomado pelo banheiro e ao
  reposicionar o ajuste. Cada abertura ocupa um painel distinto.

- Bloquear a interferência do anexo com a projeção da escada ou com a faixa de acesso à entrada,
  inclusive quando a interferência parte de uma parede vizinha. O mockup usa uma faixa nominal. A
  integração deve usar a geometria da escada calculada a partir dos níveis do projeto e revalidar a
  configuração após alterações que mudem essa geometria.

- Se uma tentativa conflitar com uma escolha anterior, manter o estado anterior e informar a causa.
  Mover a porta, o banheiro ou o ajuste preserva as três escolhas de janela até que a própria pessoa
  as altere.

## Caimento da cobertura

- O caimento da casa aponta para uma das duas paredes longas, paralelas ao comprimento de 6,10 m.
  Com o banheiro na parede curta de 3,00 m, clicar ou tocar no telhado alterna entre os dois lados.
  A cobertura do banheiro acompanha a direção escolhida. O mesmo controle funciona por teclado.

- Com o banheiro em uma parede longa, o caimento da casa fica fixo para a parede longa oposta e o
  controle de inversão fica indisponível. Ao voltar a anexar o banheiro a uma parede curta, o
  seletor retoma a última escolha livre da sessão.

- Nas etapas de caimento e revisão, mostrar as coberturas como volumes inclinados. As arestas
  visíveis têm traço escuro contínuo. Os trechos encobertos pelo próprio volume têm traço escuro
  tracejado, inclusive na face baixa. Onde as coberturas se sobrepõem, a da frente oculta por
  completo os trechos da que está atrás. A silhueta oculta os trechos de painel que ficariam
  sobrepostos ao volume.

- Os telhados da casa e do banheiro usam o azul acinzentado `#496D7F` da referência. Nas etapas de
  caimento e revisão, suas faces mais baixas recebem o azul-claro `#B6D7EC`. Com o banheiro na
  parede curta, o desenho também mostra o volume da cobertura do anexo.

- Manter o lado esquerdo do volume logo acima dos painéis, com folga pequena. Separar os traços do
  lado direito dos traços dos painéis nas quatro perspectivas, inclusive no modo compacto. Com a
  cobertura visível, ocultar o indicador **Banheiro** nas duas faces ao fundo. Nas faces próximas,
  conservar o traço e o texto paralelo abaixo dos painéis.

- Quando a inversão estiver disponível, a instrução no modo normal é “Clique no telhado para definir
  o lado do caimento.” Para o bloqueio, usar “Caimento fixo para o lado oposto ao banheiro.” Os
  textos de caimento não usam nomes de tipos de casa.

## Interação e apresentação

1. **Definir Posição Porta**
2. **Ajustar Janelas 3/3**, com a contagem atual
3. **Posicionar Painel de Ajuste**
4. **Definir Banheiro**
5. **Definir Caimento**
6. **Revisão Geral**

A barra conserva a ordem numérica. As etapas anteriores ficam agrupadas à esquerda com a ativa, e as
seguintes ficam recolhidas à direita. Só a etapa ativa mostra o nome, que pode ocupar uma linha
própria em telas estreitas. O botão **Confirmar** permanece visível à direita e só é habilitado na
etapa 6 com a configuração completa e válida.

- **Seleção direta.** Clicar ou tocar na superfície dos painéis para escolher porta, janelas, ajuste
  ou encaixe do banheiro. A perspectiva concentra as escolhas e a revisão. O traço do banheiro
  identifica sua posição, e a superfície dos painéis recebe a seleção. A agulha é a referência
  visual de orientação. Os nomes de fachadas e posições de ajuste ficam disponíveis nos nomes
  acessíveis dos alvos, conforme a etapa.

- **Teclado.** `Tab` percorre os controles e os alvos. `Enter` e `Espaço` acionam a seleção. O foco
  oferece a mesma prévia do ponteiro. A etapa atual, a contagem, o estado dos alvos e os motivos de
  bloqueio devem ser identificáveis sem depender da cor.

- **Destaque.** Usar o azul do design system para a seleção da etapa ativa e tons neutros para as
  demais escolhas. Na etapa da porta, apenas o vão recebe o azul. Nas etapas 1 a 4, a posição
  candidata usa contorno tracejado e preenchimento translúcido. O azul indica uma escolha válida e o
  vermelho indica conflito. No tema claro, as faces externas visíveis são brancas. As internas usam
  um cinza distinto do fundo pontilhado.

- **Banheiro na perspectiva.** Identificar o encaixe atual por um traço contínuo e pelo texto
  **Banheiro**, paralelo ao traço. Quando a parede estiver ao fundo, posicionar o traço e o texto
  acima dos painéis. O indicador lateral é suficiente para representar o encaixe.

- **Rotação.** **Girar vista** fica no canto inferior direito e gira a perspectiva para a direita,
  preservando as escolhas dos painéis, do banheiro e do caimento. Alternar entre as seis etapas
  mantém a perspectiva atual. Ao clicar em **Confirmar**, a lateral indicada pela agulha determina o
  topo da planta. O assistente abre a etapa de níveis dos cantos se ela estiver habilitada em
  **Configurações**.

- **Agulha de orientação.** No canto superior direito, usar a agulha com moldura circular externa e
  sem anel interno. Ela aponta para a parede longa voltada para o topo do canvas na vista atual. A
  referência acompanha a rotação e independe do painel da porta e do caimento.

- **Mensagens.** No modo normal, as dicas da agulha e do botão **Girar vista** aparecem no canto
  inferior esquerdo com o mouse ou com o teclado. A dica da agulha diz “A seta indica o lado da casa
  voltado para o topo do canvas.” A de rotação diz “Gire a vista para a direita e veja os outros
  lados da casa.” Sem uma dica ativa, a área mostra a instrução da etapa. Um conflito ativo tem
  prioridade sobre dicas e instruções. Em telas pequenas e em paisagem compacta, só erros e
  conflitos aparecem na área inferior. O viewport de referência em paisagem é **956 × 440 px**.

## Persistência e critérios de aceite da integração

A primeira integração do seletor partiu da premissa de que a Resiliente estava em teste e de que não
havia registros anteriores a migrar. A persistência do seletor cobre as dez posições aprovadas. O
centro de cada parede longa fica fora desse catálogo. Para a reabertura de desenhos com elevações
antigas, consulte a [BUS-003](../../business-rules/BUS-003-vistas-por-tipo.md).

- [ ] Usar o seletor no fluxo de inserção do editor RAC e na Análise de Campo. Conferir que a
  escolha da Emergencial e seu fluxo continuam disponíveis.

- [ ] Percorrer as seis etapas por mouse, toque e teclado. Conferir contagem, seleção, bloqueios,
  rotação sem troca de etapa, troca de etapa sem rotação, revisão e agulha no modo normal e em telas
  pequenas, inclusive em paisagem.

- [ ] Persistir a porta, as três janelas, a posição dos dois ajustes, o encaixe exato do banheiro e
  o caimento efetivo. Rejeitar caimento em direção ao banheiro quando anexado a uma parede longa.
  Validar a definição no cliente e no servidor. Ao reabrir uma casa criada com o novo seletor,
  reproduzir as escolhas, a orientação da implantação e os níveis salvos. Cancelar preserva a
  configuração gravada. Após a inserção, **Redefinir Casa** no Canvas abre o seletor com as escolhas
  e uma vista que representa o topo salvo. A nova implantação substitui a anterior em uma gravação
  após a confirmação da revisão e dos níveis.

- [ ] Usar a definição persistida na planta, nas elevações, no 3D e no PDF. Conferir a passagem
  interna, a janela externa e os quatro pilotis do banheiro no encaixe selecionado. Na planta da
  RAC, preservar a representação da porta, da passagem e dos pilotis **BA1–BA4**. As janelas
  aparecem nas elevações e no 3D. Pia, vaso e box aparecem na vista interna do 3D. No 3D, manter as
  vigas periféricas da casa e do banheiro tangentes às faces externas dos pilotis e com a mesma cor
  dos apoios.

- [ ] Validar o bloqueio por sobreposição parcial, o acesso à escada com os níveis efetivos e a
  preservação de escolhas quando uma edição for recusada. Verificar o encaixe numa parede longa
  compartilhada com a porta, a trava de ajuste na parede anexada e a liberação ao mover o banheiro.

- [ ] Bloquear o encaixe do banheiro numa parede curta com o ajuste no meio. Ao mover o ajuste para
  uma ponta, disponibilizar o encaixe se as demais validações passarem.

- [ ] Conferir o caimento nos dois sentidos com o anexo em cada parede curta, o bloqueio com o anexo
  em cada parede longa e a reconstrução das coberturas na reabertura, nas elevações, no 3D e no PDF.
  Verificar a legibilidade dos tracejados, a indicação parcial do banheiro e o alinhamento da
  cobertura nas quatro perspectivas dos dois modos.

As referências de implementação atual são a [definição e geometria da
Resiliente](../../../client/src/shared/types/resilient-house.ts) e as [regras de representação da
RAC](../../business-rules/BUS-003-vistas-por-tipo.md).
