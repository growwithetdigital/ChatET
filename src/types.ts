export interface FileAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  base64?: string;
  previewUrl?: string;
  textContent?: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export type ArenaModelProvider =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'openllm';

export type ArenaModelId = string;

export interface OpenLLMRecipeSpec {
  bentoTag: string;
  project: string;
  serviceConfig: {
    name: string;
    timeout: number;
    gpu: number;
    gpuType: string;
  };
  engineConfig: {
    model: string;
    maxModelLen: number;
    dtype: string;
    trustRemoteCode?: boolean;
  };
  chatTemplate: string;
  repoAlias?: string;
  repoUrl?: string;
}

export interface ArenaModelOption {
  id: ArenaModelId;
  provider: ArenaModelProvider;
  providerLabel: string;
  label: string;
  shortLabel: string;
  engineName: string;
  speedTag: string;
  category: 'frontier' | 'reasoning' | 'openllm';
  description: string;
  openllmRecipe?: OpenLLMRecipeSpec;
  isCustom?: boolean;
}

export interface ClaimAuditResult {
  confidenceLevel: 'High' | 'Moderate' | 'Needs Verification';
  summary: string;
  verifiedClaims: string[];
  assumptionsOrGaps: string[];
  checkedAt: number;
}

export interface ArenaBranchItem {
  modelId: ArenaModelId;
  modelLabel: string;
  modelUsed?: string;
  content: string;
  isStreaming?: boolean;
  latencyMs?: number;
  sources?: GroundingSource[];
  error?: string;
}

export interface GeneratedImageAsset {
  id: string;
  url: string;
  fallbackUrl?: string;
  prompt: string;
  width: number;
  height: number;
  model: string;
  seed: number;
  clientRenderRequired?: boolean;
}

export interface GeneratedVideoFrame {
  url: string;
  fallbackUrl?: string;
  caption: string;
  prompt?: string;
  width?: number;
  height?: number;
  seed?: number;
  clientRenderRequired?: boolean;
}

export interface GeneratedVideoSpec {
  title: string;
  duration: number;
  aspectRatio: '16:9' | '9:16' | '1:1';
  cameraMotion: string;
  engine: string;
  frames: GeneratedVideoFrame[];
  voiceoverScript: string;
  cliCommand: string;
}

export interface CustomET {
  id: string;
  name: string;
  tagline: string;
  instructions: string;
  files: FileAttachment[];
  focusArea?: FocusAreaId;
  iconName?: string;
  color?: string;
  starterPrompts?: string[];
  createdAt: number;
  updatedAt: number;
  isBuiltIn?: boolean;
}

export interface MemoryItem {
  id: string;
  category: 'business' | 'personal' | 'parenting' | 'preference' | 'rule';
  content: string;
  createdAt: number;
}

export interface SamplingValves {
  temperature: number;
  topP: number;
  maxOutputTokens: number;
  autoArtifacts: boolean;
  showTreeControls: boolean;
}

export interface MessageAlternative {
  id: string;
  content: string;
  timestamp: number;
  sources?: GroundingSource[];
  rating?: 'up' | 'down' | null;
  samplingParams?: Partial<SamplingValves>;
  label?: string;
  modelId?: ArenaModelId;
  modelLabel?: string;
  modelUsed?: string;
  latencyMs?: number;
}

export interface ArtifactItem {
  id: string;
  title: string;
  language: string;
  code: string;
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: number;
  focusArea?: string;
  isStreaming?: boolean;
  attachments?: FileAttachment[];
  sources?: GroundingSource[];
  // Arena model attribution & verification
  modelId?: ArenaModelId;
  modelLabel?: string;
  modelUsed?: string;
  latencyMs?: number;
  claimAudit?: ClaimAuditResult;
  arenaComparison?: {
    active: boolean;
    left: ArenaBranchItem;
    right: ArenaBranchItem;
    winner?: 'left' | 'right' | 'tie' | null;
    synthesis?: string;
  };
  // In-chat high-res image & video generation
  generatedImages?: GeneratedImageAsset[];
  generatedVideo?: GeneratedVideoSpec;
  // LAION Open-Assistant conversation tree & RLHF preference fields
  rating?: 'up' | 'down' | null;
  alternatives?: MessageAlternative[];
  activeAltIndex?: number;
  parentMessageId?: string;
  samplingParams?: Partial<SamplingValves>;
}

export interface Thread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  focusArea: string;
  customEtId?: string;
  messages: Message[];
  pinned?: boolean;
}

export type FocusAreaId =
  | 'all'
  | 'gos'
  | 'ventures'
  | 'parenting'
  | 'first_principles'
  | 'life_personal';

export interface FocusArea {
  id: FocusAreaId;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  color: string;
}

export interface RuleItem {
  id: number;
  name: string;
  summary: string;
  standard: string;
}

export type BaseVoicePersona = 'Charon' | 'Fenrir' | 'Kore' | 'Zephyr' | 'Puck';

export interface ClonedVoiceProfile {
  id: string;
  name: string;
  baseVoice: BaseVoicePersona;
  stylePrompt: string;
  description: string;
  tags: string[];
  sampleDurationSec?: number;
  createdAt: number;
}

export interface GeneratedAudioItem {
  id: string;
  mode: 'tts' | 'sfx' | 'sts' | 'dialogue';
  title: string;
  voiceLabel: string;
  audioUrl: string;
  durationLabel?: string;
  createdAt: number;
}

export interface ProceduralSfxLayer {
  waveform: 'sine' | 'square' | 'sawtooth' | 'triangle' | 'noise';
  startFreq: number;
  endFreq: number;
  gain: number;
  attack: number;
  decay: number;
  filterFreq?: number;
  filterType?: 'lowpass' | 'highpass' | 'bandpass';
}

export interface ProceduralSfxPlan {
  title: string;
  durationSec: number;
  layers: ProceduralSfxLayer[];
}
