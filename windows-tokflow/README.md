# TokFlow Windows

Host WPF/.NET 8 com WebView2. A busca e os vídeos do TikTok permanecem no WebView; o shell mantém “Retornar ao TokFlow” e “Cadastro manual”.

Requer Windows, .NET 8 SDK e WebView2 Runtime. O build é `dotnet restore` seguido de `dotnet build`.

O host aceita somente HTTPS, porta padrão e os hosts `tiktok.com`, `www.tiktok.com`, `m.tiktok.com` e `ads.tiktok.com`. Não faz scraping nem publicação.

## Descoberta assistida

O host carrega os arquivos locais do Radar em https://tokflow.local/radar-lab.html e usa uma segunda WebView para o TikTok. O retorno não recarrega o Radar. Em uma página de vídeo ou música, use **Guardar som candidato**. O link é transferido à fila local, sem leitura automática do DOM, sem acesso a cookies e sem download. A ponte nativa aceita mensagens somente da origem local. Avalie as três notas editoriais manualmente, prepare o cadastro e confirme os dados antes de salvar. A fila usa uma chave nova, separada do catálogo existente; exporte seu JSON para backup. O navegador pode ser bloqueado por login, CAPTCHA ou restrições do TikTok. A versão web comum não oferece busca interna.

Validação real necessária: iniciar no Radar, buscar, ouvir, guardar um candidato, retornar e reencontrar a fila após reiniciar o app. Confirmar que páginas externas não recebem a ponte nativa. Não há descoberta autônoma nem métricas de tendência nesta etapa.
