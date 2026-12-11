# TokFlow — suporte por plataforma

O Radar compartilha o contrato `TokFlowNative.postMessage({ action: "openTikTok", url })` e recebe o cadastro por `tokflow:song-confirmed`.

| Plataforma | Host | Busca interna | Player oficial | Cadastro >=60s |
|---|---|---:|---:|---:|
| Android | `android-tokflow` / WebView | Sim | Sim, sujeito ao TikTok | Sim |
| iPhone | `ios-tokflow` / WKWebView | Sim, sujeito a login/CAPTCHA | Sim | Sim |
| Windows | `windows-tokflow` / WebView2 | Sim, sujeito ao TikTok | Sim | Sim |
| Web comum | navegador | Não: iframe é bloqueado pelo TikTok | Vídeos públicos | Manual |

Nenhum host faz scraping, usa API paga, publica conteúdo ou altera configurações do TikTok, Cloudflare ou D1. A disponibilidade do áudio, login, CAPTCHA e restrições regionais continuam sob controle do TikTok.
