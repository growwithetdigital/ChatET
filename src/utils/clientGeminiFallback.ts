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

async function runBrowserKeylessTextFailover(params: {
  messages?: Array<{ role: 'user' | 'model'; content: string }>;
  currentPrompt: string;
  customEt?: any;
  memoryItems?: any[];
  modelId?: ArenaModelId;
  samplingParams?: {
    temperature?: number;
    topP?: number;
    maxOutputTokens?: number;
  };
}): Promise<{ text: string; modelUsed: string } | null> {
  const systemParts: string[] = [
    `You are "ChatET", Eric Thomas's sharp, direct, first-principles executive thinking partner. Live Pacific Time: ${getLivePacificTimeString()}. Give concise, well-structured, high-signal answers.`,
  ];

  if (params.customEt?.name) {
    systemParts.push(
      `Active Custom ET Agent: ${params.customEt.name}. ${params.customEt.instructions || ''}`
    );
  }
  if (Array.isArray(params.memoryItems) && params.memoryItems.length > 0) {
    systemParts.push(
      `Remembered context:\n${params.memoryItems
        .slice(0, 10)
        .map((m) => `- ${m.content}`)
        .join('\n')}`
    );
  }

  const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemParts.join('\n\n') },
  ];

  if (Array.isArray(params.messages)) {
    for (const m of params.messages.slice(-10)) {
      if (!m.content?.trim()) continue;
      chatMessages.push({
        role: m.role === 'model' ? 'assistant' : 'user',
        content: m.content.slice(0, 4000),
      });
    }
  }
  if (params.currentPrompt?.trim()) {
    chatMessages.push({ role: 'user', content: params.currentPrompt.trim() });
  }

  for (const gatewayModel of ['openai', 'openai-fast']) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: gatewayModel,
          messages: chatMessages,
          max_tokens:
            typeof params.samplingParams?.maxOutputTokens === 'number'
              ? Math.min(4096, Math.max(256, Math.round(params.samplingParams.maxOutputTokens)))
              : 1800,
          stream: false,
        }),
      });
      if (!res.ok) {
        if (res.status === 402 || res.status === 429) {
          clearTimeout(timer);
          break;
        }
        continue;
      }
      const data = await res.json().catch(() => null);
      const reply = data?.choices?.[0]?.message?.content;
      if (typeof reply === 'string' && reply.trim()) {
        return {
          text: reply.trim(),
          modelUsed: `${gatewayModel} (Keyless Browser Failover)`,
        };
      }
    } catch {
      // try next gateway model
    } finally {
      clearTimeout(timer);
    }
  }

  // Secondary browser-origin failovers: Gemma 3 12B IT & Llama 3.2 3B Instruct Gradio Spaces
  const convoPrompt = chatMessages
    .filter((m) => m.role !== 'system')
    .map((m) => `${m.role === 'assistant' ? 'ChatET' : 'Eric'}: ${m.content}`)
    .join('\n\n');
  const sysText = systemParts.join('\n\n').slice(0, 3000);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11000);
    const subRes = await fetch('https://huggingface-projects-gemma-3-12b-it.hf.space/gradio_api/call/run', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [{ text: convoPrompt, files: [] }, sysText, 1400],
      }),
    });
    if (subRes.ok) {
      const subJson = await subRes.json().catch(() => null);
      if (subJson?.event_id) {
        const sseRes = await fetch(
          `https://huggingface-projects-gemma-3-12b-it.hf.space/gradio_api/call/run/${subJson.event_id}`,
          { signal: controller.signal }
        );
        if (sseRes.ok) {
          const sseText = await sseRes.text();
          if (!/ZeroGPU quota exceeded/i.test(sseText)) {
            const dataLines = sseText.split('\n').filter((l) => l.trim().startsWith('data:'));
            for (let i = dataLines.length - 1; i >= 0; i--) {
              try {
                const parsed = JSON.parse(dataLines[i].replace(/^data:\s*/, ''));
                if (Array.isArray(parsed) && typeof parsed[0] === 'string' && parsed[0].trim()) {
                  clearTimeout(timer);
                  return { text: parsed[0].trim(), modelUsed: 'gemma-3-12b-it (Browser Failover)' };
                }
              } catch {
                // continue searching backwards
              }
            }
          }
        }
      }
    }
    clearTimeout(timer);
  } catch {
    // fall through to Llama 3.2 browser failover
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11000);
    const combinedPrompt = `${sysText.slice(0, 1200)}\n\nConversation:\n${convoPrompt}\n\nChatET:`;
    const subRes = await fetch('https://huggingface-projects-llama-3-2-3b-instruct.hf.space/gradio_api/call/generate', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [combinedPrompt.slice(0, 4500), 1024, 0.6, 0.9, 50, 1.15],
      }),
    });
    if (subRes.ok) {
      const subJson = await subRes.json().catch(() => null);
      if (subJson?.event_id) {
        const sseRes = await fetch(
          `https://huggingface-projects-llama-3-2-3b-instruct.hf.space/gradio_api/call/generate/${subJson.event_id}`,
          { signal: controller.signal }
        );
        if (sseRes.ok) {
          const sseText = await sseRes.text();
          if (!/ZeroGPU quota exceeded/i.test(sseText)) {
            const dataLines = sseText.split('\n').filter((l) => l.trim().startsWith('data:'));
            for (let i = dataLines.length - 1; i >= 0; i--) {
              try {
                const parsed = JSON.parse(dataLines[i].replace(/^data:\s*/, ''));
                if (Array.isArray(parsed) && typeof parsed[0] === 'string' && parsed[0].trim()) {
                  clearTimeout(timer);
                  return { text: parsed[0].trim(), modelUsed: 'llama-3.2-3b-instruct (Browser Failover)' };
                }
              } catch {
                // continue searching backwards
              }
            }
          }
        }
      }
    }
    clearTimeout(timer);
  } catch {
    // exhausted browser failover
  }

  return null;
}

