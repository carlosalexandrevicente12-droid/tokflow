# XAND Music Radar — MVP

Laboratório gratuito e local para o perfil **@xanndmusic**. O projeto está integrado ao site existente `index.html` sem substituí-lo.

## Como abrir

- Site existente: `index.html`
- Laboratório novo: `radar-lab.html`
- Estilo: `radar-lab.css`
- Lógica: `radar-lab.js`
- Aplicativo Android com WebView nativo: `android-tokflow/`

O workflow `.github/workflows/publicar-site.yml` publica os quatro arquivos no GitHub Pages após commits em `main` (desde que Pages/Actions estejam habilitados no repositório).

## Funções implementadas

1. Pesquisas por estilo, tipo de vocal e região; no app Android TokFlow, a busca real abre em WebView nativo e os resultados não são simulados nem ranqueados pelo Radar.
2. Catálogo local de músicas com título, artista, link do TikTok, gênero e vocal **informados pelo usuário**.
3. Controle de inéditas, em avaliação, já publicadas e descartadas.
4. Análise de áudio da aba compartilhada via **Web Audio API + getDisplayMedia**, sem baixar o vídeo: nível de sinal, porcentagem relativa de energia nos graves e **estimativa** de BPM.
5. Associação manual das medições à música selecionada.
6. Comparação simples de registros com menos de 1.000 visualizações e 1.000 ou mais.
7. Importação/exportação de CSV e JSON; dados guardados em `localStorage` no próprio navegador.

## Análise sem download: procedimento

1. No Chrome ou Edge para desktop, abra a música em uma aba do TikTok.
2. No Radar, cadastre e selecione a música.
3. Clique em **Compartilhar aba com áudio**.
4. Na janela do navegador, escolha a **aba do TikTok** e confirme **Compartilhar áudio da guia**.
5. Reproduza o áudio, aguarde pelo menos 8 segundos e clique em **Salvar medições na música selecionada**.
6. Clique em **Parar análise**.

A ferramenta **não lê a trilha de áudio dos iframes oficiais do TikTok**. O compartilhamento é opcional e explícito; pode não funcionar em navegadores móveis ou quando o navegador não disponibilizar áudio de aba. O vídeo não é gravado, não é enviado a servidor e não há download de arquivos na análise.

### Limitações honestas

- O BPM estimado pode falhar em áudio com ritmo irregular, contratempos ou pouco grave.
- A relação de energia de 40–180 Hz é um indicador relativo, não medição profissional/calibrada.
- Gênero, vocal e emoção continuam manuais: não existe modelo validado nesta versão. A análise WASM mede nível RMS e um índice aproximado de graves de arquivos locais autorizados.
- Não há extração automatizada de tendências, métricas de retenção ou histórico do TikTok; o registro é feito pelo usuário e/ou por importação. O oEmbed consulta exclusivamente URLs públicas conhecidas e pode falhar por CORS ou restrições; o player oficial não garante disponibilidade do som.
- Não há API paga, backend ou GPU.
- A busca completa do TikTok não é incorporável em iframe no navegador web comum. Para manter busca, navegação e reprodução dentro do TokFlow, o host Android usa WebView nativo; iPhone e Windows podem usar os players oficiais de vídeos públicos e o cadastro manual, mas não existe host nativo desses sistemas neste repositório.
- Os dados locais **não sincronizam entre aparelhos**. Use Exportar JSON para fazer uma cópia ou transferir registros.
- Sem dados suficientes, a ferramenta não deduz causa e efeito entre música, vídeo e alcance.

## Navegador interno TokFlow — Android

