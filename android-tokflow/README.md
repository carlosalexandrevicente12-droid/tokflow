# TokFlow — navegador interno Android

Aplicativo Android leve que hospeda o Radar estático e abre buscas reais do TikTok em um WebView nativo.

## Fluxo

1. O aplicativo carrega radar-lab.html, radar-lab.css e radar-lab.js diretamente dos arquivos do repositório, usando WebViewAssetLoader.
2. O formulário de estilo, vocal, referência e termo adicional monta a URL real de busca do TikTok.
3. O WebView nativo abre a busca. Os resultados e a página do vídeo/som permanecem na mesma tela.
4. A barra superior mantém Voltar ao TokFlow disponível durante toda a navegação.
5. Em uma página de vídeo ou música, o botão Confirmar e cadastrar este som solicita título, artista e duração conferidos manualmente. Durações abaixo de 60 segundos são recusadas.
6. O resultado retorna à tela Radar e é salvo na biblioteca local existente (xand-music-radar-v1).

## Segurança e limites

- Não usa iframe para a busca do TikTok, scraping, API não documentada, backend ou API paga.
- A ponte JavaScript usa WebViewCompat.addWebMessageListener limitada à origem local appassets.androidplatform.net; não é exposta ao WebView do TikTok.
- A navegação do navegador interno fica restrita a https://*.tiktok.com.
- Nenhuma publicação é feita pelo aplicativo.
- Título, artista e duração são informados pelo usuário após conferência no TikTok. O criador do vídeo não é tratado automaticamente como artista.
- A biblioteca fica no armazenamento local do WebView do aparelho e não sincroniza com o navegador desktop.
- O navegador web comum não consegue criar um WebView nativo nem incorporar a busca do TikTok; nessa situação, a interface explica a limitação e não abre outra aba.
- A captura de áudio de aba (getDisplayMedia) pode não estar disponível no Android WebView; a análise de áudio permanece utilizável em navegadores compatíveis.

## Build

O workflow Validar TokFlow Android executa os testes web, compila assembleDebug e publica o APK como artefato tokflow-debug-apk. Os assets web são copiados automaticamente durante o preBuild, diretamente da raiz do repositório.
