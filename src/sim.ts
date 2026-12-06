export type Mode = "guided" | "exam" | "free" | "parking";
export type Gear = -1 | 0 | 1 | 2 | 3 | 4 | 5;
export type Controls = {
  throttle: number;
  brake: number;
  steer: number;
  clutch: number;
  horn?: boolean;
};
export type Fault = {
  id: string;
  label: string;
  points: number;
  time: number;
  reference: string;
};
export type Config = {
  mode: Mode;
  manual: boolean;
  weather: "sun" | "rain";
  night: boolean;
};
export const route = [
  {
    x: -52.2,
    z: -32,
    text: "Na placa PARE, pare completamente antes da linha.",
    kind: "straight",
  },
  {
    x: -49,
    z: -52.2,
    text: "Na próxima esquina, vire à direita. Sinalize antes da conversão.",
    kind: "right",
  },
  {
    x: 30,
    z: -52.2,
    text: "Siga em frente. Respeite o semáforo e a faixa de pedestres.",
    kind: "straight",
  },
  {
    x: 52.2,
    z: -49,
    text: "Vire à direita e mantenha-se na sua faixa.",
    kind: "right",
  },
  {
    x: 52.2,
    z: 48,
    text: "Na próxima esquina, vire à direita.",
    kind: "right",
  },
  {
    x: -48,
    z: 52.2,
    text: "Vire à direita. Prepare-se para estacionar ao final.",
    kind: "right",
  },
  {
    x: -52.2,
    z: 31,
    text: "Estacione à direita, junto ao meio-fio, dentro da área indicada.",
    kind: "park",
  },
];
export function createState(config: Config): SimState {
  return {
    ...config,
    x: config.mode === "parking" ? -52.2 : -52.2,
    z: 38,
    heading: 0,
    speed: 0,
    steer: 0,
    gear: config.manual ? 0 : 1,
    engine: false,
    belt: false,
    mirrors: false,
    handbrake: true,
    indicator: 0,
    camera: "chase",
    elapsed: 0,
    distance: 0,
    checkpoint: 0,
    faults: [],
    running: false,
    finished: false,
    paused: false,
    stopHeld: 0,
    stoppedAtSign: false,
    signalCrossed: false,
    stopCrossed: false,
    warning: "",
    warningUntil: 0,
    collisionCooldown: 0,
    parked: 0,
    rpm: 0,
    lastTurnHeading: 0,
    turnChecked: false,
    safetyInterrupted: false,
    indicatorStartHeading: 0,
    acceleration: 0,
    lateral: 0,
    slip: 0,
    pitch: 0,
    roll: 0,
    pitchVelocity: 0,
    rollVelocity: 0,
    clutchEngagement: 0,
  };
}
export type SimState = Config & {
  x: number;
  z: number;
  heading: number;
  speed: number;
  steer: number;
  gear: Gear;
  engine: boolean;
  belt: boolean;
  mirrors: boolean;
  handbrake: boolean;
  indicator: number;
  camera: "chase" | "cockpit" | "top";
  elapsed: number;
  distance: number;
  checkpoint: number;
  faults: Fault[];
  running: boolean;
  finished: boolean;
  paused: boolean;
  stopHeld: number;
  stoppedAtSign: boolean;
  signalCrossed: boolean;
  stopCrossed: boolean;
  warning: string;
  warningUntil: number;
  collisionCooldown: number;
  parked: number;
  rpm: number;
  lastTurnHeading: number;
  turnChecked: boolean;
  safetyInterrupted: boolean;
  indicatorStartHeading: number;
  acceleration: number;
  lateral: number;
  slip: number;
  pitch: number;
  roll: number;
  pitchVelocity: number;
  rollVelocity: number;
  clutchEngagement: number;
};
export const score = (s: SimState) =>
  s.faults.reduce((sum, f) => sum + f.points, 0);