- [x] O formulário existente de estilo, vocal, referência e termo adicional monta a URL de busca real do TikTok e a envia ao WebView nativo do aplicativo.
- [x] A busca, a navegação até a página do vídeo/som e a reprodução permanecem na mesma instância de WebView. O botão fixo **Voltar ao TokFlow** encerra o navegador e retorna ao Radar.
- [x] O botão **Confirmar e cadastrar este som** aparece no navegador nativo. Ele só aceita páginas de vídeo ou música; título, artista e duração são conferidos e digitados manualmente, sem inferir metadados do criador do vídeo.
- [x] O cadastro exige título, artista, link TikTok e duração inteira de pelo menos 60 segundos. O resultado retorna à página Radar e usa a chave local existente `xand-music-radar-v1`; sem migração nem perda dos registros.
- [x] Não usa iframe para a busca, scraping, API TikTok não documentada, backend ou API paga. O player oficial por URL pública continua disponível como recurso complementar.
- [ ] Host nativo para iPhone (WKWebView) e Windows (WebView2): tecnicamente viável, mas requer projetos e validação/distribuição específicos de cada plataforma. A versão estática não pode fornecer esse comportamento sem contornar o bloqueio de incorporação.

## Evolução — funcionalidades-descoberta

- [x] Descoberta por até dez URLs públicas de vídeos: consulta ao oEmbed oficial e player oficial incorporado, sem interpretar a descrição do vídeo como título da música. Em caso de falha, mostrar indisponibilidade. A busca por termos é encaminhada ao WebView nativo Android; o modo web/iPhone/Windows informa a limitação da busca incorporada. Nenhum ranking ou música é inventado.
- [ ] Descoberta automática por estilo, região ou vocal sem fornecer links: não foi encontrada API pública documentada do Creative Center para isso. A Research API requer aprovação de um projeto elegível, chave e segredo de cliente; sua consulta é de vídeos, não de um catálogo completo de músicas.
- [x] Sugestões de inéditas com evidências: no mínimo dois formatos com três posts distintos e métricas completas em cada. Para sugerir uma faixa, exigir duração de 60–180 s, confirmação manual de disponibilidade no TikTok, gênero e vocal conhecidos e pelo menos três posts do mesmo gênero/vocal em um formato elegível. Ordem por mediana de views/dia, depois engajamento/dia e retenção. Sem evidência suficiente, não sugerir.
- [x] Múltiplos posts vinculados a um áudio: ID do vídeo, URL, data da publicação, data da coleta, formato, descrição visual, visualizações, retenção média (%), curtidas, comentários e compartilhamentos. Um vídeo não pode pertencer a dois áudios. Editar pelo mesmo ID de vídeo; excluir apenas localmente.
- [x] Gráficos com normalização: visualizações/dia e (curtidas + comentários + compartilhamentos)/dia, usando a idade na coleta com mínimo de um dia. Seleção por áudio ou todos. Não são taxas instantâneas nem provas de causalidade.
- [x] Núcleo WebAssembly para medição de áudio local: RMS e índice aproximado de graves; classificação do nível (baixo, médio, alto), não de intensidade perceptual. Arquivos até 40 MB/180 s; decodificação pelo navegador. Nada é enviado.
- [ ] Classificação automática de gênero e vocal: depende de modelo treinado, validado para eletrônica underground e licenciado para execução local. Não inferir gênero/voz a partir apenas de energia ou frequência.
- [ ] Sincronização futura (opcional): não há conexão à conta ou armazenamento de credenciais. Uma eventual integração deverá exigir consentimento explícito, autorização oficial e troca/guarda de tokens fora do frontend público, com revogação e escopos mínimos. O modo estático permanece funcional sem sincronização.

## Fontes oficiais

- https://developers.tiktok.com/docs/en/embed-videos
- https://developers.tiktok.com/docs/en/embed-player
- https://ads.tiktok.com/business/creativecenter/
- https://developers.tiktok.com/docs/en/research-api-get-started
- https://developers.tiktok.com/docs/en/research-api-specs-query-videos
- https://developers.tiktok.com/docs/en/display-api-get-started

## Dados e compatibilidade

A chave local existente permanece `xand-music-radar-v1`; registros antigos continuam válidos. Novos campos opcionais `duration`, `verifiedTikTok` e `posts` são incluídos no JSON; CSV carrega os posts em uma célula JSON. Importações ignoram músicas duplicadas (não mesclam automaticamente). Faça backup JSON antes de importar ou excluir. A comparação histórica de menos de 1.000 / 1.000+ continua independente dos novos posts.

O deploy existente continua copiando os mesmos quatro arquivos; nenhuma dependência adicional, backend ou ferramenta do Lovable é utilizada. A migração para React/Lovable da versão anterior fica fora de escopo.

