import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SimState, Controls } from "./sim";
import { step, route, signalGreen, warn } from "./sim";
import { FrameMonitor, GpuTimer, type Metrics } from "./engine/metrics";
import { FixedStep } from "./engine/fixedStep";
import { AdaptiveResolution, type Graphics } from "./engine/settings";
import { Vehicle } from "./engine/vehicle";
import { Environment } from "./engine/environment";
import type { PostPipeline } from "./engine/post";
import { buildCity } from "./engine/city";
import type { DrivingAudio } from "./engine/audio";
import { overlaps } from "./engine/collision";
import { trafficPose } from "./engine/traffic";

function batchCity(scene: T.Scene, exclude: T.Object3D[]) {
  scene.updateMatrixWorld(true);
  const batches = new Map<
      string,
      { material: T.Material; geometries: T.BufferGeometry[] }
    >(),
    remove: T.Mesh[] = [];
  scene.traverse((o) => {
    if (
      o instanceof T.Mesh &&
      !exclude.includes(o) &&
      !Array.isArray(o.material) &&
      !(o.material instanceof T.ShaderMaterial)
    ) {
      const center = new T.Vector3();
      o.getWorldPosition(center);
      const key = `${o.material.uuid}/${Math.floor(center.x / 40)}/${Math.floor(center.z / 40)}`;
      const group = batches.get(key) || {
        material: o.material,
        geometries: [] as T.BufferGeometry[],
      };
      group.geometries.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
      batches.set(key, group);
      remove.push(o);
    }
  });
  const originalGeometry = new Set<T.BufferGeometry>();
  remove.forEach((m) => {
    m.removeFromParent();
    originalGeometry.add(m.geometry);
  });
  originalGeometry.forEach((g) => g.dispose());
  batches.forEach(({ material, geometries }) => {
    const geometry = mergeGeometries(geometries);
    if (geometry) {
      geometry.computeBoundingSphere();
      const m = new T.Mesh(geometry, material);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }
    geometries.forEach((g) => g.dispose());
  });
}
function disposeScene(scene: T.Scene) {
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>(),
    textures = new Set<T.Texture>();
  scene.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points) {
      geometries.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        materials.add(m);
        for (const v of Object.values(m))
          if (v instanceof T.Texture) textures.add(v);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}

