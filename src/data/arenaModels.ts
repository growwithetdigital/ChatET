import { ArenaModelId, ArenaModelOption, OpenLLMRecipeSpec } from '../types';

const CUSTOM_OPENLLM_STORAGE_KEY = 'chat_et_custom_openllm_recipes_v1';

export const ARENA_MODELS: ArenaModelOption[] = [
  // Google Gemini
  {
    id: 'auto',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'ChatET Auto · Fastest',
    shortLabel: 'Auto (Fast)',
    engineName: 'gemini-4-hydrogen · Low Thinking',
    speedTag: 'Fastest',
    category: 'frontier',
    description: 'Rapid low-latency answers with automatic live web & sports grounding.',
  },
  {
    id: 'moa-ensemble',
    provider: 'gemini',
    providerLabel: 'Awesome-LLM MoA',
    label: 'Mixture of Agents · Multi-LLM Consensus',
    shortLabel: 'MoA Ensemble',
    engineName: 'OpenAI Keyless + Gemini 4 Aggregator',
    speedTag: 'Consensus',
    category: 'reasoning',
    description: 'Runs two independent AI models in parallel and synthesizes one verified answer (no keys needed).',
  },
  {
    id: 'flash-lite',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Gemini 3.1 Flash Lite',
    shortLabel: 'Gemini Flash Lite',
    engineName: 'gemini-3.1-flash-lite',
    speedTag: 'Instant',
    category: 'frontier',
    description: 'Ultra-low-latency model for quick drafts, brainstorming, and crisp Q&A.',
  },
  {
    id: 'hydrogen-balanced',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Gemini 4',
    engineName: 'gemini-4-hydrogen · Medium Thinking',
    speedTag: 'Balanced',
    category: 'frontier',
    description: 'Strong analytical balance for GOS strategy, unit economics, and structured breakdowns.',
  },
  {
    id: 'hydrogen-deep',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Gemini 4 Deep Think',
    shortLabel: 'Gemini Deep',
    engineName: 'gemini-4-hydrogen · XHigh Thinking',
    speedTag: 'Deep',
    category: 'reasoning',
    description: 'Maximum reasoning depth for first-principles architecture, audits, and complex tradeoffs.',
  },
  {
    id: 'hydrogen-verified',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Gemini 4 · Fact-Verified',
    shortLabel: 'Gemini Verified',
    engineName: 'gemini-4-hydrogen · High + Web Check',
    speedTag: 'Grounded',
    category: 'reasoning',
    description: 'Forces live web verification and explicitly separates verified facts from assumptions.',
  },

  // OpenAI ChatGPT
  {
    id: 'chatgpt-4o',
    provider: 'openai',
    providerLabel: 'OpenAI ChatGPT',
    label: 'ChatGPT · GPT-4o',
    shortLabel: 'GPT-4o',
    engineName: 'gpt-4o',
    speedTag: 'Frontier',
    category: 'frontier',
    description: 'Versatile multimodal flagship tuned for crisp executive writing, code, and practical synthesis.',
  },
  {
    id: 'chatgpt-4.1',
    provider: 'openai',
    providerLabel: 'OpenAI ChatGPT',
    label: 'ChatGPT · GPT-4.1',
    shortLabel: 'GPT-4.1',
    engineName: 'gpt-4.1',
    speedTag: 'Precision',
    category: 'frontier',
    description: 'Strict instruction-following and long-context software engineering precision.',
  },
  {
    id: 'chatgpt-o3-mini',
    provider: 'openai',
    providerLabel: 'OpenAI ChatGPT',
    label: 'OpenAI o3-mini',
    shortLabel: 'o3-mini',
    engineName: 'o3-mini',
    speedTag: 'Reasoning',
    category: 'reasoning',
    description: 'Fast step-by-step STEM, financial modeling, and algorithmic problem solving.',
  },

  // Anthropic Claude
  {
    id: 'claude-sonnet-4',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    label: 'Claude Sonnet 4',
    shortLabel: 'Claude Sonnet 4',
    engineName: 'claude-sonnet-4-20250514',
    speedTag: 'Flagship',
    category: 'frontier',
    description: 'High-clarity engineering, natural editorial prose, and careful nuanced analysis.',
  },
  {
    id: 'claude-3-7-sonnet',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    label: 'Claude 3.7 Sonnet (Thinking)',
    shortLabel: 'Claude 3.7 Think',
    engineName: 'claude-3-7-sonnet-latest',
    speedTag: 'Reasoning',
    category: 'reasoning',
    description: 'Extended scratchpad reasoning for difficult architecture, product strategy, and audits.',
  },
  {
    id: 'claude-3-5-haiku',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    label: 'Claude 3.5 Haiku',
    shortLabel: 'Claude Haiku',
    engineName: 'claude-3-5-haiku-latest',
    speedTag: 'Instant',
    category: 'frontier',
    description: 'Compact, rapid Anthropic model for fast summaries and snappy iteration.',
  },

  // DeepSeek
  {
    id: 'deepseek-r1',
    provider: 'deepseek',
    providerLabel: 'DeepSeek',
    label: 'DeepSeek-R1',
    shortLabel: 'DeepSeek R1',
    engineName: 'deepseek-reasoner',
    speedTag: 'Reasoning',
    category: 'reasoning',
    description: 'Deep chain-of-thought math, logic, and system verification model.',
  },
  {
    id: 'deepseek-v3',
    provider: 'deepseek',
    providerLabel: 'DeepSeek',
    label: 'DeepSeek-V3',
    shortLabel: 'DeepSeek V3',
    engineName: 'deepseek-chat',
    speedTag: 'Balanced',
    category: 'frontier',
    description: 'High-throughput general chat & coding workhorse with clean technical output.',
  },

  // BentoML OpenLLM (vllm-chat Bentos from bentoml/OpenLLM)
  {
    id: 'openllm-llama3-70b',
    provider: 'openllm',
    providerLabel: 'OpenLLM (BentoML)',
    label: 'Llama 3.3 70B Instruct',
    shortLabel: 'Llama 3.3 70B',
    engineName: 'llama3:70b-instruct-fp16',
    speedTag: 'OpenLLM',
    category: 'openllm',
    description: 'Meta Llama 3.3 70B served via OpenLLM vllm-chat Bento recipe.',
    openllmRecipe: {
      bentoTag: 'llama3:70b-instruct-fp16',
      project: 'vllm-chat',
      serviceConfig: { name: 'llama3', timeout: 300, gpu: 2, gpuType: 'nvidia-a100-80gb' },
      engineConfig: {
        model: 'meta-llama/Llama-3.3-70B-Instruct',
        maxModelLen: 8192,
        dtype: 'half',
        trustRemoteCode: true,
      },
      chatTemplate: 'llama-3',
      repoAlias: 'default',
    },
  },
  {
    id: 'openllm-llama3-8b',
    provider: 'openllm',
    providerLabel: 'OpenLLM (BentoML)',
    label: 'Llama 3.1 8B Instruct',
    shortLabel: 'Llama 3.1 8B',
    engineName: 'llama3:8b-instruct-fp16',
    speedTag: 'OpenLLM Fast',
    category: 'openllm',
    description: 'Compact single-L4 OpenLLM vllm-chat Bento for crisp fast inference.',
    openllmRecipe: {
      bentoTag: 'llama3:8b-instruct-fp16',
      project: 'vllm-chat',
      serviceConfig: { name: 'llama3', timeout: 300, gpu: 1, gpuType: 'nvidia-tesla-l4' },
      engineConfig: {
        model: 'meta-llama/Llama-3.1-8B-Instruct',
        maxModelLen: 8192,
        dtype: 'half',
        trustRemoteCode: true,
      },
      chatTemplate: 'llama-3',
      repoAlias: 'default',
    },
  },
  {
    id: 'openllm-phi3-mini',
    provider: 'openllm',
    providerLabel: 'OpenLLM (BentoML)',
    label: 'Phi-3 Mini 4K Instruct',
    shortLabel: 'Phi-3 Mini',
    engineName: 'phi3:3.8b-instruct-fp16',
    speedTag: 'OpenLLM Edge',
    category: 'openllm',
    description: 'Microsoft Phi-3 3.8B Bento recipe (vllm-chat, phi-3 template, 1x L4 GPU).',
    openllmRecipe: {
      bentoTag: 'phi3:3.8b-instruct-fp16',
      project: 'vllm-chat',
      serviceConfig: { name: 'phi3', timeout: 300, gpu: 1, gpuType: 'nvidia-tesla-l4' },
      engineConfig: {
        model: 'microsoft/Phi-3-mini-4k-instruct',
        maxModelLen: 4096,
        dtype: 'half',
        trustRemoteCode: true,
      },
      chatTemplate: 'phi-3',
      repoAlias: 'default',
    },
  },
  {
    id: 'openllm-gemma2-27b',
    provider: 'openllm',
    providerLabel: 'OpenLLM (BentoML)',
    label: 'Gemma 2 27B IT',
    shortLabel: 'Gemma 2 27B',
    engineName: 'gemma:27b-instruct-fp16',
    speedTag: 'OpenLLM',
    category: 'openllm',
    description: 'Google open-weights Gemma 2 27B Instruct packaged as OpenLLM Bento.',
    openllmRecipe: {
      bentoTag: 'gemma:27b-instruct-fp16',
      project: 'vllm-chat',
      serviceConfig: { name: 'gemma', timeout: 300, gpu: 1, gpuType: 'nvidia-a100-80gb' },
      engineConfig: {
        model: 'google/gemma-2-27b-it',
        maxModelLen: 8192,
        dtype: 'bfloat16',
        trustRemoteCode: true,
      },
      chatTemplate: 'gemma',
      repoAlias: 'default',
    },
  },
  {
    id: 'openllm-qwen25-72b',
    provider: 'openllm',
    providerLabel: 'OpenLLM (BentoML)',
    label: 'Qwen 2.5 72B Instruct',
    shortLabel: 'Qwen 2.5 72B',
    engineName: 'qwen2.5:72b-instruct-fp16',
    speedTag: 'OpenLLM',
    category: 'openllm',
    description: 'Strong multilingual & coding open-weights model served via OpenLLM.',
    openllmRecipe: {
      bentoTag: 'qwen2.5:72b-instruct-fp16',
      project: 'vllm-chat',
      serviceConfig: { name: 'qwen2.5', timeout: 300, gpu: 2, gpuType: 'nvidia-a100-80gb' },
      engineConfig: {
        model: 'Qwen/Qwen2.5-72B-Instruct',
        maxModelLen: 8192,
        dtype: 'half',
        trustRemoteCode: true,
      },
      chatTemplate: 'chatml',
      repoAlias: 'default',
    },
  },
  {
    id: 'openllm-mistral-large',
    provider: 'openllm',
    providerLabel: 'OpenLLM (BentoML)',
    label: 'Mistral Large 2',
    shortLabel: 'Mistral Large',
    engineName: 'mistral:123b-instruct-fp16',
    speedTag: 'OpenLLM',
    category: 'openllm',
    description: 'Mistral AI flagship open-weights reasoning & function-calling Bento.',
    openllmRecipe: {
      bentoTag: 'mistral:123b-instruct-fp16',
      project: 'vllm-chat',
      serviceConfig: { name: 'mistral', timeout: 300, gpu: 4, gpuType: 'nvidia-a100-80gb' },
      engineConfig: {
        model: 'mistralai/Mistral-Large-Instruct-2407',
        maxModelLen: 8192,
        dtype: 'bfloat16',
        trustRemoteCode: true,
      },
      chatTemplate: 'mistral',
      repoAlias: 'default',
    },
  },
];

