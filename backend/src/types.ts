// Контракти даних WebSocket (README, розділ 4).

export const MOVES = [
  "STOP",
  "FORWARD",
  "BACKWARD",
  "LEFT",
  "RIGHT",
  "FORWARD_LEFT",
  "FORWARD_RIGHT",
  "BACKWARD_LEFT",
  "BACKWARD_RIGHT",
] as const;

export type Move = (typeof MOVES)[number];
export type SensorName = "front" | "right" | "back" | "left";
export type SensorMap<T> = Record<SensorName, T>;

export const MAX_DISTANCE_CM = 200;

export interface Telemetry {
  type: "telemetry";
  carOnline: boolean;
  sensors: SensorMap<number>;
  blocked: SensorMap<boolean>;
}

export interface Command {
  type: "command";
  move: Move;
  maxSpeed: number; // 0..255
}

// Додатково до контракту (підтримується прошивкою): зміна порогу блокування.
export interface SettingsMessage {
  type: "settings";
  blockThresholdCm: number;
}

export type OutgoingMessage = Telemetry | Command | SettingsMessage;

export function offlineTelemetry(): Telemetry {
  return {
    type: "telemetry",
    carOnline: false,
    sensors: { front: MAX_DISTANCE_CM, right: MAX_DISTANCE_CM, back: MAX_DISTANCE_CM, left: MAX_DISTANCE_CM },
    blocked: { front: false, right: false, back: false, left: false },
  };
}

// ---------- Валідація вхідних даних (без any) ----------

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isBool = (x: unknown): x is boolean => typeof x === "boolean";

export function isMove(v: unknown): v is Move {
  return typeof v === "string" && (MOVES as readonly string[]).includes(v);
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function sensorMap<T>(v: unknown, check: (x: unknown) => x is T): SensorMap<T> | null {
  if (!isRecord(v)) return null;
  const { front, right, back, left } = v;
  if (check(front) && check(right) && check(back) && check(left)) {
    return { front, right, back, left };
  }
  return null;
}

const clampInt = (n: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(n)));

export function parseTelemetry(raw: unknown): Telemetry | null {
  if (!isRecord(raw) || raw.type !== "telemetry") return null;
  const sensors = sensorMap(raw.sensors, isNumber);
  const blocked = sensorMap(raw.blocked, isBool);
  if (!sensors || !blocked) return null;
  return {
    type: "telemetry",
    carOnline: true,
    sensors: {
      front: clampInt(sensors.front, 0, MAX_DISTANCE_CM),
      right: clampInt(sensors.right, 0, MAX_DISTANCE_CM),
      back: clampInt(sensors.back, 0, MAX_DISTANCE_CM),
      left: clampInt(sensors.left, 0, MAX_DISTANCE_CM),
    },
    blocked,
  };
}

export function parseCommand(raw: unknown): Command | null {
  if (!isRecord(raw) || raw.type !== "command") return null;
  if (!isMove(raw.move) || !isNumber(raw.maxSpeed)) return null;
  return { type: "command", move: raw.move, maxSpeed: clampInt(raw.maxSpeed, 0, 255) };
}

export function parseBlockThreshold(v: unknown): number | null {
  if (!isNumber(v)) return null;
  const n = Math.round(v);
  return n >= 5 && n <= 100 ? n : null;
}
