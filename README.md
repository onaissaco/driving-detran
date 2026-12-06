# Drive SP

Simulador educativo de direcao categoria B para navegador, com perfil de pontuacao de Sao Paulo pesquisado em 06/12/2026. TypeScript, React, Three.js e Vite. Cenario e veiculos procedurais originais, sem arquivos dos jogos de referencia.

## Executar no computador

Instale Node.js 24 LTS e Git. No diretorio do projeto:

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

Abra o endereco mostrado no terminal. Para validar e gerar a versao de producao:

```powershell
npm.cmd test
npm.cmd run build
```

## Jogar

Selecione treino guiado, simulado, direcao livre ou estacionamento. Coloque o cinto (B), confira os espelhos (M), ligue o motor (I) e solte o freio de estacionamento (Espaco). Use WASD ou as setas para dirigir; Q/E para sinalizar; C para trocar de camera; P para pausar. No manual, Shift e a embreagem, 1-5 sao as marchas, 0 e neutro, R e re. No automatico, os botoes D/N/R selecionam o sentido. Controles touch estao disponiveis em telas pequenas.

Depois de preparar o carro, clique em "Estou pronto. Iniciar percurso" para iniciar formalmente a simulacao e o cronometro. Siga o roteiro e termine na vaga verde com o carro parado, cambio em neutro e freio de estacionamento acionado. A pausa congela a simulacao, inclusive o cronometro. Resultados sao mantidos apenas no navegador; nao ha backend nem cadastro.

## Hospedar na VPS Windows Server

O passo a passo, incluindo IIS, firewall, atualizacao e erros comuns, esta em [Hospedagem Windows Server](cerebro-drive/03-Arquitetura/Infraestrutura/Hospedagem-Windows-Server.md).

A configuracao inicial usa `scripts/setup-iis.ps1`: prefere a porta **3180** e verifica listeners, bindings e reservas na propria VPS; se necessario, seleciona outra livre ate 3199. Portas documentadas do DanxUp, DanxUpProcess e Pedai ficam excluidas. A porta efetiva aparece na saida do script.

Depois da configuracao inicial, atualizar o site exige:

```powershell
cd C:\Users\Administrator\Desktop\driving-detran
git pull --ff-only origin main
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-windows.ps1
```

`git pull` atualiza os fontes; o script testa, compila e copia a versao de producao para o IIS. O guia tambem mostra como habilitar `.githooks/post-merge` na VPS para que apenas `git pull` faca essa publicacao automaticamente. Nao e preciso manter Node.js ou Vite rodando para servir o jogo. Publique apenas `dist`, nunca a raiz do repositorio ou o cerebro.

## Graficos e audio (0.2)

Abra a engrenagem para escolher Baixo, Medio, Alto, Ultra, Cinematografico ou Automatico. As opcoes individuais incluem escala de resolucao, sombras, reflexos, texturas 512/1K/2K, distancia, antialiasing, SSAO, bloom, retrovisor e limite de FPS. O modo automatico ajusta resolucao e custo de CPU com base nos frames; nao e uma promessa de desempenho em qualquer dispositivo.

Ha PBR, HDRI CC0 local, pintura com verniz, interior e retrovisor 3D, rodas/luzes animadas, fisica fixa a 120 Hz, trafego com curvas continuas e audio sintetizado original. O audio inicia apos um gesto do usuario; use a nota musical para silenciar, H para buzina e o controle de volume na engrenagem. Instrutor por voz continua separado dos efeitos.

F3 abre diagnostico de frames, 1% low, CPU, GPU quando disponivel, draw calls, triangulos e memoria estimada. Ele tambem pode ser aberto pelas configuracoes. Leia os limites das metricas antes de interpretar FPS de uma aba em segundo plano. Ultra e Cinematografico sao opcoes pesadas; comece pelo Automatico ou Medio.

Arquitetura e resultados: [Renderizacao e audio](cerebro-drive/03-Arquitetura/Renderizacao-e-audio.md) e [Profiling 0.2](cerebro-drive/05-Tarefas/Simulador/Qualidade-0.2-e-profiling.md).

## Fidelidade e limites

Este e um jogo funcional inicial, sem certificacao e sem validacao de instrutor. Nao equivale ao exame real e nao promete reproducao de 100% das condutas, fisica ou graficos dos jogos comerciais. O bairro e ficticio; nao reproduz um local oficial de prova. A analise do City Car Driving foi limitada a pagina publica da Steam, sem executar o jogo instalado. O Driving School 3D foi inspecionado pelo Craft Anything no navegador; suas regras nao foram usadas como regras oficiais brasileiras.

A evolucao grafica nao altera a validade educativa: o perfil usa pesos 1/2/4/6, limite de ate 10 pontos, sem baliza obrigatoria. Detectores implementados: cinto, velocidade, parada obrigatoria, semaforo e seta nas conversoes do roteiro. O excesso de velocidade e agregado pelo maior nivel observado na sessao, uma simplificacao que evita contabilizacao por frame. Colisoes interrompem o treino por seguranca, sem simular uma falta eliminatoria automatica oficial. Meio-fio produz aviso e bloqueio fisico simplificado, sem enquadramento automatico. Motor apagado produz orientacao, sem penalidade inventada.

Pendencias para maior fidelidade: roteiro real de uma unidade do Detran-SP, validacao com instrutor, conversoes a esquerda e cruzamentos adicionais, avaliacao contextual de todas as infracoes, fisica de pneus/suspensao/embreagem calibrada, trafego com tomada de decisoes, suporte a volante/pedais, modelos e materiais mais detalhados. O cronometro e apenas tempo decorrido de simulacao, sem limite oficial presumido.

## Mapa do codigo

- `src/sim.ts`: estado, fisica simplificada e detectores de ocorrencias.
- `src/World.tsx`: mundo Three.js, trafego, cameras e renderizacao.
- `src/App.tsx`: interface, comandos, historico e relatorios.
- `src/styles.css`: tokens e layout responsivo.
- `public/web.config`: configuracao estatica para IIS.
- `scripts/deploy-windows.ps1`: build e publicacao na pasta do IIS.
- `cerebro-drive/00-Indice/Inicio.md`: indice do conhecimento do projeto.

As fontes oficiais e a analise das referencias estao no cerebro. Mudancas nas regras devem ser conferidas novamente antes de alterar o perfil de avaliacao.
