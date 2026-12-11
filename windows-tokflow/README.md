# TokFlow Windows

Host WPF/.NET 8 com WebView2. A busca e os vídeos do TikTok permanecem no WebView; o shell mantém “Retornar ao TokFlow” e “Cadastro manual”.

Requer Windows, .NET 8 SDK e WebView2 Runtime. O build é `dotnet restore` seguido de `dotnet build`.

O host aceita somente HTTPS, porta padrão e os hosts `tiktok.com`, `www.tiktok.com`, `m.tiktok.com` e `ads.tiktok.com`. Não faz scraping nem publicação.
