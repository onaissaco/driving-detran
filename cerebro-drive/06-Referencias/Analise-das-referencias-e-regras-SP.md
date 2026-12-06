---
tags: [pesquisa, referencias, detran-sp, regras, craft-anything, codex]
autor: Codex
atualizado: 2026-12-06
---

# Analise das referencias e regras SP

## Metodo e limites

Craft Anything 0.6.1 via CLI, `web-walkthrough-record`, Chrome headless e captura de acessibilidade nas paginas publicas. Clean-room recusou a ferramenta; deep permitiu a inspecao publica. Nao copiamos scripts, modelos ou texturas dos jogos. Evidencias em `craft-analise.json`, `craft-steam.json` e `Capturas/analise.cany/`. Uma visita nao equivale a testar todas as fases. City Car Driving nao foi instalado nem executado.

## Referencias

City Car Driving: https://store.steampowered.com/app/493490/City_Car_Driving/. A pagina apresenta conducao urbana, instrutor, verificacao de regras, trafego, pedestres, treino, cambios e clima. Inspirou controle do carro, leitura do ambiente e revisao de erros; nao ha equivalencia fisica/visual demonstrada.

Driving School 3D: https://anonarcade.com/car-games/driving-school-3d/. A captura confirmou dez licoes, instrutor, progressao e teste. A pagina descreve partida/parada, slalom, re, vagas, baliza, retorno, PARE, semaforo e velocidade. Usa milhas/hora e pontuacao ludica propria; nao aplicar essas regras ao exame paulista. Aproveitamos a entrada direta pelo navegador, orientacoes e relatorio, com implementacao original.

## Fontes oficiais consultadas em 06/12/2026

- Governo SP, 17/03/2026: inicio em zero, pesos 1/2/4/6, aprovacao ate dez pontos, sem faltas eliminatorias automaticas. https://www.bibliotecajuridica.sp.gov.br/nova-cnh-detran-sp-atualiza-procedimento-de-avaliacao-dos-exames-praticos/
- Senatran: baliza nao obrigatoria; estacionamento final permanece relevante. https://www.gov.br/transportes/pt-br/assuntos/noticias/2026/02/senatran-publica-manual-que-adequa-exame-de-direcao-veicular-a-realidade-do-transito-brasileiro
- Detran-SP, atualizado em 29/10/2026: documentos, veiculo e orientacoes administrativas. https://detran.sp.gov.br/agendar-pratico
- Resolucao 1.020/2025, arts. 42/45: trajeto definido pelo orgao e pontuacao. https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-contran/resolucoes/Resolucao10202025.pdf

Nao foi confirmado tempo fixo universal ou trajeto oficial local. O jogo mostra tempo decorrido e nao reprova por limite presumido. Tempos da prova teorica nao devem ser aplicados a pratica.

## Detectores e aproximacoes

Cinto: 4 pontos (CTB 167). PARE/vermelho: 6 (208). Conversao sem seta: 4 (196), apenas nas conversoes do roteiro. Velocidade: 2/4/6 por percentual acima de 30 km/h (218), agregada pelo maior patamar da sessao, sem contabilizacao por frame. Ainda nao separa episodios contextualizados.

Colisao interrompe por seguranca pedagogica, sem declarar falta eliminatoria automatica oficial. Meio-fio, motor e espelhos geram avisos/confirmacoes, sem penalidades inventadas. Faltam preferencia, distancia, contramao e outras condutas. Revisao por instrutor e nova verificacao normativa sao necessarias antes de prometer fidelidade oficial.

Assinatura: Codex
