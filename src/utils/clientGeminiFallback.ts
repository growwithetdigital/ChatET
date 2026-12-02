import { ArenaModelId, FileAttachment, GroundingSource } from '../types';

export function getLivePacificTimeString(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
    return `${formatter.format(new Date())} (PST / Pacific Time)`;
  } catch {
    return `${new Date().toLocaleString()} (Pacific Time)`;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Resilient server-backed fallback for chat requests when SSE streaming drops.
 * All Gemini API calls run exclusively through the Express backend (/api/chat).
 */
export async function streamChatDirectFallback(params: {
  messages?: Array<{ role: 'user' | 'model'; content: string; attachments?: FileAttachment[] }>;
  currentPrompt: string;
  focusArea?: string;
  attachments?: FileAttachment[];
  useWebSearch?: boolean;
  isVoiceMode?: boolean;
  customEt?: any;
  memoryItems?: any[];
  modelId?: ArenaModelId;
  customModelSpec?: any;
  samplingParams?: {
    temperature?: number;
    topP?: number;
    maxOutputTokens?: number;
  };
  onChunk: (
    textChunk: string,
    sources?: GroundingSource[],
    meta?: { modelUsed?: string; modelLabel?: string; latencyMs?: number }
  ) => void;
}): Promise<void> {
  let lastError: any = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: params.messages,
          currentPrompt: params.currentPrompt,
          focusArea: params.focusArea,
          attachments: params.attachments,
          useWebSearch: params.useWebSearch,
          isVoiceMode: params.isVoiceMode,
          customEt: params.customEt,
          memoryItems: params.memoryItems,
          modelId: params.modelId || 'auto',
          customModelSpec: params.customModelSpec,
          samplingParams: params.samplingParams,
          clientLocalTime: getLivePacificTimeString(),
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody?.error || `Server status ${response.status}`);
      }

      const data = await response.json();
      if (data?.text) {
        params.onChunk(data.text, data.sources, {
          modelUsed: data.modelUsed,
          modelLabel: data.modelLabel,
          latencyMs: data.latencyMs,
        });
        return;
      }
      throw new Error('Empty response returned from server.');
    } catch (err: any) {
      lastError = err;
      await sleep(350 * (attempt + 1));
    }
  }

  throw lastError || new Error('Unable to retrieve response from ChatET server.');
}
