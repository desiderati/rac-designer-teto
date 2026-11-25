---
title: Plano de implementação e execução da Moradia Resiliente de 18 m²
doc_type: execution-plan
doc_role: execution-plan
doc_set: product-requirements
parent_id: PRD-006
status: implemented
lang: pt-BR
---

# Plano de implementação e execução da Moradia Resiliente de 18 m²

## Origem

O plano abaixo foi apresentado em 24 de novembro de 2026, antes do pedido de implementação. Esta
transcrição preserva o conteúdo do plano do chat, com títulos e quebras de linha adaptados. O manual
citado é *18m² Moradia Resiliente com banheiro 1.0 - Telha eco - 2026*, versão RS de julho de 2026.
A seção final registra o que mudou e o que foi verificado na entrega.

## Plano original

### Objetivo

Adicionar a escolha **Emergencial** ou **Resiliente** ao inserir uma casa. A Resiliente terá planta,
elevações, painéis, cobertura ecológica e 3D próprios, com três janelas configuráveis e banheiro
ligado por passagem interna. A referência é o manual da versão RS de julho de 2026.

### Fluxo de inserção

- **Emergencial** abre a escolha atual de **Tipo 3** ou **Tipo 6**. **Resiliente** abre uma prévia
  em planta para escolher o encaixe do banheiro e os painéis das três janelas. A mesma configuração
  fica disponível no editor e na Análise de Campo.

- Oferecer **três encaixes discretos e centralizados**, um na traseira e um em cada lateral. Começar
  pela traseira, conforme o exemplo do manual. Em cada encaixe, alinhar a porta do banheiro com a
  passagem na parede da casa, manter a janela do banheiro voltada para fora e rotacionar o conjunto
  com a orientação da casa.

- Começar com uma janela frontal e uma em cada lateral, além da porta principal na fachada curta.
  Permitir mover as três janelas entre painéis compatíveis. O encaixe desabilita os painéis
  encobertos pelo banheiro ou ocupados pela passagem. Ao trocar o encaixe, conservar as janelas
  válidas e pedir nova posição para as afetadas. A confirmação exige três posições distintas e
  válidas.

- Após escolher a configuração, seguir para a definição dos níveis e inserir a planta. Cancelar
  descarta a configuração em andamento. Após salvar, mudanças de encaixe ou de janelas passam pela
  ação existente **Redefinir Casa**.

### Geometria, desenho e persistência

1. **Definir uma geometria compartilhada pela planta, elevações, 3D e PDF.** Representar o corpo de
   **6,10 × 3,00 m** com os **12 pilotis** no perímetro externo de **5,30 × 3,00 m** da página 7.
   Agregar o banheiro de **2,44 × 1,22 m** com quatro apoios próprios, painéis, porta, janela, pia,
   vaso e box, conforme as páginas 31–38. Para os apoios do banheiro, centralizar a referência
   longitudinal de **1,65 m** no piso de **2,44 m**, tratando os recuos indicados de **0,40 m** como
   arredondados.

2. **Integrar painéis, aberturas e coberturas.** Gerar os painéis fechados, de porta, de janela e de
   ajuste, as bandeiras ventiladas e as duas coberturas a partir da mesma configuração. Usar **16
   telhas** na casa principal, conforme o inventário e a seção específica de telhas das páginas 6 e
   25. Para alturas e vãos da casa principal, usar as dimensões visuais da Emergencial como
   referência provisória. Para o banheiro, usar as proporções do manual. Alinhar os pisos e
   representar a passagem interna como esquemática. Identificar no editor e no PDF os detalhes
   esquemáticos e cotar apenas as medidas confirmadas.

3. **Integrar níveis e vistas.** Manter o piloti mestre no corpo principal e usar o mesmo nível de
   piso no banheiro. Permitir informar separadamente o nível dos quatro apoios do módulo. Atualizar
   os resumos de pilotis para contabilizar os 16 apoios. Aplicar o contraventamento automático ao
   corpo principal e derivar a escada da entrada principal. A Resiliente terá uma planta, quatro
   elevações e 3D disponível desde a inserção da planta.

4. **Salvar a configuração junto ao desenho.** Registrar modelo, encaixe e posições das janelas em
   `drawingDocument.house`. Manter `houseType` para Tipo 3 e Tipo 6, e interpretar registros antigos
   já definidos como Emergencial. Validar a configuração completa no editor e na API, preservá-la ao
   reabrir, duplicar e sincronizar o RAC, e evitar que uma versão antiga do app sobrescreva uma
   Resiliente. Na disponibilização, ativar a leitura e a validação do novo formato antes de liberar
   a criação.

