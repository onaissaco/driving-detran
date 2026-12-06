---
tags: [tarefas, validacao, simulador, codex]
autor: Codex
atualizado: 2026-12-06
---

# Validacao inicial

## Verificado

- Build TypeScript/Vite de producao gerado com sucesso, com chunks separados para Three.js e React e fontes hospedadas no proprio site.
- Dez testes do motor passaram: inicio/pausa, limite de dez pontos, marcha/embreagem/re, limites viarios, PARE com e sem parada, faixas de velocidade, conversao, estacionamento final e diferenca de frenagem com chuva.
- Chrome desktop: cinto, espelhos, motor, freio, inicio formal, aceleracao, frenagem, pausa e troca para cockpit observados em funcionamento.
- Tela 390x844: configuracao legivel e controles touch visiveis; corrigida sobreposicao entre pedais e painel. Cenario com chuva e configuracao manual renderizados.
- Noite: iluminacao e cenario renderizados.
- Build de producao aberto em servidor local: simulado registrou 4 pontos por cinto, 6 por maior faixa de velocidade e 6 por PARE, encerrando com 16 pontos e relatorio. Nenhum erro de console associado ao endereco de producao observado nessa execucao.
- Script PowerShell e XML IIS passaram verificacao de sintaxe. Pacote inclui web.config, fontes, icone e licencas.

## Nao verificado

Nao houve instalacao/publicacao na VPS, teste real no IIS, validacao por instrutor, teste com volante/pedais ou teste de todos os celulares. Voz depende de suporte e vozes do navegador. Nao foi percorrido manualmente todo o circuito com resultado sem infracoes. Criterios e fidelidade precisam das evolucoes registradas em [[Projeto]] e [[Analise-das-referencias-e-regras-SP]].

## Atualizacao da VPS

O usuario usa Windows Server. Ha guia [[Hospedagem-Windows-Server]], script `scripts/deploy-windows.ps1` e hook opcional `.githooks/post-merge`. Habilitar o hook somente no checkout de publicacao da VPS, para que `git pull` execute testes/build/publicacao. Nao foi habilitado no computador de desenvolvimento.

Assinatura: Codex
