import { useState, useEffect } from 'react';
import type { ReactElement } from 'react';
import type { BlockedState, MoveDirection } from '../types/telemetry';
import { resolveDirection, isDirectionBlocked } from '../utils/kinematics';

interface ControlPadProps {
  blocked: BlockedState;
  onDirectionChange: (direction: MoveDirection) => void;
}

export default function ControlPad(props: ControlPadProps): ReactElement {
  const [heldKeys, setHeldKeys] = useState<Set<string>>(new Set());
  const { onDirectionChange } = props;

  // Keyboard listeners
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;

      const key = event.key.toLowerCase();
      const isSpace = key === ' ' || event.code === 'Space';

      if (isSpace) {
        event.preventDefault();
        onDirectionChange('STOP');
        setHeldKeys(new Set());
        return;
      }

      if (['w', 'a', 's', 'd'].includes(key)) {
        event.preventDefault();
        setHeldKeys((prev) => new Set(prev).add(key));
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();

      if (['w', 'a', 's', 'd'].includes(key)) {
        setHeldKeys((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [onDirectionChange]);

  // Heartbeat + direction propagation
  useEffect(() => {
    if (heldKeys.size === 0) {
      onDirectionChange('STOP');
      return;
    }

    const direction = resolveDirection(heldKeys);
    onDirectionChange(direction);

    const interval = setInterval(() => {
      const currentDirection = resolveDirection(heldKeys);
      onDirectionChange(currentDirection);
    }, 120);

    return () => clearInterval(interval);
  }, [heldKeys, onDirectionChange]);

  const addKey = (key: string) => {
    setHeldKeys((prev) => new Set(prev).add(key));
  };

  const removeKey = (key: string) => {
    setHeldKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const currentDirection = resolveDirection(heldKeys);
  const currentlyBlocked = isDirectionBlocked(currentDirection, props.blocked);

  const renderKeyButton = (keyChar: string, label: string) => {
    const isHeld = heldKeys.has(keyChar);
    const showBlocked = isHeld && currentlyBlocked;

    let buttonClass = "w-20 h-20 border-2 border-[#F5F5F5] bg-[#0A0A0A] text-[#F5F5F5] text-2xl font-bold flex items-center justify-center shadow-[4px_4px_0px_#F5F5F5] select-none rounded-none";

    if (showBlocked) {
      buttonClass = "w-20 h-20 border-2 border-[#EF4444] bg-[#EF4444] text-[#0A0A0A] text-2xl font-bold flex items-center justify-center select-none rounded-none translate-x-1 translate-y-1 shadow-none";
    } else if (isHeld) {
      buttonClass = "w-20 h-20 border-2 border-[#F5F5F5] bg-[#F5F5F5] text-[#0A0A0A] text-2xl font-bold flex items-center justify-center select-none rounded-none translate-x-1 translate-y-1 shadow-none";
    }

    return (
      <button
        type="button"
        className={buttonClass}
        onPointerDown={() => addKey(keyChar)}
        onPointerUp={() => removeKey(keyChar)}
        onPointerLeave={() => removeKey(keyChar)}
        style={{ fontFamily: "'Silkscreen', monospace", touchAction: 'none' }}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-[#111111] border-2 border-[#F5F5F5] rounded-none p-4">
      <div className="grid grid-cols-3 gap-3">
        <div />
        {renderKeyButton('w', 'W')}
        <div />

        {renderKeyButton('a', 'A')}
        {renderKeyButton('s', 'S')}
        {renderKeyButton('d', 'D')}
      </div>

      <button
        type="button"
        className="w-full h-16 border-2 border-[#F5F5F5] bg-[#0A0A0A] text-[#F5F5F5] text-sm font-bold flex items-center justify-center shadow-[4px_4px_0px_#F5F5F5] select-none rounded-none active:translate-x-1 active:translate-y-1 active:shadow-none"
        onPointerDown={() => {
          props.onDirectionChange('STOP');
          setHeldKeys(new Set());
        }}
        style={{ fontFamily: "'Silkscreen', monospace", touchAction: 'none' }}
      >
        SPACE (BRAKE)
      </button>
    </div>
  );
}
