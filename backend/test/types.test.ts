import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_DISTANCE_CM,
  offlineTelemetry,
  parseBlockThreshold,
  parseCommand,
  parseJson,
  parseTelemetry,
} from "../src/types";

test("offlineTelemetry returns expected defaults", () => {
  assert.deepEqual(offlineTelemetry(), {
    type: "telemetry",
    carOnline: false,
    sensors: {
      front: MAX_DISTANCE_CM,
      right: MAX_DISTANCE_CM,
      back: MAX_DISTANCE_CM,
      left: MAX_DISTANCE_CM,
    },
    blocked: { front: false, right: false, back: false, left: false },
  });
});

test("parseJson handles valid and invalid JSON", () => {
  assert.deepEqual(parseJson('{"a":1}'), { a: 1 });
  assert.equal(parseJson("{bad"), undefined);
});

test("parseTelemetry validates structure and clamps sensor distances", () => {
  const parsed = parseTelemetry({
    type: "telemetry",
    sensors: { front: -5, right: 15.6, back: 999, left: 42 },
    blocked: { front: true, right: false, back: false, left: false },
  });
  assert.deepEqual(parsed, {
    type: "telemetry",
    carOnline: true,
    sensors: { front: 0, right: 16, back: MAX_DISTANCE_CM, left: 42 },
    blocked: { front: true, right: false, back: false, left: false },
  });

  assert.equal(parseTelemetry({ type: "other" }), null);
  assert.equal(parseTelemetry({ type: "telemetry", sensors: {}, blocked: {} }), null);
});

test("parseCommand validates move and clamps maxSpeed", () => {
  assert.deepEqual(parseCommand({ type: "command", move: "FORWARD_LEFT", maxSpeed: 300 }), {
    type: "command",
    move: "FORWARD_LEFT",
    maxSpeed: 255,
  });
  assert.deepEqual(parseCommand({ type: "command", move: "STOP", maxSpeed: -10 }), {
    type: "command",
    move: "STOP",
    maxSpeed: 0,
  });
  assert.equal(parseCommand({ type: "command", move: "FLY", maxSpeed: 100 }), null);
  assert.equal(parseCommand({ type: "command", move: "FORWARD", maxSpeed: "fast" }), null);
});

test("parseBlockThreshold enforces range 5..100", () => {
  assert.equal(parseBlockThreshold(15.4), 15);
  assert.equal(parseBlockThreshold(5), 5);
  assert.equal(parseBlockThreshold(100), 100);
  assert.equal(parseBlockThreshold(4), null);
  assert.equal(parseBlockThreshold(101), null);
  assert.equal(parseBlockThreshold(NaN), null);
});
