---
tags: [infraestrutura, vps, portas, codex]
autor: Codex
atualizado: 2026-12-06
---

# Portas da VPS

O usuario pediu uma porta que nao conflite com DanxUp, DanxUpProcess e Pedai.

## Evidencia documental local

- DanxUp: 3000; Caddy 80/443; Apache/phpMyAdmin 8080 e SSL 4433. Fonte: `../danxup/README.md`, secao de publicacao.
- DanxUpProcess: 8090. Fonte: `../danxprocess/cerebro-danxprocess/04-conhecimento/acesso-externo.md`.
- Pedai: web 3100, API 4100. Fonte: `../PedAI Food/PedAI Food/cerebro/30-Projeto/arquitetura/proj-deploy-git-vps.md`.

Nao foi feita conexao com a VPS nem confirmado seu estado de portas atual nesta tarefa. Nao afirmar que uma porta esta livre no servidor apenas com base nesses documentos.

## Configuracao do Drive SP

Porta preferencial 3180. `scripts/setup-iis.ps1` verifica listeners TCP, todos os bindings IIS e reservas TCP Windows, exclui as portas documentadas dos outros projetos e tenta 3180..3199. Testa um bind antes de criar exclusivamente o site DriveSP e a regra de firewall correspondente. Nao encerra nem altera outros projetos. Ha uma pequena janela entre o teste do bind e a criacao pelo IIS; uma falha nessa etapa deve ser diagnosticada, sem encerrar o processo concorrente.

Site DriveSP ja existente: preservar os bindings e exibir; se apontar para pasta diferente, interromper. Nao trocar automaticamente a porta de um site em uso.

Sintaxe do script validada com o parser PowerShell e diff conferido. Criacao real do site e firewall nao foi executada neste computador ou na VPS.

O IIS nao deve disputar 80/443 com o Caddy; planejar a habilitacao do IIS antes de instalar caso ainda nao exista. Instrucoes em [[Hospedagem-Windows-Server]].

Assinatura: Codex
