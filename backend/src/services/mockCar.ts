import { Command, MAX_DISTANCE_CM, Move, SensorMap, SensorName, Telemetry } from "../types";

// Віртуальна машинка: кімната 300×300 см з двома перешкодами.
// Повторює логіку прошивки: диференціальний привід, watchdog 300 мс, блокування < порогу.

interface Box { x0: number; y0: number; x1: number; y1: number }

const ARENA_W = 300;
const ARENA_H = 300;
const OBSTACLES: readonly Box[] = [
  { x0: 190, y0: 170, x1: 230, y1: 210 },
  { x0: 40, y0: 60, x1: 70, y1: 100 },
];

const CAR_RADIUS = 7;          // см (шасі ⌀140 мм)
const WHEEL_BASE = 12;         // см
const PWM_HARD_LIMIT = 180;
const PWM_MIN = 70;
const MAX_SPEED_CMS = 30;      // см/с при PWM_HARD_LIMIT
const ARC_INNER_PERCENT = 40;
const TURN_PERCENT = 80;
const WATCHDOG_MS = 300;
const TICK_MS = 50;
const EMIT_EVERY_TICKS = 2;    // телеметрія кожні 100 мс
const HYST_CM = 3;

const NAMES: readonly SensorName[] = ["front", "right", "back", "left"];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function rayArena(px: number, py: number, dx: number, dy: number): number {
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, (ARENA_W - px) / dx);
  else if (dx < -1e-9) t = Math.min(t, (0 - px) / dx);
  if (dy > 1e-9) t = Math.min(t, (ARENA_H - py) / dy);
  else if (dy < -1e-9) t = Math.min(t, (0 - py) / dy);
  return t;
}

function rayBox(px: number, py: number, dx: number, dy: number, b: Box): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  const axes: ReadonlyArray<[number, number, number, number]> = [
    [px, dx, b.x0, b.x1],
    [py, dy, b.y0, b.y1],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return null;
    } else {
      const t1 = (lo - p) / d;
      const t2 = (hi - p) / d;
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    }
  }
  if (tmax < tmin || tmax < 0) return null;
  return tmin >= 0 ? tmin : 0;
}

function decompose(m: Move): { lin: number; turn: number } {
  switch (m) {
    case "FORWARD": return { lin: 1, turn: 0 };
    case "BACKWARD": return { lin: -1, turn: 0 };
    case "LEFT": return { lin: 0, turn: -1 };
    case "RIGHT": return { lin: 0, turn: 1 };
    case "FORWARD_LEFT": return { lin: 1, turn: -1 };
    case "FORWARD_RIGHT": return { lin: 1, turn: 1 };
    case "BACKWARD_LEFT": return { lin: -1, turn: -1 };
    case "BACKWARD_RIGHT": return { lin: -1, turn: 1 };
    default: return { lin: 0, turn: 0 };
  }
}

export class MockCar {
  private timer: NodeJS.Timeout | null = null;
  private x = ARENA_W / 2;
  private y = ARENA_H / 2;
  private heading = 0; // рад, 0 = «вгору» (+y), за годинниковою стрілкою
  private command: Command = { type: "command", move: "STOP", maxSpeed: 0 };
  private lastCommandAt = 0;
  private thresholdCm = 15;
  private ticks = 0;
  private sensors: SensorMap<number> = { front: MAX_DISTANCE_CM, right: MAX_DISTANCE_CM, back: MAX_DISTANCE_CM, left: MAX_DISTANCE_CM };
  private blocked: SensorMap<boolean> = { front: false, right: false, back: false, left: false };

  constructor(private readonly onTelemetry: (t: Telemetry) => void) {}

  get running(): boolean { return this.timer !== null; }

