import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ChevronDown,
  Check,
  Cpu,
  Scale,
  Zap,
  ShieldCheck,
  Search,
  Shuffle,
  Plus,
  Code2,
  Copy,
  Trash2,
  ArrowLeft,
  Server,
} from 'lucide-react';
import { ArenaModelId, ArenaModelOption, ArenaModelProvider } from '../types';
import {
  OPENLLM_RECIPE_PRESETS,
  buildOpenLlmRecipeYaml,
  getAllArenaModels,
  getArenaModelOption,
  pickRandomArenaPair,
} from '../data/arenaModels';

export interface ProviderAvailability {
  gemini: boolean;
  openai: boolean;
  anthropic: boolean;
  deepseek: boolean;
  openrouter: boolean;
  openllm: boolean;
  keylessGateway?: boolean;
}

interface ArenaModelSelectorProps {
  selectedModelId: ArenaModelId;
  onSelectModel: (id: ArenaModelId) => void;
  arenaMode: boolean;
  onToggleArenaMode: (enabled: boolean) => void;
  arenaModelA: ArenaModelId;
  arenaModelB: ArenaModelId;
  onChangeArenaPair: (a: ArenaModelId, b: ArenaModelId) => void;
  customModels: ArenaModelOption[];
  onAddCustomModel: (model: ArenaModelOption) => void;
  onDeleteCustomModel: (id: string) => void;
  providerAvailability?: ProviderAvailability;
}

type ProviderFilter = 'all' | ArenaModelProvider;

const PROVIDER_TABS: Array<{ id: ProviderFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'ChatGPT' },
  { id: 'anthropic', label: 'Claude' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'openllm', label: 'OpenLLM' },
];

const PROVIDER_GROUPS: Array<{ provider: ArenaModelProvider; heading: string }> = [
  { provider: 'gemini', heading: 'Google Gemini' },
  { provider: 'openai', heading: 'OpenAI ChatGPT' },
  { provider: 'anthropic', heading: 'Anthropic Claude' },
  { provider: 'deepseek', heading: 'DeepSeek' },
  { provider: 'openllm', heading: 'OpenLLM (BentoML vllm-chat)' },
];

