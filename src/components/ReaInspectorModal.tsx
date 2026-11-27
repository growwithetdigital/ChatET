import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Search,
  Database,
  Activity,
  ShieldAlert,
  ShieldCheck,
  Download,
  RefreshCw,
  Copy,
  Check,
  Send,
  Layers,
  GitBranch,
  HelpCircle,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Terminal,
  FileCode2,
  BookMarked,
  Sparkles,
  PenLine,
} from 'lucide-react';
import { CustomET, MemoryItem, Thread } from '../types';
import { REAP_CURATED_PROMPTS, REAP_WRITING_RULES } from '../data/reaPrompts';
import {
  CHATET_FEATURE_TRACES,
  ReaEvidenceRecord,
  ReaNetworkCaptureEntry,
  ReaResidualUnknown,
  buildNetworkCaptureEvidence,
  buildPortableEvidenceBundle,
  clearCapturedNetworkEvents,
  computeCanonicalId,
  getCapturedNetworkEvents,
  getResidualUnknowns,
  inspectRuntimeBrowserData,
  isReaNetworkObserverActive,
  saveResidualUnknowns,
  subscribeReaNetworkCaptures,
} from '../utils/reaEngine';

interface ReaInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  threads: Thread[];
  customEts: CustomET[];
  memoryItems: MemoryItem[];
  theme: 'dark' | 'light';
  activeEtId: string | null;
  userEmail?: string | null;
  onSendEvidenceToChat: (promptText: string) => void;
  onLoadPromptToChat?: (promptText: string) => void;
}

type InspectorTab = 'anatomy' | 'storage' | 'network' | 'trace_unknowns' | 'prompts';