export default function World({
  state,
  input,
  onTick,
  graphics,
  audio,
  onMetrics,
}: {
  state: SimState;
  input: React.RefObject<Controls>;
  onTick: () => void;
  graphics: Graphics;
  audio: DrivingAudio;
  onMetrics: (m: Metrics) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    tick = useRef(onTick),
    metricsRef = useRef(onMetrics);
  tick.current = onTick;
  metricsRef.current = onMetrics;
  const [status, setStatus] = useState("Preparando materiais e iluminação…");
  useEffect(() => {
    const el = host.current!,
      monitor = new FrameMonitor();
    let alive = true,
      frame = 0;
    setStatus("Preparando materiais e iluminação…");
    let dispose = () => {};
    const startup = window.setTimeout(() => {
      let renderer: T.WebGLRenderer;
      try {
        renderer = new T.WebGLRenderer({
          antialias: false,
          powerPreference: "high-performance",
          stencil: false,
        });
      } catch {
        setStatus(
          "WebGL 2 indisponível. Ative a aceleração gráfica e recarregue o navegador.",
        );
        return;
      }
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure =
        (state.night ? 0.7 : 0.95) * graphics.exposure;
      renderer.shadowMap.enabled = graphics.shadows > 0;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.info.autoReset = false;
      el.prepend(renderer.domElement);
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(55, 1, 0.08, graphics.distance),
        env = new Environment(
          scene,
          renderer,
          graphics,
          state.night,
          state.weather === "rain",
        );
      const city = buildCity(scene, env, renderer, graphics, state);
      batchCity(scene, [...city.lights]);
      city.leafGeo.dispose();
      const player = new Vehicle("#c6cbd0", true);
      if (
        graphics.preset === "cinematic" &&
        renderer.extensions.has("EXT_color_buffer_float")
      ) {
        player.glass.transmission = 0.9;
        player.glass.opacity = 1;
        player.glass.transparent = false;
        player.glass.thickness = 0.02;
        player.glass.ior = 1.5;
      }
      scene.add(player.root);
      const ai = Array.from({ length: 5 }, (_, i) => {
        const car = new Vehicle(
          ["#644c43", "#556b72", "#999a89", "#b6b9b2", "#303c45"][i],
          false,
          false,
        );
        const lod = new T.LOD();
        lod.addLevel(car.root, 0);
        const far = new T.Mesh(
          new T.BoxGeometry(1.8, 1.3, 4),
          new T.MeshStandardMaterial({
            color: ["#644c43", "#556b72", "#999a89", "#b6b9b2", "#303c45"][i],
            roughness: 0.55,
          }),
        );
        far.position.y = 0.8;
        far.castShadow = true;
        const farGroup = new T.Group();
        farGroup.add(far);
        lod.addLevel(farGroup, 65);
        scene.add(lod);
        return { car, lod, x: 0, z: 0, speed: 3 + i * 0.3, heading: 0 };
      });
      const pedestrian = new T.Group();
      const body = new T.Mesh(
        new T.CapsuleGeometry(0.22, 0.65, 4, 8),
        new T.MeshStandardMaterial({ color: "#886a55" }),
      );
      body.position.y = 1;
      pedestrian.add(body);
      const head = new T.Mesh(
        new T.SphereGeometry(0.17, 12, 8),
        new T.MeshStandardMaterial({ color: "#ae8972" }),
      );
      head.position.y = 1.58;
      pedestrian.add(head);
      scene.add(pedestrian);
      const ring = new T.Mesh(
        new T.TorusGeometry(2, 0.06, 8, 48),
        new T.MeshBasicMaterial({
          color: "#d5b56a",
          transparent: true,
          opacity: 0.7,
          depthWrite: false,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      scene.add(ring);
      let rain: T.Points<T.BufferGeometry, T.ShaderMaterial> | undefined;
      const rainTime = { value: 0 };
      if (state.weather === "rain") {
        const g = new T.BufferGeometry(),
          v = new Float32Array(3000);
        for (let i = 0; i < v.length; i += 3) {
          v[i] = (Math.random() - 0.5) * 70;
          v[i + 1] = Math.random() * 30;
          v[i + 2] = (Math.random() - 0.5) * 70;
        }
        g.setAttribute("position", new T.BufferAttribute(v, 3));
        rain = new T.Points(
          g,
          new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { time: rainTime },
            vertexShader:
              "uniform float time;void main(){vec3 p=position;p.y=mod(p.y-time*17.,30.);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(34./-mv.z,1.,3.);}",
            fragmentShader: "void main(){gl_FragColor=vec4(.72,.8,.84,.45);}",
          }),
        );
        rain.frustumCulled = false;
        scene.add(rain);
      }
      let post: PostPipeline | undefined;
      const postReady =
        renderer.extensions.has("EXT_color_buffer_float") &&
        (graphics.bloom || graphics.ao || graphics.antialias)
          ? import("./engine/post")
              .then(({ PostPipeline }) => {
                if (alive) {
                  post = new PostPipeline(renderer, scene, camera, graphics);
                  resize();
                }
              })
              .catch(() => {
                post?.dispose();
                post = undefined;
              })
          : Promise.resolve();
      const cubeTarget =
        graphics.reflections &&
        renderer.extensions.has("EXT_color_buffer_float")
          ? new T.WebGLCubeRenderTarget(graphics.reflections, {
              generateMipmaps: true,
              minFilter: T.LinearMipmapLinearFilter,
              type: T.HalfFloatType,
            })
          : undefined;
      const cube = cubeTarget
        ? new T.CubeCamera(0.5, 150, cubeTarget)
        : undefined;
      if (cubeTarget) {
        player.paint.envMap = cubeTarget.texture;
        player.glass.envMap = cubeTarget.texture;
      }
      const mirrorTarget = new T.WebGLRenderTarget(384, 128),
        mirrorCamera = new T.PerspectiveCamera(55, 3, 0.15, 120),
        mirrorScene = new T.Scene(),
        mirrorOrtho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const mirrorQuad = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.MeshBasicMaterial({
          map: mirrorTarget.texture,
          toneMapped: false,
          side: T.DoubleSide,
        }),
      );
      mirrorQuad.scale.x = -1;
      mirrorScene.add(mirrorQuad);
      const gpu = new GpuTimer(renderer.getContext() as WebGL2RenderingContext),
        physics = new FixedStep(),
        adaptive = new AdaptiveResolution(
          graphics.preset === "auto" &&
            ((navigator.hardwareConcurrency || 8) <= 4 ||
              ((navigator as Navigator & { deviceMemory?: number })
                .deviceMemory || 8) <= 4)
            ? Math.max(0.85, Math.min(graphics.scale, 1))
            : graphics.scale,
        );
      const forward = new T.Vector3(),
        eye = new T.Vector3(),
        look = new T.Vector3(),
        target = new T.Vector3(),
        axisY = new T.Vector3(0, 1, 0);
      const previous = { x: state.x, z: state.z, heading: state.heading };
      let lastRender = 0,
        lastNow = performance.now(),
        ui = 0,
        audioAt = 0,
        cubeAt = -10,
        cubeX = 999,
        cubeZ = 999,
        mirrorAt = 0,
        cpuPressure = 0,
        economicalCPU = false,
        shadowAt = -1000,
        first = true;
      let contextLost = false;
      let width = 1,
        height = 1,
        ratio = 1,
        phase = 0,
        physicsCpu = 0;
      function resize() {
        width = Math.max(1, el.clientWidth);
        height = Math.max(1, el.clientHeight);
        ratio =
          Math.min(1.5, window.devicePixelRatio || 1) *
          (graphics.preset === "auto" ? adaptive.scale : graphics.scale);
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height);
        post?.resize(Math.round(width * ratio), Math.round(height * ratio));
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(el);
      resize();
      const lost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
        audio.mute();
        tick.current();
        state.paused = true;
        setStatus(
          "Contexto gráfico interrompido. Recarregue para retomar com segurança.",
        );
      };
      renderer.domElement.addEventListener("webglcontextlost", lost);
      const restored = () =>
        setStatus(
          "Contexto restaurado. Recarregue para reiniciar os recursos.",
        );
      renderer.domElement.addEventListener("webglcontextrestored", restored);
      Promise.allSettled([env.ready, ...env.pending, postReady]).then(
        async () => {
          if (!alive) return;
          try {
            await renderer.compileAsync(scene, camera);
          } catch {}
          if (alive) {
            monitor.loaded();
            setStatus("");
            lastNow = performance.now();
            frame = requestAnimationFrame(animate);
          }
        },
      );
      function animate(now: number) {
        if (contextLost) return;
        frame = requestAnimationFrame(animate);
        const raw = Math.max(0, (now - lastNow) / 1000);
        lastNow = now;
        if (document.hidden) {
          physics.reset();
          monitor.suspend();
          return;
        }
        const physicsStart = performance.now();
        const alpha = physics.advance(raw, (dt) => {
          previous.x = state.x;
          previous.z = state.z;
          previous.heading = state.heading;
          step(state, input.current, dt);
        });
        physicsCpu = performance.now() - physicsStart;
        if (graphics.fps && now - lastRender < 1000 / graphics.fps - 0.5)
          return;
        const dt = Math.min(0.1, (now - lastRender) / 1000 || 1 / 60);
        lastRender = graphics.fps
          ? now - ((now - lastRender) % (1000 / graphics.fps))
          : now;
        const cpuStart = performance.now();
        phase += dt;
        renderer.info.reset();
        gpu.poll();
        const x = previous.x + (state.x - previous.x) * alpha,
          z = previous.z + (state.z - previous.z) * alpha,
          heading =
            previous.heading + (state.heading - previous.heading) * alpha;
        player.root.position.set(x, 0, z);
        player.root.rotation.y = heading;
        player.update(state, input.current, dt, phase);
        const shadowDue =
          shadowAt < 0 ||
          (state.running &&
            !state.paused &&
            !state.finished &&
            now - shadowAt >
              1000 /
                (graphics.shadows >= 4096
                  ? 60
                  : graphics.shadows >= 2048
                    ? 30
                    : 20));
        if (shadowDue) env.follow(x, z);
        forward.set(-Math.sin(heading), 0, -Math.cos(heading));
        target.set(x, 1.25, z);
        if (state.camera === "cockpit") {
          eye.set(-0.4, 1.42, 0.42).applyAxisAngle(axisY, heading);
          eye.x += x;
          eye.z += z;
          eye.y += state.pitch * 0.13;
          look.copy(eye).addScaledVector(forward, 30);
        } else if (state.camera === "top") {
          eye.set(x, 65, z + 3);
          look.copy(target);
        } else {
          eye.copy(target).addScaledVector(forward, -7.6);
          eye.y += 2.2;
          look.copy(target).addScaledVector(forward, 2);
          look.y = 1;
        }
        camera.position.lerp(
          eye,
          first || state.camera === "cockpit" ? 1 : 1 - Math.exp(-dt * 5),
        );
        camera.lookAt(look);
        first = false;
        const desiredExposure =
          (state.night ? 0.7 : state.camera === "cockpit" ? 1.05 : 0.95) *
          graphics.exposure;
        renderer.toneMappingExposure = T.MathUtils.damp(
          renderer.toneMappingExposure,
          desiredExposure,
          1.4,
          dt,
        );
        ring.visible = state.mode === "guided" && !!route[state.checkpoint];
        if (ring.visible)
          ring.position.set(
            route[state.checkpoint].x,
            0.09,
            route[state.checkpoint].z,
          );
        city.lights.forEach((l, i) =>
          (l.material as T.MeshBasicMaterial).color.set(
            i === (signalGreen(state.elapsed) ? 2 : 0)
              ? ["#ff4a25", "#ffca34", "#4cfd89"][i]
              : "#1e2424",
          ),
        );
        ai.forEach((a, i) => {
          const pose = trafficPose(i * 87 + 40 + state.elapsed * a.speed);
          a.x = pose.x;
          a.z = pose.z;
          a.heading = pose.heading;
          a.lod.position.set(a.x, 0, a.z);
          a.lod.rotation.y = a.heading;
          a.car.wheels.forEach(
            (w) => (w.rotation.x = (state.elapsed * a.speed) / 0.35),
          );
          if (
            state.running &&
            !state.paused &&
            !state.finished &&
            state.elapsed > state.collisionCooldown &&
            overlaps(x, z, heading, 1.8, 4, a.x, a.z, a.heading, 1.8, 4)
          ) {
            state.speed = 0;
            state.safetyInterrupted = true;
            state.finished = true;
            warn(
              state,
              "Colisão com outro veículo. Treino interrompido por segurança.",
            );
          }
        });
        pedestrian.position.set(
          41.5,
          0,
          -61 + ((state.elapsed % 24) / 24) * 12,
        );
        pedestrian.visible = !signalGreen(state.elapsed);
        if (
          pedestrian.visible &&
          state.running &&
          !state.paused &&
          !state.finished &&
          Math.hypot(x - 41.5, z - pedestrian.position.z) < 1.5
        ) {
          state.speed = 0;
          state.finished = true;
          state.safetyInterrupted = true;
          warn(state, "Treino interrompido: risco de atropelamento.");
        }
        if (rain) {
          rain.position.set(x, 0, z);
          rainTime.value = phase;
        }
        if (now - audioAt > 32) {
          audio.update(state, input.current, ai, (now - audioAt) / 1000);
          audioAt = now;
        }
        gpu.begin();
        if (
          cube &&
          now - cubeAt > 1000 &&
          Math.hypot(x - cubeX, z - cubeZ) > 3
        ) {
          const visible = player.root.visible;
          player.root.visible = false;
          cube.position.set(x, 1.3, z);
          cube.update(renderer, scene);
          player.root.visible = visible;
          cubeAt = now;
          cubeX = x;
          cubeZ = z;
        }
        const mirror = graphics.mirrors && state.camera === "cockpit";
        if (mirror && now - mirrorAt > (economicalCPU ? 250 : 100)) {
          player.root.visible = false;
          mirrorCamera.position.copy(eye);
          mirrorCamera.lookAt(look.copy(eye).addScaledVector(forward, -30));
          renderer.setRenderTarget(mirrorTarget);
          renderer.render(scene, mirrorCamera);
          renderer.setRenderTarget(null);
          player.root.visible = true;
          mirrorAt = now;
        }
        renderer.shadowMap.needsUpdate = shadowDue;
        if (shadowDue) shadowAt = now;
        if (post) post.render(dt);
        else renderer.render(scene, camera);
        if (mirror) {
          renderer.autoClear = false;
          renderer.setViewport(width - 244, height - 281, 220, 76);
          renderer.clearDepth();
          renderer.render(mirrorScene, mirrorOrtho);
          renderer.setViewport(0, 0, width, height);
          renderer.autoClear = true;
        }
        gpu.end();
        el.dataset.audioLevel = String(audio.level);
        const metric = monitor.sample(
          el,
          renderer,
          performance.now() - cpuStart + physicsCpu,
          gpu.value,
        );
        if (metric) {
          metric.physics = physicsCpu;
          metric.audio = audio.cpu;
          metric.scale =
            graphics.preset === "auto" ? adaptive.scale : graphics.scale;
          metric.vram = estimateVRAM(
            scene,
            renderer,
            graphics,
            cubeTarget?.width || 0,
          );
          metric.dropped = physics.dropped;
          metric.focused = document.hasFocus();
          metric.visibility = document.visibilityState;
          el.dataset.metrics = JSON.stringify(metric);
          metricsRef.current(metric);
          if (
            graphics.preset === "auto" &&
            document.hasFocus() &&
            metric.samples > 30
          ) {
            const budget = 1000 / (graphics.fps || 60);
            // Do not mistake an externally throttled RAF for a pixel/GPU bottleneck.
            const schedulingBound =
              metric.frame > budget * 1.8 &&
              metric.cpu < budget * 0.45 &&
              metric.gpu !== null &&
              metric.gpu < budget * 0.55;
            if (!schedulingBound && adaptive.sample(metric.frame, budget))
              resize();
            cpuPressure =
              metric.cpu > budget * 0.7
                ? Math.min(5, cpuPressure + 1)
                : Math.max(0, cpuPressure - 1);
            const economical = cpuPressure >= 3;
            if (economical !== economicalCPU) {
              economicalCPU = economical;
              camera.far = economical
                ? Math.min(130, graphics.distance)
                : graphics.distance;
              camera.updateProjectionMatrix();
              ai.forEach(
                (a) => (a.lod.levels[1].distance = economical ? 35 : 65),
              );
            }
          }
        }
        if (now - ui > 100) {
          tick.current();
          ui = now;
        }
      }
      dispose = () => {
        alive = false;
        cancelAnimationFrame(frame);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener("webglcontextlost", lost);
        renderer.domElement.removeEventListener(
          "webglcontextrestored",
          restored,
        );
        gpu.dispose();
        env.dispose();
        post?.dispose();
        cubeTarget?.dispose();
        mirrorTarget.dispose();
        disposeScene(mirrorScene);
        disposeScene(scene);
        renderer.renderLists.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(startup);
      dispose();
    };
  }, [state, input, graphics, audio]);
  return (
    <div
      ref={host}
      className="world"
      aria-label="Cenário tridimensional de direção"
    >
      {status && (
        <div className="render-status" role="status">
          {status}
        </div>
      )}
      {graphics.mirrors && state.camera === "cockpit" && (
        <div
          className="rear-mirror"
          aria-label="Retrovisor com visão traseira ao vivo"
        >
          <span>RETROVISOR</span>
        </div>
      )}
    </div>
  );
}
function estimateVRAM(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  g: Graphics,
  cube: number,
) {
  const textures = new Set<T.Texture>(),
    buffers = new Set<ArrayBufferLike>();
  let bytes = 0;
  scene.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points) {
      for (const a of Object.values(
        o.geometry.attributes,
      ) as T.BufferAttribute[])
        if ("array" in a && !buffers.has(a.array.buffer)) {
          buffers.add(a.array.buffer);
          bytes += a.array.byteLength;
        }
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        for (const v of Object.values(m))
          if (v instanceof T.Texture) textures.add(v);
    }
  });
  textures.forEach((t) => {
    const image = t.image as { width?: number; height?: number } | undefined;
    if (image?.width && image.height)
      bytes += (image.width * image.height * 4 * 4) / 3;
  });
  bytes +=
    renderer.domElement.width * renderer.domElement.height * (g.ao ? 56 : 24) +
    g.shadows * g.shadows * 4 +
    (cube * cube * 6 * 8 * 4) / 3;
  return bytes / 1048576;
}
