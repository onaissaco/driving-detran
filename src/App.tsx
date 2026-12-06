import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronRight,
  CircleHelp,
  Compass,
  Flag,
  Maximize,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Settings2,
  Activity,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import World from "./World";
import GraphicsPanel, { Diagnostics } from "./GraphicsPanel";
import { loadGraphics, type Graphics } from "./engine/settings";
import { DrivingAudio } from "./engine/audio";
import type { Metrics } from "./engine/metrics";
import {
  createState,
  route,
  score,
  shift,
  warn,
  type Config,
  type Controls,
  type Gear,
  type Mode,
} from "./sim";

const time = (s: number) =>
  `${Math.floor(s / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(s % 60)
    .toString()
    .padStart(2, "0")}`;
const modes: { id: Mode; name: string; description: string }[] = [
  {
    id: "guided",
    name: "Treino guiado",
    description: "Aprenda com orientações durante o percurso.",
  },
  {
    id: "exam",
    name: "Simulado de percurso",
    description: "Conduza com avaliação e relatório de ocorrências.",
  },
  {
    id: "free",
    name: "Direção livre",
    description: "Conheça o carro e explore o bairro sem pontuação.",
  },
  {
    id: "parking",
    name: "Estacionamento",
    description: "Pratique ré e controle do carro, sem tempo limite.",
  },
];
type Saved = {
  date: string;
  seconds: number;
  points: number;
  mode: Mode;
  interrupted: boolean;
};
const initial: Config = {
  mode: "guided",
  manual: false,
  weather: "sun",
  night: false,
};
export default function App() {
  const [config, setConfig] = useState<Config>(initial);
  const [sim, setSim] = useState(() => createState(initial));
  const [, render] = useState(0),
    [setup, setSetup] = useState(true),
    [panel, setPanel] = useState<"help" | "rules" | "history" | null>(null);
  const [voice, setVoice] = useState(false);
  const [graphics, setGraphics] = useState(loadGraphics),
    [graphicsOpen, setGraphicsOpen] = useState(false),
    [diagnostics, setDiagnostics] = useState(false),
    [metrics, setMetrics] = useState<Metrics | null>(null);
  const [sound, setSound] = useState(true),
    [volume, setVolume] = useState(0.55);
  const audioRef = useRef<DrivingAudio | null>(null);
  if (!audioRef.current) audioRef.current = new DrivingAudio();
  const audio = audioRef.current;
  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => audio.volume(volume), [audio, volume]);
  useEffect(
    () => audio.setPaused(sim.paused || sim.finished),
    [audio, sim.paused, sim.finished],
  );
  const [history, setHistory] = useState<Saved[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("drive-sp-results") || "[]").slice(
        0,
        20,
      );
    } catch {
      return [];
    }
  });
  const input = useRef<Controls>({
      throttle: 0,
      brake: 0,
      steer: 0,
      clutch: 0,
    }),
    keys = useRef(new Set<string>());
  const saved = useRef(false),
    lastInstruction = useRef("");
  const update = useCallback(() => render((n) => n + 1), []);
  const resetInputs = useCallback(() => {
    keys.current.clear();
    input.current = { throttle: 0, brake: 0, steer: 0, clutch: 0 };
  }, []);
  const pause = useCallback(() => {
    sim.paused = !sim.paused;
    resetInputs();
    update();
  }, [sim, resetInputs, update]);
  const action = useCallback(
    (key: string) => {
      if (key === "KeyB") {
        if (Math.abs(sim.speed) < 0.1) sim.belt = !sim.belt;
        else warn(sim, "Ajuste o cinto com o carro parado.");
      }
      if (key === "KeyM") {
        sim.mirrors = true;
        warn(sim, "Retrovisores conferidos. Use Q/E para sinalizar.");
      }
      if (key === "KeyI") {
        if (
          Math.abs(sim.speed) < 0.1 &&
          (sim.gear === 0 || !sim.manual || input.current.clutch > 0.8)
        )
          sim.engine = !sim.engine;
        else warn(sim, "Pare e coloque em neutro ou pressione a embreagem.");
      }
      if (key === "Space") sim.handbrake = !sim.handbrake;
      if (key === "KeyQ") {
        sim.indicator = sim.indicator === -1 ? 0 : -1;
        sim.indicatorStartHeading = sim.heading;
      }
      if (key === "KeyE") {
        sim.indicator = sim.indicator === 1 ? 0 : 1;
        sim.indicatorStartHeading = sim.heading;
      }
      if (key === "KeyC")
        sim.camera =
          sim.camera === "chase"
            ? "cockpit"
            : sim.camera === "cockpit"
              ? "top"
              : "chase";
      if (key === "KeyP" || key === "Escape") pause();
      if (/^Digit[0-5]$/.test(key))
        shift(sim, Number(key.slice(-1)) as Gear, input.current.clutch > 0.8);
      if (key === "KeyR") shift(sim, -1, input.current.clutch > 0.8);
      update();
    },
    [sim, pause, update],
  );
  useEffect(() => {
    const sync = () => {
      const k = keys.current;
      input.current = {
        throttle: k.has("KeyW") || k.has("ArrowUp") ? 1 : 0,
        brake: k.has("KeyS") || k.has("ArrowDown") ? 1 : 0,
        steer:
          (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) -
          (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0),
        clutch: k.has("ShiftLeft") || k.has("ShiftRight") ? 1 : 0,
        horn: k.has("KeyH"),
      };
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === "F3") {
        e.preventDefault();
        setDiagnostics((v) => !v);
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        setup ||
        panel ||
        graphicsOpen ||
        sim.finished
      )
        return;
      if (
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          e.code,
        )
      )
        e.preventDefault();
      keys.current.add(e.code);
      sync();
      if (!e.repeat) action(e.code);
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
      sync();
    };
    const blur = () => {
      resetInputs();
      if (sim.running && !sim.finished) {
        sim.paused = true;
        update();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    const visibility = () => {
      if (document.hidden) blur();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [action, setup, panel, sim, resetInputs, update, graphicsOpen]);
  const instruction =
    sim.mode === "free"
      ? "Explore o bairro. Mantenha a direita e respeite a sinalização."
      : sim.mode === "parking"
        ? "Pratique na vaga marcada em verde. Pare, use a ré e ajuste a posição."
        : route[sim.checkpoint]?.text || "Percurso concluído.";
  useEffect(() => {
    if (
      voice &&
      sim.running &&
      !sim.paused &&
      instruction !== lastInstruction.current &&
      "speechSynthesis" in window
    ) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(instruction);
      utterance.lang = "pt-BR";
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
      lastInstruction.current = instruction;
    }
    if (!voice && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [instruction, voice, sim.running, sim.paused]);
  useEffect(() => {
    if (sim.finished && !saved.current) {
      saved.current = true;
      const next = [
        {
          date: new Date().toISOString(),
          seconds: Math.round(sim.elapsed),
          points: score(sim),
          mode: sim.mode,
          interrupted: sim.safetyInterrupted,
        },
        ...history,
      ].slice(0, 20);
      setHistory(next);
      try {
        localStorage.setItem("drive-sp-results", JSON.stringify(next));
      } catch {
        /* Private mode may disallow storage. */
      }
    }
  });
  const begin = () => {
    if (sound) void audio.unlock().catch(() => setSound(false));
    resetInputs();
    const next = createState(config);
    setSim(next);
    setSetup(false);
    saved.current = false;
    lastInstruction.current = "";
  };
  const showPanel = (p: typeof panel) => {
    if (sim.running && !sim.finished) sim.paused = true;
    resetInputs();
    setPanel(p);
  };
  const touch = (key: Exclude<keyof Controls, "horn">, value: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      input.current[key] = value;
    },
    onPointerUp: () => {
      input.current[key] = 0;
    },
    onPointerCancel: () => {
      input.current[key] = 0;
    },
  });
  const gear = sim.gear === -1 ? "R" : sim.gear === 0 ? "N" : sim.gear;
  return (
    <main className={`app ${sim.camera === "cockpit" ? "cockpit" : ""}`}>
      <World
        state={sim}
        input={input}
        onTick={update}
        graphics={graphics}
        audio={audio}
        onMetrics={setMetrics}
      />
      {diagnostics && (
        <Diagnostics metrics={metrics} close={() => setDiagnostics(false)} />
      )}
      {graphicsOpen && (
        <GraphicsPanel
          value={graphics}
          volume={volume}
          setVolume={setVolume}
          onDiagnostics={() => {
            setGraphicsOpen(false);
            setDiagnostics(true);
          }}
          close={() => setGraphicsOpen(false)}
          apply={(g: Graphics) => {
            setGraphics(g);
            try {
              localStorage.setItem("drive-sp-graphics", JSON.stringify(g));
            } catch {}
            setGraphicsOpen(false);
          }}
        />
      )}
      <header className="topbar">
        <button
          className="brand"
          onClick={() => {
            sim.paused = true;
            resetInputs();
            setSetup(true);
          }}
          aria-label="Configurar novo treino"
        >
          <span className="brand-mark">
            <Compass size={24} />
          </span>
          <span>
            drive<span className="brand-sp">sp</span>
            <small>SIMULADOR DE DIREÇÃO</small>
          </span>
        </button>
        <div className="location">
          <span className="live-dot" /> Bairro das Palmeiras{" "}
          <span className="separator">/</span> São Paulo{" "}
          <span className="badge">CAT. B</span>
        </div>
        <nav aria-label="Opções do simulador">
          <button
            className="icon-button"
            aria-label={
              sound ? "Desativar áudio do carro" : "Ativar áudio do carro"
            }
            title="Motor, pneus e ambiente"
            onClick={() => {
              if (sound) {
                audio.mute();
                setSound(false);
              } else {
                void audio
                  .unlock()
                  .then(() => setSound(true))
                  .catch(() => setSound(false));
              }
            }}
          >
            {sound ? "♫" : "♪"}
          </button>
          <button
            className="icon-button"
            aria-label="Gráficos e som"
            onClick={() => {
              sim.paused = true;
              resetInputs();
              setGraphicsOpen(true);
            }}
          >
            <Settings2 size={18} />
          </button>
          <button
            className="icon-button diagnostic-toggle"
            aria-label="Diagnóstico de desempenho (F3)"
            onClick={() => setDiagnostics((v) => !v)}
          >
            <Activity size={18} />
          </button>
          <button
            className="icon-button"
            onClick={() => setVoice((v) => !v)}
            aria-label={voice ? "Desativar voz" : "Ativar voz"}
            title="Instrutor por voz"
          >
            {voice ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </button>
          <button
            className="icon-button"
            onClick={() => showPanel("help")}
            aria-label="Controles"
          >
            <CircleHelp size={19} />
          </button>
          <button
            className="icon-button"
            onClick={() => showPanel("rules")}
            aria-label="Regras e fontes"
          >
            <ShieldCheck size={19} />
          </button>
          <button
            className="icon-button"
            onClick={() => {
              if (!document.fullscreenElement)
                document.documentElement.requestFullscreen?.().catch(() => {});
              else document.exitFullscreen?.();
            }}
            aria-label="Tela cheia"
          >
            <Maximize size={18} />
          </button>
          <button
            className="pause-button"
            aria-label={sim.paused ? "Continuar" : "Pausar"}
            onClick={pause}
            disabled={!sim.running || sim.finished}
          >
            {sim.paused ? <Play size={16} /> : <Pause size={16} />}
            <span>{sim.paused ? "Continuar" : "Pausar"}</span>
          </button>
        </nav>
      </header>
      <aside className="session-card">
        <div className="session-title">
          <span className="small-label">SUA SESSÃO</span>
          <span className="session-live">
            {sim.finished
              ? "Encerrado"
              : sim.running
                ? sim.paused
                  ? "Pausado"
                  : "Em andamento"
                : "Preparação"}
          </span>
        </div>
        <h1>{modes.find((m) => m.id === sim.mode)?.name}</h1>
        <p>Percurso urbano · Categoria B</p>
        <div className="session-metrics">
          <div>
            <span>Tempo decorrido</span>
            <strong>{time(sim.elapsed)}</strong>
          </div>
          <div>
            <span>Pontos registrados</span>
            <strong className={score(sim) > 10 ? "danger" : ""}>
              {score(sim)}
              <small> / 10</small>
            </strong>
          </div>
        </div>
        <div className="progress-track">
          <span
            style={{
              width: `${Math.min(100, (sim.checkpoint / route.length) * 100)}%`,
            }}
          />
        </div>
        <div className="progress-caption">
          <span>Percurso de treino</span>
          <span>
            {Math.min(100, Math.round((sim.checkpoint / route.length) * 100))}%
          </span>
        </div>
        {!sim.running && !setup && (
          <button
            className="primary start-route"
            disabled={!sim.engine || sim.handbrake || sim.gear === 0}
            onClick={() => {
              sim.running = true;
              update();
            }}
          >
            <Play size={14} /> Estou pronto. Iniciar percurso
          </button>
        )}
        {sim.running &&
          !sim.finished &&
          (sim.mode === "free" || sim.mode === "parking") && (
            <button
              className="text-button"
              onClick={() => {
                sim.finished = true;
                resetInputs();
                update();
              }}
            >
              Encerrar treino
            </button>
          )}
      </aside>
      <section className="instructor" aria-live="polite">
        <div className="instructor-icon">
          {route[sim.checkpoint]?.kind === "right" ? (
            <ArrowRight size={25} />
          ) : (
            <Compass size={25} />
          )}
        </div>
        <div>
          <span className="small-label">
            {sim.mode === "exam" ? "ORIENTAÇÃO DE PERCURSO" : "SEU INSTRUTOR"}
          </span>
          <p>
            {!sim.engine
              ? "Coloque o cinto, confira os espelhos e ligue o motor."
              : sim.handbrake
                ? "Solte o freio de estacionamento quando estiver pronto."
                : instruction}
          </p>
        </div>
      </section>
      <aside className="map-card">
        <div className="map-heading">
          <span>
            <Compass size={14} /> Percurso urbano
          </span>
          <span>30 km/h</span>
        </div>
        <svg
          viewBox="-78 -78 156 156"
          role="img"
          aria-label="Mapa do bairro com posição do carro e próxima orientação"
        >
          <rect x="-78" y="-78" width="156" height="156" fill="#e3e5d8" />
          <path
            d="M-55 -55H55V55H-55Z"
            fill="none"
            stroke="#c1c5b9"
            strokeWidth="14"
          />
          <path
            d="M-52 -40V-52H52V52H-52V31"
            fill="none"
            stroke="#7a9b81"
            strokeWidth="2"
            strokeDasharray="3 3"
          />
          <rect x="-39" y="-39" width="78" height="78" rx="3" fill="#c1d1ae" />
          <path d="M-39 0H39" stroke="#d6d6c6" strokeWidth="5" />
          {[-25, 0, 25].map((x) => (
            <g key={x}>
              <rect
                x={x - 7}
                y="-31"
                width="14"
                height="18"
                rx="1"
                fill="#aab3a2"
              />
              <rect
                x={x - 7}
                y="15"
                width="14"
                height="16"
                rx="1"
                fill="#aab3a2"
              />
            </g>
          ))}
          {route[sim.checkpoint] && (
            <circle
              cx={route[sim.checkpoint].x}
              cy={route[sim.checkpoint].z}
              r="4"
              fill="#d8a85a"
              stroke="white"
              strokeWidth="1.5"
            />
          )}
          <g
            transform={`translate(${sim.x},${sim.z}) rotate(${(-sim.heading * 180) / Math.PI})`}
          >
            <circle r="6" fill="#fff" />
            <path d="M0 -5L3 4L0 2L-3 4Z" fill="#244d3e" />
          </g>
        </svg>
        <div className="map-footer">
          <span className="live-dot" /> Bairro fictício para treinamento
        </div>
      </aside>
      {sim.warning && sim.warningUntil > sim.elapsed && (
        <div className="toast" role="status">
          {sim.warning}
        </div>
      )}
      <section className="dashboard" aria-label="Painel e controles do veículo">
        <div className="vehicle-status">
          <span className="small-label">
            HATCH · {sim.manual ? "MANUAL" : "AUTOMÁTICO"}
          </span>
          <div className="status-buttons">
            <button
              className={sim.belt ? "active" : ""}
              onClick={() => action("KeyB")}
              title="Cinto (B)"
            >
              <ShieldCheck size={18} /> Cinto
            </button>
            <button
              className={sim.mirrors ? "active" : ""}
              onClick={() => action("KeyM")}
              title="Conferir espelhos (M)"
            >
              <Check size={17} /> Espelhos
            </button>
            <button
              className={sim.engine ? "active" : ""}
              onClick={() => action("KeyI")}
              title="Motor (I)"
            >
              ⏻ Motor
            </button>
            <button
              className={sim.handbrake ? "brake-on" : ""}
              onClick={() => action("Space")}
              title="Freio de estacionamento (Espaço)"
            >
              Ⓟ Freio
            </button>
          </div>
        </div>
        <div className="speed-cluster">
          <button
            aria-label="Seta esquerda (Q)"
            className={`signal ${sim.indicator === -1 ? "blinking" : ""}`}
            onClick={() => action("KeyQ")}
          >
            <ArrowLeft size={26} />
          </button>
          <div className="speed">
            <strong>
              {Math.round(Math.abs(sim.speed) * 3.6)
                .toString()
                .padStart(2, "0")}
            </strong>
            <span>km/h</span>
            <div className="rpm">
              <span
                style={{ width: `${Math.min((sim.rpm / 6000) * 100, 100)}%` }}
              />
            </div>
          </div>
          <button
            aria-label="Seta direita (E)"
            className={`signal ${sim.indicator === 1 ? "blinking" : ""}`}
            onClick={() => action("KeyE")}
          >
            <ArrowRight size={26} />
          </button>
          <div className="gear-display">
            <strong>{gear}</strong>
            <span>MARCHA</span>
          </div>
          <div className="limit-sign">30</div>
        </div>
        <div className="drive-options">
          <button onClick={() => action("KeyC")}>
            <Camera size={17} />{" "}
            {sim.camera === "chase"
              ? "Externa"
              : sim.camera === "cockpit"
                ? "Cockpit"
                : "Superior"}{" "}
            <kbd>C</kbd>
          </button>
          <div className="gear-buttons">
            {[-1, 0, 1, ...(sim.manual ? [2, 3, 4, 5] : [])].map((g) => (
              <button
                key={g}
                aria-label={`Selecionar marcha ${g === -1 ? "ré" : g === 0 ? "neutro" : g}`}
                className={sim.gear === g ? "selected" : ""}
                onClick={() =>
                  shift(sim, g as Gear, input.current.clutch > 0.8)
                }
              >
                {g === -1
                  ? "R"
                  : g === 0
                    ? "N"
                    : g === 1 && !sim.manual
                      ? "D"
                      : g}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="touch-controls">
        <div>
          <button aria-label="Virar à esquerda" {...touch("steer", 1)}>
            ◀
          </button>
          <button aria-label="Virar à direita" {...touch("steer", -1)}>
            ▶
          </button>
        </div>
        <div>
          {sim.manual && (
            <button aria-label="Embreagem" {...touch("clutch", 1)}>
              EMB
            </button>
          )}
          <button className="pedal-brake" {...touch("brake", 1)}>
            FREIO
          </button>
          <button className="pedal-gas" {...touch("throttle", 1)}>
            ACEL.
          </button>
        </div>
      </div>
      <footer className="bottom-hint">
        <span>
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> dirigir <span className="hint-separator" /> <kbd>Q</kbd>
          <kbd>E</kbd> setas <span className="hint-separator" /> <kbd>I</kbd>{" "}
          motor <span className="hint-separator" /> <kbd>Espaço</kbd> freio de
          mão
        </span>
        <button onClick={() => showPanel("rules")}>
          Simulador educativo · Regras SP 2026 <CircleHelp size={13} />
        </button>
      </footer>
      {setup && (
        <div className="overlay setup-overlay">
          <section
            className="setup-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="setup-title"
          >
            <div className="setup-top">
              <span className="small-label">PRÁTICA PARA O MUNDO REAL</span>
              <span className="badge">SÃO PAULO · B</span>
            </div>
            <h2 id="setup-title">
              Seu próximo passo.
              <br />
              <em>Mais confiança ao volante.</em>
            </h2>
            <p className="setup-intro">
              Conheça o carro, leia a rua e pratique no seu ritmo.
              <br />
              Um bairro inteiro para aprender com cada percurso.
            </p>
            <div className="mode-list">
              {modes.map((m) => (
                <button
                  key={m.id}
                  className={config.mode === m.id ? "chosen" : ""}
                  onClick={() => setConfig((c) => ({ ...c, mode: m.id }))}
                >
                  <span className="mode-radio">
                    {config.mode === m.id && <span />}
                  </span>
                  <span>
                    <strong>{m.name}</strong>
                    <small>{m.description}</small>
                  </span>
                  {config.mode === m.id && <Check size={18} />}
                </button>
              ))}
            </div>
            <div className="settings-row">
              <label>
                Câmbio
                <select
                  value={config.manual ? "manual" : "auto"}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      manual: e.target.value === "manual",
                    }))
                  }
                >
                  <option value="auto">Automático</option>
                  <option value="manual">Manual com embreagem</option>
                </select>
              </label>
              <label>
                Ambiente
                <select
                  value={
                    config.weather === "rain"
                      ? "rain"
                      : config.night
                        ? "night"
                        : "sun"
                  }
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      weather: e.target.value === "rain" ? "rain" : "sun",
                      night: e.target.value === "night",
                    }))
                  }
                >
                  <option value="sun">Dia ensolarado</option>
                  <option value="rain">Chuva</option>
                  <option value="night">Noite</option>
                </select>
              </label>
            </div>
            <div className="setup-actions">
              <button className="primary" onClick={begin}>
                <Play size={18} fill="currentColor" /> Iniciar{" "}
                {config.mode === "exam" ? "simulado" : "treino"}
                <ChevronRight size={19} />
              </button>
              <button className="text-button" onClick={() => showPanel("help")}>
                Ver controles
              </button>
            </div>
            <p className="fine-print">
              Percurso fictício e física simplificada. Não substitui aulas
              práticas. A baliza é treino opcional, não uma etapa obrigatória do
              perfil SP.
            </p>
            <button
              className="history-link"
              onClick={() => showPanel("history")}
            >
              Meus últimos percursos <span>{history.length}</span>
            </button>
          </section>
          <div className="scene-caption">
            <span className="caption-line" />
            <span>
              Bairro das Palmeiras<small>Um novo caminho começa aqui.</small>
            </span>
          </div>
        </div>
      )}
      {sim.paused && !setup && !panel && !sim.finished && (
        <div className="overlay centered">
          <section className="modal compact">
            <Pause size={30} />
            <h2>Uma pausa no percurso.</h2>
            <p>O carro e o cronômetro estão pausados.</p>
            <button className="primary" onClick={pause}>
              <Play size={18} /> Continuar
            </button>
            <button className="text-button" onClick={() => setSetup(true)}>
              Configurar novo treino
            </button>
          </section>
        </div>
      )}
      {sim.finished && !setup && !panel && (
        <div className="overlay centered">
          <section className="modal result-modal">
            <span className="result-icon">
              <Flag size={30} />
            </span>
            <span className="small-label">RELATÓRIO DO SIMULADO</span>
            <h2>
              {sim.safetyInterrupted
                ? "Vamos praticar com mais cuidado."
                : score(sim) <= 10
                  ? "Percurso concluído."
                  : "Mais uma chance de aprender."}
            </h2>
            <p>
              {sim.safetyInterrupted
                ? "Sessão interrompida por risco de colisão. Isso não é uma falta eliminatória automática oficial."
                : score(sim) <= 10
                  ? "Você ficou dentro do limite de pontos nas situações que este simulador avalia."
                  : "A soma das ocorrências passou do limite de 10 pontos."}
            </p>
            <div className="result-metrics">
              <div>
                <strong>{score(sim)}</strong>
                <span>pontos registrados</span>
              </div>
              <div>
                <strong>{time(sim.elapsed)}</strong>
                <span>tempo decorrido</span>
              </div>
              <div>
                <strong>{Math.round(sim.distance)}</strong>
                <span>metros percorridos</span>
              </div>
            </div>
            <ul className="fault-list">
              {sim.faults.length === 0 ? (
                <li>
                  <Check size={18} /> Nenhuma infração detectada pelos critérios
                  implementados.
                </li>
              ) : (
                sim.faults.map((f) => (
                  <li key={f.id}>
                    <span>
                      <strong>{f.label}</strong>
                      <small>
                        {time(f.time)} · {f.reference}
                      </small>
                    </span>
                    <b>+{f.points}</b>
                  </li>
                ))
              )}
            </ul>
            <p className="fine-print">
              Resultado educativo, sem validade para habilitação. Nem todas as
              condutas do exame real são avaliadas automaticamente.
            </p>
            <button className="primary" onClick={() => setSetup(true)}>
              <RotateCcw size={17} /> Preparar novo percurso
            </button>
          </section>
        </div>
      )}
      {panel && (
        <div className="overlay centered panel-overlay">
          <section
            className="modal info-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="panel-title"
          >
            <button
              className="modal-close icon-button"
              onClick={() => setPanel(null)}
              aria-label="Fechar"
            >
              <X size={20} />
            </button>
            <span className="small-label">DRIVE SP · GUIA DO CONDUTOR</span>
            <h2 id="panel-title">
              {panel === "help"
                ? "Você no controle."
                : panel === "rules"
                  ? "O que estamos simulando."
                  : "Seus últimos percursos."}
            </h2>
            {panel === "help" ? (
              <>
                <p>
                  Antes de sair: coloque o cinto, confira os espelhos, ligue o
                  motor e solte o freio de estacionamento.
                </p>
                <div className="key-grid">
                  {[
                    ["W / ↑", "Acelerar"],
                    ["S / ↓", "Frear"],
                    ["A D / ← →", "Virar o volante"],
                    ["Q / E", "Setas esquerda / direita"],
                    ["B", "Cinto de segurança"],
                    ["M", "Conferir espelhos"],
                    ["I", "Ligar / desligar motor"],
                    ["Espaço", "Freio de estacionamento"],
                    ["Shift", "Segurar a embreagem"],
                    ["1 a 5 / 0 / R", "Marchas / neutro / ré"],
                    ["C", "Trocar câmera"],
                    ["H", "Buzina"],
                    ["F3", "Diagnóstico de desempenho"],
                    ["P / Esc", "Pausar"],
                  ].map(([k, label]) => (
                    <div key={k}>
                      <kbd>{k}</kbd>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
                <p>
                  No câmbio manual, segure Shift enquanto troca de marcha. No
                  automático, selecione D para frente, R para ré e N para
                  neutro. Inverta o sentido apenas com o veículo parado.
                </p>
                <p>
                  Ao terminar o trajeto orientado, pare na vaga verde, coloque
                  em neutro e acione o freio de estacionamento. No celular, use
                  os pedais e as setas na tela.
                </p>
                <button
                  className="text-button"
                  onClick={() => setGraphicsOpen(true)}
                >
                  Configurar gráficos e áudio
                </button>
              </>
            ) : panel === "rules" ? (
              <>
                <p>
                  Perfil educativo: São Paulo, categoria B. Fontes consultadas
                  em 06/12/2026.
                </p>
                <div className="rule-highlight">
                  <ShieldCheck size={22} />
                  <span>
                    Pontuação inicial zero. Pesos 1, 2, 4 e 6. O limite de
                    aprovação é de até 10 pontos.
                  </span>
                </div>
                <p>
                  A baliza não é uma etapa obrigatória no perfil atual. O
                  estacionamento permanece como habilidade de condução e está
                  disponível para treino.
                </p>
                <h3>O que o jogo avalia</h3>
                <p>
                  Cinto, parada obrigatória, semáforo, velocidade e sinalização
                  das conversões. Colisões interrompem a sessão como medida de
                  segurança da simulação. O relógio mostra tempo decorrido; não
                  impomos um limite oficial sem confirmação do percurso local.
                </p>
                <h3>O que ainda é aproximação</h3>
                <p>
                  Física, embreagem, chuva, espelhos, trânsito e julgamento
                  automático. O bairro e o roteiro são fictícios. Não há
                  reprodução de um local de exame, avaliação humana, volante
                  calibrado ou certificação de fidelidade. Conferir espelhos é
                  uma confirmação no painel, não uma medição do olhar.
                </p>
                <div className="sources">
                  <a
                    href="https://www.bibliotecajuridica.sp.gov.br/nova-cnh-detran-sp-atualiza-procedimento-de-avaliacao-dos-exames-praticos/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Governo de SP · Pontuação do exame prático
                  </a>
                  <a
                    href="https://www.gov.br/transportes/pt-br/assuntos/noticias/2026/02/senatran-publica-manual-que-adequa-exame-de-direcao-veicular-a-realidade-do-transito-brasileiro"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Senatran · Manual Brasileiro de Exames
                  </a>
                  <a
                    href="https://detran.sp.gov.br/agendar-pratico"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Detran-SP · Orientações para o exame
                  </a>
                </div>
              </>
            ) : (
              <>
                <p>
                  Os resultados ficam neste navegador. Nenhuma conta é
                  necessária.
                </p>
                {history.length ? (
                  <>
                    <ul className="fault-list">
                      {history.map((h, i) => (
                        <li key={i}>
                          <span>
                            <strong>
                              {modes.find((m) => m.id === h.mode)?.name}
                            </strong>
                            <small>
                              {new Date(h.date).toLocaleString("pt-BR")} ·{" "}
                              {time(h.seconds)}
                              {h.interrupted ? " · Interrompido" : ""}
                            </small>
                          </span>
                          <b>{h.points} pts</b>
                        </li>
                      ))}
                    </ul>
                    <button
                      className="text-button"
                      onClick={() => {
                        setHistory([]);
                        localStorage.removeItem("drive-sp-results");
                      }}
                    >
                      Apagar histórico deste navegador
                    </button>
                  </>
                ) : (
                  <p className="empty-state">
                    Seu primeiro percurso começa quando você estiver pronto.
                  </p>
                )}
              </>
            )}
            <button className="primary" onClick={() => setPanel(null)}>
              Entendi
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
