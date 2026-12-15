import type { MoveDirection, WheelPwm, BlockedState } from '../types/telemetry';

export function resolveDirection(keys: Set<string>): MoveDirection {
  const w = keys.has('w');
  const a = keys.has('a');
  const s = keys.has('s');
  const d = keys.has('d');

  if (w && a && !s && !d) return 'FORWARD_LEFT';
  if (w && d && !s && !a) return 'FORWARD_RIGHT';
  if (w && !a && !d && !s) return 'FORWARD';
  if (s && a && !w && !d) return 'BACKWARD_LEFT';
  if (s && d && !w && !a) return 'BACKWARD_RIGHT';
  if (s && !a && !d && !w) return 'BACKWARD';
  if (a && !w && !s && !d) return 'LEFT';
  if (d && !w && !s && !a) return 'RIGHT';

  return 'STOP';
}

export function directionToWheelPwm(direction: MoveDirection): WheelPwm {
  const lookup: Record<MoveDirection, WheelPwm> = {
    FORWARD: { left: 100, right: 100 },
    FORWARD_LEFT: { left: 35, right: 100 },
    FORWARD_RIGHT: { left: 100, right: 35 },
    LEFT: { left: -75, right: 75 },
    RIGHT: { left: 75, right: -75 },
    BACKWARD: { left: -100, right: -100 },
    BACKWARD_LEFT: { left: -35, right: -100 },
    BACKWARD_RIGHT: { left: -100, right: -35 },
    STOP: { left: 0, right: 0 },
  };

  return lookup[direction];
}

export function isDirectionBlocked(
  direction: MoveDirection,
  blocked: BlockedState
): boolean {
  if (direction === 'FORWARD' || direction === 'FORWARD_LEFT' || direction === 'FORWARD_RIGHT') {
    return blocked.front;
  }
  if (direction === 'BACKWARD' || direction === 'BACKWARD_LEFT' || direction === 'BACKWARD_RIGHT') {
    return blocked.back;
  }

  return false;
}

export function applyBlock(direction: MoveDirection, blocked: BlockedState): WheelPwm {
  if (isDirectionBlocked(direction, blocked)) {
    return { left: 0, right: 0 };
  }

  return directionToWheelPwm(direction);
}

export function scaleToMaxSpeed(pwmPercent: number, maxSpeedPercent: number): number {
  const clampedPwm = Math.max(-100, Math.min(100, pwmPercent));
  const clampedMax = Math.max(0, Math.min(100, maxSpeedPercent));
  const magnitude = Math.abs(clampedPwm);
  const scaled = (magnitude / 100) * (clampedMax / 100) * 255;

  return Math.round(Math.max(0, Math.min(255, scaled)));
}

export function sensorColor(distanceCm: number): '#22C55E' | '#EAB308' | '#EF4444' {
  if (distanceCm > 60) return '#22C55E';
  if (distanceCm >= 25 && distanceCm <= 60) return '#EAB308';
  return '#EF4444';
}

export function sectorGlowCount(distanceCm: number): 1 | 2 | 3 {
  if (distanceCm > 60) return 1;
  if (distanceCm >= 25 && distanceCm <= 60) return 2;
  return 3;
}

export function formatCm(distanceCm: number): string {
  const rounded = Math.round(distanceCm);
  const clamped = Math.max(0, Math.min(999, rounded));
  return String(clamped).padStart(3, '0') + ' CM';
}
