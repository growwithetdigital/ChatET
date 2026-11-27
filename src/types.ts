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

