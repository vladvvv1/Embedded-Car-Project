import { Router } from "express";
import { Hub } from "../services/hub";
import { isRecord, parseBlockThreshold } from "../types";

// REST (лише сервісні налаштування та симулятор):
//   GET  /api/health
//   POST /api/mock      { "enabled": true|false }  (без тіла — перемикає)
//   GET  /api/settings
//   POST /api/settings  { "blockThresholdCm": 5..100 }
export function createApiRouter(hub: Hub): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json(hub.health());
  });

  router.post("/mock", (req, res) => {
    const body: unknown = req.body;
    let enabled: boolean;
    if (isRecord(body) && typeof body.enabled === "boolean") {
      enabled = body.enabled;
    } else if (body === undefined || (isRecord(body) && Object.keys(body).length === 0)) {
      enabled = !hub.isMockEnabled();
    } else {
      res.status(400).json({ error: "Очікується { \"enabled\": boolean }" });
      return;
    }
    hub.setMock(enabled);
    res.json(hub.health());
  });

  router.get("/settings", (_req, res) => {
    res.json({ blockThresholdCm: hub.getBlockThreshold() });
  });

  router.post("/settings", (req, res) => {
    const body: unknown = req.body;
    const cm = isRecord(body) ? parseBlockThreshold(body.blockThresholdCm) : null;
    if (cm === null) {
      res.status(400).json({ error: "blockThresholdCm має бути числом від 5 до 100" });
      return;
    }
    hub.setBlockThreshold(cm);
    res.json({ blockThresholdCm: hub.getBlockThreshold() });
  });

  return router;
}
