---
tags: [arquitetura, renderizacao, audio, fisica, desempenho, codex]
autor: Codex
atualizado: 2026-12-06
---

# Renderizacao e audio, versao 0.2

## Decisao de motor

Mantido Three.js/WebGL 2. O projeto ja o usa; substituir por Babylon.js recriaria materiais, cameras e integracao sem ganho medido. WebGPURenderer foi avaliado pela documentacao oficial: tem fallback WebGL 2, mas a cadeia atual de EffectComposer/SSAO/SMAA precisa de outra implementacao para WebGPU. Nao foi acrescentado um segundo backend sem validacao. Nao afirmar que esta versao usa WebGPU.

Referencias: https://threejs.org/docs/pages/WebGPURenderer.html, https://threejs.org/docs/pages/MeshPhysicalMaterial.html, https://threejs.org/docs/pages/CubeCamera.html.

## Separacao dos sistemas

- `src/World.tsx`: ciclo de vida, cameras, coordenacao da cena e renderizacao.
- `src/engine/environment.ts`: ceu atmosferico, HDRI/PMREM, materiais PBR, cache compartilhado de texturas, luz e sombras.
- `src/engine/city.ts`: bairro, sinalizacao, vegetacao e detalhes urbanos.
- `src/engine/vehicle.ts`: malha original com caixas de roda, vidro, pintura clearcoat, interior, instrumentos, rodas e luzes.
- `src/engine/fixedStep.ts` e `src/sim.ts`: timestep 1/120 s, torque, transmissao, aderencia, transferencia visual de peso e avaliacao existente.
- `src/engine/collision.ts`: SAT em duas dimensoes para carrocerias orientadas.
- `src/engine/traffic.ts`: percurso continuo com curvas de raio sete metros.
- `src/engine/audio.ts`: sintese original por Web Audio, mixagem e audio espacial.
- `src/engine/post.ts`: HDR interno, SSAO opcional, bloom discreto, OutputPass e SMAA, em chunk carregado sob demanda. Revisao apos relato de serrilhado: target HDR com MSAA de ate 4 amostras (limite da GPU), seguido de SMAA; maior custo de memoria e GPU. Canvas continua sem MSAA para evitar custo no framebuffer que nao recebe a cena principal.
- `src/engine/settings.ts`, `src/engine/metrics.ts` e `src/GraphicsPanel.tsx`: perfis, adaptacao e diagnostico.

## Tecnicas implementadas

PBR com diffuse sRGB e mapas de normal/roughness sem conversao de cor; HDRI CC0 de 1K com PMREM; ceu atmosferico como fallback real. ACES e exposicao configuravel, com transicao suave ao entrar no cockpit. Pintura metalizada com verniz, vidros refletivos e refracao adicional no perfil Cinematografico. Reflection probe cubico de 128/256 px nos perfis superiores, atualizado ao deslocar o carro e com intervalo minimo. Nao e SSR.

Geometria original procedural, sem marcas de veiculos copiadas. Interior 3D, volante e instrumentos animados; retrovisor renderizado com camera traseira, atualizado a uma frequencia menor que a tela. Rodas esterçam e giram, pneus possuem relevo e compressao visual limitada. Carroceria responde a aceleracao e curvas por molas amortecidas; isso nao constitui simulacao mecanica completa de suspensao.

Sombras com frustum proximo do carro e posicao ajustada ao texel. Mapas sao reaproveitados em cena parada e atualizados a 20/30/60 Hz conforme perfil durante movimento. Batching por material e setor espacial para permitir frustum culling. LOD de veiculos a distancia. Mapas PBR de 512 px (reduzidos de 1K), 1K ou 2K; 2K e carregado somente quando selecionado. Compartilhamento dos mapas das fachadas evita uploads duplicados. Chuva deslocada por shader, sem atualizar todos os vertices no JavaScript.

Modo automatico usa frames medidos, limite de escala, histerese e uma estimativa inicial por nucleos/memoria quando o navegador os informa. Sob pressao de CPU, aproxima a transicao LOD, reduz distancia de visao e frequencia do retrovisor. A reducao de escala e evitada quando as medidas sugerem limitacao externa de agendamento. O foco da aba e considerado, mas nao comprova que a janela esteja desoculta no sistema operacional.

Audio sintetizado original: pulso harmonico de motor por RPM/carga, filtragem distinta dentro/fora do carro, pneus/vento/chuva, ignicao, mudanca de marcha, freio de estacionamento, setas e buzina H. Fontes de trafego HRTF com atenuacao, Doppler aproximado, filtragem de oclusao por blocos centrais e reverberacao por impulso sintetizado. Compressor limita picos. Audio inicia apos gesto do usuario; medidor RMS comprova sinal, nao qualidade perceptiva hiper-realista.

## Limites e escolhas

Sem ray tracing, GI em tempo real, SSR, volumetria, motion blur ou DOF. Nao foram adicionados efeitos que reduzam a leitura da sinalizacao. Nao ha modelos GLB importados, portanto Draco/Meshopt nao foram adicionados sem necessidade. Texturas JPEG possuem mipmaps e anisotropia; KTX2 nao foi introduzido nesta entrega. Sem worker para fisica enquanto seu custo observado nao justificar comunicacao adicional. Sem occlusion culling por queries GPU; ha culling de frustum e setores/LOD.

Nao afirmar padrao AAA, fotorrealismo, fisica de carro real validada ou 30/60/120 FPS garantidos. As geometrias seguem sendo procedurais e precisam de direcao de arte/modelagem profissional para aproximacao maior das imagens fornecidas. A avaliacao do exame permanece parcial e educativa.

## Recursos e liberacao

Texturas/HDRI de Poly Haven sob CC0: `public/licenses/PolyHaven-CC0.txt`. Recursos servidos localmente, sem CDN em execucao. IIS deve permitir `.hdr`; a configuracao foi incluida em `public/web.config`. A VPS continua na porta selecionada anteriormente; nada foi alterado nos outros projetos.

Cancelamento do RAF, ResizeObserver, render targets, queries GPU, geometrias, texturas e materiais na desmontagem. Callbacks assincronos verificam se a cena ainda existe. AudioContext e fechado ao desmontar o aplicativo. Perda de contexto pausa a sessao e pede recarregamento, sem continuar renderizando em contexto perdido.

Assinatura: Codex
