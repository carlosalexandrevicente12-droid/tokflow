# TokFlow — suporte por plataforma

O Radar web chama `TokFlowNative.postMessage({ action: "openTikTok", url })` somente quando um host nativo injeta a ponte. O cadastro retorna por `tokflow:song-confirmed`.

| Plataforma | Estado real no repositório | Busca TikTok completa | Login e áudio |
|---|---|---|---|
| Android | Host nativo com Radar completo e APK de CI | WebView nativo | Depende do TikTok; exige validação manual em aparelho e conta autorizada |
| iPhone | Protótipo UIKit/WKWebView separado; ainda não carrega o Radar completo | Não integrado ao Radar | Não validado em Xcode/iPhone |
| Windows | Protótipo WPF/WebView2 separado; ainda não carrega o Radar completo | Não integrado ao Radar | Não validado em instalação real |
| Web/PWA | Radar estático | Não disponível: TikTok bloqueia a busca completa em iframe | Não abre nova aba nem simula resultados; player oficial de vídeos públicos colados manualmente continua disponível |

## Limites do TikTok e comportamento do produto

- Não existe uma solução web/PWA confiável para colocar a busca completa do TikTok dentro da página sem um host nativo. O Radar não tenta iframe da busca, scraping, proxy, API não documentada ou redirecionamento externo disfarçado.
- Na web/PWA, o botão de pesquisa e os atalhos mostram a limitação no próprio Radar e permanecem na página.
- No Android, o WebView aceita somente hosts TikTok explicitamente permitidos, preserva cookies de primeira parte e mantém cookies de terceiros desativados. Provedores de autenticação externos e CAPTCHAs podem ser bloqueados pelo próprio provedor/TikTok.
- O preview de áudio só toca quando o TikTok disponibiliza o som e o usuário aciona o player. Região, direitos, login e restrições da plataforma podem impedir a reprodução.
- A compilação automatizada não comprova login ou reprodução de um catálogo real. Esses itens exigem teste manual em aparelho Android atualizado e conta autorizada.
- Nenhum host faz scraping, usa API paga, publica conteúdo ou altera configurações do TikTok, Cloudflare ou D1.

## Publicação web

A última execução consultada de `Publicar XAND TREND no GitHub Pages` falhou em `Configurar GitHub Pages` com HTTP 404: o repositório não tem Pages habilitado/configurado para GitHub Actions. O workflow não chegou a preparar nem publicar os arquivos. Para publicar depois do merge, o proprietário precisa abrir **Settings → Pages → Build and deployment → Source: GitHub Actions** e salvar essa configuração. Não é possível corrigir essa configuração de conta pelo PR de código.
