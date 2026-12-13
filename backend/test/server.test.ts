import test from "node:test";
import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import WebSocket from "ws";
import { Hub } from "../src/services/hub";
import { createBackendServer } from "../src/server";

async function withServer(run: (baseUrl: string, wsUrl: string, hub: Hub) => Promise<void>): Promise<void> {
  const hub = new Hub();
  const { server, wss } = createBackendServer(hub);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}`;

  try {
    await run(baseUrl, wsUrl, hub);
  } finally {
    hub.shutdown();
    wss.close();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

interface TestClient {
  ws: WebSocket;
  next: () => Promise<Record<string, unknown>>;
  close: () => Promise<void>;
}

function openWs(url: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: Record<string, unknown>[] = [];
    const waiters: Array<(msg: Record<string, unknown>) => void> = [];

    ws.on("message", (data) => {
      const msg = JSON.parse(data.toString()) as Record<string, unknown>;
      const waiter = waiters.shift();
      if (waiter) waiter(msg);
      else queue.push(msg);
    });

    ws.once("open", () => {
      resolve({
        ws,
        next: () => {
          const queued = queue.shift();
          if (queued) return Promise.resolve(queued);
          return new Promise((res) => waiters.push(res));
        },
        close: () =>
          ws.readyState === WebSocket.CLOSED
            ? Promise.resolve()
            : new Promise((res) => {
                ws.once("close", () => res());
                ws.close();
              }),
      });
    });

    ws.once("error", reject);
  });
}

test("REST API /api/health, /api/mock, and /api/settings validation", async () => {
  await withServer(async (baseUrl) => {
    const h0 = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(h0.status, "ok");
    assert.equal(h0.mock, false);
    assert.equal(h0.blockThresholdCm, 15);

    // Non-object JSON must return 400 rather than toggling mock mode.
    const badArr = await fetch(`${baseUrl}/api/mock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "[1, 2, 3]",
    });
    assert.equal(badArr.status, 400);

    // Empty body toggles mock on.
    const toggleOn = await fetch(`${baseUrl}/api/mock`, { method: "POST" });
    assert.equal(toggleOn.status, 200);
    assert.equal((await toggleOn.json()).mock, true);

    // Explicit false turns mock off.
    const setOff = await fetch(`${baseUrl}/api/mock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(setOff.status, 200);
    assert.equal((await setOff.json()).mock, false);

    // Settings validation & update.
    const badSet = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blockThresholdCm: 2 }),
    });
    assert.equal(badSet.status, 400);

    const okSet = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blockThresholdCm: 25 }),
    });
    assert.equal(okSet.status, 200);
    assert.equal((await okSet.json()).blockThresholdCm, 25);

    // Invalid JSON returns 400.
    const badJson = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad",
    });
    assert.equal(badJson.status, 400);
  });
});

test("WebSocket bridges car telemetry & UI commands and sends STOP when last UI disconnects", async () => {
  await withServer(async (_baseUrl, wsUrl) => {
    const car = await openWs(`${wsUrl}/ws/car`);
    assert.deepEqual(await car.next(), { type: "settings", blockThresholdCm: 15 });

    const ui = await openWs(`${wsUrl}/ws/client`);
    const initialTelemetry = await ui.next();
    assert.equal(initialTelemetry.carOnline, false);

    // Car -> UI telemetry
    car.ws.send(
      JSON.stringify({
        type: "telemetry",
        sensors: { front: 50, right: 80, back: 120, left: 90 },
        blocked: { front: false, right: false, back: false, left: false },
      })
    );
    const forwardedTelemetry = await ui.next();
    assert.equal(forwardedTelemetry.carOnline, true);
    assert.deepEqual(forwardedTelemetry.sensors, { front: 50, right: 80, back: 120, left: 90 });

    // UI -> Car command
    ui.ws.send(JSON.stringify({ type: "command", move: "FORWARD", maxSpeed: 150 }));
    assert.deepEqual(await car.next(), { type: "command", move: "FORWARD", maxSpeed: 150 });

    // Last UI disconnect -> safety STOP sent to car
    await ui.close();
    assert.deepEqual(await car.next(), { type: "command", move: "STOP", maxSpeed: 0 });

    await car.close();
  });
});

test("Disabling mock resets telemetry to offline defaults", async () => {
  await withServer(async (baseUrl, wsUrl) => {
    const ui = await openWs(`${wsUrl}/ws/client`);
    await ui.next(); // initial offline telemetry

    await fetch(`${baseUrl}/api/mock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    const mockTelemetry = await ui.next();
    assert.equal(mockTelemetry.carOnline, true);

    await fetch(`${baseUrl}/api/mock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: false }),
    });
    // Drain any in-flight mock telemetry tick until the offline reset arrives.
    let resetTelemetry = await ui.next();
    while (resetTelemetry.carOnline !== false) {
      resetTelemetry = await ui.next();
    }
    assert.equal(resetTelemetry.carOnline, false);
    assert.deepEqual(resetTelemetry.sensors, { front: 200, right: 200, back: 200, left: 200 });

    await ui.close();
  });
});

test("Unknown WebSocket path is rejected", async () => {
  await withServer(async (_baseUrl, wsUrl) => {
    await assert.rejects(openWs(`${wsUrl}/ws/unknown`));
  });
});
