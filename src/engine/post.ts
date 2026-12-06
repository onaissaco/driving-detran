import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import type { Graphics } from "./settings";
export class PostPipeline {
  composer: EffectComposer;
  private ao?: SSAOPass;
  constructor(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    g: Graphics,
  ) {
    const target = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      format: T.RGBAFormat,
      depthBuffer: true,
    });
    target.samples = g.antialias
      ? Math.min(4, renderer.capabilities.maxSamples)
      : 0;
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    if (g.ao) {
      this.ao = new SSAOPass(scene, camera, 512, 512);
      this.ao.kernelRadius = 5;
      this.ao.minDistance = 0.001;
      this.ao.maxDistance = 0.05;
      this.composer.addPass(this.ao);
    }
    if (g.bloom)
      this.composer.addPass(
        new UnrealBloomPass(new T.Vector2(512, 512), 0.08, 0.3, 2.5),
      );
    this.composer.addPass(new OutputPass());
    if (g.antialias) this.composer.addPass(new SMAAPass());
  }
  resize(w: number, h: number) {
    this.composer.setSize(w, h);
    this.ao?.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  }
  render(dt: number) {
    this.composer.render(dt);
  }
  dispose() {
    this.composer.passes.forEach((p) => p.dispose());
    this.composer.dispose();
  }
}