## Como testar

1. Rode `node tests/radar.test.cjs` na raiz (Node.js, sem instalar dependências). São testes com dados sintéticos isolados e DOM simulado, não dados reais.
2. Para o aplicativo, abra o workflow **Validar TokFlow Android** no GitHub Actions, baixe o artefato `tokflow-debug-apk` e instale o APK de depuração em um Android compatível. O build copia automaticamente os arquivos atuais do Radar para os assets do aplicativo.
3. Sirva a pasta local por HTTP em localhost, por exemplo `python -m http.server 8000`, e abra `http://localhost:8000/radar-lab.html`. A captura da aba exige navegador compatível e contexto seguro.
4. No app TokFlow, selecione estilo, vocal e referência e toque em **Pesquisar dentro do TokFlow**. Confirme que a busca abre no WebView, toque em um resultado, reproduza o som e use **Voltar ao TokFlow** para retornar. Na página do vídeo/som, teste o cadastro com 59 segundos (deve ser recusado) e com 60 segundos ou mais (deve ser aceito).
5. Cole um link público completo na descoberta. Confira o player e os metadados quando o TikTok os permitir. Teste URL inválida, repetida e vídeo indisponível.
6. Cadastre uma faixa inédita, informe gênero/vocal e confirme manualmente duração de pelo menos 60 s e disponibilidade no TikTok. Cadastre seis posts reais em dois formatos, três por formato, com métricas e datas completas. Verifique a mensagem de insuficiência antes do mínimo e a razão da sugestão após o mínimo quando houver afinidade comprovada pelos registros.
7. Cadastre dois posts do mesmo áudio; compare barras, altere a data da coleta e confira os valores. Edite pelo ID original, exporte JSON e CSV e importe em outro perfil de navegador para testar a transferência sem tocar nos dados reais.
8. Selecione um arquivo de áudio autorizado, clique em analisar e confira duração, nível e índice de graves; gênero e vocal devem permanecer indeterminados. Teste novamente a captura da aba, exportação/importação e os links da versão anterior.

*Não expor arquivos de áudio, identificadores privados ou segredos em um repositório público.*

## Pesquisa e testes por data

O painel usa medições da Biblioteca ou de arquivo CSV/JSON. O modelo informa
as colunas: URL oficial do post (link completo), publicação, coleta, fonte,
ID opcional do som, nome e contagens. Campos de contagem vazios ficam
indisponíveis; zero é aceito apenas quando informado. Duplicatas de vídeo/data
de coleta são ignoradas. Nada é coletado automaticamente, enviado ou publicado.

A data de referência usa o fuso de Brasília e define três recortes exclusivos,
contando hoje como primeiro dia. O top 10 soma a última observação elegível de
cada vídeo. Não mede ganho de interações durante o recorte. Os detalhes mostram
links, fontes e datas. A referência do som é o ID numérico informado na fonte,
nunca só o título. O rastreador conta perfis distintos da amostra.

Para o comparativo de @xanndmusic, informe data e hora com fuso explícito, por
exemplo `2026-01-05T18:00:00-03:00`, para publicação e coleta. O painel aceita
23–25 h, escolhe por vídeo a coleta mais próxima de 24 h e compara o post mais
recente com a mediana dos anteriores. O marcador local estima mudanças na energia
de graves; a detecção de vocal e a confirmação do drop são feitas ao ouvir.
Os pontos podem ser exportados em JSON sem exportar o áudio.


## Curadoria de faixas

Em **Pesquisa e testes → Curadoria de faixas**, classifique o post e descarte conteúdo que não é sobre a faixa e reposts. Após ouvir, registre vocal, grave, estilo e BPM (118–126); sem escuta, o status é pendente. O Radar agrupa pelo ID exato do som, mostra compartilhamentos e salvamentos por mil views e procura repetição do desempenho em pelo menos dois perfis. A régua experimental é 2× a mediana de compartilhamentos de ao menos três outros posts musicais independentes do mesmo perfil, com idade à coleta de ±4 dias e sem o mesmo som. Sem base suficiente, um som com áudio adequado fica em observação. Tudo é local; não há coleta, publicação ou aprovação automática.