export const ReaInspectorModal: React.FC<ReaInspectorModalProps> = ({
  isOpen,
  onClose,
  threads,
  customEts,
  memoryItems,
  theme,
  activeEtId,
  userEmail,
  onSendEvidenceToChat,
  onLoadPromptToChat,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('anatomy');
  const [reapTargetApp, setReapTargetApp] = useState('ChatET');
  const [reapTargetFeature, setReapTargetFeature] = useState('/api/chat/stream -> localStorage -> Firestore');
  const [staticEvidence, setStaticEvidence] = useState<ReaEvidenceRecord | null>(null);
  const [isLoadingStatic, setIsLoadingStatic] = useState(false);
  const [staticError, setStaticError] = useState<string | null>(null);

  const [storageEvidence, setStorageEvidence] = useState<ReturnType<typeof inspectRuntimeBrowserData> | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>('eric_ai_threads_v1');

  const [captures, setCaptures] = useState<ReaNetworkCaptureEntry[]>(getCapturedNetworkEvents);
  const [selectedCaptureId, setSelectedCaptureId] = useState<string | null>(null);

  const [unknowns, setUnknowns] = useState<ReaResidualUnknown[]>(getResidualUnknowns);
  const [newUnknownQuestion, setNewUnknownQuestion] = useState('');
  const [newUnknownDomain, setNewUnknownDomain] = useState('data-integrity');
  const [newUnknownSeverity, setNewUnknownSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');

  const runStaticInspection = useCallback(async () => {
    setIsLoadingStatic(true);
    setStaticError(null);
    try {
      const res = await fetch('/api/rea/inspect-app');
      if (!res.ok) {
        throw new Error(`Inspection server responded ${res.status}`);
      }
      const data: ReaEvidenceRecord = await res.json();
      setStaticEvidence(data);
    } catch (err: any) {
      setStaticError(err?.message || 'Unable to inspect server artifacts.');
    } finally {
      setIsLoadingStatic(false);
    }
  }, []);

  const refreshBrowserStorage = useCallback(() => {
    const ev = inspectRuntimeBrowserData({
      threads,
      customEts,
      memoryItems,
      theme,
      activeEtId,
      userEmail,
    });
    setStorageEvidence(ev);
  }, [threads, customEts, memoryItems, theme, activeEtId, userEmail]);

  useEffect(() => {
    if (!isOpen) return;
    if (!staticEvidence) {
      runStaticInspection();
    }
    refreshBrowserStorage();
    setCaptures(getCapturedNetworkEvents());
    const unsub = subscribeReaNetworkCaptures(() => {
      setCaptures(getCapturedNetworkEvents());
    });
    return () => unsub();
  }, [isOpen, staticEvidence, runStaticInspection, refreshBrowserStorage]);

  useEffect(() => {
    saveResidualUnknowns(unknowns);
  }, [unknowns]);

  if (!isOpen) return null;

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadJson = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportBundle = () => {
    const networkEv = buildNetworkCaptureEvidence();
    const bundle = buildPortableEvidenceBundle({
      staticAppEvidence: staticEvidence,
      storageEvidence,
      networkEvidence: networkEv,
      unknowns,
    });
    handleDownloadJson(`chatet-rea-evidence-bundle-${new Date().toISOString().slice(0, 10)}.json`, bundle);
  };

  const handleAddUnknown = () => {
    const q = newUnknownQuestion.trim();
    if (!q) return;
    const linkedEvIds: string[] = [];
    if (staticEvidence?.evidence_id) linkedEvIds.push(staticEvidence.evidence_id);
    if (storageEvidence?.evidence_id) linkedEvIds.push(storageEvidence.evidence_id);

    const item: ReaResidualUnknown = {
      unknown_id: computeCanonicalId('unk', { domain: newUnknownDomain, question: q }),
      revision: 1,
      question: q,
      domain: newUnknownDomain,
      severity: newUnknownSeverity,
      status: 'open',
      supporting_evidence_ids: linkedEvIds,
      contradicting_evidence_ids: [],
      updatedAt: Date.now(),
    };
    setUnknowns((prev) => [item, ...prev]);
    setNewUnknownQuestion('');
  };

  const handleCycleUnknownStatus = (unknownId: string) => {
    const order: ReaResidualUnknown['status'][] = ['open', 'investigating', 'resolved', 'contradicted'];
    setUnknowns((prev) =>
      prev.map((u) => {
        if (u.unknown_id !== unknownId) return u;
        const nextIdx = (order.indexOf(u.status) + 1) % order.length;
        return {
          ...u,
          status: order[nextIdx],
          revision: u.revision + 1,
          updatedAt: Date.now(),
        };
      })
    );
  };

  const handleSendSliceToChat = (title: string, evidencePayload: unknown) => {
    const jsonPreview = JSON.stringify(evidencePayload, null, 2).slice(0, 12000);
    const prompt = `Run an REA (Reverse Engineer Anything) audit on this retained ChatET Evidence slice ("${title}"). Separate strict **Observations**, **Inferences**, and **Residual Unknowns**, cite the exact \`evidence_id\`, and pinpoint any schema drift, latency bottlenecks, or reverse-engineering insights:\n\n\`\`\`json\n${jsonPreview}\n\`\`\``;
    onClose();
    onSendEvidenceToChat(prompt);
  };

  const selectedCapture = captures.find((c) => c.id === selectedCaptureId) || captures[0] || null;
  const staticData = staticEvidence?.normalized_result;
  const storageData = storageEvidence?.normalized_result;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-6xl h-[90vh] flex flex-col rounded-2xl bg-[#0a101a] border border-slate-800 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/90 bg-[#0d1522] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 border border-cyan-500/40 flex items-center justify-center">
              <Terminal className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold font-heading text-white tracking-tight">
                  REA Data & Architecture Inspector
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/90 text-cyan-300 border border-cyan-700/50">
                  morluto/rea pattern
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Evidence-backed static artifact inspection, live storage extraction, runtime capture &amp; residual unknowns
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportBundle}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="Export authenticated JSON Evidence Bundle with all inspected records & unknowns"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Evidence Bundle</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Close Inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2.5 border-b border-slate-800/80 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              onClick={() => setActiveTab('anatomy')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'anatomy'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>1. App Anatomy &amp; Exposure</span>
            </button>

            <button
              onClick={() => {
                refreshBrowserStorage();
                setActiveTab('storage');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'storage'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>2. Live Storage &amp; Schema</span>
            </button>

            <button
              onClick={() => setActiveTab('network')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'network'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>3. Network &amp; SSE Captures ({captures.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('trace_unknowns')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'trace_unknowns'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>4. Feature Trace &amp; Unknowns ({unknowns.filter((u) => u.status !== 'resolved').length})</span>
            </button>

            <button
              onClick={() => setActiveTab('prompts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'prompts'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>5. REA Prompts ({REAP_CURATED_PROMPTS.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter evidence / routes..."
              className="w-full pl-8 pr-3 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* TAB 1: APP ANATOMY & EXPOSURE */}
          {activeTab === 'anatomy' && (
            <div className="space-y-5">
              {/* Evidence Header Card */}
              <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                      Static Artifact Evidence
                    </span>
                    {staticEvidence && (
                      <button
                        onClick={() => handleCopy('static-ev', staticEvidence.evidence_id)}
                        className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-emerald-300 flex items-center gap-1 hover:border-cyan-500"
                      >
                        <span>{staticEvidence.evidence_id}</span>
                        {copiedId === 'static-ev' ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Coverage:{' '}
                    <span className="text-slate-200 font-mono">
                      {staticEvidence
                        ? `${staticEvidence.coverage.scope} (${staticEvidence.coverage.status}, ${staticEvidence.coverage.examined_items}/${staticEvidence.coverage.total_targeted} artifacts)`
                        : 'Pending'}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={runStaticInspection}
                    disabled={isLoadingStatic}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStatic ? 'animate-spin' : ''}`} />
                    <span>Re-Inspect Artifacts</span>
                  </button>
                  {staticEvidence && (
                    <button
                      onClick={() => handleSendSliceToChat('App Anatomy & Exposure', staticEvidence)}
                      className="px-3 py-1.5 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/50 text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Ask ChatET to Audit</span>
                    </button>
                  )}
                </div>
              </div>

              {staticError && (
                <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-700/50 text-xs text-rose-300">
                  {staticError}
                </div>
              )}

              {staticData && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Artifact Inventory */}
                  <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                      <Layers className="w-4 h-4 text-cyan-400" />
                      <span>Artifact Inventory &amp; SHA-256 Digests</span>
                    </h3>
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {(staticData.artifact_inventory || [])
                        .filter(
                          (f: any) =>
                            !searchFilter ||
                            f.path.toLowerCase().includes(searchFilter.toLowerCase()) ||
                            f.role.toLowerCase().includes(searchFilter.toLowerCase())
                        )
                        .map((file: any) => (
                          <div
                            key={file.path}
                            className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-slate-200 truncate">{file.path}</div>
                              <div className="text-[11px] text-slate-500">
                                {file.role} · {file.bytes.toLocaleString()} bytes
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-900/60 shrink-0">
                              {file.sha256 ? file.sha256.slice(0, 12) : 'missing'}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Discovered Express API Routes & Exposure Checks */}
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        Extracted API Endpoints ({staticData.api_routes?.length || 0})
                      </h3>
                      <div className="space-y-1.5">
                        {(staticData.api_routes || [])
                          .filter(
                            (r: any) =>
                              !searchFilter || r.path.toLowerCase().includes(searchFilter.toLowerCase())
                          )
                          .map((route: any, idx: number) => (
                            <div
                              key={`${route.method}-${route.path}-${idx}`}
                              className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800/80 flex items-center justify-between text-xs font-mono"
                            >
                              <span className="text-slate-200">{route.path}</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded ${
                                  route.method === 'POST'
                                    ? 'bg-amber-950 text-amber-300 border border-amber-700/40'
                                    : 'bg-emerald-950 text-emerald-300 border border-emerald-700/40'
                                }`}
                              >
                                {route.method}
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>Release Exposure Checks (REA Pattern)</span>
                      </h3>
                      <div className="space-y-2">
                        {(staticData.release_exposure_checks || []).map((chk: any) => (
                          <div
                            key={chk.id}
                            className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/80 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-slate-200">{chk.id}</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                                  chk.status === 'exposed'
                                    ? 'bg-rose-950 text-rose-300 border border-rose-700/50'
                                    : 'bg-emerald-950 text-emerald-300 border border-emerald-700/40'
                                }`}
                              >
                                {chk.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 leading-relaxed">{chk.finding}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Declared Limitations (Epistemic Discipline) */}
              {staticEvidence?.limitations && (
                <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-800/40 text-xs space-y-1">
                  <div className="font-semibold text-amber-300">Declared Evidence Limitations:</div>
                  <ul className="list-disc list-inside text-slate-400 space-y-0.5 text-[11px]">
                    {staticEvidence.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE STORAGE & SCHEMA */}
          {activeTab === 'storage' && storageData && (
            <div className="space-y-5">
              {/* Summary Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[11px] text-slate-400">localStorage Footprint</div>
                  <div className="text-base font-bold font-mono text-cyan-300 mt-0.5">
                    {(storageData.total_local_storage_bytes / 1024).toFixed(1)} KB
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Threads / Messages</div>
                  <div className="text-base font-bold font-mono text-white mt-0.5">
                    {storageData.memory_state_counts.threads} / {storageData.memory_state_counts.messages}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Custom ETs</div>
                  <div className="text-base font-bold font-mono text-white mt-0.5">
                    {storageData.memory_state_counts.customEts}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Memory Items</div>
                  <div className="text-base font-bold font-mono text-white mt-0.5">
                    {storageData.memory_state_counts.memoryItems}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Schema Drift Alerts</div>
                  <div
                    className={`text-base font-bold font-mono mt-0.5 ${
                      storageData.schema_drift_findings.length > 0 ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {storageData.schema_drift_findings.length}
                  </div>
                </div>
              </div>

              {/* Schema Drift Alert Section */}
              {storageData.schema_drift_findings.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-700/50 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Blueprint Constraint Drift Detected (vs firebase-blueprint.json)</span>
                  </div>
                  <div className="space-y-1.5">
                    {storageData.schema_drift_findings.map((d, idx) => (
                      <div key={idx} className="text-xs text-slate-300 bg-slate-950/70 p-2 rounded-lg border border-amber-900/40">
                        <span className="font-mono text-amber-300">
                          {d.entity}.{d.field}
                        </span>{' '}
                        ({d.recordId}): {d.actualLength.toLocaleString()} / {d.maxLength.toLocaleString()} chars — {d.note}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Raw Browser Storage Keys Reverse-Engineered */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Reverse-Engineered Browser Storage Keys
                    </h3>
                    <span className="text-[11px] font-mono text-emerald-300 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                      {storageEvidence?.evidence_id}
                    </span>
                  </div>
                  <button
                    onClick={() => handleSendSliceToChat('Live Browser Storage & Schema Drift', storageEvidence)}
                    className="px-3 py-1.5 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/50 text-xs font-medium flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Analyze Storage in ChatET</span>
                  </button>
                </div>

                {storageData.storage_keys
                  .filter(
                    (k) =>
                      !searchFilter ||
                      k.key.toLowerCase().includes(searchFilter.toLowerCase()) ||
                      k.sampleKeys.some((sk) => sk.toLowerCase().includes(searchFilter.toLowerCase()))
                  )
                  .map((item) => {
                    const isExpanded = expandedKey === item.key;
                    return (
                      <div
                        key={item.key}
                        className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden"
                      >
                        <div
                          onClick={() => setExpandedKey(isExpanded ? null : item.key)}
                          className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-slate-900 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-cyan-400 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <span className="font-mono text-xs text-white truncate">{item.key}</span>
                            {!item.present && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                                empty / default
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-400 shrink-0">
                            <span>{item.itemCount} items</span>
                            <span className="font-mono text-cyan-300">
                              {(item.bytes / 1024).toFixed(2)} KB
                            </span>
                            {item.present && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadJson(`${item.key}.json`, item.parsedPreview);
                                }}
                                className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white"
                                title="Export this key as JSON"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-4 pb-4 pt-1 border-t border-slate-800/80 bg-slate-950/80 space-y-2">
                            {item.sampleKeys.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-2">
                                <span className="text-[10px] text-slate-500 uppercase font-semibold mr-1">
                                  Detected Fields:
                                </span>
                                {item.sampleKeys.map((sk) => (
                                  <span
                                    key={sk}
                                    className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-cyan-300"
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                            )}
                            <pre className="text-[11px] font-mono text-slate-300 bg-[#05080f] p-3 rounded-lg border border-slate-800/90 max-h-64 overflow-auto whitespace-pre-wrap break-all">
                              {item.present
                                ? JSON.stringify(item.parsedPreview, null, 2).slice(0, 6000)
                                : 'Key has not been written to localStorage yet (app is serving built-in defaults in React memory).'}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 3: RUNTIME NETWORK & SSE CAPTURES */}
          {activeTab === 'network' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isReaNetworkObserverActive() ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                      }`}
                    />
                    <span className="text-xs font-bold text-white">
                      REA Passive Network &amp; SSE Observer ({isReaNetworkObserverActive() ? 'Active' : 'Standby'})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Intercepts live ChatET API &amp; Firebase/Gemini traffic, automatically redacting tokens and keys.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => clearCapturedNetworkEvents()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                  >
                    Clear Buffer
                  </button>
                  <button
                    onClick={() => handleSendSliceToChat('Runtime Network Capture', buildNetworkCaptureEvidence())}
                    disabled={captures.length === 0}
                    className="px-3 py-1.5 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/50 text-xs font-medium flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Analyze Traffic in ChatET</span>
                  </button>
                </div>
              </div>

              {captures.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-slate-900/50 border border-slate-800/80 space-y-2">
                  <Activity className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-sm font-medium text-slate-300">No runtime API calls captured yet</p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Send a message in ChatET or trigger Video Studio generation, then reopen this tab to inspect request schemas, latency, and response previews.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {captures
                      .filter(
                        (c) =>
                          !searchFilter ||
                          c.url.toLowerCase().includes(searchFilter.toLowerCase()) ||
                          c.method.toLowerCase().includes(searchFilter.toLowerCase())
                      )
                      .map((c) => (
                        <button
                          key={c.id}
                          onClick={() => setSelectedCaptureId(c.id)}
                          className={`w-full text-left p-3 rounded-xl border transition-colors space-y-1 ${
                            selectedCapture?.id === c.id
                              ? 'bg-cyan-950/50 border-cyan-500/60'
                              : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-bold text-cyan-300">{c.method}</span>
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                                  c.ok
                                    ? 'bg-emerald-950 text-emerald-300'
                                    : 'bg-rose-950 text-rose-300'
                                }`}
                              >
                                {c.status ?? 'ERR'}
                              </span>
                              <span className="text-[11px] font-mono text-slate-400">{c.durationMs}ms</span>
                            </div>
                          </div>
                          <div className="text-xs font-mono text-slate-200 truncate">{c.url}</div>
                          <div className="text-[10px] text-slate-500">
                            {c.isStreaming ? 'SSE Stream' : 'JSON/Text'} · {c.requestBytes}B req
                          </div>
                        </button>
                      ))}
                  </div>

                  <div className="lg:col-span-7 p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3">
                    {selectedCapture && (
                      <>
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                          <span className="font-mono text-xs text-cyan-300 break-all">
                            {selectedCapture.method} {selectedCapture.url}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 shrink-0 ml-2">
                            {selectedCapture.durationMs}ms
                          </span>
                        </div>
                        <div className="text-xs space-y-1.5">
                          <div className="text-[11px] text-slate-400 font-semibold">Request Payload Keys:</div>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedCapture.requestPayloadKeys.length > 0 ? (
                              selectedCapture.requestPayloadKeys.map((k) => (
                                <span
                                  key={k}
                                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-200"
                                >
                                  {k}
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-slate-500">None / GET request</span>
                            )}
                          </div>
                        </div>
                        <div className="text-xs space-y-1.5">
                          <div className="text-[11px] text-slate-400 font-semibold">Response Preview:</div>
                          <pre className="text-[11px] font-mono text-slate-300 bg-[#05080f] p-3 rounded-lg border border-slate-800 max-h-56 overflow-auto whitespace-pre-wrap break-all">
                            {selectedCapture.error
                              ? `Error: ${selectedCapture.error}`
                              : selectedCapture.responsePreview || '[Empty response body]'}
                          </pre>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: FEATURE TRACE & RESIDUAL UNKNOWNS LEDGER */}
          {activeTab === 'trace_unknowns' && (
            <div className="space-y-6">
              {/* Feature Traces */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-cyan-400" />
                  <span>End-to-End Application Feature Traces (UI → Storage → API → Firestore)</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {CHATET_FEATURE_TRACES.map((ft) => (
                    <div
                      key={ft.id}
                      className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2 text-xs"
                    >
                      <div className="font-semibold text-white">{ft.name}</div>
                      <div className="space-y-1 text-[11px] font-mono">
                        <div>
                          <span className="text-slate-500">UI:</span>{' '}
                          <span className="text-cyan-300">{ft.uiEntry}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">State:</span>{' '}
                          <span className="text-slate-300">{ft.reactState}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">Local:</span>{' '}
                          <span className="text-amber-300">{ft.localStorageKey}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">API:</span>{' '}
                          <span className="text-emerald-300">{ft.apiEndpoint}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">Cloud:</span>{' '}
                          <span className="text-purple-300">{ft.firestoreCollection}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">{ft.notes}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Residual Unknowns Ledger */}
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-amber-400" />
                    <span>Residual Unknowns Ledger (unk_*)</span>
                  </h3>
                  <button
                    onClick={() => handleSendSliceToChat('Residual Unknowns Audit', unknowns)}
                    className="px-3 py-1.5 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/50 text-xs font-medium flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Investigate Unknowns with ChatET</span>
                  </button>
                </div>

                {/* Add New Unknown */}
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newUnknownQuestion}
                    onChange={(e) => setNewUnknownQuestion(e.target.value)}
                    placeholder="Record an unresolved reverse-engineering question..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                  <select
                    value={newUnknownDomain}
                    onChange={(e) => setNewUnknownDomain(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300"
                  >
                    <option value="data-integrity">data-integrity</option>
                    <option value="runtime-network">runtime-network</option>
                    <option value="security-rules">security-rules</option>
                    <option value="performance">performance</option>
                  </select>
                  <select
                    value={newUnknownSeverity}
                    onChange={(e) => setNewUnknownSeverity(e.target.value as any)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300"
                  >
                    <option value="low">low</option>
                    <option value="medium">medium</option>
                    <option value="high">high</option>
                    <option value="critical">critical</option>
                  </select>
                  <button
                    onClick={handleAddUnknown}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center justify-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Record Unknown</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {unknowns.map((unk) => (
                    <div
                      key={unk.unknown_id}
                      className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-amber-300 border border-slate-700">
                            {unk.unknown_id} (rev {unk.revision})
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{unk.domain}</span>
                          <span className="text-[10px] font-mono uppercase text-cyan-400">
                            {unk.severity}
                          </span>
                        </div>
                        <p className="text-xs text-slate-200">{unk.question}</p>
                        {unk.supporting_evidence_ids.length > 0 && (
                          <div className="text-[10px] font-mono text-slate-500">
                            Evidence links: {unk.supporting_evidence_ids.join(', ')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleCycleUnknownStatus(unk.unknown_id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                            unk.status === 'resolved'
                              ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/50'
                              : unk.status === 'investigating'
                              ? 'bg-cyan-950/70 text-cyan-300 border-cyan-700/50'
                              : unk.status === 'contradicted'
                              ? 'bg-rose-950/70 text-rose-300 border-rose-700/50'
                              : 'bg-amber-950/70 text-amber-300 border-amber-700/50'
                          }`}
                          title="Click to advance resolution status"
                        >
                          {unk.status}
                        </button>
                        <button
                          onClick={() =>
                            setUnknowns((prev) => prev.filter((item) => item.unknown_id !== unk.unknown_id))
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                          title="Delete Unknown"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: REAP CURATED PROMPTS (JoasASantos/REA-Prompts) */}
          {activeTab === 'prompts' && (
            <div className="space-y-5">
              {/* Target / Feature Live Binding Bar */}
              <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>REAP Playbook Injector (JoasASantos/REA-Prompts)</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Customize <code className="text-cyan-300">&lt;APPLICATION&gt;</code> and{' '}
                      <code className="text-cyan-300">&lt;FEATURE&gt;</code> below to bind all curated prompts before copying or running in ChatET.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Target &lt;APPLICATION&gt;
                    </label>
                    <input
                      type="text"
                      value={reapTargetApp}
                      onChange={(e) => setReapTargetApp(e.target.value)}
                      placeholder="e.g. ChatET, Electron app, Android APK..."
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Target &lt;FEATURE&gt;
                    </label>
                    <input
                      type="text"
                      value={reapTargetFeature}
                      onChange={(e) => setReapTargetFeature(e.target.value)}
                      placeholder="e.g. /api/chat/stream, auth token storage, IPC bridge..."
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
              </div>

              {/* 6 REAP Prompt-Writing Rules */}
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800/90 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  REAP Prompt-Writing Rules (Epistemic Guardrails)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {REAP_WRITING_RULES.map((r) => (
                    <div
                      key={r.number}
                      className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800/80 text-xs space-y-0.5"
                    >
                      <div className="font-semibold text-cyan-300">
                        {r.number}. {r.title}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{r.rule}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Prompt Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {REAP_CURATED_PROMPTS.filter(
                  (p) =>
                    !searchFilter ||
                    p.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
                    p.summary.toLowerCase().includes(searchFilter.toLowerCase()) ||
                    p.section.toLowerCase().includes(searchFilter.toLowerCase())
                ).map((item) => {
                  const boundPrompt = item.prompt
                    .replace(/<APPLICATION>/g, reapTargetApp.trim() || '<APPLICATION>')
                    .replace(/<FEATURE>/g, reapTargetFeature.trim() || '<FEATURE>');

                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/40 transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-cyan-400 font-semibold">
                            {item.section} · {item.badge}
                          </span>
                          <span className="text-slate-500 font-mono truncate">
                            {item.deliverable}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white leading-snug">{item.title}</h4>
                        <p className="text-xs text-slate-400 leading-relaxed">{item.summary}</p>
                        <pre className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/80 text-[11px] font-mono text-slate-300 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                          {boundPrompt}
                        </pre>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/70 gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleCopy(item.id, boundPrompt)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 transition-colors"
                            title="Copy prompt"
                          >
                            {copiedId === item.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          {onLoadPromptToChat && (
                            <button
                              onClick={() => {
                                onClose();
                                onLoadPromptToChat(boundPrompt);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 transition-colors"
                              title="Load into chat box to edit or attach files"
                            >
                              <PenLine className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                        </div>

                        <button
                          onClick={() => {
                            onClose();
                            onSendEvidenceToChat(boundPrompt);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Run in ChatET</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
