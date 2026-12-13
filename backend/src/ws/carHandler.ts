import WebSocket from "ws";
import { Hub } from "../services/hub";
import { log } from "../log";
import { rawToString } from "./util";

// ESP32 -> ws://<HOST>:8080/ws/car
export function handleCarConnection(ws: WebSocket, hub: Hub): void {
  hub.onCarConnected(ws);
  ws.on("pong", () => hub.markCarAlive(ws));
  ws.on("message", (data: WebSocket.RawData) => hub.onCarMessage(ws, rawToString(data)));
  ws.on("close", () => hub.onCarDisconnected(ws));
  ws.on("error", (err: Error) => log("[car] помилка сокета:", err.message));
}
