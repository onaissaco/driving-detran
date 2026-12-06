import * as T from "three";
import type { SimState } from "../sim";
import type { Graphics } from "./settings";
import type { Environment } from "./environment";
export function buildCity(
  scene: T.Scene,
  env: Environment,
  renderer: T.WebGLRenderer,
  settings: Graphics,
  state: SimState,
) {
  const cache = new Map<string, T.MeshStandardMaterial>();
  function box(
    parent: T.Object3D,
    size: number[],
    pos: number[],
    material: T.Material,
  ) {
    const geo = new T.BoxGeometry(...(size as [number, number, number]));
    if (material === env.surface) {
      const p = geo.attributes.position,
        uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++)
        uv.setXY(i, (p.getX(i) + pos[0]) / 4, (p.getZ(i) + pos[2]) / 4);
      uv.needsUpdate = true;
    }
    const m = new T.Mesh(geo, material);
    m.position.set(...(pos as [number, number, number]));
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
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
    if (text === "PARE") {
      ctx.strokeStyle = "#f1efe7";
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const x = width / 2 + Math.cos(a) * width * 0.46,
          y = height / 2 + Math.sin(a) * height * 0.46;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    if (text === "30") {
      ctx.strokeStyle = "#a63c2f";
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, width * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${height * 0.4}px Arial`;
    ctx.fillText(text, width / 2, height / 2);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    return new T.MeshStandardMaterial({
      map,
      side: T.DoubleSide,
      roughness: 0.65,
    });
  }
  let seed = 271;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const asphalt = env.surface;
  const mat = (color: T.ColorRepresentation, roughness = 0.85) => {
    const key = `${color}/${roughness}`;
    if (!cache.has(key))
      cache.set(key, new T.MeshStandardMaterial({ color, roughness }));
    return cache.get(key)!;
  };
  box(scene, [600, 0.2, 600], [0, -0.25, 0], mat("#62664b"));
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
    const window = mat(state.night ? "#7c735d" : "#6c7778", 0.16);
    window.metalness = 0.7;
    window.envMapIntensity = 0.9;
    if (state.night) {
      window.emissive.set("#b2935b");
      window.emissiveIntensity = 0.45;
    }
    for (let y = 2.1; y < h - 0.5; y += 2.7)
      for (let a = -w / 2 + 1.2; a < w / 2 - 0.5; a += 2.2) {
        for (const face of [-1, 1]) {
          box(g, [1.1, 1.25, 0.09], [a, y, face * (d / 2 + 0.02)], window);
          box(g, [1.3, 0.09, 0.25], [a, y - 0.65, face * (d / 2 + 0.1)], curb);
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
  const leafCanvas = document.createElement("canvas");
  leafCanvas.width = leafCanvas.height = 256;
  const lc = leafCanvas.getContext("2d")!;
  for (let i = 0; i < 1600; i++) {
    const angle = random() * Math.PI * 2,
      r = Math.sqrt(random()) * 115,
      x = 128 + Math.cos(angle) * r,
      y = 128 + Math.sin(angle) * r * 0.9;
    lc.fillStyle = ["#58613d", "#4c5736", "#737a4d", "#667044"][i % 4];
    lc.beginPath();
    lc.ellipse(x, y, 3 + random() * 6, 2 + random() * 4, angle, 0, Math.PI * 2);
    lc.fill();
  }
  const leafTexture = new T.CanvasTexture(leafCanvas);
  leafTexture.colorSpace = T.SRGBColorSpace;
  const leafMat = new T.MeshStandardMaterial({
    map: leafTexture,
    alphaTest: 0.45,
    side: T.DoubleSide,
    roughness: 0.95,
  });
  const leafGeo = new T.PlaneGeometry(4.5, 4.5);
  const bark = mat("#5d5245");
  function tree(x: number, z: number, scale = 1) {
    const root = new T.Group();
    root.position.set(x, 0, z);
    root.scale.setScalar(scale);
    scene.add(root);
    const trunk = new T.Mesh(new T.CylinderGeometry(0.12, 0.22, 4.6, 9), bark);
    trunk.position.y = 2.3;
    trunk.castShadow = true;
    root.add(trunk);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const leaf = new T.Mesh(leafGeo.clone(), leafMat);
      leaf.position.set(
        Math.cos(a) * 0.85,
        4.2 + random() * 1.2,
        Math.sin(a) * 0.85,
      );
      leaf.rotation.set(random() * 0.8, a, random() * 0.3);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      root.add(leaf);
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
      stopSign ? new T.CircleGeometry(0.67, 8) : new T.CircleGeometry(0.67, 40),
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
      box(scene, [0.65, 0.12, 0.4], [x - side * 1.5, 5.95, z], mat("#ecddad"));
      if (state.night) {
        const l = new T.PointLight("#ffdfaa", 450, 18, 2);
        l.position.set(x - side * 1.5, 5.5, z);
        scene.add(l);
      }
    }
  // Gutters, road repairs, utility covers and street furniture at metre scale.
  const gutter = mat("#77776c");
  for (const side of [-1, 1]) {
    box(scene, [0.3, 0.03, 96], [side * 49.15, 0.035, 0], gutter);
    box(scene, [96, 0.03, 0.3], [0, 0.035, side * 49.15], gutter);
  }
  const patch = new T.MeshStandardMaterial({
    color: "#41474a",
    roughness: 0.95,
  });
  for (let i = 0; i < 12; i++) {
    const x = i % 2 ? 52.5 : -57.2,
      z = -40 + i * 7;
    box(
      scene,
      [1 + random() * 1.2, 0.003, 1 + random() * 2],
      [x, 0.045, z],
      patch,
    );
  }
  const iron = mat("#4f514c", 0.7);
  iron.metalness = 0.5;
  for (const x of [-52.2, 52.2]) {
    const cover = new T.Mesh(
      new T.CylinderGeometry(0.38, 0.38, 0.02, 28),
      iron,
    );
    cover.position.set(x, 0.05, 7);
    cover.receiveShadow = true;
    scene.add(cover);
  }
  for (const z of [-27, 25])
    for (const side of [-1, 1]) {
      box(scene, [0.45, 0.8, 0.45], [side * 46.5, 0.55, z], mat("#3e5549"));
      box(scene, [0.5, 0.08, 0.5], [side * 46.5, 0.98, z], mat("#2a3b34"));
    }
  // Marked final parking bay, with no mandatory timed baliza.
  for (const x of [-53.8, -50.6])
    box(scene, [0.1, 0.025, 9], [x, 0.06, 31], mat("#c9e4bf"));
  for (const z of [26.5, 35.5])
    box(scene, [3.2, 0.025, 0.1], [-52.2, 0.06, z], mat("#c9e4bf"));

  for (const material of cache.values()) {
    if (
      ["#d6c2a3", "#e0dfd4", "#c3cbbf", "#a9bdc5", "#d5b59a", "#e0d1b2"].some(
        (c) => material.color.getHexString() === c.slice(1),
      )
    )
      env.pbr(
        material,
        "concrete_wall_006",
        new T.Vector2(2, 2),
        renderer,
        settings,
      );
  }
  return { lights, leafTexture, leafGeo };
}
