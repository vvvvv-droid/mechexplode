import {
  Eye,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import type { EngineStateSnapshot } from '../engine/models/types';

interface ControlDockProps {
  state: EngineStateSnapshot;
  supportsCutaway: boolean;
  supportsAirflow: boolean;
  onTogglePlay: () => void;
  onChangeRpm: (rpm: number) => void;
  onChangeExplode: (explode: number) => void;
  onChangeCutaway: (cutaway: number) => void;
  onToggleAirflow: () => void;
  onToggleXray: () => void;
  onToggleAudio: () => void;
}

export function ControlDock({
  state,
  supportsCutaway,
  supportsAirflow,
  onTogglePlay,
  onChangeRpm,
  onChangeExplode,
  onChangeCutaway,
  onToggleAirflow,
  onToggleXray,
  onToggleAudio,
}: ControlDockProps) {
  const isExploded = state.explode > 0.45;

  return (
    <div className="pointer-events-none flex justify-center w-full">
      <div className="pointer-events-auto flex max-w-full max-h-[38dvh] overflow-y-auto mech-scroll flex-wrap items-center justify-center gap-2.5 sm:gap-4 rounded-2xl border border-slate-700/50 bg-slate-950/70 px-3 py-2 sm:px-3.5 sm:py-2.5 backdrop-blur-md shadow-2xl">
        {/* Play / Pause + RPM */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
              state.isPlaying
                ? 'border-cyan-400/50 bg-cyan-400/20 text-cyan-300 shadow-[0_0_12px_rgba(56,189,248,0.25)]'
                : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:text-white'
            }`}
            title={state.isPlaying ? '暂停运转' : '启动运转'}
            aria-label={state.isPlaying ? '暂停运转' : '启动运转'}
          >
            {state.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <label className="flex flex-col gap-1 min-w-[96px] sm:min-w-[116px]">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>转速 RPM</span>
              <span className="font-mono text-cyan-300">{Math.round(state.rpm * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={state.rpm}
              onChange={(e) => onChangeRpm(parseFloat(e.target.value))}
              className="mech-slider w-full"
            />
          </label>
        </div>

        <div className="hidden sm:block h-7 w-px bg-slate-700/60" />

        {/* Explode Slider + Quick Explode/Collapse */}
        <div className="flex items-center gap-2">
          <label className="flex flex-col gap-1 min-w-[104px] sm:min-w-[126px]">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>爆炸拆解</span>
              <span className="font-mono text-cyan-300">{Math.round(state.explode * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={state.explode}
              onChange={(e) => onChangeExplode(parseFloat(e.target.value))}
              className="mech-slider w-full"
            />
          </label>

          <button
            type="button"
            onClick={() => onChangeExplode(isExploded ? 0 : 0.9)}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              isExploded
                ? 'border-orange-500/50 bg-orange-500/20 text-orange-300'
                : 'border-slate-700/70 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50 hover:text-cyan-300'
            }`}
            title={isExploded ? '一键复原装配' : '一键炸开拆解'}
          >
            {isExploded ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>复原</span>
              </>
            ) : (
              <>
                <Layers className="h-3.5 w-3.5" />
                <span>拆解</span>
              </>
            )}
          </button>
        </div>

        {/* Laser Cutaway Slider (Turbofan only) */}
        {supportsCutaway && (
          <>
            <div className="hidden sm:block h-7 w-px bg-slate-700/60" />
            <label className="flex flex-col gap-1 min-w-[104px] sm:min-w-[122px]">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span className="flex items-center gap-1">
                  <Scissors className="h-3 w-3 text-orange-400" />
                  激光剖切
                </span>
                <span className="font-mono text-orange-300">
                  {Math.round(state.cutaway * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={state.cutaway}
                onChange={(e) => onChangeCutaway(parseFloat(e.target.value))}
                className="mech-slider w-full"
              />
            </label>
          </>
        )}

        <div className="hidden sm:block h-7 w-px bg-slate-700/60" />

        {/* Toggles: Airflow, X-Ray, Audio */}
        <div className="flex items-center gap-1.5">
          {supportsAirflow && (
            <button
              type="button"
              onClick={onToggleAirflow}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                state.airflowVisible
                  ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-300 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
                  : 'border-slate-700/70 bg-slate-900/70 text-slate-400 hover:text-slate-200'
              }`}
              title="切换热力气流粒子流线"
            >
              <Wind className="h-3.5 w-3.5" />
              <span className="hidden md:inline">气流</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleXray}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              state.xray
                ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-300 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
                : 'border-slate-700/70 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
            title="切换 X 光透视蓝图模式"
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden md:inline">X光</span>
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              state.audioEnabled
                ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-300 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
                : 'border-slate-700/70 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
            title={state.audioEnabled ? '静音机械声效' : '开启 Web Audio 合成音效'}
            aria-label={state.audioEnabled ? '关闭音效' : '开启音效'}
          >
            {state.audioEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
