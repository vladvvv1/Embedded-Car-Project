#pragma once
#include <Arduino.h>

void networkTask(void* arg);   // FreeRTOS-задача (Core 0): Wi-Fi + WebSocket-клієнт
