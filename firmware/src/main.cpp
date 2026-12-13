// Wi-Fi Parking Car — прошивка ESP32
//   Core 0: Wi-Fi + WebSocket-клієнт, розбір команд, телеметрія
//   Core 1: мотори (watchdog, collision avoidance) + почергове опитування 4× HC-SR04P

#include <Arduino.h>
#include "config.h"
#include "sensors.h"
#include "motors.h"
#include "network.h"

void setup() {
  Serial.begin(115200);

  motorsInit();    // першим: пінам драйвера одразу задаємо 0
  sensorsInit();

  //                       функція       ім'я       стек  арг      пріор.  handle  ядро
  xTaskCreatePinnedToCore(motorsTask,   "motors",  3072, nullptr, 3,      nullptr, 1);
  xTaskCreatePinnedToCore(sensorsTask,  "sensors", 3072, nullptr, 2,      nullptr, 1);
  xTaskCreatePinnedToCore(networkTask,  "network", 8192, nullptr, 1,      nullptr, 0);
}

void loop() {
#if DEBUG_SERIAL
  const SensorSnapshot s = sensorsGetSnapshot();
  Serial.printf("F:%3u%c  R:%3u%c  B:%3u%c  L:%3u%c  (поріг %u см)\n",
                s.cm[SENSOR_FRONT], s.blocked[SENSOR_FRONT] ? '*' : ' ',
                s.cm[SENSOR_RIGHT], s.blocked[SENSOR_RIGHT] ? '*' : ' ',
                s.cm[SENSOR_BACK],  s.blocked[SENSOR_BACK]  ? '*' : ' ',
                s.cm[SENSOR_LEFT],  s.blocked[SENSOR_LEFT]  ? '*' : ' ',
                sensorsGetBlockThreshold());
#endif
  vTaskDelay(pdMS_TO_TICKS(500));
}
