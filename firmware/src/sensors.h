#pragma once
#include <Arduino.h>

enum SensorId : uint8_t {
  SENSOR_FRONT = 0,
  SENSOR_RIGHT = 1,
  SENSOR_BACK  = 2,
  SENSOR_LEFT  = 3,
  SENSOR_COUNT = 4
};

struct SensorSnapshot {
  uint16_t cm[SENSOR_COUNT];
  bool blocked[SENSOR_COUNT];
};

void sensorsInit();
void sensorsTask(void* arg);                 // FreeRTOS-задача (Core 1)
SensorSnapshot sensorsGetSnapshot();         // потокобезпечна копія
void sensorsSetBlockThreshold(uint16_t cm);
uint16_t sensorsGetBlockThreshold();
