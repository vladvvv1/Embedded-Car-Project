#pragma once
#include <Arduino.h>

enum class Move : uint8_t {
  STOP,
  FORWARD,
  BACKWARD,
  LEFT,
  RIGHT,
  FORWARD_LEFT,
  FORWARD_RIGHT,
  BACKWARD_LEFT,
  BACKWARD_RIGHT
};

bool parseMove(const char* s, Move& out);
void motorsInit();                                   // викликати першим у setup()
void motorsSetCommand(Move move, uint8_t maxSpeed);  // з WS-задачі; скидає watchdog
void motorsTask(void* arg);                          // FreeRTOS-задача (Core 1)
