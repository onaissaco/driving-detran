import { useState } from "react";
import {
  preset,
  presetNames,
  sanitizeGraphics,
  type Graphics,
  type Preset,
} from "./engine/settings";
import type { Metrics } from "./engine/metrics";
export function Diagnostics({
  metrics: m,
  close,
}: {
  metrics: Metrics | null;
  close: () => void;
}) {
  if (!m)
    return (
      <aside className="diagnostics">
        Coletando amostras… <button onClick={close}>Fechar</button>
      </aside>
    );
  return (
    <aside className="diagnostics" aria-label="Diagnóstico de desempenho">
      <header>
        <strong>Desempenho em tempo real</strong>
        <button onClick={close} aria-label="Fechar diagnóstico">
          ×
        </button>
      </header>
      <div className="perf-main">
        <b>
          {m.fps.toFixed(0)}
          <small>FPS</small>
        </b>
        <span>
          1% low <strong>{m.low.toFixed(0)}</strong>
          <small>{m.samples} frames na amostra</small>
        </span>
      </div>
      <dl>
        {[
          ["Frame", `${m.frame.toFixed(1)} ms`],
          ["CPU de submissão", `${m.cpu.toFixed(2)} ms`],
          ["GPU", m.gpu === null ? "Não disponível" : `${m.gpu.toFixed(2)} ms`],
          ["Física", `${(m.physics || 0).toFixed(2)} ms`],
          ["Áudio", `${(m.audio || 0).toFixed(2)} ms`],
          ["Draw calls", m.calls.toLocaleString("pt-BR")],
          ["Triângulos", m.triangles.toLocaleString("pt-BR")],
          ["Geometrias / texturas", `${m.geometries} / ${m.textures}`],
          ["VRAM estimada", `${(m.vram || 0).toFixed(0)} MB`],
          [
            "Heap JavaScript",
            m.ram === null ? "Não disponível" : `${m.ram.toFixed(0)} MB`,
          ],
          ["Resolução", m.resolution],
          ["Escala interna", `${((m.scale || 1) * 100).toFixed(0)}%`],
          ["Preparação", `${m.load.toFixed(0)} ms`],
          ["Backend", m.renderer],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {!m.focused && (
        <p className="benchmark-warning">
          Aba sem foco. O navegador pode limitar os frames; esta amostra não
          valida desempenho de jogo.
        </p>
      )}
      <p>
        VRAM é uma estimativa de recursos, não uma leitura do driver. CPU mede o
        trabalho de submissão do frame. FPS inclui limitações do navegador e da
        tela.
      </p>
    </aside>
  );
}
export default function GraphicsPanel({
  value,
  apply,
  close,
  volume,
  setVolume,
  onDiagnostics,
}: {
  value: Graphics;
  apply: (g: Graphics) => void;
  close: () => void;
  volume: number;
  setVolume: (v: number) => void;
  onDiagnostics: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const set = <K extends keyof Graphics>(key: K, v: Graphics[K]) =>
    setDraft((g) => ({ ...g, [key]: v }));
  return (
    <div className="overlay centered panel-overlay">
      <section
        className="modal graphics-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="graphics-title"
      >
        <button
          className="modal-close icon-button"
          onClick={close}
          aria-label="Fechar configurações"
        >
          ×
        </button>
        <span className="small-label">IMAGEM E SOM</span>
        <h2 id="graphics-title">Qualidade para o seu dispositivo.</h2>
        <p>
          O modo automático regula a resolução pelo tempo real dos frames. Os
          demais perfis mantêm suas escolhas. Sua sessão fica pausada durante o
          ajuste.
        </p>
        <label className="graphics-preset">
          Perfil gráfico
          <select
            value={draft.preset}
            onChange={(e) => setDraft(preset(e.target.value as Preset))}
          >
            {Object.entries(presetNames).map(([id, name]) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="graphics-grid">
          <label>
            Resolução interna <b>{Math.round(draft.scale * 100)}%</b>
            <input
              type="range"
              min=".5"
              max="1.5"
              step=".05"
              value={draft.scale}
              onChange={(e) => set("scale", +e.target.value)}
            />
          </label>
          <label>
            Distância de visão <b>{draft.distance} m</b>
            <input
              type="range"
              min="100"
              max="350"
              step="10"
              value={draft.distance}
              onChange={(e) => set("distance", +e.target.value)}
            />
          </label>
          <label>
            Sombras
            <select
              value={draft.shadows}
              onChange={(e) => set("shadows", +e.target.value)}
            >
              {[0, 512, 1024, 2048, 4096].map((n) => (
                <option key={n} value={n}>
                  {n ? `${n} px` : "Desativadas"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reflexos da carroceria
            <select
              value={draft.reflections}
              onChange={(e) => set("reflections", +e.target.value)}
            >
              <option value="0">HDRI estático</option>
              <option value="128">Dinâmicos · 128 px</option>
              <option value="256">Dinâmicos · 256 px</option>
            </select>
          </label>
          <label>
            Texturas PBR
            <select
              value={draft.textures}
              onChange={(e) => set("textures", +e.target.value)}
            >
              <option value="512">512 px · econômica</option>
              <option value="1024">1024 px · detalhada</option>
              <option value="2048">2048 px · avançada</option>
            </select>
          </label>
          <label>
            Limite de FPS
            <select
              value={draft.fps}
              onChange={(e) => set("fps", +e.target.value)}
            >
              {[30, 60, 120, 144, 0].map((n) => (
                <option key={n} value={n}>
                  {n || "Sem limite"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Exposição <b>{draft.exposure.toFixed(2)}</b>
            <input
              type="range"
              min=".6"
              max="1.5"
              step=".05"
              value={draft.exposure}
              onChange={(e) => set("exposure", +e.target.value)}
            />
          </label>
          <label>
            Volume dos efeitos <b>{Math.round(volume * 100)}%</b>
            <input
              type="range"
              min="0"
              max="1"
              step=".05"
              value={volume}
              onChange={(e) => setVolume(+e.target.value)}
            />
          </label>
        </div>
        <div className="graphics-checks">
          {[
            ["antialias", "Suavizar bordas (MSAA + SMAA)"],
            ["ao", "Oclusão ambiente (SSAO)"],
            ["bloom", "Bloom discreto em luzes"],
            ["mirrors", "Retrovisor ao vivo no cockpit"],
          ].map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={!!draft[key as keyof Graphics]}
                onChange={(e) => set(key as keyof Graphics, e.target.checked)}
              />
              {label}
            </label>
          ))}
        </div>
        <p className="fine-print">
          Reflexos dinâmicos, SSAO e resoluções acima de 100% custam mais GPU.
          Ultra e Cinematográfico não são recomendados para celulares. Aplique
          as mudanças e confira o painel F3 durante a condução.
        </p>
        <button
          className="primary"
          onClick={() => apply(sanitizeGraphics(draft))}
        >
          Aplicar configurações
        </button>
        <button className="text-button" onClick={onDiagnostics}>
          Abrir diagnóstico de desempenho
        </button>
      </section>
    </div>
  );
}
