import { ChevronDown, ChevronUp, MessageSquareCode, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { GUIDED_QUESTIONS, type GuidedQuestion } from '../data/guidedQuestions';
import type { ModelId } from '../engine/models/types';

interface CopilotBarProps {
  modelId: ModelId;
  activeQuestion: GuidedQuestion | null;
  onSelectQuestion: (question: GuidedQuestion) => void;
  onCloseAnswer: () => void;
}

export function CopilotBar({
  modelId,
  activeQuestion,
  onSelectQuestion,
  onCloseAnswer,
}: CopilotBarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const questions = GUIDED_QUESTIONS.filter((q) => q.modelId === modelId);

  return (
    <div className="pointer-events-none flex w-full max-w-6xl flex-col items-center gap-2">
      {/* Compact glassmorphic answer drawer */}
      {activeQuestion && activeQuestion.modelId === modelId && (
        <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-cyan-400/40 bg-slate-950/80 px-3.5 py-2.5 sm:px-4 sm:py-3 backdrop-blur-md shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-cyan-300">
                  {activeQuestion.question}
                </p>
                <p className="text-xs leading-relaxed text-slate-200">
                  {activeQuestion.answer}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseAnswer}
              className="rounded-lg border border-slate-700/60 bg-slate-900/70 p-1 text-slate-400 hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer"
              aria-label="关闭工程解答"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile collapsible toggle */}
      <button
        type="button"
        onClick={() => setMobileExpanded((prev) => !prev)}
        className="pointer-events-auto sm:hidden flex items-center gap-1.5 rounded-full border border-slate-700/60 bg-slate-950/75 px-3 py-1 text-[11px] font-medium text-cyan-300 backdrop-blur-md shadow-md cursor-pointer"
      >
        <MessageSquareCode className="h-3.5 w-3.5" />
        <span>工程原理导览 ({questions.length})</span>
        {mobileExpanded ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Question Pills (always visible on sm+, collapsible on mobile) */}
      <div
        className={`pointer-events-auto max-w-full items-center gap-1.5 overflow-x-auto mech-scroll rounded-full border border-slate-700/50 bg-slate-950/65 px-2.5 py-1.5 backdrop-blur-md shadow-lg ${
          mobileExpanded ? 'flex' : 'hidden sm:flex'
        }`}
      >
        <span className="hidden sm:flex items-center gap-1 pl-1 pr-1 text-[11px] font-medium text-cyan-400 shrink-0">
          <MessageSquareCode className="h-3.5 w-3.5" />
          工程原理导览
        </span>
        {questions.map((q) => {
          const isActive = activeQuestion?.id === q.id;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(q)}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] sm:text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-200 shadow-[0_0_12px_rgba(56,189,248,0.25)]'
                  : 'border-slate-700/60 bg-slate-900/70 text-slate-300 hover:border-cyan-400/40 hover:text-white'
              }`}
            >
              {q.question}
            </button>
          );
        })}
      </div>
    </div>
  );
}