export const signalGreen = (time: number) => time % 24 < 12;
export function warn(s: SimState, text: string) {
  s.warning = text;
  s.warningUntil = s.elapsed + 4;
}
export function fault(
  s: SimState,
  id: string,
  label: string,
  points: number,
  reference: string,
) {
  if (s.mode === "free" || s.mode === "parking") {
    warn(s, label);
    return;
  }
  if (s.faults.some((f) => f.id === id)) return;
  s.faults.push({ id, label, points, time: s.elapsed, reference });
  warn(s, label);
}
export function shift(s: SimState, gear: Gear, clutch: boolean) {
  if (Math.abs(s.speed) > 0.5 && (gear === -1 || s.gear === -1)) {
    warn(s, "Pare completamente antes de inverter o sentido.");
    return;
  }
  if (s.manual && s.engine && !clutch) {
    warn(s, "Pressione a embreagem (Shift) para trocar a marcha.");
    return;
  }
  s.gear = gear;
}
export function isRoad(x: number, z: number) {
  return (
    (Math.abs(Math.abs(x) - 55) < 6.1 && Math.abs(z) < 61) ||
    (Math.abs(Math.abs(z) - 55) < 6.1 && Math.abs(x) < 61)
  );
}
const GEAR_RATIOS = [0, 3.55, 1.96, 1.28, 0.95, 0.76];
export function step(s: SimState, c: Controls, dt: number) {
  if (!s.running || s.paused || s.finished) return;
  dt = Math.min(dt, 0.05);
  s.elapsed += dt;
  const throttle = Math.max(0, Math.min(1, c.throttle));
  const speedBefore = s.speed;
  s.steer +=
    (Math.max(-1, Math.min(1, c.steer)) - s.steer) * (1 - Math.exp(-dt * 6));
  const ratios = GEAR_RATIOS,
    finalDrive = 4.1,
    radius = 0.31;
  if (!s.manual && s.gear > 0) {
    const wheelRpm = ((Math.abs(s.speed) / radius) * 60) / (Math.PI * 2);
    const rpm = wheelRpm * ratios[s.gear] * finalDrive;
    if (rpm > 4100 && s.gear < 5) s.gear = (s.gear + 1) as Gear;
    if (rpm < 1400 && s.gear > 1) s.gear = (s.gear - 1) as Gear;
  }
  s.clutchEngagement +=
    ((s.manual ? 1 - c.clutch : 1) - s.clutchEngagement) *
    (1 - Math.exp(-dt * 8));
  const engaged = s.clutchEngagement;
  const ratio = s.gear === -1 ? 3.3 : ratios[s.gear];
  const coupledRpm =
    (((Math.abs(s.speed) / radius) * 60) / (Math.PI * 2)) * ratio * finalDrive;
  const targetRpm = s.engine
    ? Math.max(
        850,
        coupledRpm * engaged + (850 + throttle * 4600) * (1 - engaged),
      )
    : 0;
  s.rpm += (targetRpm - s.rpm) * (1 - Math.exp(-dt * 9));
  const torque =
    145 * Math.max(0.35, 1 - Math.pow((Math.max(850, s.rpm) - 3400) / 4300, 2));
  const drive =
    s.engine && s.gear !== 0 && s.rpm < 6500
      ? ((throttle * torque * ratio * finalDrive * 0.88) / radius / 1180) *
        engaged *
        Math.sign(s.gear)
      : 0;
  const grip = s.weather === "rain" ? 0.63 : 0.95;
  const drag = (0.5 * 1.225 * 0.32 * 2.1 * s.speed * s.speed) / 1180;
  const friction =
    0.12 +
    drag +
    (s.engine && engaged > 0.8 && throttle < 0.05
      ? Math.abs(s.speed) * 0.035
      : 0);
  const brake = Math.min(
    grip * 9.81,
    Math.max(0, c.brake) * 8.8 + (s.handbrake ? 11 : 0),
  );
  const prevX = s.x,
    prevZ = s.z;
  s.speed += Math.max(-grip * 9.81, Math.min(grip * 9.81, drive)) * dt;
  const resistance = (friction + brake) * dt;
  s.speed = Math.sign(s.speed) * Math.max(0, Math.abs(s.speed) - resistance);
  if (s.gear === -1 && s.speed < -4.5) s.speed = Math.max(-4.5, s.speed);
  if (
    s.manual &&
    s.engine &&
    s.gear > 1 &&
    Math.abs(s.speed) < 0.4 &&
    engaged > 0.8 &&
    c.throttle > 0
  ) {
    s.engine = false;
    warn(s, "Motor apagou. Embreagem, neutro e ligue novamente.");
  }
  const steeringAngle =
    (s.steer * 0.55) / (1 + Math.pow(Math.abs(s.speed) / 19, 2));
  const desiredYaw = (s.speed / 2.65) * Math.tan(steeringAngle);
  s.lateral = s.speed * desiredYaw;
  s.slip = Math.max(0, Math.abs(s.lateral) - grip * 9.81);
  const yaw =
    desiredYaw *
    Math.min(1, (grip * 9.81) / Math.max(0.01, Math.abs(s.lateral)));
  s.heading += yaw * dt;
  s.x -= Math.sin(s.heading) * s.speed * dt;
  s.z -= Math.cos(s.heading) * s.speed * dt;
  s.distance += Math.abs(s.speed) * dt;
  s.acceleration = (s.speed - speedBefore) / dt;
  // Damped suspension response driven by longitudinal/lateral load transfer.
  s.pitchVelocity +=
    (-s.acceleration * 0.012 - s.pitch) * dt * 65 - s.pitchVelocity * dt * 13;
  s.rollVelocity +=
    (-s.lateral * 0.014 - s.roll) * dt * 60 - s.rollVelocity * dt * 12;
  s.pitch = Math.max(-0.09, Math.min(0.09, s.pitch + s.pitchVelocity * dt));
  s.roll = Math.max(-0.1, Math.min(0.1, s.roll + s.rollVelocity * dt));
  if (Math.abs(s.speed) > 0.6) {
    if (!s.belt)
      fault(s, "belt", "Conduzir sem cinto de segurança", 4, "CTB, art. 167");
    const kmh = Math.abs(s.speed) * 3.6;
    const speedPoints = kmh > 45 ? 6 : kmh > 36 ? 4 : kmh > 30 ? 2 : 0;
    if (speedPoints) {
      const existing = s.faults.find((f) => f.id === "speed");
      const label = `Excesso de velocidade: ${kmh.toFixed(1)} km/h em via de 30 km/h`;
      const reference = `CTB, art. 218, ${speedPoints === 6 ? "III" : speedPoints === 4 ? "II" : "I"}`;
      if (existing && existing.points < speedPoints) {
        existing.points = speedPoints;
        existing.label = label;
        existing.reference = reference;
        existing.time = s.elapsed;
        warn(s, label);
      } else if (!existing) fault(s, "speed", label, speedPoints, reference);
    }
  }
  if (!isRoad(s.x, s.z)) {
    s.x = prevX;
    s.z = prevZ;
    s.speed *= -0.12;
    if (s.elapsed > s.collisionCooldown) {
      warn(s, "Contato com o meio-fio. Reposicione o veículo com cuidado.");
      s.collisionCooldown = s.elapsed + 3;
    }
  }
  if (
    Math.abs(s.x + 52.2) < 4 &&
    s.z < -33 &&
    s.z > -40 &&
    Math.abs(s.speed) < 0.03
  ) {
    s.stopHeld += dt;
    s.stoppedAtSign = true;
  }
  if (!s.stopCrossed && prevZ >= -40 && s.z < -40 && s.x < -48) {
    s.stopCrossed = true;
    if (!s.stoppedAtSign)
      fault(s, "stop", "Avançar a parada obrigatória", 6, "CTB, art. 208");
  }
  if (!s.signalCrossed && prevX <= 38 && s.x > 38 && s.z < -48) {
    s.signalCrossed = true;
    if (!signalGreen(s.elapsed))
      fault(s, "red", "Avançar o sinal vermelho", 6, "CTB, art. 208");
  }
  const p = route[s.checkpoint];
  if (p && s.mode !== "free" && s.mode !== "parking") {
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (
      p.kind === "right" &&
      d < 20 &&
      !s.turnChecked &&
      Math.abs(s.heading - s.lastTurnHeading) > 0.5
    ) {
      s.turnChecked = true;
      if (s.indicator !== 1)
        fault(
          s,
          `turn-${s.checkpoint}`,
          "Conversão sem sinalizar com antecedência",
          4,
          "CTB, art. 196",
        );
    }
    const targetHeading =
      s.checkpoint === 1
        ? -Math.PI / 2
        : s.checkpoint === 3
          ? -Math.PI
          : s.checkpoint === 4
            ? -Math.PI * 1.5
            : -Math.PI * 2;
    const headingError = Math.atan2(
      Math.sin(s.heading - targetHeading),
      Math.cos(s.heading - targetHeading),
    );
    if (
      p.kind !== "park" &&
      d < 10 &&
      (p.kind !== "right" || Math.abs(headingError) < 0.4)
    ) {
      s.checkpoint++;
      s.lastTurnHeading = s.heading;
      s.turnChecked = false;
    }
    if (
      p.kind === "park" &&
      d < 6 &&
      Math.abs(s.speed) < 0.1 &&
      s.handbrake &&
      s.gear === 0
    ) {
      s.parked += dt;
      if (s.parked > 1.5) s.finished = true;
    } else s.parked = 0;
  }
  if (
    s.indicator &&
    Math.abs(s.heading - s.indicatorStartHeading) > 1.1 &&
    Math.abs(s.steer) < 0.15
  )
    s.indicator = 0;
  if (score(s) > 10 && s.mode === "exam") s.finished = true;
}
