# TokFlow — correção de acesso (HTTP 406, sincronização e laboratório)

Diagnóstico de 25/12/2026, somente leitura, sem postar nada e sem expor segredos.

## O que foi provado

O TokFlow publicado em `https://musicxandanalytics.lovable.app/` **não é** este
repositório. A página de login (TanStack Start, projeto Lovable) abre, após a
senha, um iframe `/dj-studio/index.html` com `allow="autoplay; fullscreen;
display-capture"`. Os módulos publicados (`app-bootstrap.js`,
`tokflow-cloud-jobs.js`, `sync-ui.js`, `memory-ui.js`, `radar-lab.js` de
28 KB) não existem neste repositório, que guarda o Radar estático
(`radar-lab.js` de 67 KB), os hosts Android/iPhone/Windows e a documentação.
O `RADAR-ROADMAP.md` já dizia: "A migração para React/Lovable da versão
anterior fica fora de escopo."

Consequência prática: **corrigir o servidor publicado não se faz por PR neste
repositório**. A correção do servidor tem que ser aplicada no projeto Lovable
(que guarda as rotas `/api/*` e o D1). Este documento deixa a correção pronta
para colar lá, com a causa de cada defeito.

## Defeito 1 — HTTP 406 na fila e nos dispositivos

Evidência:

- O front publicado chama `GET /api/tokflow/jobs` e
  `GET /api/tokflow/devices` com `accept: application/json`,
  `credentials: 'same-origin'` e `cache: 'no-store'` — cabeçalhos corretos
  (lido em `tokflow-cloud-jobs.js` publicado).
- Sem sessão, as duas rotas respondem `401 {"error":"authentication_required"}`
  (reproduzido em 25/12), igual a `/api/memory/records`,
  `/api/tiktok/status` e `/api/ops/tiktok-schedule`. A autenticação está
  antes do erro.
- Com sessão, só jobs/devices retornam 406; a memória D1
  (`/api/memory/records`, 166 fichas) funciona na mesma sessão. Logo não é
  login, não é Accept do navegador e não é o D1 inteiro: é específico das
  rotas `/api/tokflow/*`.
- O próprio front já prevê os erros `tokflow_jobs_migration_required` e
  `tokflow_device_migration_required`, com a mensagem "Fila ainda não
  habilitada no D1: backup e migração controlada são necessários." Essa
  mensagem nunca aparece; aparece o genérico "Servidor TokFlow indisponível
  (HTTP 406)".

Causa raiz (a confirmar no servidor, única que fecha com a evidência): as
tabelas da fila/dispositivos/pareamentos não foram migradas no D1, ou o
handler das rotas `/api/tokflow/*` devolve 406 quando a consulta falha, em
vez de devolver o erro de migração que o front já sabe mostrar. A fila nunca
funcionou (406 repetido desde 15/12), o que combina com migração nunca
aplicada, não com falha temporária.

### Correção no servidor (Lovable)

1. Criar as tabelas no D1 (migração idempotente, com backup antes):

```sql
CREATE TABLE IF NOT EXISTS tokflow_jobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('catalog_scan','sound_lookup')),
  tab TEXT,
  sound_url TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at INTEGER NOT NULL,
  claimed_by_device TEXT,
  reported_device TEXT,
  result TEXT,
  observation_text TEXT
);
CREATE TABLE IF NOT EXISTS tokflow_devices (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  platform TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  last_seen_ms INTEGER,
  revoked_ms INTEGER
);
CREATE TABLE IF NOT EXISTS tokflow_pairings (
  code_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
```

   Ajustar nomes de colunas aos que o handler já usa; o front espera jobs com
   `id, kind, tab, soundUrl, status, createdAt, reportedDevice,
   claimedByDevice, result, observation.text` e devices com
   `id, label, platform, last_seen_ms, revoked_ms`.

2. No handler de `/api/tokflow/*`, quando a tabela não existir, responder
   `503 {"error":"tokflow_jobs_migration_required"}` (ou
   `tokflow_device_migration_required`), nunca 406 genérico. Erro inesperado
   deve ser 500 com `error` nomeado, para o front mostrar a causa real.
3. Não fazer negociação de conteúdo que rejeite `accept: application/json`.

### Prompt pronto para colar no Lovable

