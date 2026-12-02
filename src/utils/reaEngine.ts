import { CustomET, MemoryItem, Thread } from '../types';

export interface ReaCoverage {
  scope: 'selected-artifacts' | 'browser-storage' | 'runtime-network' | 'feature-trace';
  status: 'complete' | 'partial' | 'unknown';
  examined_items: number;
  total_targeted: number;
}

export interface ReaEvidenceRecord<T = any> {
  evidence_id: string;
  operation: string;
  analysis_profile: {
    engine: string;
    mode: string;
    reference_repo: string;
  };
  coverage: ReaCoverage;
  limitations: string[];
  normalized_result: T;
  raw_result: null;
  timestamp: string;
}

export interface ReaResidualUnknown {
  unknown_id: string;
  revision: number;
  question: string;
  domain: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'blocked' | 'contradicted' | 'resolved';
  supporting_evidence_ids: string[];
  contradicting_evidence_ids: string[];
  resolution_rationale?: string;
  updatedAt: number;
}

export interface ReaNetworkCaptureEntry {
  id: string;
  method: string;
  url: string;
  status: number | null;
  ok: boolean;
  durationMs: number;
  startedAt: string;
  isStreaming: boolean;
  requestPayloadKeys: string[];
  requestBytes: number;
  responsePreview: string;
  redactedHeaders: Record<string, string>;
  error?: string;
}

export interface ReaStorageKeyInspection {
  key: string;
  present: boolean;
  bytes: number;
  itemCount: number;
  sampleKeys: string[];
  parsedPreview: any;
}

export interface ReaSchemaDriftFinding {
  entity: 'Thread' | 'ChatMessage' | 'CustomET' | 'MemoryItem';
  recordId: string;
  field: string;
  actualLength: number;
  maxLength: number;
  severity: 'medium' | 'high';
  note: string;
}

export interface ReaFeatureTraceNode {
  id: string;
  name: string;
  uiEntry: string;
  reactState: string;
  localStorageKey: string;
  apiEndpoint: string;
  firestoreCollection: string;
  notes: string;
}

const REA_UNKNOWNS_STORAGE_KEY = 'chat_et_rea_unknowns_v1';
const MAX_CAPTURE_BUFFER = 60;

