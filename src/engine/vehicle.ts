import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SimState, Controls } from "../sim";

export function mesh(
  g: T.Object3D,
  geo: T.BufferGeometry,
  material: T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
const box = (
  g: T.Object3D,
  s: number[],
  p: number[],
  m: T.Material,
  round = 0.02,
) =>
  mesh(
    g,
    round
      ? new RoundedBoxGeometry(s[0], s[1], s[2], 4, round)
      : new T.BoxGeometry(s[0], s[1], s[2]),
    m,
    ...(p as [number, number, number]),
  );
function panel(g: T.Object3D, vertices: number[], mat: T.Material) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute(
    "uv",
    new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2),
  );
  geo.computeVertexNormals();
  return mesh(g, geo, mat);
}
/** Smooth crowned sheet metal, with rounded ends instead of a cuboid. */
function coachwork(g: T.Object3D, stations: number[][], mat: T.Material) {
  const vertices: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const segments = 32;
  stations.forEach(([z, width, y, height], row) => {
    for (let j = 0; j <= segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      vertices.push(Math.cos(a) * width, y + Math.sin(a) * height, z);
      uv.push(j / segments, row / (stations.length - 1));
      if (row && j) {
        const b = row * (segments + 1) + j,
          a0 = b - segments - 1;
        indices.push(a0 - 1, b, b - 1, a0 - 1, a0, b);
      }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return mesh(g, geo, mat);
}
function textMaterial(text: string, bg: string, fg: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = bg;
  x.fillRect(0, 0, 512, 128);
  x.fillStyle = fg;
  x.font = "bold 58px Arial";
  x.textAlign = "center";
  x.fillText(text, 256, 86);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map: t, roughness: 0.5 });
}
/** Merge only rigid components; wheels and instruments remain independent. */
export function batchRigid(root: T.Object3D) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map<T.Material, T.BufferGeometry[]>();
  const remove: T.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof T.Mesh && !Array.isArray(o.material)) {
      const list = groups.get(o.material) || [];
      list.push(
        (o.geometry.index
          ? o.geometry.toNonIndexed()
          : o.geometry.clone()
        ).applyMatrix4(inverse.clone().multiply(o.matrixWorld)),
      );
      groups.set(o.material, list);
      remove.push(o);
    }
  });
  remove.forEach((o) => {
    o.removeFromParent();
    o.geometry.dispose();
  });
  groups.forEach((geometries, material) => {
    const geo = mergeGeometries(geometries);
    if (geo) {
      const m = new T.Mesh(geo, material);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    }
    geometries.forEach((g) => g.dispose());
  });
}
export class Vehicle {
  root = new T.Group();
  body = new T.Group();
  interior = new T.Group();
  wheels: T.Group[] = [];
  frontSteering: T.Group[] = [];
  paint: T.MeshPhysicalMaterial;
  glass: T.MeshPhysicalMaterial;
  steering = new T.Group();
  dash: T.CanvasTexture;
  private brakes: T.MeshStandardMaterial;
  private rear: T.MeshStandardMaterial;
  private head: T.MeshStandardMaterial;
  private amber: T.MeshStandardMaterial;
  private reverse: T.MeshStandardMaterial;
  private left: T.Group;
  private right: T.Group;
  private headlights: T.SpotLight[] = [];
  private wheelAngle = 0;
  private gaugeAt = 0;
  private dashboardCanvas: HTMLCanvasElement;
  private exterior: T.Group;
  constructor(color: string, training: boolean, detailed = true) {
    this.paint = new T.MeshPhysicalMaterial({
      color,
      metalness: 0.42,
      roughness: 0.27,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1,
    });
    this.glass = new T.MeshPhysicalMaterial({
      color: "#607c86",
      metalness: 0.1,
      roughness: 0.08,
      transparent: true,
      opacity: 0.42,
      side: T.DoubleSide,
      depthWrite: false,
      envMapIntensity: 1.3,
    });
    const rubber = new T.MeshStandardMaterial({
        color: "#17191a",
        roughness: 0.92,
      }),
      trim = new T.MeshStandardMaterial({ color: "#24292b", roughness: 0.65 }),
      chrome = new T.MeshStandardMaterial({
        color: "#bfc5c6",
        metalness: 0.96,
        roughness: 0.24,
      }),
      seat = new T.MeshStandardMaterial({ color: "#303538", roughness: 0.95 });
    this.brakes = new T.MeshStandardMaterial({
      color: "#8e1810",
      emissive: "#ff2010",
      emissiveIntensity: 0.1,
    });
    this.rear = new T.MeshStandardMaterial({
      color: "#951b12",
      emissive: "#ff2a11",
      emissiveIntensity: 0.12,
    });
    this.head = new T.MeshStandardMaterial({
      color: "#edeee4",
      emissive: "#e9f1ff",
      emissiveIntensity: 0.3,
    });
    this.amber = new T.MeshStandardMaterial({
      color: "#a15a10",
      emissive: "#ff8b16",
      emissiveIntensity: 2,
    });
    this.reverse = new T.MeshStandardMaterial({
      color: "#cfd7cf",
      emissive: "#f7fff1",
      emissiveIntensity: 0,
    });
    this.root.add(this.body);
    this.exterior = new T.Group();
    this.body.add(this.exterior);
    const g = this.exterior;
    const s = new T.Shape();
    s.moveTo(-2, 0.42);
    s.lineTo(-2, 0.76);
    s.quadraticCurveTo(-1.96, 0.95, -1.65, 1.0);
    s.lineTo(-0.75, 1.06);
    s.lineTo(1.2, 1.08);
    s.quadraticCurveTo(1.96, 1.02, 2, 0.82);
    s.lineTo(2, 0.42);
    s.lineTo(1.67, 0.42);
    s.absarc(1.22, 0.42, 0.45, 0, Math.PI, false);
    s.lineTo(-0.75, 0.42);
    s.absarc(-1.2, 0.42, 0.45, 0, Math.PI, false);
    s.closePath();
    const shell = new T.ExtrudeGeometry(s, {
      depth: 1.72,
      bevelEnabled: true,
      bevelSize: 0.075,
      bevelThickness: 0.075,
      bevelSegments: 5,
      steps: 1,
      curveSegments: detailed ? 16 : 8,
    });
    shell.translate(0, 0, -0.86);
    shell.rotateY(-Math.PI / 2);
    // Compact Brazilian hatch: rounded shoulders and tapered bumper corners.
    const positions = shell.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i);
      const end = Math.max(0, (Math.abs(z) - 1.48) / 0.6);
      const shoulder = Math.max(0, (y - 0.78) / 0.35);
      positions.setX(i, x * (1 - 0.15 * end * end - 0.035 * shoulder));
      positions.setZ(
        i,
        z - Math.sign(z) * end * 0.12 * Math.pow(Math.abs(x) / 0.94, 4),
      );
    }
    shell.computeVertexNormals();
    mesh(g, shell, this.paint);
    coachwork(
      g,
      [
        [-1.93, 0.01, 0.98, 0.005],
        [-1.88, 0.64, 0.99, 0.035],
        [-1.68, 0.77, 1.015, 0.065],
        [-1.25, 0.79, 1.045, 0.07],
        [-0.94, 0.75, 1.055, 0.04],
        [-0.9, 0.01, 1.05, 0.005],
      ],
      this.paint,
    );
    coachwork(
      g,
      [
        [-0.42, 0.01, 1.65, 0.005],
        [-0.35, 0.68, 1.665, 0.035],
        [-0.15, 0.71, 1.68, 0.055],
        [0.48, 0.72, 1.68, 0.055],
        [0.8, 0.69, 1.65, 0.03],
        [0.87, 0.01, 1.64, 0.005],
      ],
      this.paint,
    );
    // Tapered cabin with separate windscreen, backlight and side glazing.
    panel(
      g,
      [
        -0.79, 1.09, -0.94, 0.79, 1.09, -0.94, 0.69, 1.65, -0.36, -0.69, 1.65,
        -0.36,
      ],
      this.glass,
    );
    panel(
      g,
      [-0.7, 1.65, 0.82, 0.7, 1.65, 0.82, 0.76, 1.09, 1.85, -0.76, 1.09, 1.85],
      this.glass,
    );
    for (const side of [-1, 1]) {
      panel(
        g,
        [
          side * 0.8,
          1.09,
          -0.91,
          side * 0.69,
          1.65,
          -0.35,
          side * 0.7,
          1.65,
          0.8,
          side * 0.81,
          1.09,
          1.8,
        ],
        this.glass,
      );
      const pillar = (
        a: T.Vector3,
        b: T.Vector3,
        width: number,
        material: T.Material,
      ) => {
        const mid = a.clone().add(b).multiplyScalar(0.5),
          m = box(
            g,
            [width, a.distanceTo(b), width],
            [mid.x, mid.y, mid.z],
            material,
            0.015,
          );
        m.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          b.sub(a).normalize(),
        );
      };
      pillar(
        new T.Vector3(side * 0.81, 1.06, -0.94),
        new T.Vector3(side * 0.7, 1.66, -0.36),
        0.065,
        this.paint,
      );
      pillar(
        new T.Vector3(side * 0.78, 1.07, 1.85),
        new T.Vector3(side * 0.7, 1.65, 0.82),
        0.07,
        this.paint,
      );
      pillar(
        new T.Vector3(side * 0.81, 1.07, 0.3),
        new T.Vector3(side * 0.7, 1.65, 0.3),
        0.055,
        trim,
      );
      box(g, [0.03, 0.035, 2.35], [side * 0.855, 1.11, 0.26], chrome, 0.007);
      for (const z of [-0.32, 0.92]) {
        box(g, [0.032, 0.04, 0.17], [side * 0.9, 1.01, z], chrome, 0.01);
        box(g, [0.008, 0.007, 0.9], [side * 0.91, 0.65, z - 0.25], trim, 0);
      }
      box(
        g,
        [0.19, 0.115, 0.28],
        [side * 0.99, 1.23, -0.61],
        this.paint,
        0.045,
      );
      box(g, [0.15, 0.075, 0.012], [side * 0.99, 1.23, -0.46], chrome, 0.01);
      box(g, [0.075, 0.13, 3.65], [side * 0.85, 0.35, 0], trim, 0.015);
      if (training)
        box(
          g,
          [0.008, 0.18, 3.1],
          [side * 0.91, 0.87, 0.1],
          textMaterial("AUTOESCOLA", "#e4b02c", "#151d20"),
          0,
        );
    }
    // Grille slats and lamp lenses are real geometry, not painted boxes.
    box(g, [1.3, 0.23, 0.08], [0, 0.62, -2.03], trim, 0.035);
    for (let i = -5; i <= 5; i++)
      box(g, [0.012, 0.19, 0.018], [i * 0.1, 0.62, -2.08], chrome, 0.004);
    for (const side of [-1, 1]) {
      box(g, [0.48, 0.15, 0.075], [side * 0.6, 0.92, -1.98], trim, 0.035);
      for (const x of [side * 0.47, side * 0.7]) {
        const lamp = mesh(
          g,
          new T.CylinderGeometry(0.059, 0.059, 0.04, 16),
          this.head,
          x,
          0.93,
          -2.035,
        );
        lamp.rotation.x = Math.PI / 2;
      }
      box(g, [0.44, 0.022, 0.035], [side * 0.6, 1.005, -2], this.head, 0.008);
      const tail = box(
        g,
        [0.37, 0.19, 0.09],
        [side * 0.62, 0.94, 1.97],
        this.rear,
        0.04,
      );
      tail.rotation.z = side * 0.12;
      box(g, [0.07, 0.16, 0.28], [side * 0.79, 0.94, 1.82], this.rear, 0.03);
      box(
        g,
        [0.36, 0.045, 0.08],
        [side * 0.64, 0.92, 2.01],
        this.brakes,
        0.012,
      );
      box(
        g,
        [0.16, 0.06, 0.08],
        [side * 0.38, 0.92, 2.01],
        this.reverse,
        0.012,
      );
    }
    box(
      g,
      [0.5, 0.115, 0.03],
      [0, 0.54, 2.09],
      textMaterial("DRIVE SP", "#e8ebdf", "#1c292d"),
      0.006,
    );
    box(g, [1.4, 0.1, 0.14], [0, 0.36, 2], trim, 0.025);
    // Hatch details common to compact cars used by Brazilian driving schools.
    box(g, [1.48, 0.16, 0.16], [0, 0.47, 1.99], this.paint, 0.07);
    box(g, [0.76, 0.13, 0.04], [0, 0.59, 2.06], trim, 0.035);
    box(g, [0.18, 0.035, 0.04], [0, 0.93, 2.055], chrome, 0.015);
    box(g, [1.44, 0.055, 0.15], [0, 1.65, 0.9], this.paint, 0.025);
    box(g, [0.39, 0.018, 0.024], [0.1, 1.13, 1.8], trim, 0.007);
    for (const side of [-1, 1]) {
      const seam = new T.CatmullRomCurve3([
        new T.Vector3(side * 0.735, 1.07, 1.91),
        new T.Vector3(side * 0.755, 0.83, 2.015),
        new T.Vector3(side * 0.69, 0.63, 2.065),
        new T.Vector3(side * 0.48, 0.61, 2.07),
      ]);
      mesh(g, new T.TubeGeometry(seam, 16, 0.004, 4, false), trim);
    }
    box(g, [1.4, 0.06, 0.1], [0, 0.34, -2.03], trim, 0.015);
    mesh(
      g,
      new T.CylinderGeometry(0.055, 0.055, 0.17, 16),
      chrome,
      -0.58,
      0.3,
      2.04,
    ).rotation.x = Math.PI / 2;
    if (training)
      box(
        g,
        [0.75, 0.18, 0.4],
        [0, 1.82, 0.22],
        textMaterial("AUTOESCOLA", "#f2c044", "#17221d"),
        0.03,
      );
    batchRigid(g);
    this.left = new T.Group();
    this.right = new T.Group();
    this.body.add(this.left, this.right);
    for (const side of [-1, 1]) {
      const target = side === -1 ? this.left : this.right;
      for (const z of [-2.025, 2.025])
        box(
          target,
          [0.11, 0.065, 0.045],
          [side * 0.82, 0.92, z],
          this.amber,
          0.012,
        );
    }
    // Four independent wheels, tread grooves, alloy spokes, discs and calipers.
    const tireCanvas = document.createElement("canvas");
    tireCanvas.width = tireCanvas.height = 256;
    const tx = tireCanvas.getContext("2d")!;
    tx.fillStyle = "#525252";
    tx.fillRect(0, 0, 256, 256);
    tx.strokeStyle = "#161616";
    tx.lineWidth = 7;
    for (let i = 0; i < 6; i++) {
      tx.beginPath();
      tx.moveTo(i * 48, 0);
      tx.lineTo(i * 48, 256);
      tx.stroke();
    }
    tx.lineWidth = 3;
    for (let i = 0; i < 20; i++) {
      tx.beginPath();
      tx.moveTo(0, i * 16);
      tx.lineTo(256, i * 16 + 35);
      tx.stroke();
    }
    const tread = new T.CanvasTexture(tireCanvas);
    tread.wrapS = tread.wrapT = T.RepeatWrapping;
    tread.repeat.set(1, 3);
    rubber.bumpMap = tread;
    rubber.bumpScale = 0.018;
    for (const x of [-0.88, 0.88])
      for (const z of [-1.2, 1.22]) {
        const steer = new T.Group();
        steer.position.set(x, 0.365, z);
        this.root.add(steer);
        if (z < 0) this.frontSteering.push(steer);
        const wheel = new T.Group();
        steer.add(wheel);
        this.wheels.push(wheel);
        const tire = mesh(
          wheel,
          new T.TorusGeometry(0.265, 0.092, 10, detailed ? 40 : 20),
          rubber,
        );
        tire.rotation.y = Math.PI / 2;
        tire.scale.z = 1.25;
        const disc = mesh(
          wheel,
          new T.CylinderGeometry(0.232, 0.232, 0.15, 24),
          trim,
        );
        disc.rotation.z = Math.PI / 2;
        const hub = mesh(
          wheel,
          new T.CylinderGeometry(0.07, 0.07, 0.19, 16),
          trim,
        );
        hub.rotation.z = Math.PI / 2;
        for (let i = 0; i < (detailed ? 10 : 5); i++) {
          const a = (i * Math.PI * 2) / (detailed ? 10 : 5);
          const spoke = box(
            wheel,
            [0.2, 0.045, 0.18],
            [0, Math.cos(a) * 0.12, Math.sin(a) * 0.12],
            chrome,
            0.006,
          );
          spoke.rotation.x = -a;
        }
        batchRigid(wheel); // Geometry stays centered on its own axle.
      }
    this.body.add(this.interior);
    const cab = this.interior;
    box(cab, [1.5, 0.16, 2.2], [0, 0.42, 0.3], trim, 0.03);
    for (const x of [-0.4, 0.4]) {
      box(cab, [0.58, 0.18, 0.65], [x, 0.62, 0.35], seat, 0.08);
      const back = box(cab, [0.58, 0.65, 0.14], [x, 0.98, 0.7], seat, 0.08);
      back.rotation.x = -0.12;
      box(cab, [0.28, 0.2, 0.12], [x, 1.36, 0.75], seat, 0.045);
    }
    box(cab, [1.47, 0.23, 0.38], [0, 1.03, -0.7], trim, 0.06);
    box(cab, [0.25, 0.1, 1.05], [0, 0.72, 0.1], trim, 0.025);
    this.dashboardCanvas = document.createElement("canvas");
    this.dashboardCanvas.width = 512;
    this.dashboardCanvas.height = 256;
    this.dash = new T.CanvasTexture(this.dashboardCanvas);
    this.dash.colorSpace = T.SRGBColorSpace;
    panel(
      cab,
      [
        -0.61, 1.09, -0.48, -0.21, 1.09, -0.48, -0.21, 1.25, -0.48, -0.61, 1.25,
        -0.48,
      ],
      new T.MeshBasicMaterial({ map: this.dash, side: T.DoubleSide }),
    );
    const steering = this.steering;
    steering.position.set(-0.4, 1.08, -0.25);
    cab.add(steering);
    const rim = mesh(steering, new T.TorusGeometry(0.205, 0.024, 10, 36), trim);
    rim.rotation.x = -0.18;
    box(steering, [0.33, 0.04, 0.035], [0, 0, 0], chrome, 0.008);
    box(steering, [0.1, 0.085, 0.055], [0, 0, 0.015], trim, 0.02);
    box(cab, [0.12, 0.24, 0.12], [0.1, 0.8, -0.1], trim, 0.025);
    for (const side of [-1, 1])
      box(cab, [0.04, 0.45, 1.4], [side * 0.82, 0.85, 0.33], seat, 0.025);
    cab.remove(steering);
    steering.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    batchRigid(cab);
    // Instrument animation uses an independent steering wheel ahead of the static dashboard.
    this.steering = new T.Group();
    this.steering.position.set(-0.4, 1.08, -0.22);
    cab.add(this.steering);
    mesh(this.steering, new T.TorusGeometry(0.205, 0.026, 10, 36), trim);
    box(this.steering, [0.33, 0.04, 0.035], [0, 0, 0], chrome, 0.008);
    box(this.steering, [0.1, 0.085, 0.055], [0, 0, 0.015], trim, 0.02);
    if (detailed)
      for (const x of [-0.6, 0.6]) {
        const l = new T.SpotLight("#eef5ff", 0, 45, 0.24, 0.5, 2);
        l.position.set(x, 0.9, -1.9);
        l.target.position.set(x, -0.5, -22);
        this.root.add(l, l.target);
        this.headlights.push(l);
      }
    this.interior.visible = detailed;
    this.updateDash(0, 0, 0);
  }
  private updateDash(speed: number, rpm: number, gear: number) {
    const c = this.dashboardCanvas.getContext("2d")!;
    c.fillStyle = "#10191d";
    c.fillRect(0, 0, 512, 256);
    c.strokeStyle = "#497e82";
    c.lineWidth = 4;
    for (const x of [130, 380]) {
      c.beginPath();
      c.arc(x, 130, 87, Math.PI * 0.8, Math.PI * 2.2);
      c.stroke();
    }
    c.fillStyle = "#edf5ec";
    c.textAlign = "center";
    c.font = "68px monospace";
    c.fillText(Math.round(Math.abs(speed) * 3.6).toString(), 130, 155);
    c.font = "36px monospace";
    c.fillText((rpm / 1000).toFixed(1), 380, 145);
    c.font = "17px Arial";
    c.fillText("km/h", 130, 183);
    c.fillText("×1000 rpm", 380, 180);
    c.fillStyle = "#c6ad6c";
    c.fillText(gear === -1 ? "R" : gear === 0 ? "N" : `${gear}`, 256, 125);
    this.dash.needsUpdate = true;
  }
  update(s: SimState, c: Controls, dt: number, time: number) {
    this.body.rotation.x = s.pitch;
    this.body.rotation.z = s.roll;
    this.body.position.y =
      Math.sin(time * 20) * Math.min(0.007, Math.abs(s.speed) * 0.0005);
    this.frontSteering.forEach((w) => (w.rotation.y = s.steer * 0.5));
    this.wheelAngle += (s.speed / 0.35) * dt;
    this.wheels.forEach((w) => {
      w.rotation.x = this.wheelAngle;
      w.scale.y = 1 - Math.min(0.018, Math.abs(s.acceleration) * 0.002);
    });
    this.left.visible = s.indicator === -1 && time % 1 < 0.5;
    this.right.visible = s.indicator === 1 && time % 1 < 0.5;
    this.brakes.emissiveIntensity = c.brake > 0.05 || s.handbrake ? 3 : 0.05;
    this.rear.emissiveIntensity = s.night ? 1 : 0.12;
    this.head.emissiveIntensity = s.night ? 4 : 0.4;
    this.reverse.emissiveIntensity = s.gear === -1 ? 2 : 0;
    this.headlights.forEach((l) => (l.intensity = s.night ? 3200 : 0));
    this.steering.rotation.z = -s.steer * 2.4;
    if (time - this.gaugeAt > 0.1) {
      this.updateDash(s.speed, s.rpm, s.gear);
      this.gaugeAt = time;
    }
    this.exterior.visible = true;
    this.interior.visible = true;
  }
}