  start(): void {
    if (this.timer) return;
    this.x = ARENA_W / 2;
    this.y = ARENA_H / 2;
    this.heading = 0;
    this.command = { type: "command", move: "STOP", maxSpeed: 0 };
    this.lastCommandAt = 0;
    this.ticks = 0;
    this.blocked = { front: false, right: false, back: false, left: false };
    this.refreshSensors();
    this.emit();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setCommand(cmd: Command): void {
    this.command = cmd;
    this.lastCommandAt = Date.now();
  }

  setBlockThreshold(cm: number): void {
    this.thresholdCm = cm;
  }

  private tick(): void {
    const dt = TICK_MS / 1000;
    const stale = Date.now() - this.lastCommandAt > WATCHDOG_MS;
    const { left, right } = stale ? { left: 0, right: 0 } : this.wheelPwm(this.command.move, this.command.maxSpeed);

    const vl = (left / PWM_HARD_LIMIT) * MAX_SPEED_CMS;
    const vr = (right / PWM_HARD_LIMIT) * MAX_SPEED_CMS;
    const v = (vl + vr) / 2;
    const omega = (vl - vr) / WHEEL_BASE; // рад/с, за годинниковою

    this.heading += omega * dt;
    const nx = this.x + Math.sin(this.heading) * v * dt;
    const ny = this.y + Math.cos(this.heading) * v * dt;
    if (!this.collides(nx, ny)) {
      this.x = nx;
      this.y = ny;
    }

    this.refreshSensors();
    if (++this.ticks % EMIT_EVERY_TICKS === 0) this.emit();
  }

  // Та сама політика, що й у прошивці (motors.cpp).
  private wheelPwm(move: Move, maxSpeed: number): { left: number; right: number } {
    let { lin, turn } = decompose(move);

    if (lin !== 0 && turn !== 0) {
      if (turn < 0 && this.blocked.left) turn = 0;
      if (turn > 0 && this.blocked.right) turn = 0;
    }
    if (lin > 0 && this.blocked.front) lin = 0;
    if (lin < 0 && this.blocked.back) lin = 0;

    let spd = Math.min(maxSpeed, PWM_HARD_LIMIT);
    if (spd > 0 && spd < PWM_MIN) spd = PWM_MIN;
    if (spd === 0) return { left: 0, right: 0 };

    if (lin !== 0) {
      const inner = clamp((spd * ARC_INNER_PERCENT) / 100, PWM_MIN, spd);
      let left = lin * spd;
      let right = lin * spd;
      if (turn < 0) left = lin * inner;
      if (turn > 0) right = lin * inner;
      return { left, right };
    }
    if (turn !== 0) {
      const t = clamp((spd * TURN_PERCENT) / 100, PWM_MIN, PWM_HARD_LIMIT);
      return { left: turn * t, right: -turn * t };
    }
    return { left: 0, right: 0 };
  }

  private collides(x: number, y: number): boolean {
    if (x < CAR_RADIUS || x > ARENA_W - CAR_RADIUS || y < CAR_RADIUS || y > ARENA_H - CAR_RADIUS) return true;
    for (const b of OBSTACLES) {
      const cx = clamp(x, b.x0, b.x1);
      const cy = clamp(y, b.y0, b.y1);
      if ((x - cx) ** 2 + (y - cy) ** 2 < CAR_RADIUS ** 2) return true;
    }
    return false;
  }

  private refreshSensors(): void {
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const dirs: SensorMap<[number, number]> = {
      front: [s, c],
      right: [c, -s],
      back: [-s, -c],
      left: [-c, s],
    };
    for (const name of NAMES) {
      const [dx, dy] = dirs[name];
      const ox = this.x + dx * CAR_RADIUS;
      const oy = this.y + dy * CAR_RADIUS;
      let t = rayArena(ox, oy, dx, dy);
      for (const b of OBSTACLES) {
        const hit = rayBox(ox, oy, dx, dy, b);
        if (hit !== null && hit < t) t = hit;
      }
      const noisy = t + (Math.random() - 0.5) * 2; // ±1 см шуму як у реального датчика
      const cm = Math.round(clamp(noisy, 2, MAX_DISTANCE_CM));
      this.sensors[name] = cm;
      if (cm < this.thresholdCm) this.blocked[name] = true;
      else if (cm >= this.thresholdCm + HYST_CM) this.blocked[name] = false;
    }
  }

  private emit(): void {
    this.onTelemetry({
      type: "telemetry",
      carOnline: true,
      sensors: { ...this.sensors },
      blocked: { ...this.blocked },
    });
  }
}
