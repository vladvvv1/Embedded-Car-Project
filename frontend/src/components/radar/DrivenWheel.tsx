import type { ReactElement } from 'react';

interface DrivenWheelProps {
  side: 'left' | 'right';
  x: number;
  pwm: number;
}

const WHEEL_Y = 210;
const WHEEL_WIDTH = 35;
const WHEEL_HEIGHT = 80;

/**
 * One of the two driven (motorized) wheels. Renders as an empty outline at
 * 0% PWM, or fills solid with an animated tread pattern when it's actually
 * turning — direction of the tread animation mirrors the sign of `pwm`
 * (forward vs. reverse).
 */
export default function DrivenWheel({ side, x, pwm }: DrivenWheelProps): ReactElement {
  const clipId = `${side}WheelClip`;
  const isSpinning = pwm !== 0;
  const label = side === 'left' ? 'L' : 'R';
  const labelX = x + WHEEL_WIDTH / 2;

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={x} y={WHEEL_Y} width={WHEEL_WIDTH} height={WHEEL_HEIGHT} />
        </clipPath>
      </defs>

      <rect
        x={x}
        y={WHEEL_Y}
        width={WHEEL_WIDTH}
        height={WHEEL_HEIGHT}
        stroke="#F5F5F5"
        strokeWidth="2"
        fill={isSpinning ? '#F5F5F5' : 'none'}
      />

      {isSpinning && (
        <g clipPath={`url(#${clipId})`} className={pwm > 0 ? 'tread-up' : 'tread-down'}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <rect
              key={`${side}-tread-${i}`}
              x={x - 10}
              y={WHEEL_Y + i * 20 - 40}
              width={WHEEL_WIDTH + 10}
              height="6"
              fill="#0A0A0A"
            />
          ))}
        </g>
      )}

      <text
        x={labelX}
        y="305"
        textAnchor="middle"
        fill="#F5F5F5"
        fontSize="14"
        style={{ fontFamily: "'JetBrains Mono', monospace" }}
      >
        {`${label}: ${pwm >= 0 ? '+' : ''}${Math.round(pwm)}%`}
      </text>
    </g>
  );
}
