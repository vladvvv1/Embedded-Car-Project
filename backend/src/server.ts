import http from "http";
import express, { NextFunction, Request, Response } from "express";
import { WebSocketServer } from "ws";
import { Hub } from "./services/hub";
import { createApiRouter } from "./routes/api";
import { handleCarConnection } from "./ws/carHandler";
import { handleClientConnection } from "./ws/uiHandler";

const MAX_WS_PAYLOAD_BYTES = 16 * 1024;

interface HttpError extends Error {
  status?: number;
  statusCode?: number;
}

export interface ServerOptions {
  corsOrigin?: string;
}

export function createBackendServer(hub: Hub, options: ServerOptions = {}): {
  app: express.Express;
  server: http.Server;
  wss: WebSocketServer;
} {
  const corsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? "*";
  const app = express();

  // CORS для фронтенду на :3000
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Access-Control-Allow-Origin", corsOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json({ limit: "10kb" }));
  app.use("/api", createApiRouter(hub));

  app.use((err: HttpError, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.statusCode ?? err.status ?? 500;
    const message =
      status === 400
        ? "Некоректний JSON"
        : status === 413
          ? "Запит занадто великий"
          : "Внутрішня помилка";
    res.status(status).json({ error: message });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_PAYLOAD_BYTES });

  // Маршрутизація WebSocket за шляхом: /ws/car (ESP32) і /ws/client (браузер)
  server.on("upgrade", (req, socket, head) => {
    let pathname = "";
    try {
      pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === "/ws/car") {
      wss.handleUpgrade(req, socket, head, (ws) => handleCarConnection(ws, hub));
    } else if (pathname === "/ws/client") {
      wss.handleUpgrade(req, socket, head, (ws) => handleClientConnection(ws, hub));
    } else {
      socket.destroy();
    }
  });

  return { app, server, wss };
}