// Deterministic FNV-1a + mix hex digest matching REA's ev_ / unk_ prefix convention synchronously in browser
export function computeCanonicalId(prefix: 'ev' | 'unk', payload: unknown): string {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload) || '';
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < serialized.length; i++) {
    const c = serialized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${prefix}_${part1}${part2}`;
}

export const CHATET_FEATURE_TRACES: ReaFeatureTraceNode[] = [
  {
    id: 'trace-chat-stream',
    name: 'Executive Chat & Grounded SSE Streaming',
    uiEntry: 'src/App.tsx -> handleSendMessage()',
    reactState: 'threads[], activeThreadId, isStreaming',
    localStorageKey: 'eric_ai_threads_v1',
    apiEndpoint: 'POST /api/chat/stream (fallback: POST /api/chat)',
    firestoreCollection: '/threads/{threadId} + /messages/{messageId}',
    notes:
      'Injects live Pacific clock + DuckDuckGo/ESPN/WorldMonitor grounding in server.ts and streams SSE deltas back to threads state.',
  },
  {
    id: 'trace-custom-ets',
    name: 'Custom ETs & Knowledge Base Files',
    uiEntry: 'src/components/CustomEtModal.tsx + CustomEtsView.tsx',
    reactState: 'customEts[], activeEtId',
    localStorageKey: 'eric_ai_custom_ets_v2',
    apiEndpoint: 'Serialized in /api/chat/stream payload.customEt',
    firestoreCollection: '/customEts/{etId}',
    notes:
      'Files are concatenated into knowledgeText (max 150,000 chars) and knowledgeFileNames (max 2,000 chars) in firestoreSync.ts.',
  },
  {
    id: 'trace-memory-bank',
    name: 'Persistent Memory Bank',
    uiEntry: 'src/components/MemoryBankModal.tsx',
    reactState: 'memoryItems[]',
    localStorageKey: 'eric_ai_memory_items_v1',
    apiEndpoint: 'Injected into systemInstruction in /api/chat/stream',
    firestoreCollection: '/memories/{memoryId}',
    notes: 'Enforces category enum (business|personal|parenting|preference|rule) and 2,000 char ceiling per item.',
  },
  {
    id: 'trace-video-studio',
    name: 'VideoX-Fun & Wan2.1 Motion Studio',
    uiEntry: 'src/components/VideoStudioModal.tsx',
    reactState: 'videoStudioOpen, generatedVideo',
    localStorageKey: 'session-only modal state',
    apiEndpoint: 'POST /api/video/generate',
    firestoreCollection: 'Inserted into /messages/{messageId} on Send to Chat',
    notes: 'Generates motion specifications, Wan2.1/CogVideoX CLI commands, and concept preview frames.',
  },
  {
    id: 'trace-cloud-vault',
    name: 'Firebase Auth + Firestore Real-Time Vault',
    uiEntry: 'src/utils/firestoreSync.ts -> subscribeToUserVault()',
    reactState: 'currentUser, authReady',
    localStorageKey: 'Local Vault mirrors cloud on verified Google sign-in',
    apiEndpoint: 'Client Firebase SDK (db: ai-studio-ericai-4469478a-6621-472a-b4a8-3c1c7ea6850b)',
    firestoreCollection: '/threads, /messages, /customEts, /memories',
    notes: 'Strict ownerId == request.auth.uid and email_verified == true enforced by firestore.rules.',
  },
];

const BLUEPRINT_LIMITS = {
  Thread: { title: 200, customEtId: 128 },
  ChatMessage: { content: 100000 },
  CustomET: { name: 100, tagline: 250, instructions: 25000, knowledgeText: 150000 },
  MemoryItem: { content: 2000 },
};

export function inspectRuntimeBrowserData(params: {
  threads: Thread[];
  customEts: CustomET[];
  memoryItems: MemoryItem[];
  theme: 'dark' | 'light';
  activeEtId: string | null;
  userEmail?: string | null;
}): ReaEvidenceRecord<{
  storage_keys: ReaStorageKeyInspection[];
  total_local_storage_bytes: number;
  memory_state_counts: {
    threads: number;
    messages: number;
    customEts: number;
    memoryItems: number;
    totalAttachments: number;
  };
  schema_drift_findings: ReaSchemaDriftFinding[];
  active_session: {
    theme: string;
    activeEtId: string | null;
    cloudSyncActive: boolean;
    userEmailRedacted: string | null;
  };
}> {
  const knownKeys = [
    'eric_ai_threads_v1',
    'eric_ai_custom_ets_v2',
    'eric_ai_memory_items_v1',
    'chat_et_theme_v1',
    REA_UNKNOWNS_STORAGE_KEY,
  ];

  // Discover any extra ChatET/EricAI keys actually present in browser localStorage
  const allBrowserKeys = new Set<string>(knownKeys);
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k.includes('eric') || k.includes('chat_et') || k.includes('rea'))) {
        allBrowserKeys.add(k);
      }
    }
  } catch {
    // ignore storage access issues
  }

  let totalBytes = 0;
  const storageKeys: ReaStorageKeyInspection[] = [];

  for (const key of Array.from(allBrowserKeys)) {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      raw = null;
    }

    if (raw === null) {
      storageKeys.push({
        key,
        present: false,
        bytes: 0,
        itemCount: 0,
        sampleKeys: [],
        parsedPreview: null,
      });
      continue;
    }

    const bytes = new Blob([raw]).size;
    totalBytes += bytes;

    let parsed: any = raw;
    let itemCount = 1;
    let sampleKeys: string[] = [];

    try {
      parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        itemCount = parsed.length;
        if (parsed[0] && typeof parsed[0] === 'object') {
          sampleKeys = Object.keys(parsed[0]).slice(0, 12);
        }
      } else if (parsed && typeof parsed === 'object') {
        sampleKeys = Object.keys(parsed).slice(0, 12);
        itemCount = sampleKeys.length;
      }
    } catch {
      // plain string value (e.g. theme)
    }

    storageKeys.push({
      key,
      present: true,
      bytes,
      itemCount,
      sampleKeys,
      parsedPreview: parsed,
    });
  }

  // Correlate React runtime objects against firebase-blueprint.json boundaries
  const driftFindings: ReaSchemaDriftFinding[] = [];
  let totalMessages = 0;
  let totalAttachments = 0;

  for (const t of params.threads) {
    totalMessages += t.messages.length;
    if ((t.title || '').length > BLUEPRINT_LIMITS.Thread.title) {
      driftFindings.push({
        entity: 'Thread',
        recordId: t.id,
        field: 'title',
        actualLength: t.title.length,
        maxLength: BLUEPRINT_LIMITS.Thread.title,
        severity: 'medium',
        note: 'Exceeds Firestore blueprint maxLength; firestoreSync clamps to 200 chars on cloud write.',
      });
    }
    for (const m of t.messages) {
      totalAttachments += m.attachments?.length || 0;
      if ((m.content || '').length > BLUEPRINT_LIMITS.ChatMessage.content) {
        driftFindings.push({
          entity: 'ChatMessage',
          recordId: m.id,
          field: 'content',
          actualLength: m.content.length,
          maxLength: BLUEPRINT_LIMITS.ChatMessage.content,
          severity: 'high',
          note: 'Message exceeds 100,000 char Firestore rule ceiling and will be truncated on cloud sync.',
        });
      }
    }
  }

  for (const et of params.customEts) {
    if ((et.instructions || '').length > BLUEPRINT_LIMITS.CustomET.instructions) {
      driftFindings.push({
        entity: 'CustomET',
        recordId: et.id,
        field: 'instructions',
        actualLength: et.instructions.length,
        maxLength: BLUEPRINT_LIMITS.CustomET.instructions,
        severity: 'high',
        note: 'Custom ET instructions exceed 25,000 char limit in firestore.rules.',
      });
    }
    const combinedKnowledgeLen = (et.files || []).reduce((acc, f) => acc + (f.textContent?.length || 0), 0);
    if (combinedKnowledgeLen > BLUEPRINT_LIMITS.CustomET.knowledgeText) {
      driftFindings.push({
        entity: 'CustomET',
        recordId: et.id,
        field: 'knowledgeText',
        actualLength: combinedKnowledgeLen,
        maxLength: BLUEPRINT_LIMITS.CustomET.knowledgeText,
        severity: 'medium',
        note: 'Combined knowledge files exceed 150,000 chars and will be truncated in Firestore.',
      });
    }
  }

  for (const mem of params.memoryItems) {
    if ((mem.content || '').length > BLUEPRINT_LIMITS.MemoryItem.content) {
      driftFindings.push({
        entity: 'MemoryItem',
        recordId: mem.id,
        field: 'content',
        actualLength: mem.content.length,
        maxLength: BLUEPRINT_LIMITS.MemoryItem.content,
        severity: 'medium',
        note: 'Memory item exceeds 2,000 char limit.',
      });
    }
  }

  const normalizedResult = {
    storage_keys: storageKeys,
    total_local_storage_bytes: totalBytes,
    memory_state_counts: {
      threads: params.threads.length,
      messages: totalMessages,
      customEts: params.customEts.length,
      memoryItems: params.memoryItems.length,
      totalAttachments,
    },
    schema_drift_findings: driftFindings,
    active_session: {
      theme: params.theme,
      activeEtId: params.activeEtId,
      cloudSyncActive: Boolean(params.userEmail),
      userEmailRedacted: params.userEmail
        ? params.userEmail.replace(/(^.).*(@.*$)/, '$1***$2')
        : null,
    },
  };

  return {
    evidence_id: computeCanonicalId('ev', normalizedResult),
    operation: 'inspect_browser_storage_and_state',
    analysis_profile: {
      engine: 'chatet-rea-inspector',
      mode: 'live_browser_state_and_storage',
      reference_repo: 'https://github.com/morluto/rea',
    },
    coverage: {
      scope: 'browser-storage',
      status: 'complete',
      examined_items: storageKeys.filter((s) => s.present).length,
      total_targeted: storageKeys.length,
    },
    limitations: [
      'Inspects browser localStorage and active React memory state only; does not dump unmounted IndexedDB shards outside ChatET keys.',
      'User email address is redacted before Evidence serialization.',
    ],
    normalized_result: normalizedResult,
    raw_result: null,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================================
// Live Fetch / SSE Network Capture Observer (Modeled on REA webNetworkCapture)
// ============================================================================

const capturedEvents: ReaNetworkCaptureEntry[] = [];
const captureListeners = new Set<() => void>();
let originalFetch: typeof window.fetch | null = null;
let isObserverInstalled = false;

function notifyCaptureListeners() {
  captureListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber error
    }
  });
}

function redactHeaders(headersInit?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headersInit) return result;
  try {
    const h = new Headers(headersInit);
    h.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (
        lower.includes('auth') ||
        lower.includes('key') ||
        lower.includes('token') ||
        lower.includes('cookie')
      ) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = value;
      }
    });
  } catch {
    // ignore malformed headers
  }
  return result;
}

export function subscribeReaNetworkCaptures(listener: () => void): () => void {
  captureListeners.add(listener);
  return () => {
    captureListeners.delete(listener);
  };
}

export function getCapturedNetworkEvents(): ReaNetworkCaptureEntry[] {
  return [...capturedEvents];
}

export function clearCapturedNetworkEvents(): void {
  capturedEvents.length = 0;
  notifyCaptureListeners();
}

export function isReaNetworkObserverActive(): boolean {
  return isObserverInstalled;
}

export function installReaNetworkObserver(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function' || isObserverInstalled) return;

  const ownDescriptor = Object.getOwnPropertyDescriptor(window, 'fetch');
  if (ownDescriptor && ownDescriptor.configurable === false && !ownDescriptor.writable) {
    return;
  }

  const boundOriginalFetch = window.fetch.bind(window);
  originalFetch = boundOriginalFetch;

  const interceptedFetch: typeof window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    // Only capture app API calls & external model/media fetches, avoid noisy Vite HMR internal assets
    const shouldCapture =
      urlStr.includes('/api/') ||
      urlStr.includes('generativelanguage.googleapis.com') ||
      urlStr.includes('firestore.googleapis.com');

    if (!shouldCapture || urlStr.includes('/api/rea/')) {
      return originalFetch!(input, init);
    }

    const start = performance.now();
    const method = (init?.method || (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET') || 'GET').toUpperCase();
    let reqKeys: string[] = [];
    let reqBytes = 0;

    if (typeof init?.body === 'string') {
      reqBytes = init.body.length;
      try {
        const parsedReq = JSON.parse(init.body);
        if (parsedReq && typeof parsedReq === 'object') {
          reqKeys = Object.keys(parsedReq).slice(0, 14);
        }
      } catch {
        reqKeys = ['raw-text'];
      }
    }

    const entryId = `cap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const redactedHeaders = redactHeaders(init?.headers);

    try {
      const response = await originalFetch!(input, init);
      const durationMs = Math.round(performance.now() - start);
      const contentType = response.headers.get('content-type') || '';
      const isStreaming = contentType.includes('text/event-stream');

      let preview = '';
      if (isStreaming) {
        preview = `[SSE Stream opened — status ${response.status}, content-type: ${contentType}]`;
      } else {
        try {
          const clone = response.clone();
          const text = await clone.text();
          preview = text.slice(0, 480) + (text.length > 480 ? '... [truncated preview]' : '');
        } catch {
          preview = `[Binary/unreadable response — status ${response.status}]`;
        }
      }

      capturedEvents.unshift({
        id: entryId,
        method,
        url: urlStr.replace(/key=[^&]+/gi, 'key=[REDACTED]'),
        status: response.status,
        ok: response.ok,
        durationMs,
        startedAt: new Date().toISOString(),
        isStreaming,
        requestPayloadKeys: reqKeys,
        requestBytes: reqBytes,
        responsePreview: preview,
        redactedHeaders,
      });

      if (capturedEvents.length > MAX_CAPTURE_BUFFER) {
        capturedEvents.length = MAX_CAPTURE_BUFFER;
      }
      notifyCaptureListeners();

      return response;
    } catch (err: any) {
      const durationMs = Math.round(performance.now() - start);
      capturedEvents.unshift({
        id: entryId,
        method,
        url: urlStr.replace(/key=[^&]+/gi, 'key=[REDACTED]'),
        status: null,
        ok: false,
        durationMs,
        startedAt: new Date().toISOString(),
        isStreaming: false,
        requestPayloadKeys: reqKeys,
        requestBytes: reqBytes,
        responsePreview: '',
        redactedHeaders,
        error: err?.message || 'Network request failed',
      });
      if (capturedEvents.length > MAX_CAPTURE_BUFFER) {
        capturedEvents.length = MAX_CAPTURE_BUFFER;
      }
      notifyCaptureListeners();
      throw err;
    }
  };

  try {
    Object.defineProperty(window, 'fetch', {
      value: interceptedFetch,
      writable: true,
      configurable: true,
    });
    isObserverInstalled = true;
  } catch {
    originalFetch = null;
    isObserverInstalled = false;
  }
}

