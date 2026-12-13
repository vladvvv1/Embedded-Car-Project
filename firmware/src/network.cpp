#include "network.h"
#include "config.h"
#include "motors.h"
#include "sensors.h"

#include <WiFi.h>
#include <ArduinoJson.h>
#include <ArduinoWebsockets.h>

using namespace websockets;

namespace {

WebsocketsClient g_ws;

// Розбір вхідного JSON (контракт README, розділ 4.2).
void handleMessage(const String& payload) {
  JsonDocument doc;
  if (deserializeJson(doc, payload)) return;   // некоректний JSON ігноруємо

  const char* type = doc["type"] | "";

  if (strcmp(type, "command") == 0) {
    const char* mv = doc["move"] | "";
    int speed = doc["maxSpeed"] | DEFAULT_MAX_SPEED;
    if (speed < 0) speed = 0;
    if (speed > 255) speed = 255;
    Move move;
    if (parseMove(mv, move)) {
      motorsSetCommand(move, (uint8_t)speed);  // оновлює lastCommandTime
    }
  } else if (strcmp(type, "settings") == 0) {
    // Додатково до контракту: {"type":"settings","blockThresholdCm":15}
    if (doc["blockThresholdCm"].is<int>()) {
      int cm = doc["blockThresholdCm"].as<int>();
      if (cm < 5) cm = 5;
      if (cm > 100) cm = 100;
      sensorsSetBlockThreshold((uint16_t)cm);
    }
  }
}

// Телеметрія (контракт README, розділ 4.1).
void sendTelemetry() {
  const SensorSnapshot s = sensorsGetSnapshot();
  char buf[256];
  const int n = snprintf(
    buf, sizeof(buf),
    "{\"type\":\"telemetry\",\"carOnline\":true,"
    "\"sensors\":{\"front\":%u,\"right\":%u,\"back\":%u,\"left\":%u},"
    "\"blocked\":{\"front\":%s,\"right\":%s,\"back\":%s,\"left\":%s}}",
    s.cm[SENSOR_FRONT], s.cm[SENSOR_RIGHT], s.cm[SENSOR_BACK], s.cm[SENSOR_LEFT],
    s.blocked[SENSOR_FRONT] ? "true" : "false",
    s.blocked[SENSOR_RIGHT] ? "true" : "false",
    s.blocked[SENSOR_BACK]  ? "true" : "false",
    s.blocked[SENSOR_LEFT]  ? "true" : "false");
  if (n > 0 && n < (int)sizeof(buf)) g_ws.send(buf, (size_t)n);
}

}  // namespace

void networkTask(void* arg) {
  (void)arg;

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);            // вимкнути power-save: менша затримка команд
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  g_ws.onMessage([](WebsocketsMessage msg) { handleMessage(msg.data()); });
  g_ws.onEvent([](WebsocketsEvent event, String data) {
#if DEBUG_SERIAL
    switch (event) {
      case WebsocketsEvent::ConnectionOpened:
        Serial.println("[ws] connected");
        break;
      case WebsocketsEvent::ConnectionClosed:
        Serial.printf("[ws] closed (%s)\n", data.c_str());
        break;
      default:
        break;
    }
#else
    (void)event;
    (void)data;
#endif
  });

  uint32_t lastTelemetry = 0;
  uint32_t lastWsAttempt = 0;
  uint32_t lastWifiAttempt = millis();

  for (;;) {
    const uint32_t now = millis();

    // 1) Wi-Fi
    if (WiFi.status() != WL_CONNECTED) {
      if (g_ws.available()) g_ws.close();
      if (now - lastWifiAttempt >= WIFI_RETRY_MS) {
        lastWifiAttempt = now;
        WiFi.reconnect();
      }
      vTaskDelay(pdMS_TO_TICKS(100));
      continue;
    }

    // 2) WebSocket (автоперепідключення). Мотори в цей час захищає watchdog.
    if (!g_ws.available()) {
      if (now - lastWsAttempt >= WS_RECONNECT_MS) {
        lastWsAttempt = now;
        g_ws.connect(SERVER_HOST, SERVER_PORT, SERVER_PATH);
      }
      vTaskDelay(pdMS_TO_TICKS(20));
      continue;
    }

    // 3) Прийом команд + відправка телеметрії кожні ~100 мс
    g_ws.poll();
    if (g_ws.available() && (now - lastTelemetry) >= TELEMETRY_MS) {
      lastTelemetry = now;
      sendTelemetry();
    }

    vTaskDelay(pdMS_TO_TICKS(2));
  }
}
