---
tags: [ferramentas, mcp, craft-anything, codex]
autor: Codex
atualizado: 2026-12-06
---

# Craft Anything

Instalação solicitada pelo usuário a partir de https://github.com/storytold/craft-anything.git.

## Instalação local confirmada

- Versão: 0.6.1, distribuição oficial Windows x64 portátil.
- Pasta: `C:\Users\onais\AppData\Local\Programs\CraftAnything\0.6.1\craft-anything-0.6.1-windows-x64-portable`.
- SHA256 do ZIP conferido com `SHA256SUMS.txt` da release: `bd370fbaa2b44dbc13581db5ffd2bf66924ed40e433c7902212aa17ca781de54`.
- CLI: `craft-anything-cli.exe`; aplicativo: `craft-anything.exe`.
- Registrado globalmente no Codex como servidor MCP `craft-anything`, transporte stdio, comando da CLI com argumento `mcp`.
- Verificações: CLI retornou versão 0.6.1; `doctor` retornou `healthy: true` e confirmou resposta MCP com 30 ferramentas listadas; `codex mcp get craft-anything` confirmou habilitado.

## Reproduzir a integração

Baixar a distribuição da plataforma em https://github.com/storytold/craft-anything/releases/tag/v0.6.1, conferir o hash com o manifesto oficial e extrair em uma pasta local de programas. Registrar com:

```text
codex mcp add craft-anything -- <caminho-absoluto-da-cli> mcp
```

Executar `<caminho-absoluto-da-cli> doctor` e `codex mcp get craft-anything` para verificar. Reabrir o Codex se necessário para carregar o novo servidor.

## Escopo e pendências

A instalação foi feita neste Windows, não na VPS. Um `git pull` recupera esta documentação, mas não instala executáveis nem configurações globais do Codex em outra máquina. A instalação Linux deverá usar o pacote correspondente à arquitetura da VPS.

Nenhum backend de IA foi configurado dentro do Craft Anything. Ferramentas adicionais como Ghidra, Java e ADB são opcionais e não foram instaladas. O pacote é um aplicativo/CLI com MCP; não apareceu como plugin no catálogo consultado. Binários e configuração pessoal do Codex não são versionados neste projeto.

Assinatura: Codex
