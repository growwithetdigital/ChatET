import React from 'react';
import { X, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { SamplingValves } from '../types';

interface ValvesModalProps {
  isOpen: boolean;
  onClose: () => void;
  valves: SamplingValves;
  onChangeValves: (next: SamplingValves) => void;
}

export const DEFAULT_SAMPLING_VALVES: SamplingValves = {
  temperature: 0.7,
  topP: 0.95,
  maxOutputTokens: 4096,
  autoArtifacts: true,
  showTreeControls: true,
};

export const ValvesModal: React.FC<ValvesModalProps> = ({
  isOpen,
  onClose,
  valves,
  onChangeValves,
}) => {
  if (!isOpen) return null;

  const applyPreset = (temperature: number, topP: number) => {
    onChangeValves({ ...valves, temperature, topP });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0a1326] border border-sky-500/25 shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-sky-500/15 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-base font-bold font-heading text-white">
                Model Valves &amp; Sampling Controls
              </h2>
              <p className="text-xs text-slate-400">
                Open WebUI valves &amp; Open-Assistant generation tuning
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 text-xs">
          {/* Quick Presets */}
          <div className="space-y-2">
            <div className="text-slate-400 font-medium">Sampling Presets</div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyPreset(0.2, 0.85)}
                className={`py-2 px-3 rounded-xl border text-center font-medium transition-colors whitespace-nowrap ${
                  valves.temperature <= 0.3
                    ? 'bg-sky-950 text-sky-300 border-sky-500/60'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-sky-500/40'
                }`}
              >
                Precise (0.2)
              </button>
              <button
                type="button"
                onClick={() => applyPreset(0.7, 0.95)}
                className={`py-2 px-3 rounded-xl border text-center font-medium transition-colors whitespace-nowrap ${
                  valves.temperature > 0.3 && valves.temperature <= 0.85
                    ? 'bg-sky-950 text-sky-300 border-sky-500/60'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-sky-500/40'
                }`}
              >
                Balanced (0.7)
              </button>
              <button
                type="button"
                onClick={() => applyPreset(1.1, 0.98)}
                className={`py-2 px-3 rounded-xl border text-center font-medium transition-colors whitespace-nowrap ${
                  valves.temperature > 0.85
                    ? 'bg-sky-950 text-sky-300 border-sky-500/60'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-sky-500/40'
                }`}
              >
                Creative (1.1)
              </button>
            </div>
          </div>

          {/* Temperature Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-200">Temperature</label>
              <span className="font-mono tabular-nums text-sky-400">
                {valves.temperature.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={valves.temperature}
              onChange={(e) =>
                onChangeValves({ ...valves, temperature: parseFloat(e.target.value) })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
            <p className="text-[11px] text-slate-400">
              Lower values enforce deterministic, factual audits; higher values widen creative branching.
            </p>
          </div>

          {/* Top-P Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-200">Top-P (Nucleus Sampling)</label>
              <span className="font-mono tabular-nums text-sky-400">
                {valves.topP.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={valves.topP}
              onChange={(e) => onChangeValves({ ...valves, topP: parseFloat(e.target.value) })}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          {/* Max Output Tokens */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-200">Max Output Tokens</label>
              <span className="font-mono tabular-nums text-sky-400">
                {valves.maxOutputTokens}
              </span>
            </div>
            <input
              type="range"
              min={512}
              max={8192}
              step={256}
              value={valves.maxOutputTokens}
              onChange={(e) =>
                onChangeValves({ ...valves, maxOutputTokens: parseInt(e.target.value, 10) })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          {/* Interface Feature Valves */}
          <div className="pt-2 border-t border-slate-800/80 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="font-medium text-slate-200">Code &amp; HTML Artifact Canvas</div>
                <div className="text-[11px] text-slate-400">
                  Show side-by-side preview controls on generated code blocks
                </div>
              </div>
              <input
                type="checkbox"
                checked={valves.autoArtifacts}
                onChange={(e) =>
                  onChangeValves({ ...valves, autoArtifacts: e.target.checked })
                }
                className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="font-medium text-slate-200">
                  Open-Assistant Tree &amp; RLHF Controls
                </div>
                <div className="text-[11px] text-slate-400">
                  Enable response branching, branch switching, thumbs feedback &amp; thread forking
                </div>
              </div>
              <input
                type="checkbox"
                checked={valves.showTreeControls}
                onChange={(e) =>
                  onChangeValves({ ...valves, showTreeControls: e.target.checked })
                }
                className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-sky-500/15 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onChangeValves(DEFAULT_SAMPLING_VALVES)}
            className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
