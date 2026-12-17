# Tarô com Tai: revisão de interface

O botão de escolher a leitura ficava abaixo da primeira tela no computador. A nova composição coloca título, ação e ilustração lado a lado, mantém o roxo e o dourado originais e reorganiza planos, formulários e histórico.

## Arquivos

- `index.html`: composição da entrada e carregamento dos estilos exclusivos do cliente; mesmos IDs, formulários, destinos e scripts.
- `editorial.css`, `tokens.css`, `base.css`: sistema visual Hallmark, responsividade, foco e redução de movimento.
- `client.js`: rótulo do botão de continuar e transição visual da entrada. Usa a mesma função de navegação; remove a expansão por tamanho no fallback sem View Transitions.
- `tests/design-flow.cjs`: regressão em navegador com APIs interceptadas.
- `.gitignore`: exclui capturas e registros locais da ferramenta.

Arquivos administrativos, configuração, SQL, endpoints e imagem original não foram alterados. A página do cliente passa a carregar apenas o novo CSS; os estilos anteriores continuam disponíveis no repositório e no painel administrativo.

## Verificação

- Chromium em 320, 390, 768, 1280 e 1920 pixels.
- Ação inicial visível, preços de R$ 10, R$ 15 e R$ 20, escolha do plano, telas de autenticação, recuperação e cadastro, falha simulada de pagamento e nova tentativa, perguntas após pagamento simulado, rascunho, revisão, edição, envio, filtros e respostas do histórico, perfil e navegação sem View Transitions.
- Teclado e conteúdo com JavaScript desativado.
- Sem imagens quebradas, erros JavaScript ou rolagem horizontal nos fluxos testados.
- Comparação do HTML: preservados 75 IDs, nove campos, 15 botões com destino de navegação e dois scripts.
- Hallmark: análise estática de `index.html` e `editorial.css` sem falhas; render de `editorial.css` e URL local sem falhas, reflexos ou avisos. A comparação `--kept` em etapas separadas avisa que a origem não incluída naquela etapa não foi comparada; o inventário do HTML e os testes em navegador cobrem esses itens.
- Revisão visual independente: corrigida a sobreposição inicial da barra inferior e removida sua transparência.

Os testes usam dados fictícios e interceptam as chamadas antes de chegarem ao serviço. Não validam cobranças reais, entrega de e-mails nem respostas reais da Tai. Nenhuma conta, leitura ou transação real foi criada.

Para repetir: Node com Playwright e Chromium instalado em `/usr/bin/chromium`; servir a pasta via HTTP local e executar `TEST_URL=http://127.0.0.1:3000 node tests/design-flow.cjs`.

## Texto

Os valores, descrições dos planos e textos de consentimento e privacidade são os originais. Ajustes de apresentação: título inteiro em fonte romana, retirada de setas decorativas, `Continuar por R$ …`, `Entrar para ver leituras` e pontuação do rodapé da oferta. Removidas as chamadas redundantes `Um momento para você`, `Simples, do início ao fim` e `01 / Sua escolha`.

Foi usada somente a ilustração existente. Novas imagens, depoimentos e métricas não foram inventados. Um arquivo maior da mesma ilustração permitiria mais nitidez em telas de alta densidade.
