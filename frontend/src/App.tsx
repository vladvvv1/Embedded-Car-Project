import { useCallback, useState } from "react";
import type { ReactElement } from "react";
import { useCarConnection } from "./hooks/useCarConnection";
import { applyBlock } from "./utils/kinematics";
import type { MoveDirection } from "./types/telemetry";
import ParkingRadar from "./components/ParkingRadar";
import PacketTerminal from "./components/PacketTerminal";
import ControlPad from "./components/ControlPad";

export default function App(): ReactElement {
  const {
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
  } = useCarConnection();

  const [activeDirection, setActiveDirection] = useState<MoveDirection>("STOP");

  const handleDirectionChange = useCallback(
    (direction: MoveDirection): void => {
      setActiveDirection(direction);
      sendCommand(direction);
    },
    [sendCommand],
  );

  const wheelPwm = applyBlock(activeDirection, telemetry.blocked);

  return (
    <div
      className="flex h-screen w-screen overflow-hidden bg-[#0A0A0A] text-[#F5F5F5]"
      style={{ fontFamily: "'JetBrains Mono', monospace" }}
    >
      <div className="relative flex h-full w-1/2 items-center justify-center bg-[#0A0A0A] p-4">
        <div className="absolute left-4 top-4 z-10 flex items-center gap-2 border-2 border-[#F5F5F5] bg-[#111111] px-3 py-2 shadow-[4px_4px_0px_#F5F5F5]">
          <span
            className="h-2.5 w-2.5"
            style={{
              backgroundColor: telemetry.carOnline ? "#22C55E" : "#EF4444",
            }}
          />
          <span
            style={{ fontFamily: "'Silkscreen', monospace" }}
            className="text-xs"
          >
            ESP32_ROVER_HUD v1.1 — {telemetry.carOnline ? "ONLINE" : "OFFLINE"}
          </span>
        </div>
        <div className="h-full w-full max-w-[640px]">
          <ParkingRadar
            sensors={telemetry.sensors}
            blocked={telemetry.blocked}
            wheelPwm={wheelPwm}
            activeDirection={activeDirection}
          />
        </div>
      </div>

      <div className="flex h-full w-1/2 flex-col">
        <div className="h-1/2 w-full p-2">
          <PacketTerminal
            packetLog={packetLog}
            settings={settings}
            onMaxPwmChange={setMaxPwm}
            onMockModeChange={setMockMode}
            onEStop={eStop}
            mockSensors={mockSensors}
            onMockSensorChange={setMockSensor}
            autoWaveEnabled={autoWaveEnabled}
            onAutoWaveToggle={setAutoWave}
          />
        </div>
        <div className="h-1/2 w-full p-2">
          <ControlPad
            blocked={telemetry.blocked}
            onDirectionChange={handleDirectionChange}
          />
        </div>
      </div>
    </div>
  );
}
