import type { ReactElement } from 'react';
import type { SensorReadings, BlockedState, WheelPwm, MoveDirection } from '../types/telemetry';
import PlatformBody from './radar/PlatformBody';
import DrivenWheel from './radar/DrivenWheel';
import SensorSector from './radar/SensorSector';

interface ParkingRadarProps {
  sensors: SensorReadings;
  blocked: BlockedState;
  wheelPwm: WheelPwm;
  activeDirection: MoveDirection;
}

const SECTORS: Array<{ key: keyof SensorReadings; label: string; centerAngle: number }> = [
  { key: 'front', label: 'FRONT', centerAngle: 0 },
  { key: 'right', label: 'RIGHT', centerAngle: 90 },
  { key: 'back', label: 'BACK', centerAngle: 180 },
  { key: 'left', label: 'LEFT', centerAngle: 270 },
];

const LEFT_WHEEL_X = 80;
const RIGHT_WHEEL_X = 385;

/**
 * Top-down SVG view of the 140mm 2WD platform: static deck/caster shell
 * (PlatformBody), the two driven wheels (DrivenWheel), and the 4 parking
 * sectors with their color-coded distance arcs (SensorSector).
 */
export default function ParkingRadar(props: ParkingRadarProps): ReactElement {
  return (
    <svg viewBox="-60 -60 620 620" className="w-full h-full">
      <rect x="-60" y="-60" width="620" height="620" fill="#0A0A0A" />

      <PlatformBody />

      <DrivenWheel side="left" x={LEFT_WHEEL_X} pwm={props.wheelPwm.left} />
      <DrivenWheel side="right" x={RIGHT_WHEEL_X} pwm={props.wheelPwm.right} />

      {SECTORS.map((sector) => (
        <SensorSector
          key={sector.key}
          label={sector.label}
          centerAngle={sector.centerAngle}
          distanceCm={props.sensors[sector.key]}
          isBlocked={props.blocked[sector.key]}
        />
      ))}
    </svg>
  );
}
