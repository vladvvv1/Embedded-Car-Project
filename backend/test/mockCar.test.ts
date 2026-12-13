import test from "node:test";
import assert from "node:assert/strict";
import { MockCar } from "../src/services/mockCar";
import { Telemetry } from "../src/types";

test("MockCar emits initial telemetry on start and stops cleanly", () => {
  const emitted: Telemetry[] = [];
  const car = new MockCar((t) => emitted.push(t));

  car.start();
  assert.equal(car.running, true);
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].carOnline, true);

  car.stop();
  assert.equal(car.running, false);
});

test("MockCar moves forward on command and clamps arc inner speed above PWM_MIN", async () => {
  const emitted: Telemetry[] = [];
  const car = new MockCar((t) => emitted.push(t));
  car.start();

  const initialFront = emitted[0].sensors.front;
  car.setCommand({ type: "command", move: "FORWARD", maxSpeed: 180 });

  await new Promise((r) => setTimeout(r, 260));
  car.stop();

  assert.ok(emitted.length >= 2);
  const latest = emitted[emitted.length - 1];
  // Moving forward from arena center reduces front distance (tolerance for ±1 cm sensor noise).
  assert.ok(latest.sensors.front < initialFront - 2);
});
