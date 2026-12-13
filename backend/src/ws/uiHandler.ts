import WebSocket from "ws";
import { Hub } from "../services/hub";
import { log } from "../log";
import { rawToString } from "./util";

// Браузер -> ws://localhost:8080/ws/client
export function handleClientConnection(ws: WebSocket, hub: Hub): void {
  hub.onClientConnected(ws);
  ws.on("pong", () => hub.markClientAlive(ws));
  ws.on("message", (data: WebSocket.RawData) => hub.onClientMessage(rawToString(data)));
  ws.on("close", () => hub.onClientDisconnected(ws));
  ws.on("error", (err: Error) => log("[client] помилка сокета:", err.message));
}