export const OPENLLM_RECIPE_PRESETS: Array<{
  title: string;
  bentoTag: string;
  model: string;
  maxModelLen: number;
  dtype: string;
  gpuType: string;
  chatTemplate: string;
}> = [
  {
    title: 'Microsoft Phi-3 Mini 4K (FP16)',
    bentoTag: 'phi3:3.8b-instruct-fp16',
    model: 'microsoft/Phi-3-mini-4k-instruct',
    maxModelLen: 4096,
    dtype: 'half',
    gpuType: 'nvidia-tesla-l4',
    chatTemplate: 'phi-3',
  },
  {
    title: 'Llama 2 7B Chat (AWQ 4-bit)',
    bentoTag: 'llama2:7b-chat-awq-4bit',
    model: 'TheBloke/Llama-2-7B-Chat-AWQ',
    maxModelLen: 4096,
    dtype: 'half',
    gpuType: 'nvidia-tesla-l4',
    chatTemplate: 'llama-2',
  },
  {
    title: 'Llama 3.1 8B Instruct (FP16)',
    bentoTag: 'llama3:8b-instruct-fp16',
    model: 'meta-llama/Llama-3.1-8B-Instruct',
    maxModelLen: 8192,
    dtype: 'half',
    gpuType: 'nvidia-tesla-l4',
    chatTemplate: 'llama-3',
  },
  {
    title: 'Gemma 2 9B IT (BF16)',
    bentoTag: 'gemma:9b-instruct-bf16',
    model: 'google/gemma-2-9b-it',
    maxModelLen: 8192,
    dtype: 'bfloat16',
    gpuType: 'nvidia-tesla-l4',
    chatTemplate: 'gemma',
  },
];

