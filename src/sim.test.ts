import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { batchRigid } from "./engine/vehicle";
import { createState, step, fault, score, shift, isRoad } from "./sim";
import { FixedStep } from "./engine/fixedStep";
import { overlaps } from "./engine/collision";
import { trafficPose } from "./engine/traffic";
import {
  AdaptiveResolution,
  preset,
  sanitizeGraphics,
} from "./engine/settings";
const config = {
  mode: "exam",
  manual: false,
  weather: "sun",
  night: false,
} as const;
test("rodas agrupadas mantem o eixo local mesmo com pais deslocados e girados", () => {
  for (const x of [-0.88, 0.88])
    for (const z of [-1.2, 1.22]) {
      const car = new T.Group(),
        axle = new T.Group(),
        wheel = new T.Group();
      car.position.set(12, 0, -18);
      car.rotation.y = 0.7;
      axle.position.set(x, 0.365, z);
      axle.rotation.y = 0.3;
      car.add(axle);
      axle.add(wheel);
      const tire = new T.Mesh(
        new T.TorusGeometry(0.265, 0.092, 12, 40),
        new T.MeshStandardMaterial(),
      );
      tire.rotation.y = Math.PI / 2;
      wheel.add(tire);
      batchRigid(wheel);
      for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        wheel.rotation.x = angle;
        car.updateMatrixWorld(true);
        const bounds = new T.Box3().setFromObject(wheel),
          center = bounds.getCenter(new T.Vector3());
        assert.ok(
          center.distanceTo(axle.getWorldPosition(new T.Vector3())) < 0.00001,
        );
        assert.ok(bounds.max.y - bounds.min.y < 0.73);
      }
      wheel.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    }
});
test("trafego conserva continuidade nas esquinas e na volta completa", () => {
  const straight = 101.6,
    segment = straight + (Math.PI * 7) / 2;
  for (const d of [straight, segment, segment * 2, segment * 4]) {
    const a = trafficPose(d - 0.001),
      b = trafficPose(d + 0.001);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.003);
    assert.ok(
      Math.abs(
        Math.atan2(
          Math.sin(a.heading - b.heading),
          Math.cos(a.heading - b.heading),
        ),
      ) < 0.001,
    );
  }
});

