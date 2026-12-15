import type { ReactElement } from 'react';
import { CENTER_X, CENTER_Y, arcPath, polarToCartesian } from './geometry';
import { sensorColor, sectorGlowCount, formatCm } from '../../utils/kinematics';

interface SensorSectorProps {
  label: string;
  centerAngle: number;
  distanceCm: number;
  isBlocked: boolean;
}

const RING_RADII = [205, 225, 245];
const SECTOR_HALF_SPAN_DEG = 25;
const LABEL_RADIUS = 275;
const BADGE_RADIUS = 200;

/**
 * One FRONT/RIGHT/BACK/LEFT wedge: 3 segmented arcs that light up (and
 * color-shift green/amber/red) based on distance, a name+distance label,
 * and a pulsing "BLOCKED" badge once the obstacle is inside the <15cm lock
 * threshold.
 */
export default function SensorSector({
  label,
  centerAngle,
  distanceCm,
  isBlocked,
}: SensorSectorProps): ReactElement {
  const glowCount = sectorGlowCount(distanceCm);
  const color = sensorColor(distanceCm);
  const labelPoint = polarToCartesian(CENTER_X, CENTER_Y, LABEL_RADIUS, centerAngle);

  return (
    <g>
      {RING_RADII.map((radius, ringIndex) => {
        const isLit = ringIndex < glowCount;
        return (
          <path
            key={`ring-${ringIndex}`}
            d={arcPath(
              CENTER_X,
              CENTER_Y,
              radius,
              centerAngle - SECTOR_HALF_SPAN_DEG,
              centerAngle + SECTOR_HALF_SPAN_DEG,
            )}
            fill="none"
            stroke={isLit ? color : '#2A2A2A'}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray="10 8"
            className={isLit && distanceCm < 15 ? 'radar-pulse' : ''}
          />
        );
      })}

      {/* Name + distance, stacked vertically at one anchor via <tspan> so
          the two lines never collide for LEFT/RIGHT sectors (whose radial
          direction is horizontal — see conversation history for why that
          broke when each line had its own radius instead). */}
      <text x={labelPoint.x} y={labelPoint.y} textAnchor="middle" fill="#F5F5F5">
        <tspan
          x={labelPoint.x}
          dy="-6"
          fontSize="11"
          style={{ fontFamily: "'Silkscreen', monospace", letterSpacing: '1' }}
        >
          {label}
        </tspan>
        <tspan x={labelPoint.x} dy="16" fontSize="16" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
          {formatCm(distanceCm)}
        </tspan>
      </text>

      {isBlocked && (
        <BlockedBadge centerAngle={centerAngle} />
      )}
    </g>
  );
}

function BlockedBadge({ centerAngle }: { centerAngle: number }): ReactElement {
  const point = polarToCartesian(CENTER_X, CENTER_Y, BADGE_RADIUS, centerAngle);
  return (
    <g>
      <rect x={point.x - 32} y={point.y - 8} width="64" height="16" fill="#EF4444" />
      <text
        x={point.x}
        y={point.y}
        textAnchor="middle"
        dominantBaseline="middle"
        fill="#0A0A0A"
        fontSize="10"
        fontWeight="bold"
        style={{ fontFamily: "'JetBrains Mono', monospace" }}
      >
        BLOCKED
      </text>
    </g>
  );
}
