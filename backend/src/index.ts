import { Hub } from "./services/hub";
import { createBackendServer } from "./server";
import { log } from "./log";

const PORT = Number(process.env.PORT ?? 8080);

const hub = new Hub();
const { server, wss } = createBackendServer(hub);

server.listen(PORT, "0.0.0.0", () => {
  log(`Backend слухає на :${PORT}  (WS: /ws/car, /ws/client; REST: /api/*)`);
});

function shutdown(): void {
  log("Зупинка сервера…");
  hub.shutdown();
  wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
