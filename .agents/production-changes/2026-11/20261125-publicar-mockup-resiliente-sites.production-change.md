---
title: "Publicação do mockup da Resiliente no ChatGPT Sites"
status: concluído
post_execution_audit: true
environment: prod
executed_at: "2026-11-25T13:27:59-03:00"
authorized_by: "Solicitação explícita no chat de 25/11/2026"
executor: "Codex via ChatGPT Sites"
---

# Publicação do mockup da Resiliente

## Resumo

- Publicar o HTML fornecido da Resiliente de 18 m² no ChatGPT Sites, com acesso sem login e preservação do sandbox e da CSP.
- Escopo limitado ao novo projeto `seletor-resiliente-18m2` e ao repositório de hospedagem desse Site.
- Janela observada das 13h23 às 13h28, no horário de São Paulo.

## Pré-classificação e autorização

- Classificação pré-ação `Prod/state-changing`. A publicação altera o conteúdo servido pelo ChatGPT Sites. A alteração de acesso torna o conteúdo público.
- O usuário pediu a publicação em produção do anexo exato e a criação do projeto caso não houvesse um vinculado ao chat. O contexto imediatamente anterior definiu acesso externo sem autenticação.
- A listagem no Sites não encontrou um projeto vinculado ao chat. O novo projeto confirmou disponibilidade do modo público.
- Validar a URL sem sessão e comparar o corpo ao original. Em caso de bloqueio ou divergência, interromper a promoção até diagnosticar a causa.

## Mudança executada

- Criado o projeto `seletor-resiliente-18m2`. A versão 1 foi publicada com acesso de proprietário, seguida da mudança para a audiência pública.
- A hospedagem inseriu um script no HTML entregue pelas versões estáticas 1 e 2. A versão 2 testou um cabeçalho por arquivo de configuração estática, que não chegou à resposta.
- A versão 3 passou a servir os bytes do anexo com um Worker e o cabeçalho de entrega `Cache-Control` com a diretiva `no-transform`. O iframe e a CSP continuaram nos bytes originais.
- O código do aplicativo RAC fica fora do projeto de hospedagem.

## Evidência e validação

- O estado inicial do projeto recém-criado era privado e sem URL publicada.
- O Sites informou publicação concluída para a versão 3 e audiência pública na revisão 2.
- Produção: https://seletor-resiliente-18m2.acousticstork4.chatgpt.site
- Commit da fonte de hospedagem da versão 3: `0432e485b34f854156a5a828af62e5a14672788f`.
- A requisição HTTPS sem sessão recebeu HTTP 200 com conteúdo HTML. A comparação byte a byte com o anexo passou.
- SHA-256 do anexo e do corpo servido: `74444b9274b731e38792572b773645c9539c9f86687d956abf62e44ecd68977f`.
- A validação comprova entrega e integridade do HTML. Não houve regressão de bytes entre o anexo e a resposta final.

## Risco e reversão

- Qualquer pessoa com a URL pode abrir a visualização. Se houver necessidade de suspender a exposição, restringir o acesso ao proprietário pela configuração do Site.
- O Sites reteve as versões 1 e 2. Essas versões não servem como reversão equivalente ao requisito de igualdade de bytes, devido à modificação observada no tráfego HTML.
- Reversão não aplicada. A publicação final passou nas verificações de acesso e integridade.
