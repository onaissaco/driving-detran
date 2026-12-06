---
tags: [contexto, produto, escopo, codex]
autor: Codex
atualizado: 2026-12-06
---

# Drive SP

O usuario pediu um jogo de navegador para praticar o exame pratico de carro do Detran, inspirado em City Car Driving e Driving School 3D. Confirmou Sao Paulo, categoria B, stack TypeScript + React + Three.js e VPS Windows Server. Busca alta fidelidade visual, de conducao e de avaliacao.

Repositorio autorizado: https://github.com/onaissaco/driving-detran.git, branch `main`. Incluir o cerebro nos commits e enviar mudancas concluidas ao GitHub. Contexto persistente neste vault e no repositorio autorizado; consultar somente notas pertinentes.

## Implementacao atual

Jogo inicial funcional com bairro 3D procedural, carro, circuito retangular, transito simplificado, pedestre, PARE, semaforo, limite de velocidade, estacionamento final, tres cameras, manual/automatico, chuva/noite, teclado/touch, voz opcional e historico local. Preparacao do carro precede o inicio formal do cronometro.

Na versao 0.2, a arquitetura foi separada em sistemas de ambiente/PBR, veiculo, audio, pos-processamento, fisica fixa, colisao, trafego e diagnostico. Ha interior e retrovisor ao vivo, pintura com clearcoat, mapas CC0 ate 2K, HDRI, reflexos por probe, SMAA/SSAO/bloom opcionais, sintese sonora original e seis perfis graficos. Consulte [[Renderizacao-e-audio]] e [[Qualidade-0.2-e-profiling]] apenas quando pertinentes.

Nao esta validado como equivalente ao exame real. Faltam trajetos reais, conversoes a esquerda, avaliacao contextual completa, fisica calibrada e modelos de qualidade comercial. Nao afirmar graficos perfeitos, padrao AAA, FPS garantido ou precisao de 100%.

## Consultas direcionadas

- Pesquisa: [[Analise-das-referencias-e-regras-SP]].
- VPS: [[Hospedagem-Windows-Server]].
- Ferramenta: [[Craft-Anything]].
- Codigo: `src/sim.ts`, `src/World.tsx`, `src/App.tsx`, `src/styles.css`.

Assinatura: Codex
