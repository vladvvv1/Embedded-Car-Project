import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  SensorKey,
  SensorReadings,
  BlockedState,
  TelemetryMessage,
  MoveDirection,
  CommandMessage,
  PacketLogEntry,
  ConnectionSettings,
} from '../types/telemetry';
import {
  isDirectionBlocked,
  applyBlock,
  scaleToMaxSpeed,
} from '../utils/kinematics';

export function useCarConnection() {
  const [telemetry, setTelemetry] = useState<TelemetryMessage>({
    type: 'telemetry',
    carOnline: false,
    sensors: { front: 200, right: 200, back: 200, left: 200 },
    blocked: { front: false, right: false, back: false, left: false },
  });

  const [packetLog, setPacketLog] = useState<PacketLogEntry[]>([]);
  const [settings, setSettings] = useState<ConnectionSettings>({
    mockMode: true,
    maxPwmPercent: 75,
  });

  const [mockSensors, setMockSensors] = useState<SensorReadings>({
    front: 150,
    right: 150,
    back: 150,
    left: 150,
  });

  const [autoWaveEnabled, setAutoWave] = useState<boolean>(false);

  const nextIdRef = useRef<number>(0);
  const telemetryRef = useRef<TelemetryMessage>(telemetry);
  const settingsRef = useRef<ConnectionSettings>(settings);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    telemetryRef.current = telemetry;
  }, [telemetry]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const buildTimestamp = (): string => {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    return `${h}:${m}:${s}.${ms}`;
  };

  const pushLog = useCallback((kind: 'TX' | 'RX' | 'ALERT', text: string): void => {
    const entry: PacketLogEntry = {
      id: String(nextIdRef.current++),
      timestamp: buildTimestamp(),
      kind,
      text,
    };
    setPacketLog((prev) => [...prev, entry].slice(-30));
  }, []);

  const sendCommand = useCallback((direction: MoveDirection): void => {
    const blockedNow = isDirectionBlocked(direction, telemetryRef.current.blocked);
    const effectiveDirection: MoveDirection = blockedNow ? 'STOP' : direction;
    const wheelPwm = applyBlock(direction, telemetryRef.current.blocked);
    const magnitude = Math.max(Math.abs(wheelPwm.left), Math.abs(wheelPwm.right));
    const maxSpeed = scaleToMaxSpeed(magnitude, settingsRef.current.maxPwmPercent);

    const msg: CommandMessage = {
      type: 'command',
      move: effectiveDirection,
      maxSpeed,
    };

    if (!settingsRef.current.mockMode && socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(msg));
    }

    pushLog(
      'TX',
      `TX > ${effectiveDirection} (L:${wheelPwm.left}% R:${wheelPwm.right}% MAX:${maxSpeed})`
    );

    if (blockedNow && direction !== 'STOP') {
      pushLog('ALERT', `!! BLOCKED ${direction} <15CM`);
    }
  }, [pushLog]);

  const eStop = useCallback((): void => {
    const msg: CommandMessage = {
      type: 'command',
      move: 'STOP',
      maxSpeed: 0,
    };

    if (!settingsRef.current.mockMode && socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(msg));
    }

    pushLog('ALERT', '!! E-STOP TRIGGERED');
    pushLog('TX', 'TX > STOP (L:0% R:0% MAX:0)');
  }, [pushLog]);

  const setMockMode = useCallback((v: boolean): void => {
    setSettings((prev) => ({ ...prev, mockMode: v }));
  }, []);

  const setMaxPwm = useCallback((percent: number): void => {
    const clamped = Math.max(30, Math.min(100, percent));
    setSettings((prev) => ({ ...prev, maxPwmPercent: clamped }));
  }, []);

  const setMockSensor = useCallback((key: SensorKey, value: number): void => {
    const clamped = Math.max(0, Math.min(200, value));
    setMockSensors((prev) => ({ ...prev, [key]: clamped }));
  }, []);

  // Mock mode simulation
  useEffect(() => {
    if (!settings.mockMode) return;

    const mockInterval = setInterval(() => {
      let sensors: SensorReadings;

      if (autoWaveEnabled) {
        const now = Date.now();
        sensors = {
          front: Math.max(0, Math.min(200, 100 + 90 * Math.sin(now / 900))),
          right: Math.max(0, Math.min(200, 100 + 90 * Math.sin(now / 900 + Math.PI / 2))),
          back: Math.max(0, Math.min(200, 100 + 90 * Math.sin(now / 900 + Math.PI))),
          left: Math.max(0, Math.min(200, 100 + 90 * Math.sin(now / 900 + (1.5 * Math.PI)))),
        };
      } else {
        sensors = mockSensors;
      }

      const blocked: BlockedState = {
        front: sensors.front < 15,
        right: sensors.right < 15,
        back: sensors.back < 15,
        left: sensors.left < 15,
      };

      setTelemetry({
        type: 'telemetry',
        carOnline: true,
        sensors,
        blocked,
      });
    }, 100);

    const logInterval = setInterval(() => {
      const latestSensors = telemetryRef.current.sensors;
      pushLog(
        'RX',
        `RX < F:${Math.round(latestSensors.front)} R:${Math.round(latestSensors.right)} B:${Math.round(latestSensors.back)} L:${Math.round(latestSensors.left)}`
      );
    }, 500);

    return () => {
      clearInterval(mockInterval);
      clearInterval(logInterval);
    };
  }, [settings.mockMode, autoWaveEnabled, mockSensors, pushLog]);

  // Real WebSocket mode
  useEffect(() => {
    if (settings.mockMode) return;

    const connect = (): void => {
      socketRef.current = new WebSocket('ws://localhost:8080/ws/client');

      socketRef.current.onopen = (): void => {
        // No-op
      };

      socketRef.current.onmessage = (event: MessageEvent): void => {
        try {
          const parsed = JSON.parse(event.data) as unknown;

          if (typeof parsed === 'object' && parsed !== null && 'type' in parsed) {
            const msg = parsed as TelemetryMessage;
            if (msg.type === 'telemetry') {
              const previousBlocked = telemetryRef.current.blocked;

              setTelemetry(msg);

              pushLog(
                'RX',
                `RX < F:${Math.round(msg.sensors.front)} R:${Math.round(msg.sensors.right)} B:${Math.round(msg.sensors.back)} L:${Math.round(msg.sensors.left)}`
              );

              // Check for transitions from false to true in blocked state
              const keys: SensorKey[] = ['front', 'right', 'back', 'left'];
              keys.forEach((key) => {
                if (!previousBlocked[key] && msg.blocked[key]) {
                  pushLog('ALERT', `!! ${key.toUpperCase()} BLOCKED <15CM`);
                }
              });
            }
          }
        } catch {
          // Ignore parse errors
        }
      };

      socketRef.current.onclose = (): void => {
        setTelemetry((prev) => ({ ...prev, carOnline: false }));
        reconnectTimeoutRef.current = setTimeout(connect, 2000);
      };

      socketRef.current.onerror = (): void => {
        setTelemetry((prev) => ({ ...prev, carOnline: false }));
        socketRef.current?.close();
      };
    };

    connect();

    return () => {
      if (socketRef.current) {
        socketRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [settings.mockMode, pushLog]);

  return {
    telemetry,
    packetLog,
    settings,
    setMockMode,
    setMaxPwm,
    sendCommand,
    mockSensors,
    setMockSensor,
    autoWaveEnabled,
    setAutoWave,
    eStop,
  };
}
