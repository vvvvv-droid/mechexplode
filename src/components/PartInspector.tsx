import { Cpu, Gauge, X } from 'lucide-react';
import type { PartMetadata } from '../engine/models/types';

interface PartInspectorProps {
  part: PartMetadata | null;
  onClose: () => void;
}

export function PartInspector({ part, onClose }: PartInspectorProps) {
  const isOpen = part !== null;

  return (
    <aside
      className={`pointer-events-auto fixed right-3 sm:right-4 top-28 sm:top-20 z-20 w-[calc(100vw-1.5rem)] sm:w-80 max-h-[calc(100dvh-18rem)] sm:max-h-[calc(100dvh-13.5rem)] overflow-y-auto mech-scroll rounded-2xl border border-slate-700/60 bg-slate-950/75 p-4 backdrop-blur-md shadow-2xl transition-all duration-300 ease-out ${
        isOpen
          ? 'translate-x-0 opacity-100'
          : 'translate-x-[115%] opacity-0 pointer-events-none'
      }`}
      aria-hidden={!isOpen}
    >
      {part && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-cyan-400">
                {part.nameEn}
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-slate-100 leading-tight">
                {part.nameZh}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700/60 bg-slate-900/70 p-1.5 text-slate-400 hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer"
              aria-label="关闭部件详情"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Operating Spec Badge */}
          <div className="flex items-center gap-2 rounded-lg border border-orange-500/40 bg-orange-500/15 px-2.5 py-1.5 text-xs font-medium text-orange-300">
            <Gauge className="h-3.5 w-3.5 shrink-0 text-orange-400" />
            <span>{part.operatingSpec}</span>
          </div>

          {/* Material */}
          <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 text-xs text-slate-300">
            <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <div>
              <span className="text-slate-400">结构材料：</span>
              <span className="text-slate-100 font-medium">{part.materialLabel}</span>
            </div>
          </div>

          {/* Summary */}
          <p className="text-xs leading-relaxed text-slate-300">{part.summary}</p>

          {/* Exit Focus Button */}
          <button
            type="button"
            onClick={onClose}
            className="mt-1 flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-400/25 transition cursor-pointer"
          >
            <span>退出聚焦 (ESC)</span>
          </button>
        </div>
      )}
    </aside>
  );
}
