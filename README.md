# Wi-Fi Parking Car

ESP32-based Wi-Fi remote-controlled car with 4-direction ultrasonic collision avoidance, a Node.js/TypeScript WebSocket broker, and a built-in physics simulator (`MockCar`) for testing without hardware.

> **Note:** The `frontend/` directory is currently a placeholder (no frontend source code yet). The backend and firmware are complete and ready to run independently or with any WebSocket/REST client.

---

## Architecture

```text
┌──────────────────────┐   WS (/ws/car)    ┌──────────────────────────┐   WS (/ws/client)   ┌─────────────────┐
│   ESP32 Firmware     │ ◄───────────────► │  Backend Broker (Node)   │ ◄─────────────────► │  UI / Client    │
│  4× HC-SR04P + MX1508│   Telemetry /     │  Express + ws + MockCar  │   Telemetry /       │  (port 3000)    │
└──────────────────────┘   Commands /      └──────────────────────────┘   Commands          └─────────────────┘
                           Settings                 ▲
                                                    │ REST (/api/*)
                                                    ▼
                                            Health / Mock / Settings
```

* **`firmware/`** — PlatformIO project for **ESP32 DevKit V1 (30-pin)**:
  * **Core 0 (`networkTask`)**: Wi-Fi STA connection, WebSocket client (`/ws/car`), JSON command/settings parsing (`ArduinoJson`), and telemetry emission every `100 ms`.
  * **Core 1 (`motorsTask`, `sensorsTask`)**: 10 ms differential-drive motor control loop with PWM ramping, 50 ms direction-change dead-time, 300 ms command watchdog, collision avoidance, and sequential 4-sensor ultrasonic polling (`25 ms` slot per sensor = `100 ms` full cycle) with a 3-sample median filter and hysteresis.
* **`backend/`** — TypeScript + Express + `ws` server:
  * Routes commands between `/ws/client` and `/ws/car` (or `MockCar` when mock mode is enabled).
  * Monitors car telemetry timeout (`1500 ms`), WebSocket heartbeats (ping/pong), and sends a safety `STOP` command when the last UI client disconnects.
  * Includes a virtual `300×300 cm` arena simulator (`MockCar`) with two obstacles mirroring the firmware's kinematics, watchdog, and collision-blocking logic.
* **`docker-compose.yml`** — Container orchestration for `backend` (port `8080`) and `frontend` (port `3000`).

---

## Project Structure

```text
.
├── backend/
│   ├── src/
│   │   ├── index.ts              # Server entrypoint & graceful shutdown
│   │   ├── server.ts             # Express app, CORS, REST & WS upgrade routing
│   │   ├── types.ts              # Shared message contracts & runtime validators
│   │   ├── log.ts                # Timestamped logger
│   │   ├── routes/api.ts         # /api/health, /api/mock, /api/settings
│   │   ├── services/hub.ts       # Central state, heartbeats, timeout & routing
│   │   ├── services/mockCar.ts   # Virtual 300x300 cm car physics simulator
│   │   └── ws/
│   │       ├── carHandler.ts     # /ws/car handler
│   │       ├── uiHandler.ts      # /ws/client handler
│   │       └── util.ts           # RawData -> UTF-8 helper
│   ├── test/                     # Unit & integration tests (node:test via tsx)
│   ├── Dockerfile
│   └── package.json
├── firmware/
│   ├── platformio.ini            # espressif32@6.9.0, ArduinoJson, ArduinoWebsockets
│   └── src/
│       ├── config.h              # Pins, motor limits, safety & sensor timings
│       ├── secrets.example.h     # Template for Wi-Fi SSID/password & server IP
│       ├── main.cpp              # FreeRTOS task creation & debug serial output
│       ├── motors.h / motors.cpp # PWM driver, ramping, dead-time & watchdog
│       ├── sensors.h / sensors.cpp # ISR pulse measurement, median filter & hysteresis
│       └── network.h / network.cpp # Wi-Fi & WebSocket client loop
├── docker-compose.yml
└── frontend/                     # Reserved for frontend implementation
```

---

## Hardware Wiring (ESP32 DevKit V1)

