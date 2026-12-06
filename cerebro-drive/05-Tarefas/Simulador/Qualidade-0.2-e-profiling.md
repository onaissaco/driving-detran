---
tags: [validacao, profiling, graficos, audio, versao-0-2, codex]
autor: Codex
atualizado: 2026-12-06
---

# Qualidade 0.2 e profiling

## Pedido

O usuario forneceu duas imagens de jogos de corrida como referencia visual e um pedido extenso de melhorias graficas, sonoras, fisicas, qualidade adaptativa e diagnostico, preservando o jogo. As imagens nao foram incorporadas ao jogo; nao houve copia de marcas, modelos ou arquivos desses jogos.

## Medicoes observadas

Instrumentacao local no Chrome. Os valores abaixo sao amostras de desenvolvimento em condicoes diferentes, com variacoes de foco/oclusao, recompilacao e concorrencia de outros aplicativos. **Nao sao um benchmark comparativo controlado nem validam as metas de 30/60/120 FPS.**

| Amostra | Resolucao interna | CPU de submissao | GPU via timer query | Draw calls | Triangulos | Heap JS |
| --- | --- | --- | --- | --- | --- | --- |
| Antes, cena parada, 240 frames | 1920 x 889 | 2,91 ms | Nao medido | 106 | 91.440 | 59 MB |
| Nova cena, automatico, 33 frames | 960 x 444 | 4,86 ms | 8,90 ms | 201 | 77.880 | 53 MB |
| Novo cockpit, espelho e cena ativa | 960 x 444 | 15,77 ms | 16,25 ms | 399 | 184.544 | 93 MB |
| Cinematografico, producao, 27 frames | 2880 x 1417 | 75,52 ms | 54,56 ms | 625 | 229.052 | 33 MB |

A amostra antiga indicou 69 FPS e percentil 99 de 44 FPS; novas amostras variaram muito, inclusive RAF em torno de um segundo e stalls durante preparacao de recursos. Nao publicar uma porcentagem de ganho com base nesses numeros. O contador novo inclui os passes adicionais (espelho/probe/pos-processamento), conforme o frame amostrado. A definicao atual de 1% low usa a media dos tempos do pior 1% da janela de ate 240 frames; a coleta inicial usou somente o percentil.

Estimativas de VRAM observadas: cerca de 82 MB na amostra automatica e 450 MB no Cinematografico. Sao estimativas por buffers/texturas/targets, nao medidas do driver. O perfil Cinematografico foi pesado no dispositivo de teste e nao deve ser recomendado automaticamente.

## Gargalos tratados

- Mapas iguais carregados por cada cor de fachada: passaram a compartilhar a mesma textura por material/filtro/resolucao.
- Sombra de cena parada recalculada em todos os frames: reaproveitamento, com atualizacao limitada durante movimento.
- Vetores de camera alocados todo frame: reutilizados.
- Fisica com subpassos variaveis: acumulador fixo de 120 Hz e interpolacao visual.
- Modelos distantes com todos os detalhes: LOD; geometria estatica agrupada por material e setor para manter culling.
- Antialiasing duplicado: retirado MSAA simultaneo ao SMAA.
- Carregamento inicial de shaders/efeitos: materiais assincronos, precompilacao e chunk de pos-processamento sob demanda.
- Inicializacao duplicada dos recursos em StrictMode: inicializacao adiada cancelavel evita montar o primeiro contexto descartado.
- Ajuste automatico enganado por limitacoes externas: considera foco e indicios de agendamento; o diagnostico alerta sobre amostras sem foco. Foco do DOM nao garante janela desoculta no Windows.

## Validacoes

15 testes passaram: continuidade do trafego, equivalencia da fisica a 30/60/144 Hz, recuperacao limitada apos stall, SAT, limites de qualidade automatica e os dez cenarios de avaliacao/controles anteriores.

Observados no Chrome: cenario PBR, carro, mudanca de perfis, preparo e inicio da sessao, cockpit com retrovisor mostrando a cena traseira e sinal RMS de audio (aproximadamente 0,0095 com motor). O RMS valida geracao de sinal, nao fidelidade perceptiva do som. A tecla H foi acionada; nao houve avaliacao auditiva humana.

Build de producao aberto e perfil Cinematografico selecionado: configuracao exibiu 2048 px, reflexos 256 px, sombras 4096 px, SMAA, SSAO e bloom. Cena renderizou; nao foram observados erros de console nessa sessao. A resposta ao aplicar perfis pesados teve atrasos, reforcando a necessidade de usar automatico/medio em dispositivos modestos.

Emulacao de viewport 390x844: cenario de chuva renderizado, pedais separados do painel, engrenagem acessivel, opcoes graficas com rolagem e abertura do diagnostico sem teclado observadas. Viewport restaurado depois do teste. Isso nao substitui teste em um celular fisico.

Cenario noturno renderizado em producao, com iluminacao de postes, farois iluminando a pista e lanternas. Intensidade em candela e atenuacao inversa ao quadrado ajustadas; cone inclinado para a pista e bloom reduzido para limitar excesso de brilho.

Nao executados: bateria controlada em dispositivos intermediarios/modestos, validacao auditiva humana, medicao precisa de VRAM, uso prolongado para certificar ausencia de leaks, teste real na VPS/IIS ou homologacao da fisica por instrutor. Sem garantia de FPS, padrao AAA ou fotorrealismo. Decisoes e limites em [[Renderizacao-e-audio]].

Assinatura: Codex