### Validação e aceite

- Testar os três encaixes, a passagem interna, a troca de janelas e o bloqueio de combinações
  inválidas. Conferir que a rotação mantém alinhados casa, banheiro, aberturas e apoios.

- Criar, salvar, recarregar e duplicar uma Resiliente. Conferir a mesma configuração na planta, nas
  elevações, no 3D e no PDF, tanto no editor aberto quanto na reconstrução a partir do RAC salvo.
  Verificar o aviso de representação esquemática.

- Executar `pnpm check`, `pnpm test`, `pnpm test:server` e os cenários E2E de inserção, reabertura e
  exportação. Conferir em desktop e em tela móvel. Validar também RACs antigos de ambos os tipos da
  Emergencial e o cancelamento da inserção.

## O que mudou na execução

- **Porta de entrada.** Durante a implementação foi solicitada a escolha do painel da porta. A
  fachada curta continua sendo a posição inicial sugerida. A porta pode ocupar um painel externo
  livre em qualquer das quatro fachadas. A escada e o enquadramento inicial do 3D acompanham essa
  escolha. A primeira entrega definiu a orientação em uma modal própria. A versão atual adota a
  orientação da revisão no [seletor visual](visual-selector-spec.md).

- **Níveis.** A primeira definição da Resiliente percorre os quatro cantos do corpo e os quatro
  apoios do banheiro. A preferência que permite pular a etapa de níveis dos cantos aplica-se à
  Emergencial. A inserção de uma casa já preparada na Análise de Campo reutiliza os níveis salvos.

- **Cobertura.** As 16 telhas do corpo principal são a referência do plano. Na cena 3D, uma
  superfície ondulada por cobertura representa as emendas e a sobreposição. Para consultar o
  quantitativo de peças, a referência continua sendo o inventário do manual.

- **Revisão.** As correções incluíram estender o terreno até além dos apoios do banheiro, alinhar o
  checklist de PDF aos modelos disponíveis e gravar o reinício da Resiliente em uma única alteração.
  Redefinir a casa ou reiniciar o desenho descarta a câmera antiga para enquadrar a entrada da nova
  configuração.

## Evidência da entrega

O commit `cfb401bf` reúne implementação, testes e a regra de vistas. O teste de navegador salvou e
reabriu uma casa com porta lateral, três janelas e banheiro na face oposta. Verificou os 16 apoios,
a cena 3D e os PDFs gerados pelo Canvas e pela listagem. Outro cenário verificou a reabertura depois
de reiniciar e inserir a casa com orientação oposta. [Cenários da
Resiliente](../../../e2e/resilient-house.spec.ts).

Na validação local passaram as checagens de tipos, o lint, o build, os 1.501 testes do cliente e os
24 cenários de navegador da rodada final. Na suíte ampla passaram 210 de 218 cenários de navegador e
73 de 75 testes do servidor. As oito falhas de navegador e as duas de servidor também foram
reproduzidas na versão anterior. O teste dos PDFs usou a captura 3D real com resposta simulada do
serviço de ilustração. A sequência de disponibilização definida no plano permanece uma orientação de
implantação. O registro de execução comprova a entrega local.

## Continuidade após o aceite do mockup

A primeira entrega acima permanece registrada com os três encaixes centrais da época. A evolução
aprovada em 25 de novembro de 2026 prevê seis etapas, dez encaixes candidatos, ajustes móveis e
caimento condicionado pela parede do banheiro. O mockup normal foi publicado para revisão visual.

Para integrar essa evolução, atualizar primeiro a definição compartilhada, as validações de encaixe
e caimento e a geometria derivada. Depois, ligar o seletor aos fluxos do Canvas e da Análise de
Campo. Por fim, validar persistência, reabertura, vistas, 3D e PDF, incluindo a regressão da
Emergencial. Os [critérios de aceite da
integração](visual-selector-spec.md#persistência-e-critérios-de-aceite-da-integração) definem os
cenários e a premissa de ambiente de teste para a Resiliente.

[Requisitos de produto](../PRD-006-moradia-resiliente-18m2.prd.md) · [Desenho da solução
implementada](solution-design.md)