/**
 * Resilient server-backed fallback for chat requests when SSE streaming drops,
 * with automatic browser-IP keyless failover if upstream models experience 503 spikes.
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
  skipServerChat?: boolean;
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
  const startTs = Date.now();
  let lastError: any = null;
  let capturedSources: GroundingSource[] | undefined = undefined;

  if (!params.skipServerChat) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        signal: controller.signal,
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
      clearTimeout(timer);

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        lastError = new Error(errBody?.error || `Server status ${response.status}`);
      } else {
        const data = await response.json();
        if (Array.isArray(data?.sources) && data.sources.length > 0) {
          capturedSources = data.sources;
        }

        if (data?.text) {
          params.onChunk(data.text, capturedSources, {
            modelUsed: data.modelUsed,
            modelLabel: data.modelLabel,
            latencyMs: data.latencyMs,
          });
          return;
        }

        if (data?.error) {
          lastError = new Error(data.error);
        }
      }
    } catch (err: any) {
      clearTimeout(timer);
      lastError = err;
    }
  } else {
    await sleep(50);
  }

  // Last line of defense: run directly from user's browser IP via keyless multi-provider failover
  const browserReply = await runBrowserKeylessTextFailover({
    messages: params.messages,
    currentPrompt: params.currentPrompt,
    customEt: params.customEt,
    memoryItems: params.memoryItems,
    modelId: params.modelId,
    samplingParams: params.samplingParams,
  });

  if (browserReply) {
    params.onChunk(browserReply.text, capturedSources, {
      modelUsed: browserReply.modelUsed,
      modelLabel: params.customModelSpec?.label || 'ChatET Backup Route',
      latencyMs: Date.now() - startTs,
    });
    return;
  }

  throw lastError || new Error('Upstream AI providers are temporarily busy. Please try again in a moment.');
}
