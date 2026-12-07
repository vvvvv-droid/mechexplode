import { useCallback, useRef, useState } from 'react';
import { CanvasViewport } from './components/CanvasViewport';
import { ControlDock } from './components/ControlDock';
import { CopilotBar } from './components/CopilotBar';
import { PartInspector } from './components/PartInspector';
import { TopBar } from './components/TopBar';
import type { GuidedQuestion } from './data/guidedQuestions';
import type { SceneManager } from './engine/SceneManager';
import type { EngineStateSnapshot, GearboxMode, ModelId } from './engine/models/types';

const INITIAL_SNAPSHOT: EngineStateSnapshot = {
  modelId: 'turbofan',
  explode: 0,
  cutaway: 0,
  rpm: 1.0,
  isPlaying: true,
  xray: false,
  airflowVisible: true,
  audioEnabled: false,
  autoTourActive: false,
  gearboxMode: 'ring-fixed',
  selectedPart: null,
  hoveredPartId: null,
};

function App() {
  const managerRef = useRef<SceneManager | null>(null);
  const [engineState, setEngineState] = useState<EngineStateSnapshot>(INITIAL_SNAPSHOT);
  const [activeQuestion, setActiveQuestion] = useState<GuidedQuestion | null>(null);

  const handleManagerReady = useCallback((manager: SceneManager | null) => {
    managerRef.current = manager;
    if (manager) {
      setEngineState(manager.getSnapshot());
    }
  }, []);

  const handleStateChange = useCallback((snapshot: EngineStateSnapshot) => {
    setEngineState(snapshot);
  }, []);

  const handleSelectModel = useCallback((modelId: ModelId) => {
    setActiveQuestion(null);
    managerRef.current?.setModel(modelId);
  }, []);

  const handleChangeGearboxMode = useCallback((mode: GearboxMode) => {
    managerRef.current?.setGearboxMode(mode);
  }, []);

  const handleSelectQuestion = useCallback((question: GuidedQuestion) => {
    setActiveQuestion(question);
    managerRef.current?.applyDirectorCommand(question.command);
  }, []);

  const handleToggleAutoTour = useCallback(() => {
    setActiveQuestion(null);
    managerRef.current?.toggleAutoTour();
  }, []);

  const supportsCutaway = engineState.modelId === 'turbofan';
  const supportsAirflow = engineState.modelId === 'turbofan';

  return (
    <main className="w-screen h-screen overflow-hidden relative select-none bg-[#070b14] text-slate-100">
      <CanvasViewport
        onManagerReady={handleManagerReady}
        onStateChange={handleStateChange}
      />

      <TopBar
        state={engineState}
        onSelectModel={handleSelectModel}
        onChangeGearboxMode={handleChangeGearboxMode}
        onToggleAutoTour={handleToggleAutoTour}
        onResetCamera={() => managerRef.current?.resetCamera()}
        onTogglePlayPause={() => managerRef.current?.setPlaying(!engineState.isPlaying)}
      />

      <PartInspector
        part={engineState.selectedPart}
        onClose={() => managerRef.current?.selectPart(null)}
      />

      <div className="pointer-events-none absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 z-20 flex flex-col items-center gap-2.5">
        <CopilotBar
          modelId={engineState.modelId}
          activeQuestion={activeQuestion}
          onSelectQuestion={handleSelectQuestion}
          onCloseAnswer={() => setActiveQuestion(null)}
        />

        <ControlDock
          state={engineState}
          supportsCutaway={supportsCutaway}
          supportsAirflow={supportsAirflow}
          onTogglePlay={() => managerRef.current?.setPlaying(!engineState.isPlaying)}
          onChangeRpm={(rpm) => managerRef.current?.setRpm(rpm)}
          onChangeExplode={(val) => managerRef.current?.setExplode(val, true)}
          onChangeCutaway={(val) => managerRef.current?.setCutaway(val)}
          onToggleAirflow={() =>
            managerRef.current?.setAirflowVisible(!engineState.airflowVisible)
          }
          onToggleXray={() => managerRef.current?.setXray(!engineState.xray)}
          onToggleAudio={() =>
            managerRef.current?.setAudioEnabled(!engineState.audioEnabled)
          }
        />
      </div>
    </main>
  );
}

export default App;
