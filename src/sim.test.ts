import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, fault, score, shift, isRoad } from "./sim";
const config = {
  mode: "exam",
  manual: false,
  weather: "sun",
  night: false,
} as const;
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
