export type SensorKey = 'front' | 'right' | 'back' | 'left';

export interface SensorReadings {
  front: number;
  right: number;
  back: number;
  left: number;
}

export interface BlockedState {
  front: boolean;
  right: boolean;
  back: boolean;
  left: boolean;
}

export interface TelemetryMessage {
  type: 'telemetry';
  carOnline: boolean;
  sensors: SensorReadings;
  blocked: BlockedState;
}

export type MoveDirection =
  | 'STOP'
  | 'FORWARD'
  | 'BACKWARD'
  | 'LEFT'
  | 'RIGHT'
  | 'FORWARD_LEFT'
  | 'FORWARD_RIGHT'
  | 'BACKWARD_LEFT'
  | 'BACKWARD_RIGHT';

export interface CommandMessage {
  type: 'command';
  move: MoveDirection;
  maxSpeed: number;
}

export interface WheelPwm {
  left: number;
  right: number;
}

export interface PacketLogEntry {
  id: string;
  timestamp: string;
  kind: 'TX' | 'RX' | 'ALERT';
  text: string;
}

export interface ConnectionSettings {
  mockMode: boolean;
  maxPwmPercent: number;
}
