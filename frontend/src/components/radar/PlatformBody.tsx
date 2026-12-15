import type { ReactElement } from "react";
import { CENTER_X, CENTER_Y, polarToCartesian } from "./geometry";

/**
 * Static decorative shell of the 140mm 2WD platform: deck outlines, the
 * central wiring hole, 6 mounting points, decorative mounting-slot lines,
 * and the 2 passive (non-driven) caster wheels at 12/6 o'clock.
 *
 * Purely visual — carries no sensor/PWM state, so it never re-renders for
 * reasons other than a parent remount.
 */
export default function PlatformBody(): ReactElement {
  return (
    <>
      {/* Deck outlines */}
      <circle
        cx={CENTER_X}
        cy={CENTER_Y}
        r="160"
        fill="none"
        stroke="#F5F5F5"
        strokeWidth="2"
      />
      <circle
        cx={CENTER_X}
        cy={CENTER_Y}
        r="130"
        fill="none"
        stroke="#F5F5F5"
        strokeWidth="1"
        strokeDasharray="4 4"
        opacity="0.5"
      />
      <circle
        cx={CENTER_X}
        cy={CENTER_Y}
        r="15"
        fill="none"
        stroke="#F5F5F5"
        strokeWidth="1"
        strokeDasharray="2 2"
        opacity="0.5"
      />

      {/* 6 mounting points, evenly spaced every 60deg starting at 30deg */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const point = polarToCartesian(CENTER_X, CENTER_Y, 150, 30 + i * 60);
        return (
          <circle
            key={`mount-${i}`}
            cx={point.x}
            cy={point.y}
            r="3"
            fill="#F5F5F5"
          />
        );
      })}

      {/* Decorative mounting-slot lines (purely cosmetic) */}
      {[45, 135, 225, 315].map((angle, i) => (
        <rect
          key={`slot-${i}`}
          x={CENTER_X - 1}
          y="180"
          width="2"
          height="40"
          fill="#F5F5F5"
          transform={`rotate(${angle} ${CENTER_X} ${CENTER_Y})`}
        />
      ))}

      {/* Passive casters: front (12 o'clock) and back (6 o'clock) */}
      <circle
        cx={CENTER_X}
        cy="140"
        r="12"
        fill="none"
        stroke="#555555"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
      <circle
        cx={CENTER_X}
        cy="360"
        r="12"
        fill="none"
        stroke="#555555"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
    </>
  );
}