export function getCustomOpenLlmModels(): ArenaModelOption[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_OPENLLM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveCustomOpenLlmModel(model: ArenaModelOption): ArenaModelOption[] {
  const existing = getCustomOpenLlmModels().filter((m) => m.id !== model.id);
  const next = [model, ...existing];
  try {
    localStorage.setItem(CUSTOM_OPENLLM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function deleteCustomOpenLlmModel(id: string): ArenaModelOption[] {
  const next = getCustomOpenLlmModels().filter((m) => m.id !== id);
  try {
    localStorage.setItem(CUSTOM_OPENLLM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getAllArenaModels(customModels?: ArenaModelOption[]): ArenaModelOption[] {
  const custom = customModels ?? getCustomOpenLlmModels();
  return [...ARENA_MODELS, ...custom];
}

export function getArenaModelOption(
  id?: ArenaModelId | string,
  customModels?: ArenaModelOption[]
): ArenaModelOption {
  const all = getAllArenaModels(customModels);
  return all.find((m) => m.id === id) || ARENA_MODELS[0];
}

export function pickRandomArenaPair(customModels?: ArenaModelOption[]): [ArenaModelId, ArenaModelId] {
  const pool = getAllArenaModels(customModels).filter((m) => m.id !== 'auto');
  if (pool.length < 2) return ['chatgpt-4o', 'claude-sonnet-4'];
  const firstIdx = Math.floor(Math.random() * pool.length);
  const first = pool[firstIdx];
  const crossProviderPool = pool.filter((m) => m.provider !== first.provider);
  const secondPool = crossProviderPool.length > 0 ? crossProviderPool : pool.filter((m) => m.id !== first.id);
  const second = secondPool[Math.floor(Math.random() * secondPool.length)];
  return [first.id, second.id];
}

export function buildOpenLlmRecipeYaml(recipe: OpenLLMRecipeSpec): string {
  return `"${recipe.bentoTag}":
  project: ${recipe.project}
  service_config:
    name: ${recipe.serviceConfig.name}
    traffic:
      timeout: ${recipe.serviceConfig.timeout}
    resources:
      gpu: ${recipe.serviceConfig.gpu}
      gpu_type: ${recipe.serviceConfig.gpuType}
  engine_config:
    model: ${recipe.engineConfig.model}
    max_model_len: ${recipe.engineConfig.maxModelLen}
    dtype: ${recipe.engineConfig.dtype}
    trust_remote_code: ${recipe.engineConfig.trustRemoteCode !== false}
  chat_template: ${recipe.chatTemplate}`;
}