test("mesma simulacao fisica em telas de 30, 60 e 144 Hz", () => {
  function drive(fps: number) {
    const s = createState({ ...config, mode: "free" });
    Object.assign(s, {
      running: true,
      engine: true,
      belt: true,
      handbrake: false,
    });
    const fixed = new FixedStep();
    for (let i = 0; i < fps * 4; i++)
      fixed.advance(1 / fps, (dt) =>
        step(s, { throttle: 0.35, brake: 0, steer: 0, clutch: 0 }, dt),
      );
    return s;
  }
  const a = drive(30),
    b = drive(60),
    c = drive(144);
  assert.ok(Math.abs(a.z - b.z) < 1e-8);
  assert.ok(Math.abs(a.z - c.z) < 1e-8);
  assert.ok(Math.abs(a.elapsed - 4) < 1e-8);
});
test("timestep limita recuperacao apos travamento sem entrar em espiral", () => {
  const fixed = new FixedStep();
  let steps = 0;
  const alpha = fixed.advance(3, () => steps++);
  assert.equal(steps, 30);
  assert.equal(fixed.dropped, 2.75);
  assert.ok(alpha < 1);
});
test("colisao orientada distingue veiculos paralelos e cruzados", () => {
  assert.equal(overlaps(0, 0, 0, 1.8, 4, 2.1, 0, 0, 1.8, 4), false);
  assert.equal(overlaps(0, 0, 0, 1.8, 4, 1, 0, Math.PI / 2, 1.8, 4), true);
  assert.equal(overlaps(0, 0, 0, 1.8, 4, 0, 8, 0, 1.8, 4), false);
});
test("qualidade automatica reage a frames lentos e respeita limite", () => {
  const adaptive = new AdaptiveResolution(1.1);
  for (let i = 0; i < 20; i++) adaptive.sample(35, 1000 / 60);
  assert.equal(adaptive.scale, 0.85);
  const g = sanitizeGraphics({ ...preset("high"), scale: 8, distance: -5 });
  assert.equal(g.scale, 1.5);
  assert.equal(g.distance, 100);
});
test("inicia parado e só avança após iniciar; pausa congela tempo", () => {
  const s = createState(config);
  step(s, { throttle: 1, brake: 0, steer: 0, clutch: 0 }, 0.02);
  assert.equal(s.elapsed, 0);
  s.running = true;
  s.paused = true;
  step(s, { throttle: 1, brake: 0, steer: 0, clutch: 0 }, 0.02);
  assert.equal(s.elapsed, 0);
});
test("limite é maior que dez, não dez; cada evento é contado uma vez", () => {
  const s = createState(config);
  s.running = true;
  fault(s, "a", "A", 6, "");
  fault(s, "b", "B", 4, "");
  fault(s, "b", "B", 4, "");
  step(s, { throttle: 0, brake: 0, steer: 0, clutch: 0 }, 0.02);
  assert.equal(score(s), 10);
  assert.equal(s.finished, false);
  fault(s, "c", "C", 1, "");
  step(s, { throttle: 0, brake: 0, steer: 0, clutch: 0 }, 0.02);
  assert.equal(s.finished, true);
});
test("marcha manual exige embreagem; ré exige parada", () => {
  const s = createState({ ...config, manual: true });
  s.engine = true;
  shift(s, 1, false);
  assert.equal(s.gear, 0);
  shift(s, 1, true);
  assert.equal(s.gear, 1);
  s.speed = 3;
  shift(s, -1, true);
  assert.equal(s.gear, 1);
});
test("faixa viária exclui o interior dos quarteirões", () => {
  assert.equal(isRoad(0, 0), false);
  assert.equal(isRoad(-52, 10), true);
});
test("parada obrigatória é detectada ao cruzar a linha", () => {
  const s = createState(config);
  Object.assign(s, {
    running: true,
    engine: true,
    belt: true,
    handbrake: false,
    z: -39.98,
    speed: 3,
  });
  step(s, { throttle: 0, brake: 0, steer: 0, clutch: 0 }, 0.02);
  assert.equal(score(s), 6);
});
test("parada completa antes da linha evita pontuar o PARE", () => {
  const s = createState(config);
  Object.assign(s, { running: true, belt: true, handbrake: false, z: -38 });
  const c = { throttle: 0, brake: 0, steer: 0, clutch: 0 };
  step(s, c, 0.02);
  assert.equal(s.stoppedAtSign, true);
  s.z = -39.98;
  s.speed = 3;
  step(s, c, 0.02);
  assert.equal(score(s), 0);
});
test("velocidade usa as tres faixas sem duplicar o episodio", () => {
  const s = createState(config);
  Object.assign(s, {
    running: true,
    belt: true,
    handbrake: false,
    engine: true,
  });
  const c = { throttle: 0, brake: 0, steer: 0, clutch: 0 };
  s.speed = 32 / 3.6;
  step(s, c, 0.001);
  assert.equal(score(s), 2);
  s.speed = 40 / 3.6;
  step(s, c, 0.001);
  assert.equal(score(s), 4);
  s.speed = 47 / 3.6;
  step(s, c, 0.001);
  assert.equal(score(s), 6);
  assert.equal(s.faults.length, 1);
});
test("conversao exige concluir a mudanca de direcao", () => {
  const s = createState(config);
  Object.assign(s, {
    running: true,
    belt: true,
    checkpoint: 1,
    x: -52.2,
    z: -47,
  });
  const c = { throttle: 0, brake: 0, steer: 0, clutch: 0 };
  step(s, c, 0.02);
  assert.equal(s.checkpoint, 1);
  s.heading = -Math.PI / 2;
  s.indicator = 1;
  step(s, c, 0.02);
  assert.equal(s.checkpoint, 2);
  assert.equal(score(s), 0);
});
test("encerramento exige estacionamento, neutro e freio acionado", () => {
  const s = createState(config);
  Object.assign(s, {
    running: true,
    belt: true,
    checkpoint: 6,
    x: -52.2,
    z: 31,
    gear: 0,
    handbrake: true,
  });
  for (let i = 0; i < 100; i++)
    step(s, { throttle: 0, brake: 0, steer: 0, clutch: 0 }, 0.02);
  assert.equal(s.finished, true);
  assert.equal(score(s), 0);
});
test("chuva aumenta a distancia de frenagem", () => {
  function stopDistance(weather: "sun" | "rain") {
    const s = createState({ ...config, mode: "free", weather });
    Object.assign(s, {
      running: true,
      belt: true,
      handbrake: false,
      speed: 8,
      z: 35,
    });
    for (let i = 0; i < 200; i++)
      step(s, { throttle: 0, brake: 1, steer: 0, clutch: 0 }, 0.01);
    return s.distance;
  }
  assert.ok(stopDistance("rain") > stopDistance("sun"));
});