> No projeto TokFlow publicado, as rotas GET /api/tokflow/jobs e
> GET /api/tokflow/devices retornam HTTP 406 com sessão válida, enquanto
> /api/memory/records funciona na mesma sessão e sem sessão todas retornam
> 401 authentication_required. Corrija: (1) crie no D1, com backup antes e
> migração idempotente, as tabelas tokflow_jobs, tokflow_devices e
> tokflow_pairings com as colunas que os handlers já esperam; (2) se a tabela
> faltar, responda 503 com error tokflow_jobs_migration_required ou
> tokflow_device_migration_required, que o front já trata, nunca 406
> genérico; (3) não rejeite accept: application/json. Não altere login,
> memória D1, sincronização TikTok nem dados existentes. Depois de publicar,
> confirme GET /api/tokflow/jobs e /api/tokflow/devices retornando 200 com
> sessão e 401 sem sessão.

## Defeito 2 — Sincronização TikTok "não autorizada"

Não é defeito de código do front: `sync-ui.js` publicado consulta
`GET /api/tiktok/status`; com `authorization: 'authorization_required'` ele
mostra "Sessão TikTok não autorizada", desabilita "Sincronizar agora"
(`ready = configured && connected`) e exibe o formulário de conexão
(`POST /api/tiktok/connect` com código de ativação do sistema, que não é a
senha do TikTok). Ou seja: a API está configurada, falta a autorização OAuth
da conta. Só o Alexandre pode fazer, uma vez:

1. Abrir o TokFlow, entrar com a senha de acesso.
2. Ir à seção Sincronização TikTok.
3. Digitar o código de ativação do sistema no campo indicado e clicar em
   conectar/autorizar.
4. Na tela do TikTok, autorizar a conta @xanndmusic com os escopos pedidos
   (perfil básico e lista de vídeos: `user.info.basic`, `video.list`).
5. Voltar ao TokFlow e conferir "Autorização concedida"; só então
   "Sincronizar agora" habilita.

Ninguém deve digitar a senha do TikTok no TokFlow; o código de ativação é do
sistema e a autorização acontece na tela oficial do TikTok.

## Defeito 3 — Laboratório de som: "Permission denied"

O código publicado e o deste repositório chamam
`navigator.mediaDevices.getDisplayMedia({video:true, audio:{...}})` e mostram
"Não foi possível iniciar: " + mensagem do navegador. "Permission denied" é o
`NotAllowedError` do navegador quando o compartilhamento de aba é negado ou
não pode ser concedido naquela rota (navegador automatizado/nuvem, sem pessoa
para escolher a aba e marcar "Compartilhar áudio da guia"). O iframe já tem
`allow="display-capture"`, então não falta permissão declarada na página.

Correção de uso (sem código): abrir o TokFlow no Chrome ou Edge do
computador, abrir a música numa aba do TikTok, no Laboratório clicar em
"Compartilhar aba com áudio", escolher a aba do TikTok e marcar
"Compartilhar áudio da guia". Em navegador de celular ou automatizado, a
captura de aba com áudio não é concedida.

Melhoria de código recomendada (front): mapear `NotAllowedError` para uma
mensagem em português simples com esse passo a passo, em vez de mostrar
"Permission denied" cru. O Laboratório também não detecta vocal/gênero
automaticamente; ele mede BPM estimado e energia nos graves.

## Defeito 4 — Radar abre busca externa

Comportamento conhecido e documentado: na web comum o TikTok bloqueia iframe
(X-Frame-Options), então o Radar abre a busca real do TikTok em nova aba e
não traz ficha/usos para dentro. A busca interna existe nos hosts nativos
deste repositório (Android WebView, iPhone WKWebView, Windows WebView2), com
botão "Voltar ao TokFlow" e cadastro manual do som (título, artista e
duração ≥ 60 s conferidos pela pessoa). Não há API pública documentada do
Creative Center para busca automática por estilo; inventar ficha a partir da
legenda violaria a regra de não inventar dados.

## O que este PR não faz

- Não altera o servidor publicado (código fora deste repositório).
- Não cria pedido na fila, não pareia aparelho, não posta nada.
- Não roda build/testes do clone local nesta entrega; validar no CI do
  repositório e, no servidor, pelos GETs 200/401 descritos acima.