export const ArenaModelSelector: React.FC<ArenaModelSelectorProps> = ({
  selectedModelId,
  onSelectModel,
  arenaMode,
  onToggleArenaMode,
  arenaModelA,
  arenaModelB,
  onChangeArenaPair,
  customModels,
  onAddCustomModel,
  onDeleteCustomModel,
  providerAvailability,
}) => {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>('all');
  const [panelView, setPanelView] = useState<'models' | 'add_openllm' | 'inspect_recipe'>('models');
  const [inspectedModel, setInspectedModel] = useState<ArenaModelOption | null>(null);
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null);

  // New OpenLLM Recipe Form state
  const [recipeTag, setRecipeTag] = useState('phi3:3.8b-instruct-fp16');
  const [recipeHfModel, setRecipeHfModel] = useState('microsoft/Phi-3-mini-4k-instruct');
  const [recipeLabel, setRecipeLabel] = useState('Phi-3 Mini Custom Bento');
  const [recipeTemplate, setRecipeTemplate] = useState('phi-3');
  const [recipeDtype, setRecipeDtype] = useState('half');
  const [recipeGpuType, setRecipeGpuType] = useState('nvidia-tesla-l4');
  const [recipeMaxLen, setRecipeMaxLen] = useState(4096);
  const [recipeRepoUrl, setRecipeRepoUrl] = useState('');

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

  const allModels = useMemo(() => getAllArenaModels(customModels), [customModels]);
  const activeModel = getArenaModelOption(selectedModelId, customModels);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allModels.filter((m) => {
      if (providerFilter !== 'all' && m.provider !== providerFilter) return false;
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.shortLabel.toLowerCase().includes(q) ||
        m.engineName.toLowerCase().includes(q) ||
        m.providerLabel.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [allModels, providerFilter, searchQuery]);

  const isNativeConfigured = (provider: ArenaModelProvider): boolean => {
    if (!providerAvailability) return provider === 'gemini';
    if (provider === 'gemini') return providerAvailability.gemini;
    if (provider === 'openai') return providerAvailability.openai || providerAvailability.openrouter;
    if (provider === 'anthropic') return providerAvailability.anthropic || providerAvailability.openrouter;
    if (provider === 'deepseek') return providerAvailability.deepseek || providerAvailability.openrouter;
    if (provider === 'openllm') return providerAvailability.openllm || providerAvailability.openrouter;
    return false;
  };

  const handleCopyText = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCommand(tag);
      setTimeout(() => setCopiedCommand(null), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleSaveCustomRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTag = recipeTag.trim() || 'custom:latest';
    const [modelNamePart] = cleanTag.split(':');
    const safeName = (modelNamePart || 'custom').replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
    const id = `openllm-custom-${Date.now().toString(36)}`;
    const newModel: ArenaModelOption = {
      id,
      provider: 'openllm',
      providerLabel: 'OpenLLM (Custom Bento)',
      label: recipeLabel.trim() || cleanTag,
      shortLabel: (recipeLabel.trim() || cleanTag).slice(0, 20),
      engineName: cleanTag,
      speedTag: 'Custom Bento',
      category: 'openllm',
      description: `OpenLLM ${recipeHfModel.trim()} (${recipeTemplate}, ${recipeGpuType})`,
      isCustom: true,
      openllmRecipe: {
        bentoTag: cleanTag,
        project: 'vllm-chat',
        serviceConfig: {
          name: safeName,
          timeout: 300,
          gpu: 1,
          gpuType: recipeGpuType.trim() || 'nvidia-tesla-l4',
        },
        engineConfig: {
          model: recipeHfModel.trim() || 'microsoft/Phi-3-mini-4k-instruct',
          maxModelLen: Number(recipeMaxLen) || 4096,
          dtype: recipeDtype || 'half',
          trustRemoteCode: true,
        },
        chatTemplate: recipeTemplate.trim() || 'chatml',
        repoAlias: recipeRepoUrl.trim() ? 'custom-repo' : 'default',
        repoUrl: recipeRepoUrl.trim() || undefined,
      },
    };
    onAddCustomModel(newModel);
    onToggleArenaMode(false);
    onSelectModel(newModel.id);
    setPanelView('models');
  };

  const renderGroupedSelectOptions = () =>
    PROVIDER_GROUPS.map((group) => {
      const groupModels = allModels.filter((m) => m.provider === group.provider);
      if (groupModels.length === 0) return null;
      return (
        <optgroup key={group.provider} label={group.heading}>
          {groupModels.map((m) => (
            <option key={m.id} value={m.id}>
              {m.shortLabel} ({m.engineName})
            </option>
          ))}
        </optgroup>
      );
    });

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setPanelView('models');
        }}
        className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
          arenaMode
            ? 'bg-sky-950/90 text-sky-200 border-sky-400/60 hover:bg-sky-900/70'
            : open
            ? 'bg-slate-800 text-white border-sky-500/50'
            : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border-slate-800'
        }`}
        title="Arena.ai Model Picker — Gemini, ChatGPT, Claude, DeepSeek & OpenLLM"
      >
        {arenaMode ? (
          <Scale className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        ) : (
          <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        )}
        <span className="truncate max-w-[105px] sm:max-w-[165px]">
          {arenaMode ? 'Arena: A vs B' : activeModel.shortLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[440px] max-h-[82dvh] flex flex-col rounded-2xl bg-[#0d1522] border border-slate-700/90 shadow-[0_18px_48px_rgba(0,0,0,0.65)] z-50 text-xs text-slate-200 overflow-hidden">
          {panelView === 'models' && (
            <>
              {/* Arena.ai Mode Bar */}
              <div className="px-3.5 py-2.5 border-b border-slate-800/80 bg-[#09101d] space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Scale className="w-4 h-4 text-sky-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100 text-xs">
                        Arena Side-by-Side Battle
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        All models ready · No extra keys required
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const [a, b] = pickRandomArenaPair(customModels);
                        onChangeArenaPair(a, b);
                        if (!arenaMode) onToggleArenaMode(true);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                      title="Pick two random cross-lab models for an Arena battle"
                    >
                      <Shuffle className="w-3 h-3 text-sky-400" />
                      <span>Random</span>
                    </button>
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
                </div>

                {arenaMode && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/70">
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono uppercase tracking-wider text-sky-400 block">
                        Model A (Left)
                      </label>
                      <select
                        value={arenaModelA}
                        onChange={(e) => onChangeArenaPair(e.target.value, arenaModelB)}
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100 focus:outline-none focus:border-sky-400"
                      >
                        {renderGroupedSelectOptions()}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 block">
                        Model B (Right)
                      </label>
                      <select
                        value={arenaModelB}
                        onChange={(e) => onChangeArenaPair(arenaModelA, e.target.value)}
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100 focus:outline-none focus:border-cyan-400"
                      >
                        {renderGroupedSelectOptions()}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Search & Provider Filter Tabs */}
              <div className="px-3 pt-2.5 pb-2 border-b border-slate-800/70 space-y-2 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search GPT-4o, Claude, DeepSeek, Llama, Phi-3..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {PROVIDER_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setProviderFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        providerFilter === tab.id
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Model List */}
              <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
                {filteredModels.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    No models match &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  filteredModels.map((model) => {
                    const isSelected = !arenaMode && selectedModelId === model.id;
                    const nativeDirect = isNativeConfigured(model.provider);
                    return (
                      <div
                        key={model.id}
                        className={`rounded-xl border transition-colors ${
                          isSelected
                            ? 'bg-sky-950/80 border-sky-500/45'
                            : 'bg-transparent border-transparent hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 px-2.5 py-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (arenaMode) onToggleArenaMode(false);
                              onSelectModel(model.id);
                              setOpen(false);
                            }}
                            className="flex-1 min-w-0 text-left space-y-0.5"
                          >
                            <div className="flex items-center gap-1.5">
                              {model.id === 'hydrogen-verified' ? (
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : model.id === 'auto' || model.id === 'flash-lite' ? (
                                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              ) : model.provider === 'openllm' ? (
                                <Server className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                              ) : (
                                <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                              )}
                              <span className="font-semibold text-xs text-slate-100 truncate">
                                {model.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono truncate">
                              <span>{model.providerLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{model.engineName}</span>
                              {!nativeDirect && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-400/90">
                                    {model.provider === 'openai' || model.provider === 'deepseek' || model.provider === 'openllm'
                                      ? 'Keyless Ready'
                                      : 'Built-in'}
                                  </span>
                                </>
                              )}
                            </div>

                            <p className="text-[11px] text-slate-400 leading-snug line-clamp-1">
                              {model.description}
                            </p>
                          </button>

                          <div className="flex flex-col items-end shrink-0 gap-1 pt-0.5">
                            <span className="text-[10px] font-mono text-sky-400 whitespace-nowrap">
                              {model.speedTag}
                            </span>
                            <div className="flex items-center gap-1">
                              {model.openllmRecipe && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInspectedModel(model);
                                    setPanelView('inspect_recipe');
                                  }}
                                  className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-cyan-300 transition-colors"
                                  title="View BentoML OpenLLM recipe.yaml & CLI"
                                >
                                  <Code2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {model.isCustom && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteCustomModel(model.id);
                                  }}
                                  className="p-1 rounded hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 transition-colors"
                                  title="Remove custom OpenLLM recipe"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isSelected && <Check className="w-3.5 h-3.5 text-sky-400" />}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer: Add Custom OpenLLM Bento Recipe */}
              <div className="px-3.5 py-2 border-t border-slate-800/80 bg-[#09101d] flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] text-slate-400 truncate">
                  {allModels.length} Arena models loaded
                </span>
                <button
                  type="button"
                  onClick={() => setPanelView('add_openllm')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-medium text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add OpenLLM Bento</span>
                </button>
              </div>
            </>
          )}

          {panelView === 'inspect_recipe' && inspectedModel?.openllmRecipe && (
            <div className="flex flex-col max-h-[78dvh]">
              <div className="px-3.5 py-2.5 border-b border-slate-800 bg-[#09101d] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPanelView('models')}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Models</span>
                </button>
                <span className="text-[11px] font-mono text-cyan-400 truncate">
                  {inspectedModel.openllmRecipe.bentoTag}
                </span>
              </div>

              <div className="p-3.5 space-y-3 overflow-y-auto">
                <div>
                  <div className="text-xs font-semibold text-white mb-1">
                    BentoML OpenLLM recipe.yaml
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Matches <span className="font-mono text-slate-300">bentoml/OpenLLM</span>{' '}
                    <span className="font-mono text-cyan-300">vllm-chat</span> schema.
                  </p>
                </div>

                <div className="relative rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        buildOpenLlmRecipeYaml(inspectedModel.openllmRecipe!),
                        'yaml'
                      )
                    }
                    className="absolute right-2.5 top-2.5 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedCommand === 'yaml' ? 'Copied' : 'Copy YAML'}</span>
                  </button>
                  <pre className="text-[11px] font-mono text-cyan-200 overflow-x-auto leading-relaxed pr-16">
                    {buildOpenLlmRecipeYaml(inspectedModel.openllmRecipe)}
                  </pre>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-200">
                    Build &amp; Serve Bento Command
                  </div>
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 font-mono text-[10px] text-slate-300 space-y-1.5">
                    <div>
                      BENTOML_HOME=$(openllm repo default)/bentoml/bentos python make.py{' '}
                      {inspectedModel.openllmRecipe.bentoTag}
                    </div>
                    <div className="text-cyan-400">
                      openllm serve {inspectedModel.openllmRecipe.bentoTag}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {panelView === 'add_openllm' && (
            <form onSubmit={handleSaveCustomRecipe} className="flex flex-col max-h-[80dvh]">
              <div className="px-3.5 py-2.5 border-b border-slate-800 bg-[#09101d] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPanelView('models')}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Models</span>
                </button>
                <span className="text-xs font-semibold text-white">
                  Add OpenLLM Bento Recipe
                </span>
              </div>

              <div className="p-3.5 space-y-3 overflow-y-auto">
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Quick Presets (bentoml/OpenLLM)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {OPENLLM_RECIPE_PRESETS.map((preset) => (
                      <button
                        key={preset.bentoTag}
                        type="button"
                        onClick={() => {
                          setRecipeTag(preset.bentoTag);
                          setRecipeHfModel(preset.model);
                          setRecipeLabel(preset.title);
                          setRecipeTemplate(preset.chatTemplate);
                          setRecipeDtype(preset.dtype);
                          setRecipeGpuType(preset.gpuType);
                          setRecipeMaxLen(preset.maxModelLen);
                        }}
                        className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-cyan-300 transition-colors"
                      >
                        {preset.bentoTag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-mono text-slate-400 mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={recipeLabel}
                      onChange={(e) => setRecipeLabel(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-slate-400 mb-1">
                      &lt;model_name&gt;:&lt;model_tag&gt;
                    </label>
                    <input
                      type="text"
                      value={recipeTag}
                      onChange={(e) => setRecipeTag(e.target.value)}
                      placeholder="phi3:3.8b-instruct-fp16"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-1">
                    engine_config.model (HuggingFace Hub ID)
                  </label>
                  <input
                    type="text"
                    value={recipeHfModel}
                    onChange={(e) => setRecipeHfModel(e.target.value)}
                    placeholder="microsoft/Phi-3-mini-4k-instruct"
                    required
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-mono text-slate-400 mb-1">
                      chat_template
                    </label>
                    <input
                      type="text"
                      value={recipeTemplate}
                      onChange={(e) => setRecipeTemplate(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-slate-400 mb-1">
                      max_model_len
                    </label>
                    <input
                      type="number"
                      value={recipeMaxLen}
                      onChange={(e) => setRecipeMaxLen(Number(e.target.value))}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-slate-400 mb-1">
                      gpu_type
                    </label>
                    <input
                      type="text"
                      value={recipeGpuType}
                      onChange={(e) => setRecipeGpuType(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-1">
                    openllm repo URL (optional git fork / bentoml/openllm-models)
                  </label>
                  <input
                    type="text"
                    value={recipeRepoUrl}
                    onChange={(e) => setRecipeRepoUrl(e.target.value)}
                    placeholder="https://github.com/username/openllm-models.git"
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="px-3.5 py-2.5 border-t border-slate-800 bg-[#09101d] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPanelView('models')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  Add &amp; Select Model
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
