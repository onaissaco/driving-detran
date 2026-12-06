export type Preset = "low" | "medium" | "high" | "ultra" | "cinematic" | "auto";
export type Graphics = {
  preset: Preset;
  scale: number;
  shadows: number;
  reflections: number;
  ao: boolean;
  bloom: boolean;
  antialias: boolean;
  distance: number;
  textures: number;
  fps: number;
  mirrors: boolean;
  exposure: number;
};
export const presetNames: Record<Preset, string> = {
  low: "Baixo",
  medium: "Médio",
  high: "Alto",
  ultra: "Ultra",
  cinematic: "Cinematográfico",
  auto: "Automático",
};
export function preset(p: Preset): Graphics {
  const levels = {
    low: [0.65, 0, 0, 110, 512],
    medium: [1, 1024, 0, 170, 1024],
    high: [1, 2048, 128, 230, 1024],
    ultra: [1.25, 2048, 256, 300, 2048],
    cinematic: [1.5, 4096, 256, 350, 2048],
    auto: [1, 1024, 0, 180, 1024],
  };
  const a = levels[p];
  return {
    preset: p,
    scale: a[0],
    shadows: a[1],
    reflections: a[2],
    distance: a[3],
    textures: a[4],
    ao: p === "ultra" || p === "cinematic",
    bloom: p !== "low" && p !== "auto",
    antialias: p !== "low",
    fps: 60,
    mirrors: p !== "low",
    exposure: 1,
  };
}
export function loadGraphics(): Graphics {
  try {
    const raw = JSON.parse(localStorage.getItem("drive-sp-graphics") || "null");
    if (raw && raw.preset in presetNames)
      return sanitizeGraphics({ ...preset(raw.preset), ...raw });
  } catch {}
  return preset("auto");
}
export function sanitizeGraphics(g: Graphics): Graphics {
  return {
    ...g,
    scale: Math.max(0.5, Math.min(1.5, Number(g.scale) || 0.85)),
    shadows: [0, 512, 1024, 2048, 4096].includes(g.shadows) ? g.shadows : 1024,
    reflections: [0, 128, 256].includes(g.reflections) ? g.reflections : 0,
    distance: Math.max(100, Math.min(350, Number(g.distance) || 180)),
    textures: [512, 1024, 2048].includes(g.textures) ? g.textures : 1024,
    fps: [30, 60, 120, 144, 0].includes(g.fps) ? g.fps : 60,
    exposure: Math.max(0.6, Math.min(1.5, Number(g.exposure) || 1)),
  };
}
export class AdaptiveResolution {
  scale: number;
  private slow = 0;
  private fast = 0;
  constructor(initial: number) {
    this.scale = Math.max(0.85, Math.min(1.25, initial));
  }
  sample(frameMs: number, target: number) {
    if (frameMs > target * 1.2) {
      this.slow++;
      this.fast = 0;
    } else if (frameMs < target * 0.9) {
      this.fast++;
      this.slow = 0;
    } else {
      this.slow = 0;
      this.fast = 0;
    }
    if (this.slow >= 3) {
      this.scale = Math.max(0.85, this.scale - 0.1);
      this.slow = 0;
      return true;
    }
    if (this.fast >= 12) {
      this.scale = Math.min(1.25, this.scale + 0.05);
      this.fast = 0;
      return true;
    }
    return false;
  }
}
