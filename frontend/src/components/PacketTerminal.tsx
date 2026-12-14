import { useRef, useEffect } from 'react';
import type { ReactElement } from 'react';
import type { PacketLogEntry, ConnectionSettings, SensorKey, SensorReadings } from '../types/telemetry';

interface PacketTerminalProps {
  packetLog: PacketLogEntry[];
  settings: ConnectionSettings;
  onMaxPwmChange: (percent: number) => void;
  onMockModeChange: (v: boolean) => void;
  onEStop: () => void;
  mockSensors: SensorReadings;
  onMockSensorChange: (key: SensorKey, value: number) => void;
  autoWaveEnabled: boolean;
  onAutoWaveToggle: (v: boolean) => void;
}

export default function PacketTerminal(props: PacketTerminalProps): ReactElement {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ block: 'end' });
  }, [props.packetLog]);

  const sensorKeys = ['front', 'right', 'back', 'left'] as const;

  const getEntryColor = (kind: PacketLogEntry['kind']): string => {
    switch (kind) {
      case 'TX':
        return 'text-[#F5F5F5]';
      case 'RX':
        return 'text-[#999999]';
      case 'ALERT':
        return 'text-[#EF4444] font-bold';
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#111111] border-2 border-[#F5F5F5] rounded-none overflow-hidden">
      {/* Top Half - LIVE_PACKET_STREAM */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div
          className="text-[#F5F5F5] border-b border-[#F5F5F5] px-2 py-1"
          style={{ fontFamily: "'Silkscreen', monospace", letterSpacing: '0.1em' }}
        >
          LIVE_PACKET_STREAM
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-1" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '12px' }}>
          {props.packetLog.map((entry) => (
            <div key={entry.id}>
              <span className="text-[#888888]">{entry.timestamp}</span>
              <span className={`${getEntryColor(entry.kind)} ml-2`}>{entry.text}</span>
            </div>
          ))}
          <div ref={scrollRef} />
        </div>
      </div>

      {/* Divider */}
      <div className="border-b-2 border-[#F5F5F5]" />

      {/* Bottom Half - HARDWARE_CTRL */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div
          className="text-[#F5F5F5] border-b border-[#F5F5F5] px-2 py-1"
          style={{ fontFamily: "'Silkscreen', monospace", letterSpacing: '0.1em' }}
        >
          HARDWARE_CTRL
        </div>
        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
          {/* MAX_PWM Slider */}
          <div>
            <div
              className="text-[#F5F5F5] font-bold mb-2"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              MAX_PWM: {props.settings.maxPwmPercent}%
            </div>
            <input
              type="range"
              min={30}
              max={100}
              step={1}
              value={props.settings.maxPwmPercent}
              onChange={(e) => props.onMaxPwmChange(Number(e.target.value))}
              className="w-full accent-[#F5F5F5]"
            />
          </div>

          {/* Button Row */}
          <div className="flex gap-3">
            <button
              onClick={props.onEStop}
              className="flex-1 border-2 border-[#F5F5F5] bg-[#111111] text-[#EF4444] font-bold py-2 shadow-[4px_4px_0px_#F5F5F5] hover:bg-[#EF4444] hover:text-[#0A0A0A] active:translate-x-1 active:translate-y-1 active:shadow-none transition-none rounded-none"
              style={{ fontFamily: "'Silkscreen', monospace", fontSize: '0.875rem' }}
            >
              [E-STOP]
            </button>
            <button
              onClick={() => props.onMockModeChange(!props.settings.mockMode)}
              className="flex-1 border-2 border-[#F5F5F5] bg-[#111111] text-[#F5F5F5] font-bold py-2 shadow-[4px_4px_0px_#F5F5F5] hover:bg-[#F5F5F5] hover:text-[#0A0A0A] active:translate-x-1 active:translate-y-1 active:shadow-none transition-none rounded-none"
              style={{ fontFamily: "'Silkscreen', monospace", fontSize: '0.875rem' }}
            >
              {props.settings.mockMode ? '[MOCK: ON]' : '[MOCK: OFF]'}
            </button>
          </div>

          {/* Mock Sensor Controls */}
          {props.settings.mockMode && (
            <div className="border-t border-[#F5F5F5] pt-3">
              {sensorKeys.map((key) => (
                <div key={key} className="mb-3">
                  <div
                    className="text-[#F5F5F5] mb-2"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {key.toUpperCase()}: {Math.round(props.mockSensors[key])}CM
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={1}
                    value={props.mockSensors[key]}
                    onChange={(e) => props.onMockSensorChange(key, Number(e.target.value))}
                    className="w-full accent-[#F5F5F5]"
                    disabled={props.autoWaveEnabled}
                  />
                </div>
              ))}
              <button
                onClick={() => props.onAutoWaveToggle(!props.autoWaveEnabled)}
                className="w-full border-2 border-[#F5F5F5] bg-[#111111] text-[#F5F5F5] font-bold py-2 shadow-[4px_4px_0px_#F5F5F5] hover:bg-[#F5F5F5] hover:text-[#0A0A0A] active:translate-x-1 active:translate-y-1 active:shadow-none transition-none rounded-none mt-2"
                style={{ fontFamily: "'Silkscreen', monospace", fontSize: '0.875rem' }}
              >
                {props.autoWaveEnabled ? '[AUTO-WAVE: ON]' : '[AUTO-WAVE: OFF]'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
