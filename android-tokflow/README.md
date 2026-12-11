# TokFlow — navegador interno Android

Aplicativo Android que hospeda o Radar existente e abre buscas reais do TikTok em um WebView nativo. O Radar web é copiado diretamente do repositório durante o build.

## Fluxo

1. O app carrega `radar-lab.html`, `radar-lab.css` e `radar-lab.js` usando `WebViewAssetLoader`.
2. Estilo, vocal, referência e termo adicional são enviados como termos da busca real do TikTok; não são filtros oficiais.
3. A busca e os resultados abrem no WebView nativo. Ao tocar em um vídeo/som, a página continua no mesmo navegador.
4. A barra superior mantém **Voltar ao TokFlow** visível.
5. Na página do vídeo/som, **Confirmar e cadastrar este som** solicita título, artista e duração conferidos manualmente. Duração inteira abaixo de 60 segundos é recusada.
6. O cadastro retorna à biblioteca local existente (`xand-music-radar-v1`), sem migração dos dados.

## Login, áudio e segurança

- Cookies de primeira parte são aceitos e sincronizados com `CookieManager.flush()` ao pausar o navegador, para preservar a sessão TikTok.
- Cookies de terceiros continuam desativados. Login por telefone/e-mail do próprio TikTok é o caminho suportado pelo host. Provedores externos, como Google/Apple, podem recusar autenticação em WebView e são bloqueados; não há abertura externa nem tentativa de contornar a política do provedor.
- A allowlist de navegação é exata e inclui os hosts TikTok do site e os hosts de primeira parte usados pelas rotas de autenticação. Domínios parecidos e portas personalizadas não são aceitos.
- JavaScript e DOM Storage estão habilitados para o site TikTok. Pop-ups iniciados por gesto do usuário são redirecionados para a WebView principal; não criam uma segunda janela.
- Reprodução de mídia exige ação explícita do usuário (`setMediaPlaybackRequiresUserGesture(true)`); toque no player inicia o preview quando o TikTok disponibiliza o áudio.
- O status informa a versão instalada do Android System WebView e mostra erros HTTP 401/403/429, falhas de rede e redirecionamentos externos bloqueados.
- CAPTCHA, verificações, restrições regionais, direitos autorais e decisões do TikTok continuam sob controle do TikTok. Não há bypass.
- Não usa iframe para a busca, scraping, API não documentada, backend, API paga ou publicação automática.
- A versão web/PWA não consegue incorporar a busca completa do TikTok. Ela informa a limitação e não abre outra aba. Players oficiais de vídeos públicos colados manualmente continuam sendo um recurso separado.

## Teste em aparelho Android

1. Atualize **Android System WebView** pela Play Store e instale o APK `tokflow-debug-apk` do workflow **Validar TokFlow Android**.
2. Abra o TokFlow e pesquise por estilo, vocal e referência. Confirme que a busca real aparece dentro do app.
3. Se o TikTok solicitar login, teste com telefone/e-mail do próprio TikTok. Confirme se a sessão permanece após voltar ao Radar e abrir a busca novamente.
4. Toque em um resultado, abra a página do vídeo/som e toque no player. Confirme que o áudio toca sem sair do TokFlow.
5. Toque em **Confirmar e cadastrar este som**. Tente 59 segundos (deve recusar) e depois 60 segundos (deve aceitar); informe título e artista conferidos no TikTok.
6. Use **Voltar ao TokFlow** e confira a biblioteca.

A compilação e os testes automatizados não substituem este teste real. Sem um aparelho e uma conta TikTok autorizada nesta execução, login, CAPTCHA e reprodução do catálogo real não podem ser declarados aprovados.

## Build

O workflow GitHub Actions executa os testes web e compila `assembleDebug`. O APK é publicado como artefato `tokflow-debug-apk` por 14 dias.
