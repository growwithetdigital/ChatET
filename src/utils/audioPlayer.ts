// Audio Playback Utility for Web Speech API & Gemini 24kHz PCM/WAV TTS
import { ClonedVoiceProfile, ProceduralSfxPlan } from '../types';

let activeAudioCtx: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activeEndCallback: (() => void) | null = null;
let currentSpeechSessionId = 0;

export function cleanTextForSpeech(text: string): string {
  return text
    .replace(/!\[.*?\]\(.*?\)/g, '') // Remove markdown images
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Keep link text, remove URL
    .replace(/\[MEMORY_RECORD:.*?\]/gi, '') // Remove memory tags
    .replace(/```[\s\S]*?```/g, (match) =>
      match.replace(/```\w*\n?/g, '').replace(/```/g, '')
    ) // Strip code block fences but keep content
    .replace(/[#*`_~>|]/g, '') // Remove markdown symbols
    .replace(/\n{2,}/g, '. ') // Convert paragraph breaks to pauses
    .replace(/\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function isWebSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopActiveSpeech(): void {
  currentSpeechSessionId++;

  if (activeSourceNode) {
    try {
      activeSourceNode.stop();
      activeSourceNode.disconnect();
    } catch {
      // ignore if already stopped
    }
    activeSourceNode = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  if (activeEndCallback) {
    const cb = activeEndCallback;
    activeEndCallback = null;
    cb();
  }
}

function selectPreferredBrowserVoice(): SpeechSynthesisVoice | null {
  if (!isWebSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  const preferredKeywords = [
    'Google US English',
    'Google UK English Male',
    'Natural',
    'Online',
    'Daniel',
    'Aaron',
    'Samantha',
    'Alex',
  ];

  for (const keyword of preferredKeywords) {
    const match = pool.find((v) => v.name.includes(keyword));
    if (match) return match;
  }

  return pool.find((v) => v.default) || pool[0] || null;
}

/**
 * Splits long text into sentence-aligned chunks so Web Speech API does not
 * time out on long ChatET responses in Chromium browsers.
 */
function chunkTextForUtterances(text: string, maxChunkLength = 260): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if ((current + ' ' + trimmed).trim().length <= maxChunkLength) {
      current = (current + ' ' + trimmed).trim();
    } else {
      if (current) chunks.push(current);
      if (trimmed.length <= maxChunkLength) {
        current = trimmed;
      } else {
        // Hard-split very long unpunctuated segments by words
        const words = trimmed.split(/\s+/);
        let segment = '';
        for (const word of words) {
          if ((segment + ' ' + word).trim().length <= maxChunkLength) {
            segment = (segment + ' ' + word).trim();
          } else {
            if (segment) chunks.push(segment);
            segment = word;
          }
        }
        current = segment;
      }
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Speaks a model message aloud using the browser's native Web Speech API
 * (`window.speechSynthesis` and `SpeechSynthesisUtterance`).
 */
export function speakWithWebSpeech(
  text: string,
  options?: {
    rate?: number;
    pitch?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (err?: unknown) => void;
  }
): void {
  stopActiveSpeech();

  if (!isWebSpeechSupported()) {
    options?.onError?.('Web Speech API is not supported in this browser.');
    options?.onEnd?.();
    return;
  }

  const cleanText = cleanTextForSpeech(text);
  if (!cleanText) {
    options?.onEnd?.();
    return;
  }

  const sessionId = ++currentSpeechSessionId;
  activeEndCallback = options?.onEnd || null;

  const chunks = chunkTextForUtterances(cleanText);
  const voice = selectPreferredBrowserVoice();
  let chunkIndex = 0;
  let started = false;

  const finishSession = () => {
    if (sessionId !== currentSpeechSessionId) return;
    if (activeEndCallback) {
      const cb = activeEndCallback;
      activeEndCallback = null;
      cb();
    }
  };

  const speakNextChunk = () => {
    if (sessionId !== currentSpeechSessionId) return;
    if (chunkIndex >= chunks.length) {
      finishSession();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunks[chunkIndex]);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'en-US';
    }
    utterance.rate = options?.rate ?? 1.02;
    utterance.pitch = options?.pitch ?? 1.0;

    utterance.onstart = () => {
      if (sessionId !== currentSpeechSessionId) return;
      if (!started) {
        started = true;
        options?.onStart?.();
      }
    };

    utterance.onend = () => {
      if (sessionId !== currentSpeechSessionId) return;
      chunkIndex++;
      speakNextChunk();
    };

    utterance.onerror = (event) => {
      if (sessionId !== currentSpeechSessionId) return;
      // Ignore 'interrupted' or 'canceled' errors triggered by stopActiveSpeech
      if (event.error === 'interrupted' || event.error === 'canceled') {
        return;
      }
      options?.onError?.(event.error);
      finishSession();
    };

    window.speechSynthesis.speak(utterance);
  };

  speakNextChunk();
}

const CLONED_VOICES_KEY = 'chatet_cloned_voices_v1';

export function getClonedVoices(): ClonedVoiceProfile[] {
  try {
    const raw = localStorage.getItem(CLONED_VOICES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveClonedVoices(voices: ClonedVoiceProfile[]): void {
  try {
    localStorage.setItem(CLONED_VOICES_KEY, JSON.stringify(voices));
  } catch {
    // ignore
  }
}

export function isRiffWavBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 44 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46
  );
}

export function encodePcm16BytesToWav(pcmBytes: Uint8Array, sampleRate = 24000): Uint8Array {
  const wavBytes = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wavBytes.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM format chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  wavBytes.set(pcmBytes, 44);
  return wavBytes;
}

export function base64AudioToWavBlob(
  base64Audio: string,
  mimeType = 'audio/wav',
  sampleRate = 24000
): Blob {
  const binaryString = window.atob(base64Audio);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  if (isRiffWavBytes(bytes) || mimeType.toLowerCase().includes('wav')) {
    return new Blob([bytes], { type: 'audio/wav' });
  }

  const wrapped = encodePcm16BytesToWav(bytes, sampleRate);
  return new Blob([wrapped], { type: 'audio/wav' });
}

export async function speakTextWithGemini(
  text: string,
  options?: {
    voiceName?: 'Charon' | 'Fenrir' | 'Kore' | 'Zephyr' | 'Puck';
    stylePrompt?: string;
    useProTts?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  stopActiveSpeech();

  const cleanText = cleanTextForSpeech(text);

  if (!cleanText) {
    options?.onEnd?.();
    return;
  }

  activeEndCallback = options?.onEnd || null;

  try {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        voiceName: options?.voiceName || 'Charon',
        stylePrompt: options?.stylePrompt,
        useProTts: Boolean(options?.useProTts || options?.stylePrompt),
      }),
    });

    if (!response.ok) {
      throw new Error(`TTS HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.audioBase64) {
      throw new Error('Empty audioBase64');
    }

    await playGeminiAudioBase64(
      data.audioBase64,
      data.mimeType,
      data.sampleRate || 24000,
      options?.onStart,
      () => {
        if (activeEndCallback) {
          const cb = activeEndCallback;
          activeEndCallback = null;
          cb();
        }
      }
    );
  } catch (err) {
    console.warn('Gemini TTS fallback to browser Web Speech API:', err);
    speakWithWebSpeech(cleanText, {
      onStart: options?.onStart,
      onEnd: options?.onEnd,
    });
  }
}

export async function playGeminiAudioBase64(
  base64Audio: string,
  mimeType = 'audio/wav',
  sampleRate = 24000,
  onStart?: () => void,
  onEnd?: () => void
): Promise<void> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!activeAudioCtx || activeAudioCtx.state === 'closed') {
    activeAudioCtx = new AudioCtx({ sampleRate });
  }
  if (activeAudioCtx.state === 'suspended') {
    await activeAudioCtx.resume();
  }

  const binaryString = window.atob(base64Audio);
  const byteLength = binaryString.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  let audioBuffer: AudioBuffer;
  if (isRiffWavBytes(bytes) || mimeType.toLowerCase().includes('wav')) {
    // Unary Gemini 3.8 TTS returns complete RIFF WAV file; decode directly
    const copyBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    audioBuffer = await activeAudioCtx.decodeAudioData(copyBuf);
  } else {
    // Raw 16-bit signed little-endian PCM
    const sampleCount = Math.floor(bytes.byteLength / 2);
    const float32Data = new Float32Array(sampleCount);
    const dataView = new DataView(bytes.buffer);
    for (let i = 0; i < sampleCount; i++) {
      const int16 = dataView.getInt16(i * 2, true);
      float32Data[i] = int16 / 32768.0;
    }
    audioBuffer = activeAudioCtx.createBuffer(1, sampleCount, sampleRate);
    audioBuffer.getChannelData(0).set(float32Data);
  }

  const source = activeAudioCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(activeAudioCtx.destination);
  activeSourceNode = source;

  onStart?.();

  return new Promise<void>((resolve) => {
    source.onended = () => {
      if (activeSourceNode === source) {
        activeSourceNode = null;
      }
      onEnd?.();
      resolve();
    };
    source.start(0);
  });
}

/**
 * Procedural Make-An-Audio style SFX synthesizer via OfflineAudioContext -> RIFF WAV Blob.
 */
export async function synthesizeProceduralSfxWav(
  plan: ProceduralSfxPlan
): Promise<{ url: string; blob: Blob }> {
  const sampleRate = 44100;
  const durationSec = Math.min(10, Math.max(0.4, plan.durationSec || 2.5));
  const frameCount = Math.floor(sampleRate * durationSec);
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  const ctx = new OfflineCtx(1, frameCount, sampleRate);
  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.85;
  masterGain.connect(ctx.destination);

  // Pre-build reusable white noise buffer
  const noiseBuffer = ctx.createBuffer(1, frameCount, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  for (const layer of plan.layers.slice(0, 6)) {
    const gainNode = ctx.createGain();
    const peakGain = Math.min(0.8, Math.max(0.02, layer.gain || 0.35));
    const attack = Math.min(durationSec * 0.4, Math.max(0.005, layer.attack || 0.02));
    const decay = Math.min(durationSec, Math.max(0.08, layer.decay || durationSec * 0.8));

    gainNode.gain.setValueAtTime(0.0001, 0);
    gainNode.gain.linearRampToValueAtTime(peakGain, attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, attack + decay));

    let destinationNode: AudioNode = gainNode;
    if (layer.filterFreq && layer.filterFreq > 20) {
      const filter = ctx.createBiquadFilter();
      filter.type = layer.filterType || 'lowpass';
      filter.frequency.setValueAtTime(Math.min(18000, Math.max(40, layer.filterFreq)), 0);
      gainNode.connect(filter);
      filter.connect(masterGain);
    } else {
      gainNode.connect(masterGain);
    }

    if (layer.waveform === 'noise') {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.connect(destinationNode);
      noiseSrc.start(0);
      noiseSrc.stop(durationSec);
    } else {
      const osc = ctx.createOscillator();
      osc.type = layer.waveform || 'sine';
      const sFreq = Math.min(16000, Math.max(20, layer.startFreq || 220));
      const eFreq = Math.min(16000, Math.max(20, layer.endFreq || sFreq));
      osc.frequency.setValueAtTime(sFreq, 0);
      osc.frequency.exponentialRampToValueAtTime(eFreq, Math.min(durationSec, attack + decay));
      osc.connect(destinationNode);
      osc.start(0);
      osc.stop(durationSec);
    }
  }

  const rendered = await ctx.startRendering();
  const channel = rendered.getChannelData(0);
  const pcmBytes = new Uint8Array(channel.length * 2);
  const pcmView = new DataView(pcmBytes.buffer);
  for (let i = 0; i < channel.length; i++) {
    const clamped = Math.max(-1, Math.min(1, channel[i]));
    pcmView.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  const wavBytes = encodePcm16BytesToWav(pcmBytes, sampleRate);
  const blob = new Blob([wavBytes], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  return { url, blob };
}

