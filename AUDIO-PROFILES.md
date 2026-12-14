# TokFlow — perfis sonoros XAND e teste cego

## Objetivo

Comparar o áudio com a direção sonora do XAND Music antes de cadastrar uma música como candidata. A implementação roda localmente no navegador, sem backend, API paga, upload ou armazenamento dos arquivos de áudio.

## Perfis padrão

Os perfis são **heurísticas iniciais**, não modelos treinados. Os intervalos abaixo são parâmetros de triagem e precisam ser calibrados com os áudios reais das referências.

| Perfil | BPM de referência | Direção |
|---|---:|---|
| XAND Night Drive (padrão) | 118–126 | atmosfera noturna, grave profundo/rolante, energia controlada e progressão gradual |
| Ethereal Vocal | 118–124 | base melodic/deep e vocal suave ou emocional |
| Rolling Deep Groove | 120–126 | kick firme, rolling bass e groove constante |
| Hypnotic Instrumental | 118–126 | textura escura, grave sustentado e ausência de vocal dominante |

A compatibilidade acústica combina BPM, proporção aproximada de graves e subgraves, centroide espectral, densidade de ataques e diferença de energia entre o primeiro e o último terço. A nota é normalizada pelos indicadores disponíveis; a cobertura abaixo de 65% resulta em **inconclusivo**.

A nota não é probabilidade de aprovação, reconhecimento de gênero nem previsão de visualizações. Nenhuma faixa é aprovada automaticamente.

## Limites explícitos

- Vocal, letra, gênero, atualidade da produção, qualidade artística e sensação de groove não são reconhecidos automaticamente.
- O campo de vocal é uma avaliação manual separada e não entra na nota acústica.
- BPM é estimado pelo envelope de energia e pode errar em síncopes, half-time/double-time e intros sem batida.
- Bandas e brilho são aproximações calculadas com filtros passa-baixa de primeira ordem e centros de banda; não substituem análise de áudio profissional.
- Os limites foram definidos como ponto de partida a partir da descrição editorial, não de medições dos três sons aprovados. Não usar a nota como prova de que uma música é melodic techno/deep house ou de que a produção é atual.

## Referências para o teste cego

Rótulos informados pelo Alexandre:

**Aprovadas**
- Soft Breath — DJ DEMON
- ORDA
- Ongky.1

**Reprovadas**
- Out Of My Body
- Wanna Make Love
- The Light
- Leave You There
- Welcome To The Opera
- Breathe In
- Higher Power
- Half Light
- Hollow
- Explore Your Future

## Como executar o teste cego real

1. Obtenha trechos de áudio que você tem autorização para analisar; não use download ou extração não autorizada de vídeos do TikTok.
2. Abra o Laboratório de Som no TokFlow e escolha o perfil que será avaliado (padrão: XAND Night Drive).
3. Selecione exatamente 13 arquivos, um para cada referência. Cada arquivo deve ter 60–180 segundos e até 40 MB; o conjunto tem limite de 180 MB.
4. Associe cada arquivo ao nome correto. A interface não mostra o rótulo aprovado/reprovado.
5. Execute a análise. O classificador recebe apenas IDs anônimos e vetores acústicos; o mapa de rótulos fica separado.
6. Revise as previsões sem revelar o gabarito. Depois clique em **Revelar gabarito** para ver matriz de confusão, precisão, recall, acurácia e cobertura.
7. Se os limites forem ajustados depois de ver o gabarito, o resultado deixa de ser validação cega independente. Separe novas músicas para validar a versão calibrada.

Os arquivos são decodificados sequencialmente em memória. O TokFlow não envia, grava, exporta nem persiste os arquivos de áudio; só exibe as previsões enquanto a página está aberta.

## Interpretação

- **Falso positivo:** uma música rejeitada é marcada como compatível. É o erro mais perigoso para evitar repetir o lote de dez músicas rejeitadas.
- **Falso negativo:** uma referência aprovada é marcada como fora do perfil.
- **Inconclusivo:** cobertura de características insuficiente; não deve ser convertido em aprovação ou rejeição.
- A amostra de 3 aprovadas e 10 rejeitadas é pequena e desequilibrada. A acurácia isolada pode enganar; observe especialmente falsos positivos, recall das aprovadas e cobertura.

## Testes automatizados

`node tests/radar.test.cjs` testa os perfis, extração em sinais sintéticos, faixa de BPM, separação dos rótulos e matriz de confusão sintética. `node tests/radar.browser.cjs` testa a presença dos perfis, a análise local e o layout no Chromium.

Esses testes validam a implementação e o protocolo, **não** comprovam que o detector separa as 13 músicas reais. A validação musical real só existe depois de carregar os trechos autorizados no teste cego da interface.
