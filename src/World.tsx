import { useEffect, useRef } from "react";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SimState, Controls } from "./sim";
import { step, route, signalGreen, warn } from "./sim";

const materialCache = new Map<string, T.MeshStandardMaterial>();
const mat = (color: T.ColorRepresentation, roughness = 0.85) => {
  const key = `${color}/${roughness}`;
  if (!materialCache.has(key))
    materialCache.set(key, new T.MeshStandardMaterial({ color, roughness }));
  return materialCache.get(key)!;
};
function box(
  parent: T.Object3D,
  size: number[],
  pos: number[],
  material: T.Material,
) {
  const mesh = new T.Mesh(
    new T.BoxGeometry(...(size as [number, number, number])),
    material,
  );
  mesh.position.set(...(pos as [number, number, number]));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function label(
  text: string,
  bg: string,
  fg: string,
  width = 512,
  height = 192,
) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${height * 0.4}px Arial`;
  ctx.fillText(text, width / 2, height / 2);
  return new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    side: T.DoubleSide,
  });
}
function car(color: string, training = false) {
  const g = new T.Group(),
    paint = mat(color, 0.3),
    glass = mat("#374f58", 0.15),
    rubber = mat("#1e2325");
  box(g, [1.76, 0.52, 3.8], [0, 0.65, 0], paint);
  box(g, [1.55, 0.7, 1.95], [0, 1.23, 0.18], glass);
  box(g, [1.58, 0.08, 1.48], [0, 1.61, 0.3], paint);
  box(g, [1.58, 0.2, 0.9], [0, 0.97, -1.3], paint);
  box(g, [1.55, 0.12, 0.1], [0, 0.47, -1.94], mat("#c2c5c3", 0.3));
  for (const x of [-0.9, 0.9]) {
    for (const z of [-1.16, 1.15]) {
      const wheel = new T.Mesh(
        new T.CylinderGeometry(0.34, 0.34, 0.22, 20),
        rubber,
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.38, z);
      wheel.castShadow = true;
      g.add(wheel);
      const hub = new T.Mesh(
        new T.CylinderGeometry(0.19, 0.19, 0.235, 12),
        mat("#a9afb2", 0.3),
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      g.add(hub);
    }
    box(g, [0.22, 0.16, 0.3], [x, 1.22, -0.6], paint);
    if (training) {
      box(g, [0.015, 0.22, 3.4], [x * 0.985, 0.8, 0], mat("#e7b736"));
    }
  }
  for (const x of [-0.59, 0.59]) {
    box(g, [0.44, 0.17, 0.04], [x, 0.82, -1.92], mat("#fff5cb"));
    box(g, [0.42, 0.17, 0.04], [x, 0.8, 1.92], mat("#b83227"));
  }
  box(
    g,
    [0.55, 0.16, 0.04],
    [0, 0.55, 1.93],
    label("DRIVE SP", "#ecefe9", "#253c39", 256, 64),
  );
  if (training)
    box(
      g,
      [0.9, 0.23, 0.6],
      [0, 1.77, 0],
      label("AUTOESCOLA", "#efca4a", "#15251c", 512, 128),
    );
  return g;
}

export default function World({
  state,
  input,
  onTick,
  quality,
}: {
  state: SimState;
  input: React.RefObject<Controls>;
  onTick: () => void;
  quality: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    tick = useRef(onTick);
  tick.current = onTick;
  useEffect(() => {
    const el = host.current!;
    materialCache.clear();
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: quality,
        powerPreference: "high-performance",
      });
    } catch {
      el.innerHTML =
        '<div class="webgl-error">Não foi possível iniciar o 3D. Ative a aceleração gráfica do navegador e recarregue.</div>';
      return;
    }
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, quality ? 1.75 : 1),
    );
    renderer.shadowMap.enabled = quality;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = state.night ? 0.85 : 1.15;
    el.appendChild(renderer.domElement);
    const scene = new T.Scene();
    scene.background = new T.Color(
      state.night
        ? "#172a3d"
        : state.weather === "rain"
          ? "#a0b3bc"
          : "#b8d9e5",
    );
    scene.fog = new T.Fog(scene.background, 100, 340);
    const camera = new T.PerspectiveCamera(56, 1, 0.1, 500);
    scene.add(
      new T.HemisphereLight(
        state.night ? "#7489a9" : "#d9efff",
        "#798364",
        state.night ? 1.0 : 2.3,
      ),
    );
    const sun = new T.DirectionalLight(
      state.night ? "#cbdfff" : "#fff2d8",
      state.night ? 0.7 : 3.2,
    );
    sun.position.set(-75, 100, 35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -105,
      right: 105,
      top: 105,
      bottom: -105,
      near: 1,
      far: 250,
    });
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const asphaltCanvas = document.createElement("canvas");
    asphaltCanvas.width = asphaltCanvas.height = 128;
    const ac = asphaltCanvas.getContext("2d")!;
    let seed = 271;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const pixels = ac.createImageData(128, 128);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = 70 + random() * 20;
      pixels.data[i] = v;
      pixels.data[i + 1] = v + 2;
      pixels.data[i + 2] = v + 4;
      pixels.data[i + 3] = 255;
    }
    ac.putImageData(pixels, 0, 0);
    const texture = new T.CanvasTexture(asphaltCanvas);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(12, 1);
    const asphalt = new T.MeshStandardMaterial({
      map: texture,
      roughness: state.weather === "rain" ? 0.27 : 0.95,
      color: "#a0a5a7",
    });
    box(scene, [600, 0.2, 600], [0, -0.25, 0], mat("#78916a"));
    const sidewalk = mat("#c9c6bc"),
      curb = mat("#e2dfd3"),
      stripe = mat("#f2e8cb"),
      yellow = mat("#dabd57");
    for (const x of [-55, 55])
      box(scene, [12, 0.08, 122], [x, -0.02, 0], asphalt);
    for (const z of [-55, 55])
      box(scene, [122, 0.08, 12], [0, -0.015, z], asphalt);
    box(scene, [97, 0.21, 97], [0, 0.02, 0], sidewalk);
    box(scene, [93, 0.25, 93], [0, 0.07, 0], mat("#7d976b"));
    for (const side of [-1, 1]) {
      box(scene, [0.25, 0.24, 97], [side * 48.6, 0.11, 0], curb);
      box(scene, [97, 0.24, 0.25], [0, 0.11, side * 48.6], curb);
      box(scene, [5, 0.22, 140], [side * 64, 0.03, 0], sidewalk);
      box(scene, [140, 0.22, 5], [0, 0.03, side * 64], sidewalk);
      for (let p = -44; p <= 44; p += 7) {
        box(scene, [0.12, 0.02, 3.2], [side * 55, 0.04, p], yellow);
        box(scene, [3.2, 0.02, 0.12], [p, 0.04, side * 55], yellow);
      }
    }
    // Procedural neighbourhood: masonry, shopfronts, terracotta roofs, windows and trees.
    const wallColors = [
      "#d6c2a3",
      "#e0dfd4",
      "#c3cbbf",
      "#a9bdc5",
      "#d5b59a",
      "#e0d1b2",
    ];
    function building(
      x: number,
      z: number,
      w: number,
      d: number,
      h: number,
      index: number,
    ) {
      const g = new T.Group();
      g.position.set(x, 0, z);
      scene.add(g);
      box(
        g,
        [w, h, d],
        [0, h / 2, 0],
        mat(wallColors[index % wallColors.length]),
      );
      box(g, [w + 0.5, 0.35, d + 0.5], [0, h, 0], mat("#a77c62"));
      const window = mat(state.night ? "#dbb967" : "#54717b", 0.28);
      for (let y = 2.1; y < h - 0.5; y += 2.7)
        for (let a = -w / 2 + 1.2; a < w / 2 - 0.5; a += 2.2) {
          for (const face of [-1, 1]) {
            box(g, [1.1, 1.25, 0.09], [a, y, face * (d / 2 + 0.02)], window);
            box(
              g,
              [1.3, 0.09, 0.25],
              [a, y - 0.65, face * (d / 2 + 0.1)],
              curb,
            );
          }
        }
      for (let y = 2.1; y < h - 0.5; y += 2.7)
        for (const face of [-1, 1])
          for (let a = -d / 2 + 1.3; a < d / 2 - 0.5; a += 2.4)
            box(g, [0.09, 1.25, 1.1], [face * (w / 2 + 0.02), y, a], window);
      box(g, [1.5, 2.2, 0.1], [0, 1.1, d / 2 + 0.05], mat("#4d5b50"));
      if (index % 4 === 0) {
        box(
          g,
          [w * 0.85, 0.75, 0.12],
          [0, 3.4, d / 2 + 0.15],
          label(
            ["PADARIA", "MERCADO", "FARMÁCIA"][index % 3],
            "#365c4e",
            "#fff7e6",
          ),
        );
        box(g, [w, 0.12, 1.4], [0, 2.8, d / 2 + 0.6], mat("#bb7050"));
      }
    }
    let index = 0;
    for (const x of [-34, -12, 12, 34])
      for (const z of [-34, 34])
        building(
          x,
          z,
          14 + random() * 3,
          13,
          5 + Math.floor(random() * 4) * 2.7,
          index++,
        );
    for (let a = -85; a <= 85; a += 22)
      for (const side of [-1, 1]) {
        building(a, side * 78, 14, 13, 5 + random() * 15, index++);
        building(side * 80, a, 12, 14, 6 + random() * 12, index++);
      }
    function tree(x: number, z: number, scale = 1) {
      const trunk = new T.Mesh(
        new T.CylinderGeometry(0.17 * scale, 0.24 * scale, 3.6 * scale, 7),
        mat("#796348"),
      );
      trunk.position.set(x, 1.8 * scale, z);
      trunk.castShadow = true;
      scene.add(trunk);
      for (let i = 0; i < 3; i++) {
        const foliage = new T.Mesh(
          new T.IcosahedronGeometry((1.6 + i * 0.15) * scale, 2),
          mat(["#506e42", "#64854c", "#719351"][i]),
        );
        foliage.position.set(x + (i - 1) * 0.7, (3.6 + i * 0.55) * scale, z);
        foliage.castShadow = true;
        scene.add(foliage);
      }
    }
    for (let a = -42; a <= 42; a += 14)
      for (const side of [-1, 1]) {
        tree(side * 45, a, 0.85 + random() * 0.3);
        tree(a, side * 65, 0.8 + random() * 0.4);
      }
    // Park with a paved walk and benches.
    box(scene, [65, 0.12, 4], [0, 0.05, 0], sidewalk);
    for (let x = -28; x <= 28; x += 14) {
      tree(x, -10, 1.1);
      tree(x, 12, 1.2);
      box(scene, [3, 0.18, 0.75], [x, 0.65, 3.5], mat("#85664d"));
      box(scene, [3, 0.65, 0.15], [x, 1, 3.9], mat("#85664d"));
    }
    const poleMaterial = mat("#657075", 0.6);
    function sign(
      x: number,
      z: number,
      text: string,
      rotation = 0,
      stopSign = false,
    ) {
      const g = new T.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotation;
      box(g, [0.09, 2.6, 0.09], [0, 1.3, 0], poleMaterial);
      const m = new T.Mesh(
        stopSign
          ? new T.CircleGeometry(0.67, 8)
          : new T.CircleGeometry(0.67, 40),
        label(
          text,
          stopSign ? "#a62c26" : "#f7f5e8",
          stopSign ? "#ffffff" : "#242a2a",
          256,
          256,
        ),
      );
      m.position.y = 2.45;
      g.add(m);
      scene.add(g);
    }
    sign(-48, -39, "PARE", 0, true);
    sign(-48, 16, "30");
    sign(15, -48, "30", -Math.PI / 2);
    box(scene, [5, 0.025, 0.35], [-52.2, 0.055, -40], stripe);
    const trafficLight = new T.Group();
    trafficLight.position.set(40, 0, -47.8);
    trafficLight.rotation.y = -Math.PI / 2;
    scene.add(trafficLight);
    box(trafficLight, [0.13, 4.2, 0.13], [0, 2.1, 0], poleMaterial);
    box(trafficLight, [0.6, 1.7, 0.4], [0, 3.8, 0], mat("#26302d"));
    const lights = ["#d43b30", "#d9a62c", "#46ab69"].map((c, i) => {
      const m = new T.Mesh(
        new T.CircleGeometry(0.18, 24),
        new T.MeshBasicMaterial({ color: c }),
      );
      m.position.set(0, 4.3 - i * 0.48, 0.21);
      trafficLight.add(m);
      return m;
    });
    for (let z = -59.5; z < -49; z += 1.4)
      box(scene, [3.1, 0.025, 0.65], [41.5, 0.055, z], stripe);
    box(scene, [0.35, 0.025, 5], [38, 0.055, -52.2], stripe);
    for (let a = -40; a < 50; a += 27)
      for (const side of [-1, 1]) {
        const x = side * 63,
          z = a;
        box(scene, [0.12, 6, 0.12], [x, 3, z], poleMaterial);
        box(scene, [1.8, 0.09, 0.12], [x - side * 0.8, 6, z], poleMaterial);
        box(
          scene,
          [0.65, 0.12, 0.4],
          [x - side * 1.5, 5.95, z],
          mat("#ecddad"),
        );
        if (state.night) {
          const l = new T.PointLight("#ffdfaa", 35, 17, 2);
          l.position.set(x - side * 1.5, 5.5, z);
          scene.add(l);
        }
      }
    // Marked final parking bay, with no mandatory timed baliza.
    for (const x of [-53.8, -50.6])
      box(scene, [0.1, 0.025, 9], [x, 0.06, 31], mat("#c9e4bf"));
    for (const z of [26.5, 35.5])
      box(scene, [3.2, 0.025, 0.1], [-52.2, 0.06, z], mat("#c9e4bf"));
    // Batch the static neighbourhood by material to reduce draw calls on mobile GPUs.
    scene.updateMatrixWorld(true);
    const batches = new Map<T.Material, T.BufferGeometry[]>();
    const staticMeshes: T.Mesh[] = [];
    scene.traverse((o) => {
      if (
        o instanceof T.Mesh &&
        !lights.includes(o) &&
        !Array.isArray(o.material)
      ) {
        staticMeshes.push(o);
        const list = batches.get(o.material) || [];
        list.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
        batches.set(o.material, list);
      }
    });
    staticMeshes.forEach((m) => {
      m.removeFromParent();
      m.geometry.dispose();
    });
    batches.forEach((geometries, material) => {
      const geometry = mergeGeometries(geometries);
      if (geometry) {
        const mesh = new T.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
      geometries.forEach((g) => g.dispose());
    });
    const player = car("#e8e7db", true);
    scene.add(player);
    const amber = new T.MeshBasicMaterial({ color: "#ffbd42" });
    const blinkers = [-1, 1].map((side) => {
      const g = new T.Group();
      box(g, [0.22, 0.13, 0.07], [side * 0.73, 0.81, -1.95], amber);
      box(g, [0.22, 0.13, 0.07], [side * 0.73, 0.81, 1.95], amber);
      player.add(g);
      return g;
    });
    const ai: { mesh: T.Group; t: number; speed: number }[] = [];
    for (let i = 0; i < 5; i++) {
      const mesh = car(
        ["#a64d3b", "#55798b", "#b6aa8b", "#e3e5de", "#35464e"][i],
      );
      scene.add(mesh);
      ai.push({ mesh, t: i * 83 + 40, speed: 3 + i * 0.3 });
    }
    const pedestrian = new T.Group();
    const body = new T.Mesh(
      new T.CapsuleGeometry(0.22, 0.7, 4, 8),
      mat("#b56d4d"),
    );
    body.position.y = 1;
    pedestrian.add(body);
    const head = new T.Mesh(new T.SphereGeometry(0.18, 12, 10), mat("#bd997a"));
    head.position.y = 1.65;
    pedestrian.add(head);
    for (const x of [-0.12, 0.12])
      box(pedestrian, [0.13, 0.6, 0.15], [x, 0.35, 0], mat("#344452"));
    scene.add(pedestrian);
    const guide = new T.Group();
    const guideMaterial = new T.MeshBasicMaterial({
      color: "#e9ba64",
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    const ring = new T.Mesh(new T.TorusGeometry(2, 0.09, 8, 48), guideMaterial);
    ring.rotation.x = Math.PI / 2;
    guide.add(ring);
    scene.add(guide);
    let rain: T.Points | undefined;
    if (state.weather === "rain") {
      const geo = new T.BufferGeometry();
      const vertices = new Float32Array(1800);
      for (let i = 0; i < vertices.length; i += 3) {
        vertices[i] = (random() - 0.5) * 100;
        vertices[i + 1] = random() * 40;
        vertices[i + 2] = (random() - 0.5) * 100;
      }
      geo.setAttribute("position", new T.BufferAttribute(vertices, 3));
      rain = new T.Points(
        geo,
        new T.PointsMaterial({
          color: "#d9e9f1",
          size: 0.07,
          transparent: true,
          opacity: 0.5,
        }),
      );
      scene.add(rain);
    }
    const clock = new T.Clock();
    let frame = 0,
      lastTick = 0,
      initial = true;
    const resize = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
    });
    resize.observe(el);
    function animate() {
      frame = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.25);
      for (let remaining = dt; remaining > 0; remaining -= 0.025)
        step(state, input.current, Math.min(remaining, 0.025));
      player.position.set(state.x, 0, state.z);
      player.rotation.y = state.heading;
      blinkers[0].visible =
        state.indicator === -1 && clock.elapsedTime % 1 < 0.5;
      blinkers[1].visible =
        state.indicator === 1 && clock.elapsedTime % 1 < 0.5;
      player.visible = state.camera !== "cockpit";
      const forward = new T.Vector3(
        -Math.sin(state.heading),
        0,
        -Math.cos(state.heading),
      );
      const target = new T.Vector3(state.x, 1.4, state.z);
      let eye: T.Vector3, look: T.Vector3;
      if (state.camera === "cockpit") {
        eye = target
          .clone()
          .add(
            new T.Vector3(-0.32, 0.05, 0).applyAxisAngle(
              new T.Vector3(0, 1, 0),
              state.heading,
            ),
          );
        look = eye.clone().addScaledVector(forward, 20);
      } else if (state.camera === "top") {
        eye = new T.Vector3(state.x, 65, state.z + 5);
        look = target;
      } else {
        eye = target
          .clone()
          .addScaledVector(forward, -9)
          .add(new T.Vector3(0, 4.5, 0));
        look = target.clone().addScaledVector(forward, 5);
      }
      camera.position.lerp(
        eye,
        initial || state.camera === "cockpit" ? 1 : 1 - Math.exp(-dt * 7),
      );
      camera.lookAt(look);
      initial = false;
      if (state.mode === "guided" && route[state.checkpoint]) {
        guide.visible = true;
        guide.position.set(
          route[state.checkpoint].x,
          0.12,
          route[state.checkpoint].z,
        );
        ring.scale.setScalar(1 + Math.sin(clock.elapsedTime * 2) * 0.08);
      } else guide.visible = false;
      lights.forEach((l, i) =>
        (l.material as T.MeshBasicMaterial).color.set(
          i === (signalGreen(state.elapsed) ? 2 : 0)
            ? ["#ff3f25", "#ffca34", "#58ff89"][i]
            : "#202c29",
        ),
      );
      ai.forEach((a, i) => {
        if (state.running && !state.paused && !state.finished)
          a.t += dt * a.speed;
        const t = a.t % 428,
          side = Math.floor(t / 107),
          p = (t % 107) - 53.5;
        if (side === 0) {
          a.mesh.position.set(-p, 0, -57.8);
          a.mesh.rotation.y = Math.PI / 2;
        }
        if (side === 1) {
          a.mesh.position.set(-57.8, 0, p);
          a.mesh.rotation.y = Math.PI;
        }
        if (side === 2) {
          a.mesh.position.set(p, 0, 57.8);
          a.mesh.rotation.y = -Math.PI / 2;
        }
        if (side === 3) {
          a.mesh.position.set(57.8, 0, -p);
          a.mesh.rotation.y = 0;
        }
        if (
          state.running &&
          !state.paused &&
          !state.finished &&
          Math.hypot(a.mesh.position.x - state.x, a.mesh.position.z - state.z) <
            3.5 &&
          state.elapsed > state.collisionCooldown
        ) {
          state.speed = 0;
          state.collisionCooldown = state.elapsed + 4;
          warn(
            state,
            "Colisão com outro veículo. Treino interrompido por segurança.",
          );
          state.safetyInterrupted = true;
          state.finished = true;
        }
        a.mesh.userData.id = i;
      });
      const pedZ = -61 + ((state.elapsed % 24) / 24) * 12;
      pedestrian.position.set(41.5, 0, pedZ);
      pedestrian.visible = !signalGreen(state.elapsed);
      if (
        pedestrian.visible &&
        state.running &&
        !state.paused &&
        !state.finished &&
        Math.hypot(state.x - 41.5, state.z - pedZ) < 1.8
      ) {
        state.speed = 0;
        state.finished = true;
        state.safetyInterrupted = true;
        warn(state, "Treino interrompido: risco de atropelamento.");
      }
      if (rain) {
        rain.position.set(state.x, 0, state.z);
        const p = rain.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          let y = p.getY(i) - dt * 20;
          if (y < 0) y = 40;
          p.setY(i, y);
        }
        p.needsUpdate = true;
      }
      renderer.render(scene, camera);
      if (clock.elapsedTime - lastTick > 0.08) {
        tick.current();
        lastTick = clock.elapsedTime;
      }
    }
    animate();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      const disposed = new Set<T.Material>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Points) {
          o.geometry.dispose();
          const materials = Array.isArray(o.material)
            ? o.material
            : [o.material];
          materials.forEach((m) => {
            if (!disposed.has(m)) {
              disposed.add(m);
              if ("map" in m && m.map instanceof T.Texture) m.map.dispose();
              m.dispose();
            }
          });
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [state, input, quality]);
  return (
    <div
      ref={host}
      className="world"
      aria-label="Cenário tridimensional de direção"
    />
  );
}
