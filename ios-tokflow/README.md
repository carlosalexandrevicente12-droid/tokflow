# TokFlow iPhone host

Host UIKit para iPhone usando `WKWebView`, com a ponte JavaScript `TokFlowNative` e navegador TikTok interno.

## Arquivos

- `TokFlowApp.swift`: ponto de entrada SwiftUI que apresenta o host UIKit.
- `TokFlowHostViewController.swift`: `WKWebView`, configuração segura, ponte `TokFlowNative` e retorno do som confirmado.
- `TikTokBrowserViewController.swift`: navegador TikTok restrito aos hosts oficiais, botão permanente de retorno e confirmação manual.
- `TokFlowWebContent.html`: tela local mínima que chama a ponte e recebe `tokflow:song-confirmed`.
- `Info.plist`: permissões e política ATS apenas para HTTPS.

## Integração

Inclua estes arquivos em um target iOS 16+ chamado `TokFlow`, com `Info.plist` como arquivo de configuração do target. A URL local é carregada pelo host; o botão “Abrir no TikTok” envia `{ "action": "openTikTok", "url": "..." }` para `TokFlowNative`.

## Evidência e limitações

- Implementação escrita somente dentro de `ios-tokflow`; nenhum arquivo pré-existente foi alterado.
- Não foi possível compilar com Xcode nem testar em iPhone físico neste ambiente Windows. O teste pendente é abrir o target em Xcode, compilar em simulador e validar o fluxo em dispositivo com reserva exclusiva.
- O TikTok pode exigir login, bloquear WebView ou alterar rotas; nesses casos o navegador mostra erro e mantém a URL restrita a HTTPS nos hosts permitidos.
