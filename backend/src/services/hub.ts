import WebSocket from "ws";
import { log } from "../log";
import {
  Command,
  OutgoingMessage,
  Telemetry,
  offlineTelemetry,
  parseCommand,
  parseJson,
  parseTelemetry,
} from "../types";
import { MockCar } from "./mockCar";

const CAR_TIMEOUT_MS = 1500;   // немає телеметрії → carOnline=false
const CLIENT_PING_MS = 15000;
const DEFAULT_BLOCK_CM = 15;

export interface Health {
  status: "ok";
  uptimeSec: number;
  carOnline: boolean;
  carConnected: boolean;
  mock: boolean;
  clients: number;
  blockThresholdCm: number;
}

// Центральний стан: з'єднання ESP32, браузери, мок-режим.
export class Hub {
  private car: WebSocket | null = null;
  private readonly clients = new Set<WebSocket>();
  private readonly alive = new WeakMap<WebSocket, boolean>();
  private readonly mock: MockCar;
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly startedAt = Date.now();
  private lastTelemetry: Telemetry = offlineTelemetry();
  private lastCarTelemetryAt = 0;
  private mockEnabled = false;
  private blockThresholdCm = DEFAULT_BLOCK_CM;

  constructor() {
    this.mock = new MockCar((t) => this.publish(t));
    this.timers.push(setInterval(() => this.checkCarTimeout(), 500));
    this.timers.push(setInterval(() => this.pingConnections(), CLIENT_PING_MS));
  }

  // ---------- ESP32 ----------

  onCarConnected(ws: WebSocket): void {
    if (this.car && this.car !== ws) this.car.terminate();
    this.car = ws;
    this.alive.set(ws, true);
    log("[car] ESP32 підключено");
    this.send(ws, { type: "settings", blockThresholdCm: this.blockThresholdCm });
  }

  markCarAlive(ws: WebSocket): void {
    this.alive.set(ws, true);
  }

  onCarMessage(ws: WebSocket, raw: string): void {
    if (ws !== this.car || this.mockEnabled) return; // у мок-режимі реальну машинку ігноруємо
    const telemetry = parseTelemetry(parseJson(raw));
    if (!telemetry) return;
    this.lastCarTelemetryAt = Date.now();
    this.publish(telemetry);
  }

  onCarDisconnected(ws: WebSocket): void {
    if (ws !== this.car) return;
    this.car = null;
    log("[car] ESP32 відключено");
    if (!this.mockEnabled) this.publish(offlineTelemetry());
  }

  // ---------- Браузери ----------

  onClientConnected(ws: WebSocket): void {
    this.clients.add(ws);
    this.alive.set(ws, true);
    log(`[client] підключено (всього ${this.clients.size})`);
    this.send(ws, this.lastTelemetry);
  }

  markClientAlive(ws: WebSocket): void {
    this.alive.set(ws, true);
  }

  onClientMessage(raw: string): void {
    const command = parseCommand(parseJson(raw));
    if (command) this.handleCommand(command);
  }

  onClientDisconnected(ws: WebSocket): void {
    this.clients.delete(ws);
    log(`[client] відключено (залишилось ${this.clients.size})`);
    if (this.clients.size === 0) {
      this.handleCommand({ type: "command", move: "STOP", maxSpeed: 0 });
    }
  }

  // ---------- Керування ----------

  handleCommand(cmd: Command): void {
    if (this.mockEnabled) {
      this.mock.setCommand(cmd);
    } else if (this.car) {
      this.send(this.car, cmd);
    }
  }

  isMockEnabled(): boolean {
    return this.mockEnabled;
  }

  setMock(enabled: boolean): void {
    if (enabled === this.mockEnabled) return;
    this.mockEnabled = enabled;
    log(`[mock] ${enabled ? "увімкнено" : "вимкнено"}`);
    if (enabled) {
      if (this.car) this.send(this.car, { type: "command", move: "STOP", maxSpeed: 0 }); // безпека
      this.mock.start();
    } else {
      this.mock.stop();
      this.lastCarTelemetryAt = 0;
      this.publish(offlineTelemetry()); // реальна машинка сама повернеться в online з телеметрією
    }
  }

  getBlockThreshold(): number {
    return this.blockThresholdCm;
  }

  setBlockThreshold(cm: number): void {
    this.blockThresholdCm = cm;
    this.mock.setBlockThreshold(cm);
    if (this.car) this.send(this.car, { type: "settings", blockThresholdCm: cm });
  }

  health(): Health {
    return {
      status: "ok",
      uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
      carOnline: this.lastTelemetry.carOnline,
      carConnected: this.car !== null,
      mock: this.mockEnabled,
      clients: this.clients.size,
      blockThresholdCm: this.blockThresholdCm,
    };
  }

  shutdown(): void {
    this.timers.forEach(clearInterval);
    this.mock.stop();
    this.car?.close(1001, "server shutting down");
    this.clients.forEach((c) => c.close(1001, "server shutting down"));
  }

  // ---------- Внутрішнє ----------

  private publish(t: Telemetry): void {
    this.lastTelemetry = t;
    const payload = JSON.stringify(t);
    for (const c of this.clients) {
      if (c.readyState === WebSocket.OPEN) c.send(payload);
    }
  }

  private send(ws: WebSocket, msg: OutgoingMessage): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  private checkCarTimeout(): void {
    if (this.mockEnabled || !this.lastTelemetry.carOnline) return;
    if (Date.now() - this.lastCarTelemetryAt > CAR_TIMEOUT_MS) {
      log("[car] телеметрії немає > 1.5 с → carOnline=false");
      this.publish({ ...this.lastTelemetry, carOnline: false });
    }
  }

  private pingConnections(): void {
    if (this.car) this.pingSocket(this.car);
    for (const c of this.clients) this.pingSocket(c);
  }

  private pingSocket(ws: WebSocket): void {
    if (this.alive.get(ws) === false) {
      ws.terminate();
      return;
    }
    this.alive.set(ws, false);
    if (ws.readyState === WebSocket.OPEN) ws.ping();
  }
}

