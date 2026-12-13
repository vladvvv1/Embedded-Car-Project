#include "motors.h"
#include "config.h"
#include "sensors.h"

namespace {

// ---------- PWM-обгортка (сумісна з Arduino-ESP32 core 2.x і 3.x) ----------
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
void pwmAttach(uint8_t pin, uint8_t) { ledcAttach(pin, PWM_FREQ_HZ, PWM_RES_BITS); }
void pwmWrite(uint8_t pin, uint8_t, uint32_t duty) { ledcWrite(pin, duty); }
#else
void pwmAttach(uint8_t pin, uint8_t ch) {
  ledcSetup(ch, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(pin, ch);
}
void pwmWrite(uint8_t, uint8_t ch, uint32_t duty) { ledcWrite(ch, duty); }
#endif

// ---------- Останнє отримане командне повідомлення ----------
struct Command {
  Move move;
  uint8_t maxSpeed;
  uint32_t stamp;   // millis() часу прийому = lastCommandTime
};
portMUX_TYPE g_cmdMux = portMUX_INITIALIZER_UNLOCKED;
Command g_cmd = {Move::STOP, 0, 0};

// ---------- Одне колесо ----------
struct Wheel {
  uint8_t pinA, pinB;     // «вперед» = ШІМ на A, B=0; «назад» навпаки
  uint8_t chA, chB;
  bool invert;
  int16_t cur;            // поточний ШІМ зі знаком (-255..255)
  int8_t lastDir;         // останній ненульовий напрямок
  uint32_t zeroSince;     // коли колесо зупинилось
};
Wheel g_left  = {PIN_LEFT_IN1,  PIN_LEFT_IN2,  0, 1, MOTOR_LEFT_INVERT != 0,  0, 0, 0};
Wheel g_right = {PIN_RIGHT_IN3, PIN_RIGHT_IN4, 2, 3, MOTOR_RIGHT_INVERT != 0, 0, 0, 0};

inline int8_t sgn(int v) { return (v > 0) - (v < 0); }

void writeWheel(const Wheel& w, int16_t value) {
  const int16_t v = w.invert ? -value : value;
  const uint32_t duty = (uint32_t)(v < 0 ? -v : v);
  if (v > 0)      { pwmWrite(w.pinA, w.chA, duty); pwmWrite(w.pinB, w.chB, 0); }
  else if (v < 0) { pwmWrite(w.pinA, w.chA, 0);    pwmWrite(w.pinB, w.chB, duty); }
  else            { pwmWrite(w.pinA, w.chA, 0);    pwmWrite(w.pinB, w.chB, 0); }
}

// Один крок керування колесом: плавний розгін/гальмування і dead-time при реверсі.
void stepWheel(Wheel& w, int16_t target, bool hardStop, uint32_t now) {
  if (hardStop) {
    target = 0;
    if (w.cur != 0) { w.cur = 0; w.zeroSince = now; }   // миттєвий STOP
  }

  const int8_t tdir = sgn(target);
  const int8_t cdir = sgn(w.cur);

  // Зміна напрямку — тільки через нуль.
  if (cdir != 0 && tdir != 0 && tdir != cdir) target = 0;

  // Dead-time: після зупинки чекаємо перед обертанням у протилежний бік.
  if (w.cur == 0 && tdir != 0 && w.lastDir != 0 && tdir != w.lastDir &&
      (now - w.zeroSince) < DEAD_TIME_MS) {
    writeWheel(w, 0);
    return;
  }

  const int16_t absT = target < 0 ? -target : target;
  const int16_t absC = w.cur < 0 ? -w.cur : w.cur;
  const bool accelerating = absT > absC && (cdir == 0 || sgn(target) == cdir);
  const int16_t step = accelerating ? RAMP_UP_STEP : RAMP_DOWN_STEP;

  int16_t diff = target - w.cur;
  if (diff > step) diff = step;
  if (diff < -step) diff = -step;
  const int16_t next = w.cur + diff;

  if (next != 0) w.lastDir = sgn(next);
  else if (w.cur != 0) w.zeroSince = now;

  w.cur = next;
  writeWheel(w, w.cur);
}

// Розклад команди на лінійний рух (lin: +1 вперед, -1 назад) і поворот (turn: -1 вліво, +1 вправо).
void decompose(Move m, int8_t& lin, int8_t& turn) {
  lin = 0; turn = 0;
  switch (m) {
    case Move::FORWARD:        lin = 1; break;
    case Move::BACKWARD:       lin = -1; break;
    case Move::LEFT:           turn = -1; break;
    case Move::RIGHT:          turn = 1; break;
    case Move::FORWARD_LEFT:   lin = 1;  turn = -1; break;
    case Move::FORWARD_RIGHT:  lin = 1;  turn = 1; break;
    case Move::BACKWARD_LEFT:  lin = -1; turn = -1; break;
    case Move::BACKWARD_RIGHT: lin = -1; turn = 1; break;
    default: break;
  }
}

}  // namespace

bool parseMove(const char* s, Move& out) {
  static const struct { const char* name; Move move; } table[] = {
    {"STOP", Move::STOP},
    {"FORWARD", Move::FORWARD},
    {"BACKWARD", Move::BACKWARD},
    {"LEFT", Move::LEFT},
    {"RIGHT", Move::RIGHT},
    {"FORWARD_LEFT", Move::FORWARD_LEFT},
    {"FORWARD_RIGHT", Move::FORWARD_RIGHT},
    {"BACKWARD_LEFT", Move::BACKWARD_LEFT},
    {"BACKWARD_RIGHT", Move::BACKWARD_RIGHT},
  };
  if (!s) return false;
  for (const auto& e : table) {
    if (strcmp(s, e.name) == 0) { out = e.move; return true; }
  }
  return false;
}

void motorsInit() {
  pwmAttach(g_left.pinA, g_left.chA);
  pwmAttach(g_left.pinB, g_left.chB);
  pwmAttach(g_right.pinA, g_right.chA);
  pwmAttach(g_right.pinB, g_right.chB);
  writeWheel(g_left, 0);
  writeWheel(g_right, 0);
}

void motorsSetCommand(Move move, uint8_t maxSpeed) {
  portENTER_CRITICAL(&g_cmdMux);
  g_cmd.move = move;
  g_cmd.maxSpeed = maxSpeed;
  g_cmd.stamp = millis();
  portEXIT_CRITICAL(&g_cmdMux);
}

void motorsTask(void* arg) {
  (void)arg;
  TickType_t lastWake = xTaskGetTickCount();
  bool prevCut = false;

  for (;;) {
    Command c;
    portENTER_CRITICAL(&g_cmdMux);
    c = g_cmd;
    portEXIT_CRITICAL(&g_cmdMux);

    const uint32_t now = millis();
    const int32_t age = (int32_t)(now - c.stamp);

    int8_t lin, turn;
    bool hardStop = false;

    // --- Safety Watchdog: немає команд > 300 мс → STOP ---
    if (age > (int32_t)WATCHDOG_MS) {
      lin = 0; turn = 0;
      hardStop = true;
      prevCut = false;
    } else {
      decompose(c.move, lin, turn);

      // --- Collision avoidance ---
      const SensorSnapshot s = sensorsGetSnapshot();
      bool cut = false;

      // Дуга у бік перешкоди → їдемо прямо (не звертаємо в стіну).
      if (lin != 0 && turn != 0) {
        if (turn < 0 && s.blocked[SENSOR_LEFT])  turn = 0;
        if (turn > 0 && s.blocked[SENSOR_RIGHT]) turn = 0;
      }
      // Рух у бік заблокованого переднього/заднього датчика заборонений.
      // Дуга перетворюється на розворот на місці, прямий рух — на STOP.
      if (lin > 0 && s.blocked[SENSOR_FRONT]) { lin = 0; cut = true; }
      if (lin < 0 && s.blocked[SENSOR_BACK])  { lin = 0; cut = true; }

      // Миттєве гальмування лише в момент спрацювання блокування.
      hardStop = cut && !prevCut;
      prevCut = cut;
    }

    // --- Швидкість з обмеженням ШІМ для моторів 3–4.5 В ---
    int spd = c.maxSpeed;
    if (spd > MOTOR_PWM_HARD_LIMIT) spd = MOTOR_PWM_HARD_LIMIT;
    if (spd > 0 && spd < MOTOR_MIN_PWM) spd = MOTOR_MIN_PWM;

    int left = 0, right = 0;
    if (spd > 0) {
      if (lin != 0) {
        int inner = spd * ARC_INNER_PERCENT / 100;
        if (inner < MOTOR_MIN_PWM) inner = MOTOR_MIN_PWM;
        if (inner > spd) inner = spd;
        left = lin * spd;
        right = lin * spd;
        if (turn < 0) left = lin * inner;     // дуга вліво: ліве колесо внутрішнє
        if (turn > 0) right = lin * inner;
      } else if (turn != 0) {
        int t = spd * TURN_PERCENT / 100;
        if (t < MOTOR_MIN_PWM) t = MOTOR_MIN_PWM;
        if (t > MOTOR_PWM_HARD_LIMIT) t = MOTOR_PWM_HARD_LIMIT;
        left = turn * t;                      // вправо: ліве вперед, праве назад
        right = -turn * t;
      }
    }

    stepWheel(g_left, (int16_t)left, hardStop, now);
    stepWheel(g_right, (int16_t)right, hardStop, now);

    vTaskDelayUntil(&lastWake, pdMS_TO_TICKS(MOTOR_TICK_MS));
  }
}