| Component | Signal | ESP32 GPIO | Notes |
| :--- | :--- | :--- | :--- |
| **MX1508 Left Motor** | `IN1` / `IN2` | `25` / `26` | 5 kHz 8-bit PWM |
| **MX1508 Right Motor** | `IN3` / `IN4` | `32` / `33` | 5 kHz 8-bit PWM |
| **HC-SR04P Front** | `TRIG` / `ECHO` | `16` / `34` | `ECHO` on input-only pin |
| **HC-SR04P Right** | `TRIG` / `ECHO` | `17` / `35` | `ECHO` on input-only pin |
| **HC-SR04P Back** | `TRIG` / `ECHO` | `18` / `36` | `ECHO` on input-only pin |
| **HC-SR04P Left** | `TRIG` / `ECHO` | `19` / `39` | `ECHO` on input-only pin |

* Use **HC-SR04P** (3.3 V compatible) or level-shift 5 V `ECHO` signals down to 3.3 V.
* GPIOs `34, 35, 36, 39` have no internal pull-up/pull-down resistors; add external 10 kΩ pull-down resistors to `GND` on `ECHO` lines to avoid floating interrupts if a sensor disconnects.
* Motor PWM is capped at `MOTOR_PWM_HARD_LIMIT = 180` (with `MOTOR_MIN_PWM = 70`) in [config.h](file:///mnt/d/university/3%20course/Programming%20of%20intelligent%20embedded%20systems/project/files/firmware/src/config.h) to protect 3–4.5 V DC motors powered from 4×AA (~6 V).

---

## Protocol Contracts

### WebSocket Endpoints
* **`ws://<host>:8080/ws/car`** — ESP32 connection.
* **`ws://<host>:8080/ws/client`** — Browser / controller connection.

#### 1. Telemetry (`Car -> Backend -> Clients`)
```json
{
  "type": "telemetry",
  "carOnline": true,
  "sensors": { "front": 120, "right": 85, "back": 200, "left": 64 },
  "blocked": { "front": false, "right": false, "back": false, "left": false }
}
```
Distances are clamped to `0..200` cm.

#### 2. Drive Command (`Client -> Backend -> Car`)
```json
{
  "type": "command",
  "move": "FORWARD_LEFT",
  "maxSpeed": 150
}
```
* Valid `move` values: `STOP`, `FORWARD`, `BACKWARD`, `LEFT`, `RIGHT`, `FORWARD_LEFT`, `FORWARD_RIGHT`, `BACKWARD_LEFT`, `BACKWARD_RIGHT`.
* `maxSpeed`: `0..255` (clamped on backend; further capped at `180` on firmware/mock).
* Clients must refresh commands within **`300 ms`** (`WATCHDOG_MS`), otherwise the car stops automatically.

#### 3. Block Threshold Settings (`Backend -> Car`)
```json
{
  "type": "settings",
  "blockThresholdCm": 15
}
```
Sent automatically when the ESP32 connects and whenever updated via REST.

### REST API (`http://<host>:8080/api`)

| Method | Path | Body | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | — | Returns uptime, `carOnline`, `carConnected`, `mock`, `clients`, `blockThresholdCm` |
| `POST` | `/api/mock` | `{ "enabled": boolean }` or empty | Enables/disables mock simulator (empty body toggles) |
| `GET` | `/api/settings` | — | Returns `{ "blockThresholdCm": number }` |
| `POST` | `/api/settings` | `{ "blockThresholdCm": 5..100 }` | Updates obstacle blocking threshold (cm) |

---

## Getting Started

### 1. Backend (Local)
Requires **Node.js >= 20**.

```bash
cd backend
npm install
npm run dev       # Development server with watch mode on :8080
```

Other scripts:
```bash
npm run build     # Compile TypeScript to dist/
npm start         # Run compiled production build
npm test          # Run unit & integration tests (tsx --test)
```

### 2. Backend via Docker
Since `frontend/` is currently empty, run only the `backend` service:

```bash
docker compose up --build backend
```

### 3. ESP32 Firmware (PlatformIO)
1. Create your local credentials file (git-ignored):
   ```bash
   cp firmware/src/secrets.example.h firmware/src/secrets.h
   ```
2. Edit `firmware/src/secrets.h` with your Wi-Fi `WIFI_SSID`, `WIFI_PASSWORD`, and backend `SERVER_HOST` IP.
3. Build, upload, and monitor with PlatformIO:
   ```bash
   cd firmware
   pio run -t upload
   pio device monitor
   ```
