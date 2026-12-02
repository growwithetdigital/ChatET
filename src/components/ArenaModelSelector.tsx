import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Cpu, Scale, Zap, ShieldCheck } from 'lucide-react';
import { ArenaModelId } from '../types';
import { ARENA_MODELS, getArenaModelOption } from '../data/arenaModels';

interface ArenaModelSelectorProps {
  selectedModelId: ArenaModelId;
  onSelectModel: (id: ArenaModelId) => void;
  arenaMode: boolean;
  onToggleArenaMode: (enabled: boolean) => void;
  arenaModelA: ArenaModelId;
  arenaModelB: ArenaModelId;
  onChangeArenaPair: (a: ArenaModelId, b: ArenaModelId) => void;
}

export const ArenaModelSelector: React.FC<ArenaModelSelectorProps> = ({
  selectedModelId,
  onSelectModel,
  arenaMode,
  onToggleArenaMode,
  arenaModelA,
  arenaModelB,
  onChangeArenaPair,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const activeModel = getArenaModelOption(selectedModelId);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
          arenaMode
            ? 'bg-sky-950/90 text-sky-200 border-sky-400/60 hover:bg-sky-900/70'
            : open
            ? 'bg-slate-800 text-white border-sky-500/50'
            : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border-slate-800'
        }`}
        title="Select Chat Model or enable Arena Side-by-Side Comparison"
      >
        {arenaMode ? (
          <Scale className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        ) : (
          <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        )}
        <span className="truncate max-w-[95px] sm:max-w-[140px]">
          {arenaMode ? 'Arena: A vs B' : activeModel.shortLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-80 rounded-2xl bg-[#0d1522] border border-slate-700/90 shadow-[0_14px_40px_rgba(0,0,0,0.6)] py-2 z-50 text-xs text-slate-200">
          {/* Arena Side-by-Side Mode Switch */}
          <div className="px-3.5 py-2 border-b border-slate-800/80">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Scale className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100 text-xs">
                    Arena Side-by-Side Battle
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Compare two models + vote &amp; synthesize
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={arenaMode}
                onClick={() => onToggleArenaMode(!arenaMode)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                  arenaMode ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                    arenaMode ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {arenaMode && (
              <div className="mt-2.5 grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/70">
                <div className="space-y-1">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
                    Model A (Left)
                  </label>
                  <select
                    value={arenaModelA}
                    onChange={(e) => onChangeArenaPair(e.target.value as ArenaModelId, arenaModelB)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100 focus:outline-none focus:border-sky-400"
                  >
                    {ARENA_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                    Model B (Right)
                  </label>
                  <select
                    value={arenaModelB}
                    onChange={(e) => onChangeArenaPair(arenaModelA, e.target.value as ArenaModelId)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {ARENA_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Single-Model Selector List */}
          <div className="px-3.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Chat Model Engine
          </div>
          <div className="max-h-64 overflow-y-auto px-1.5 space-y-0.5">
            {ARENA_MODELS.map((model) => {
              const isSelected = !arenaMode && selectedModelId === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => {
                    if (arenaMode) onToggleArenaMode(false);
                    onSelectModel(model.id);
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left transition-colors flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'bg-sky-950/80 text-white border border-sky-500/40'
                      : 'hover:bg-slate-800/75 text-slate-200 border border-transparent'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      {model.id === 'hydrogen-verified' ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : model.id === 'auto' || model.id === 'flash-lite' ? (
                        <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      )}
                      <span className="font-semibold text-xs truncate">{model.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                      {model.description}
                    </p>
                  </div>
                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <span className="text-[10px] font-mono text-sky-400">{model.speedTag}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-sky-400" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
