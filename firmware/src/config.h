#pragma once
#include <Arduino.h>

// ============================================================
//  Wi-Fi та сервер (backend WebSocket-брокер)
//  Локальні секрети можна винести у firmware/src/secrets.h (див. secrets.example.h)
// ============================================================
#if defined(__has_include)
  #if __has_include("secrets.h")
    #include "secrets.h"
  #endif
#endif

#ifndef WIFI_SSID
  #define WIFI_SSID        "YOUR_WIFI_SSID"
#endif
#ifndef WIFI_PASSWORD
  #define WIFI_PASSWORD    "YOUR_WIFI_PASSWORD"
#endif
#ifndef SERVER_HOST
  #define SERVER_HOST      "192.168.1.100"   // IP ноутбука з backend
#endif
#define SERVER_PORT        8080
#define SERVER_PATH        "/ws/car"
#define WIFI_RETRY_MS      15000
#define WS_RECONNECT_MS    2000

// ============================================================
//  Піни GPIO (ESP32 DevKit V1, 30 pin)
//  Не використовуємо strapping-піни (0, 2, 5, 12, 15) і flash-піни (6-11).
//  ECHO на 34/35/36/39 — це піни лише-на-вхід (без внутрішніх pull-up/down);
//  за можливості додайте зовнішні підтягувальні резистори 10 кОм до GND.
// ============================================================
// Драйвер MX1508: лівий мотор = IN1/IN2, правий = IN3/IN4
#define PIN_LEFT_IN1       25
#define PIN_LEFT_IN2       26
#define PIN_RIGHT_IN3      32
#define PIN_RIGHT_IN4      33

// Датчики HC-SR04P (живлення 3.3 В, ECHO напряму на ESP32)
#define PIN_TRIG_FRONT     16
#define PIN_ECHO_FRONT     34
#define PIN_TRIG_RIGHT     17
#define PIN_ECHO_RIGHT     35
#define PIN_TRIG_BACK      18
#define PIN_ECHO_BACK      36
#define PIN_TRIG_LEFT      19
#define PIN_ECHO_LEFT      39

// ============================================================
//  Мотори
// ============================================================
// Якщо колесо крутиться «не в той бік» — поставте 1 (замість перепаювання).
#define MOTOR_LEFT_INVERT   0
#define MOTOR_RIGHT_INVERT  0

#define PWM_FREQ_HZ         5000
#define PWM_RES_BITS        8

// Мотори 3–4.5 В, акумулятор 4×AA ≈ 6 В (свіжі ~6.4 В): 4.5/6.4 ≈ 70% → ~180/255.
#define MOTOR_PWM_HARD_LIMIT 180
// Нижче цього ШІМ редуктор не рушає з місця (підберіть на машинці).
#define MOTOR_MIN_PWM        70
#define DEFAULT_MAX_SPEED    150   // якщо в команді немає maxSpeed

#define ARC_INNER_PERCENT    40    // швидкість внутрішнього колеса в дузі
#define TURN_PERCENT         80    // швидкість розвороту на місці

#define MOTOR_TICK_MS        10
#define RAMP_UP_STEP         15    // зміна ШІМ за тік при розгоні
#define RAMP_DOWN_STEP       40    // зміна ШІМ за тік при гальмуванні
#define DEAD_TIME_MS         50    // пауза при зміні напрямку обертання

// ============================================================
//  Безпека
// ============================================================
#define WATCHDOG_MS          300   // немає команд довше → STOP
#define BLOCK_THRESHOLD_CM   15    // поріг блокування руху
#define BLOCK_HYST_CM        3     // гістерезис зняття блокування

// ============================================================
//  Датчики
// ============================================================
#define MAX_DISTANCE_CM      200
#define SENSOR_SLOT_MS       25    // інтервал між датчиками (повний цикл = 4 × 25 = 100 мс)
#define ECHO_TIMEOUT_MS      18    // ~200 см (11.6 мс) + затримка запуску/запас

// ============================================================
//  Телеметрія / налагодження
// ============================================================
#define TELEMETRY_MS         100
#define DEBUG_SERIAL         1
