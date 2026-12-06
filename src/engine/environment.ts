import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { Sky } from "three/addons/objects/Sky.js";
import type { Graphics } from "./settings";
export class Environment {
  textures = new Set<T.Texture>();
  targets = new Set<T.WebGLRenderTarget>();
  private disposed = false;
  sky: Sky;
  sun: T.DirectionalLight;
  pending: Promise<unknown>[] = [];
  ready: Promise<void>;
  surface: T.MeshStandardMaterial;
  constructor(
    scene: T.Scene,
    renderer: T.WebGLRenderer,
    settings: Graphics,
    night: boolean,
    rain: boolean,
  ) {
    this.sky = new Sky();
    this.sky.scale.setScalar(1500);
    const u = this.sky.material.uniforms;
    u.turbidity.value = rain ? 12 : 3;
    u.rayleigh.value = night ? 0.08 : 1.8;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.78;
    u.sunPosition.value.set(-0.65, night ? -0.1 : 0.48, 0.4);
    scene.add(this.sky);
    scene.fog = new T.FogExp2(
      night ? "#14212c" : rain ? "#84959d" : "#b6c6c8",
      rain ? 0.009 : 0.0028,
    );
    scene.add(
      new T.HemisphereLight(
        night ? "#8aa4c3" : "#dbeaff",
        night ? "#1a1b18" : "#6f6e5f",
        night ? 0.23 : 0.55,
      ),
    );
    this.sun = new T.DirectionalLight(
      night ? "#a8c6ff" : "#ffead1",
      night ? 0.38 : rain ? 1.5 : 3.4,
    );
    this.sun.position.set(-55, night ? 65 : 48, 34);
    this.sun.castShadow = settings.shadows > 0;
    this.sun.shadow.mapSize.set(
      settings.shadows || 512,
      settings.shadows || 512,
    );
    Object.assign(this.sun.shadow.camera, {
      left: -28,
      right: 28,
      top: 28,
      bottom: -28,
      near: 1,
      far: 150,
    });
    this.sun.shadow.bias = -0.00015;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 3;
    scene.add(this.sun, this.sun.target);
    this.surface = new T.MeshStandardMaterial({
      color: "#a3a3a3",
      roughness: rain ? 0.27 : 0.94,
      metalness: rain ? 0.08 : 0,
    });
    this.pbr(
      this.surface,
      "asphalt_02",
      new T.Vector2(1, 1),
      renderer,
      settings,
    );
    if (!renderer.extensions.has("EXT_color_buffer_float")) {
      this.ready = Promise.resolve();
      return;
    }
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    // A real sky capture supplies IBL immediately, then the CC0 HDRI replaces it asynchronously.
    const skyScene = new T.Scene();
    const skyCopy = this.sky.clone();
    skyScene.add(skyCopy);
    const fallback = pmrem.fromScene(skyScene, 0.03, 0.1, 1800);
    this.targets.add(fallback);
    scene.environment = fallback.texture;
    scene.environmentIntensity = night ? 0.12 : rain ? 0.55 : 0.75;
    this.ready = new HDRLoader()
      .loadAsync("/assets/environment/industrial_sunset_02_1k.hdr")
      .then((hdr) => {
        if (this.disposed) {
          hdr.dispose();
          return;
        }
        const env = pmrem.fromEquirectangular(hdr);
        this.targets.add(env);
        scene.environment = env.texture;
        this.targets.delete(fallback);
        fallback.dispose();
        hdr.dispose();
      })
      .catch(() => {
        /* The procedural sky IBL remains a real fallback. */
      })
      .finally(() => pmrem.dispose());
  }
  private cache = new Map<string, Promise<T.Texture>>();
  pbr(
    material: T.MeshStandardMaterial,
    name: string,
    repeat: T.Vector2,
    renderer: T.WebGLRenderer,
    settings: Graphics,
  ) {
    for (const [kind, field] of [
      ["diff", "map"],
      ["nor_gl", "normalMap"],
      ["rough", "roughnessMap"],
    ] as const) {
      const key = `${name}/${kind}/${repeat.x}/${repeat.y}/${settings.textures}`;
      let loading = this.cache.get(key);
      if (!loading) {
        loading = new T.TextureLoader()
          .loadAsync(
            `/assets/materials/${name}-${kind}${settings.textures === 2048 ? "-2k" : ""}.jpg`,
          )
          .then((texture) => {
            if (this.disposed) {
              texture.dispose();
              return texture;
            }
            this.textures.add(texture);
            texture.colorSpace =
              kind === "diff" ? T.SRGBColorSpace : T.NoColorSpace;
            texture.wrapS = texture.wrapT = T.RepeatWrapping;
            texture.repeat.copy(repeat);
            texture.anisotropy = Math.min(
              8,
              renderer.capabilities.getMaxAnisotropy(),
            );
            if (settings.textures === 512 && texture.image.width > 512) {
              const c = document.createElement("canvas");
              c.width = c.height = 512;
              c.getContext("2d")!.drawImage(texture.image, 0, 0, 512, 512);
              (texture as T.Texture).image = c;
              texture.needsUpdate = true;
            }
            return texture;
          });
        this.cache.set(key, loading);
      }
      this.pending.push(
        loading
          .then((texture) => {
            if (this.disposed) return;
            material[field] = texture;
            if (field === "normalMap") material.normalScale.set(0.4, 0.4);
            material.needsUpdate = true;
          })
          .catch(() => {}),
      );
    }
  }
  follow(x: number, z: number) {
    // Tight moving shadow frustum, snapped to texels to reduce shimmer.
    const texel = 56 / this.sun.shadow.mapSize.x,
      sx = Math.round(x / texel) * texel,
      sz = Math.round(z / texel) * texel;
    this.sun.position.set(sx - 55, 48, sz + 34);
    this.sun.target.position.set(sx, 0, sz);
  }
  dispose() {
    this.disposed = true;
    this.targets.forEach((t) => t.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
