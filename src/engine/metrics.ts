import type { WebGLRenderer } from "three";
export type Metrics = {
  fps: number;
  low: number;
  frame: number;
  cpu: number;
  gpu: number | null;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  ram: number | null;
  load: number;
  samples: number;
  resolution: string;
  renderer: string;
  physics?: number;
  audio?: number;
  scale?: number;
  vram?: number;
  dropped?: number;
  focused?: boolean;
  visibility?: string;
};
export class FrameMonitor {
  private frames: number[] = [];
  private cpus: number[] = [];
  private previous = 0;
  private published = 0;
  private started = performance.now();
  sample(
    el: HTMLElement,
    renderer: WebGLRenderer,
    cpu: number,
    gpu: number | null = null,
  ) {
    const now = performance.now();
    if (this.previous && now > this.previous) {
      this.frames.push(now - this.previous);
      this.cpus.push(cpu);
    }
    this.previous = now;
    if (this.frames.length > 240) {
      this.frames.shift();
      this.cpus.shift();
    }
    if (now - this.published < 750 || !this.frames.length) return null;
    this.published = now;
    const sorted = [...this.frames].sort((a, b) => a - b),
      avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    const slowest = sorted.slice(-Math.max(1, Math.ceil(sorted.length * 0.01)));
    const memory = (
      performance as Performance & { memory?: { usedJSHeapSize: number } }
    ).memory;
    const m: Metrics = {
      fps: 1000 / avg,
      low: 1000 / (slowest.reduce((a, b) => a + b, 0) / slowest.length),
      frame: avg,
      cpu: this.cpus.reduce((a, b) => a + b, 0) / this.cpus.length,
      gpu,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      ram: memory ? memory.usedJSHeapSize / 1048576 : null,
      load: this.started,
      samples: this.frames.length,
      resolution: `${renderer.domElement.width} × ${renderer.domElement.height}`,
      renderer: "WebGL 2",
    };
    el.dataset.metrics = JSON.stringify(m);
    return m;
  }
  loaded() {
    this.started = performance.now() - this.started;
  }
  suspend() {
    this.previous = 0;
  }
}
export class GpuTimer {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private pending: WebGLQuery[] = [];
  private active: WebGLQuery | null = null;
  value: number | null = null;
  constructor(private gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  }
  begin() {
    if (!this.ext || this.pending.length > 3) return;
    const q = this.gl.createQuery();
    if (q) {
      this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
      this.active = q;
    }
  }
  end() {
    if (this.active && this.ext) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.pending.push(this.active);
      this.active = null;
    }
  }
  poll() {
    if (!this.ext || !this.pending.length) return;
    const q = this.pending[0];
    if (this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) {
      if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT))
        this.value = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6;
      this.gl.deleteQuery(q);
      this.pending.shift();
    }
  }
  dispose() {
    for (const q of this.pending) this.gl.deleteQuery(q);
  }
}