export function buildNetworkCaptureEvidence(): ReaEvidenceRecord<{
  capture_count: number;
  captures: ReaNetworkCaptureEntry[];
}> {
  const captures = getCapturedNetworkEvents();
  const normalizedResult = {
    capture_count: captures.length,
    captures,
  };
  return {
    evidence_id: computeCanonicalId('ev', normalizedResult),
    operation: 'observe_web_session_captures',
    analysis_profile: {
      engine: 'chatet-rea-inspector',
      mode: 'passive_runtime_network_observer',
      reference_repo: 'https://github.com/morluto/rea',
    },
    coverage: {
      scope: 'runtime-network',
      status: captures.length > 0 ? 'complete' : 'partial',
      examined_items: captures.length,
      total_targeted: captures.length,
    },
    limitations: [
      'Captures fetch/SSE traffic initiated after REA Runtime Observer attachment.',
      'Headers matching authorization/token/key/cookie and query key parameters are automatically redacted.',
      'SSE response streams record handshake status without buffering infinite stream chunks in memory.',
    ],
    normalized_result: normalizedResult,
    raw_result: null,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================================
// Residual Unknowns Ledger (Modeled on REA residualUnknown.ts)
// ============================================================================

const DEFAULT_UNKNOWNS: ReaResidualUnknown[] = [
  {
    unknown_id: computeCanonicalId('unk', { domain: 'cloud-sync', q: 'Are all localStorage threads synced with Firestore?' }),
    revision: 1,
    question: 'Do any localStorage threads or Custom ETs contain fields exceeding Firestore security rules caps?',
    domain: 'data-integrity',
    severity: 'medium',
    status: 'open',
    supporting_evidence_ids: [],
    contradicting_evidence_ids: [],
    updatedAt: Date.now() - 1000 * 60 * 30,
  },
  {
    unknown_id: computeCanonicalId('unk', { domain: 'runtime-api', q: 'SSE fallback path verification' }),
    revision: 1,
    question: 'Under server 503 or missing server key, does client fallback trigger cleanly within SLA?',
    domain: 'runtime-network',
    severity: 'high',
    status: 'investigating',
    supporting_evidence_ids: [],
    contradicting_evidence_ids: [],
    updatedAt: Date.now() - 1000 * 60 * 15,
  },
];

export function getResidualUnknowns(): ReaResidualUnknown[] {
  try {
    const raw = localStorage.getItem(REA_UNKNOWNS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_UNKNOWNS;
}

export function saveResidualUnknowns(items: ReaResidualUnknown[]): void {
  try {
    localStorage.setItem(REA_UNKNOWNS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function buildPortableEvidenceBundle(params: {
  staticAppEvidence: ReaEvidenceRecord | null;
  storageEvidence: ReaEvidenceRecord | null;
  networkEvidence: ReaEvidenceRecord | null;
  unknowns: ReaResidualUnknown[];
}) {
  const records: ReaEvidenceRecord[] = [];
  if (params.staticAppEvidence) records.push(params.staticAppEvidence);
  if (params.storageEvidence) records.push(params.storageEvidence);
  if (params.networkEvidence) records.push(params.networkEvidence);

  const bundlePayload = {
    bundle_version: 'chatet-rea-1.0',
    reference_architecture: 'https://github.com/morluto/rea',
    exported_at: new Date().toISOString(),
    retained_records: records,
    feature_traces: CHATET_FEATURE_TRACES,
    residual_unknowns: params.unknowns,
  };

  return {
    bundle_id: computeCanonicalId('ev', bundlePayload),
    ...bundlePayload,
  };
}
