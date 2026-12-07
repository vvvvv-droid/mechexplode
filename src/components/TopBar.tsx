import { Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import type { EngineStateSnapshot, GearboxMode, ModelId } from '../engine/models/types';

interface TopBarProps {
  state: EngineStateSnapshot;
  onSelectModel: (modelId: ModelId) => void;
  onChangeGearboxMode: (mode: GearboxMode) => void;
  onToggleAutoTour: () => void;
  onResetCamera: () => void;
  onTogglePlayPause: () => void;
}

export function TopBar({
  state,
  onSelectModel,
  onChangeGearboxMode,
  onToggleAutoTour,
  onResetCamera,
  onTogglePlayPause,
}: TopBarProps) {
  return (
    <header className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2.5">
      {/* Left: Brand */}
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-slate-700/50 bg-slate-950/65 px-3.5 py-2 backdrop-blur-md shadow-lg">
        <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#38bdf8]" />
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold tracking-wide text-slate-100">MechExplode</span>
          <span className="hidden sm:inline text-xs text-slate-400">3D 机械解构实验室</span>
        </div>
      </div>

      {/* Center: Model Switcher + Gearbox Mode */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/50 bg-slate-950/65 p-1 backdrop-blur-md shadow-lg">
        <button
          type="button"
          onClick={() => onSelectModel('turbofan')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
            state.modelId === 'turbofan'
              ? 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/50 shadow-[0_0_12px_rgba(56,189,248,0.25)]'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
          }`}
        >
          涡扇发动机
        </button>
        <button
          type="button"
          onClick={() => onSelectModel('planetary')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
            state.modelId === 'planetary'
              ? 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/50 shadow-[0_0_12px_rgba(56,189,248,0.25)]'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
          }`}
        >
          行星齿轮箱
        </button>

        {state.modelId === 'planetary' && (
          <div className="flex items-center gap-1 border-l border-slate-700/60 pl-2 pr-0.5">
            <button
              type="button"
              onClick={() =>
                onChangeGearboxMode(
                  state.gearboxMode === 'ring-fixed' ? 'carrier-fixed' : 'ring-fixed',
                )
              }
              className="rounded-lg border border-orange-500/40 bg-orange-500/15 px-2.5 py-1 text-[11px] font-medium text-orange-300 hover:bg-orange-500/25 transition cursor-pointer"
              title="切换行星齿轮传动模式"
            >
              {state.gearboxMode === 'ring-fixed' ? '固定外齿圈 · 4:1 增扭' : '固定行星架 · 3:1 反转'}
            </button>
          </div>
        )}
      </div>

      {/* Right: Auto-Tour & Reset Camera */}
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleAutoTour}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold backdrop-blur-md transition cursor-pointer shadow-lg ${
            state.autoTourActive
              ? 'border-orange-400 bg-orange-500/25 text-orange-200 shadow-[0_0_18px_rgba(249,115,22,0.45)] animate-pulse'
              : 'border-orange-500/50 bg-slate-950/65 text-orange-300 hover:bg-orange-500/20'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-orange-400" />
          <span>{state.autoTourActive ? '演示进行中…' : '30秒自动演示'}</span>
        </button>

        <button
          type="button"
          onClick={onTogglePlayPause}
          className="sm:hidden flex items-center justify-center rounded-xl border border-slate-700/50 bg-slate-950/65 p-2 text-slate-200 backdrop-blur-md hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer"
          aria-label={state.isPlaying ? '暂停运转' : '继续运转'}
        >
          {state.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          className="flex items-center gap-1.5 rounded-xl border border-slate-700/50 bg-slate-950/65 px-2.5 py-2 text-xs text-slate-200 backdrop-blur-md hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer shadow-lg"
          title="重置相机视角"
          aria-label="重置视角"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden md:inline">重置视角</span>
        </button>
      </div>
    </header>
  );
}
