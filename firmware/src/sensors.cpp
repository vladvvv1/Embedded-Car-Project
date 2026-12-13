#include "sensors.h"
#include "config.h"
#include "driver/gpio.h"
#include "esp_timer.h"

namespace {

constexpr uint8_t TRIG_PINS[SENSOR_COUNT] = {
  PIN_TRIG_FRONT, PIN_TRIG_RIGHT, PIN_TRIG_BACK, PIN_TRIG_LEFT};
constexpr uint8_t ECHO_PINS[SENSOR_COUNT] = {
  PIN_ECHO_FRONT, PIN_ECHO_RIGHT, PIN_ECHO_BACK, PIN_ECHO_LEFT};

// Стан вимірювання кожного ECHO (пишеться в ISR, читається в задачі).
struct EchoState {
  volatile uint32_t riseUs;
  volatile uint32_t pulseUs;
  volatile bool armed;   // ISR реагує лише поки йде вимірювання цього датчика
  volatile bool done;
};
EchoState g_echo[SENSOR_COUNT];

portMUX_TYPE g_echoMux = portMUX_INITIALIZER_UNLOCKED;
portMUX_TYPE g_mux = portMUX_INITIALIZER_UNLOCKED;
uint16_t g_cm[SENSOR_COUNT];
bool g_blocked[SENSOR_COUNT];
volatile uint16_t g_threshold = BLOCK_THRESHOLD_CM;

// Апаратне переривання на обох фронтах ECHO: міряє ширину імпульсу.
void IRAM_ATTR echoIsr(void* arg) {
  const uint8_t i = (uint8_t)(uintptr_t)arg;
  const uint32_t now = (uint32_t)esp_timer_get_time();
  const int level = gpio_get_level((gpio_num_t)ECHO_PINS[i]);

  portENTER_CRITICAL_ISR(&g_echoMux);
  EchoState& e = g_echo[i];
  if (e.armed) {
    if (level) {
      e.riseUs = now;
    } else if (e.riseUs != 0) {
      e.pulseUs = now - e.riseUs;
      e.done = true;
      e.armed = false;
    }
  }
  portEXIT_CRITICAL_ISR(&g_echoMux);
}

// Одне вимірювання. Без delay(): очікування через vTaskDelay(1) (1 мс).
// delayMicroseconds(10) — лише для обов'язкового TRIG-імпульсу.
uint16_t measureCm(uint8_t i) {
  portENTER_CRITICAL(&g_echoMux);
  EchoState& e = g_echo[i];
  e.riseUs = 0;
  e.pulseUs = 0;
  e.done = false;
  e.armed = true;
  portEXIT_CRITICAL(&g_echoMux);

  digitalWrite(TRIG_PINS[i], LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PINS[i], HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PINS[i], LOW);

  const int64_t t0Us = esp_timer_get_time();
  constexpr int64_t timeoutUs = (int64_t)ECHO_TIMEOUT_MS * 1000LL;
  while (!e.done && (esp_timer_get_time() - t0Us) < timeoutUs) {
    vTaskDelay(1);
  }

  portENTER_CRITICAL(&g_echoMux);
  e.armed = false;
  const bool done = e.done;
  const uint32_t pulseUs = e.pulseUs;
  portEXIT_CRITICAL(&g_echoMux);

  if (!done) return MAX_DISTANCE_CM;             // немає луни → «далеко»
  uint32_t cm = pulseUs / 58;
  if (cm > MAX_DISTANCE_CM) cm = MAX_DISTANCE_CM;
  if (cm < 2) cm = 2;                            // мінімум датчика
  return (uint16_t)cm;
}

uint16_t median3(uint16_t a, uint16_t b, uint16_t c) {
  if (a > b) { uint16_t t = a; a = b; b = t; }
  if (b > c) { uint16_t t = b; b = c; c = t; }
  if (a > b) { b = a; }
  return b;
}

}  // namespace

void sensorsInit() {
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    pinMode(TRIG_PINS[i], OUTPUT);
    digitalWrite(TRIG_PINS[i], LOW);
    pinMode(ECHO_PINS[i], INPUT);
    g_echo[i] = {0, 0, false, false};
    g_cm[i] = MAX_DISTANCE_CM;
    g_blocked[i] = false;
    attachInterruptArg(ECHO_PINS[i], echoIsr, (void*)(uintptr_t)i, CHANGE);
  }
}

void sensorsTask(void* arg) {
  (void)arg;
  uint16_t hist[SENSOR_COUNT][3];
  uint8_t histIdx[SENSOR_COUNT] = {0};
  bool blocked[SENSOR_COUNT] = {false};
  for (auto& row : hist) row[0] = row[1] = row[2] = MAX_DISTANCE_CM;

  TickType_t lastWake = xTaskGetTickCount();

  for (;;) {
    // Датчики опитуються строго по черзі — без перехресних завад.
    for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
      const uint16_t raw = measureCm(i);

      hist[i][histIdx[i]] = raw;
      histIdx[i] = (histIdx[i] + 1) % 3;
      const uint16_t med = median3(hist[i][0], hist[i][1], hist[i][2]);

      // Блокування: миттєво за одним «близьким» виміром,
      // зняття — лише коли медіана вище порогу + гістерезис.
      const uint16_t thr = g_threshold;
      if (raw < thr) {
        blocked[i] = true;
      } else if (med >= (uint16_t)(thr + BLOCK_HYST_CM)) {
        blocked[i] = false;
      }

      // Для телеметрії: консервативне значення (швидко реагує на наближення).
      const uint16_t shown = (raw < med) ? raw : med;

      portENTER_CRITICAL(&g_mux);
      g_cm[i] = shown;
      g_blocked[i] = blocked[i];
      portEXIT_CRITICAL(&g_mux);

      vTaskDelayUntil(&lastWake, pdMS_TO_TICKS(SENSOR_SLOT_MS));
    }
  }
}

SensorSnapshot sensorsGetSnapshot() {
  SensorSnapshot s;
  portENTER_CRITICAL(&g_mux);
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    s.cm[i] = g_cm[i];
    s.blocked[i] = g_blocked[i];
  }
  portEXIT_CRITICAL(&g_mux);
  return s;
}

void sensorsSetBlockThreshold(uint16_t cm) { g_threshold = cm; }
uint16_t sensorsGetBlockThreshold() { return g_threshold; }
