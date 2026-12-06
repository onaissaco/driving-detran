---
tags: [simulador, carro, renderizacao, correcao, codex]
autor: Codex
atualizado: 2026-12-06
---

# Rodas e hatch, 0.2.1

Relato do usuario: pneu orbitando acima do carro, serrilhado e carro muito quadrado; pediu estetica de carro brasileiro.

## Correcao

`batchRigid` em `src/engine/vehicle.ts` agora atualiza os ancestrais e transforma cada geometria por inversa da matriz global da raiz multiplicada pela matriz global da peca. O resultado fica no espaco local do grupo. Removida a subtracao manual da posicao do eixo, que deslocava o centro da roda e fazia a geometria orbitar ao girar.

Teste de regressao cobre os quatro eixos com pais transladados e girados, quatro angulos de rotacao e centro/altura dos limites geometricos. Nao altera regras de avaliacao.

## Aparencia

Hatch compacto generico com capô e teto curvos, cantos e ombros arredondados, vidro traseiro prolongado ate a tampa, lanternas envolvendo as laterais, limpador e acabamento da tampa/para-choque. Estetica inspirada em compactos comuns no Brasil; nao e reproducao licenciada de um modelo real. Vidros mais escuros e contraste entre disco e raios das rodas.

Antialiasing: MSAA de ate quatro amostras no target HDR e SMAA na imagem final; depende da capacidade da GPU e custa mais memoria/processamento. Medio e Automatico passam a iniciar com escala 1. Automatico fica entre 0,85 e 1,25 em vez de cair a 0,5; configuracao manual Baixo continua disponivel. Preferencias graficas ja salvas no navegador continuam sendo respeitadas.

## Verificacao

16 testes passaram antes do fechamento, incluindo a regressao das rodas. Build de producao concluido; permanece aviso de tamanho do chunk Three.js acima de 500 kB. Cena local observada no Chrome com as rodas no chao e nova tampa, vidro, lanternas e para-choque visiveis. Treino iniciado pela interface. Rotacao em movimento validada geometricamente no teste; nao realizada bateria de conducao completa nesta revisao. Sem medicao comparativa de FPS nem garantia de eliminar todo serrilhado temporal.

O navegador interno nao acessou localhost; a verificacao visual foi feita no Chrome local com servidor de desenvolvimento fora do isolamento. Guia local de teste fechada ao concluir; site da VPS nao modificado pela interface.

Assinatura: Codex
