import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Send,
  Square,
  Plus,
  Paperclip,
  FileUp,
  Mic,
  Radio,
  Globe,
  Sun,
  Moon,
  BookOpen,
  LayoutGrid,
  ChevronDown,
  Layers,
  Wand2,
  Film,
  Terminal,
  Brain,
  Download,
  Sparkles,
  ArrowLeft,
  SlidersHorizontal,
  GitFork,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import {
  Message,
  Thread,
  FocusAreaId,
  FileAttachment,
  CustomET,
  MemoryItem,
  GroundingSource,
  SamplingValves,
  ArtifactItem,
  MessageAlternative,
  ArenaModelId,
  ArenaModelOption,
  ClaimAuditResult,
} from './types';
import {
  getArenaModelOption,
  getCustomOpenLlmModels,
  saveCustomOpenLlmModel,
  deleteCustomOpenLlmModel,
} from './data/arenaModels';
import { ArenaModelSelector, ProviderAvailability } from './components/ArenaModelSelector';
import { TAILORED_PROMPTS } from './data/constants';
import { ChatMessage } from './components/ChatMessage';
import { SidebarThreads, WorkspaceTab } from './components/SidebarThreads';
import { FileAttachmentBar } from './components/FileAttachmentBar';
import { ImageStudioModal } from './components/ImageStudioModal';
import { VideoStudioModal } from './components/VideoStudioModal';
import { ReaInspectorModal } from './components/ReaInspectorModal';
import { CustomEtModal } from './components/CustomEtModal';
import { CustomEtSelector } from './components/CustomEtSelector';
import { renderImageViaBrowserDiffusion } from './utils/clientImageRenderer';
import { MemoryBankModal } from './components/MemoryBankModal';
import { VoiceAdvisorModal } from './components/VoiceAdvisorModal';
import { PromptLibraryView, PROMPT_LIBRARY_ITEMS } from './components/PromptLibraryView';
import { CustomEtsView } from './components/CustomEtsView';
import { ArtifactPanel } from './components/ArtifactPanel';
import { ValvesModal, DEFAULT_SAMPLING_VALVES } from './components/ValvesModal';
import { installReaNetworkObserver } from './utils/reaEngine';
import {
  getCustomETs,
  saveCustomETs,
  getMemoryItems,
  saveMemoryItems,
  DEFAULT_CUSTOM_ETS,
  DEFAULT_MEMORY_ITEMS,
} from './utils/storage';
import {
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  signOutUser,
  User,
} from './firebase';
import {
  subscribeToUserVault,
  saveThreadToFirestore,
  deleteThreadFromFirestore,
  saveMessageToFirestore,
  saveCustomEtToFirestore,
  deleteCustomEtFromFirestore,
  saveMemoryToFirestore,
  deleteMemoryFromFirestore,
} from './utils/firestoreSync';
import { streamChatDirectFallback, getLivePacificTimeString } from './utils/clientGeminiFallback';

const STORAGE_KEY = 'eric_ai_threads_v1';
const THEME_STORAGE_KEY = 'chat_et_theme_v1';
const VALVES_STORAGE_KEY = 'chat_et_valves_v1';
const MODEL_STORAGE_KEY = 'chat_et_arena_model_v1';

export default function App() {
  // Light / Dark Theme state
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Active Workspace Tab ('chat' | 'prompts' | 'custom_ets')
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');

  const [threads, setThreads] = useState<Thread[]>(() => {
    const freshCoreThread: Thread = {
      id: `thread-${Date.now()}`,
      title: 'New ChatET Session',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      focusArea: 'all',
      messages: [],
    };
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Reuse an existing empty Core ChatET thread if already first, otherwise open a fresh Core prompt
          const first = parsed[0];
          if (first && (!first.messages || first.messages.length === 0) && !first.customEtId) {
            return [{ ...first, pinned: false }, ...parsed.slice(1)];
          }
          // Keep past sessions (including Custom ETs) in history while opening clean & ready for a new prompt
          const pruned = parsed.filter(
            (t: Thread) => (t.messages && t.messages.length > 0) || Boolean(t.customEtId)
          );
          return [freshCoreThread, ...pruned];
        }
      }
    } catch (e) {
      console.error('Failed to load threads from localStorage', e);
    }
    return [freshCoreThread];
  });

  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    return threads[0]?.id || `thread-${Date.now()}`;
  });
  const activeThreadIdRef = useRef<string>(activeThreadId);
  activeThreadIdRef.current = activeThreadId;

  // Custom ETs & Memory Bank state (Core ChatET is active on boot; Custom ETs open on demand)
  const [customEts, setCustomEts] = useState<CustomET[]>(getCustomETs);
  const [activeEtId, setActiveEtId] = useState<string | null>(null);
  const [memoryItems, setMemoryItems] = useState<MemoryItem[]>(getMemoryItems);

  // Firebase Auth state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const seededCloudRef = useRef(false);

  // Modals state
  const [isCustomEtModalOpen, setIsCustomEtModalOpen] = useState(false);
  const [editingCustomEt, setEditingCustomEt] = useState<CustomET | null>(null);
  const [isMemoryBankModalOpen, setIsMemoryBankModalOpen] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  // Open WebUI Valves, Artifact Canvas & Slash Palette state
  const [valves, setValves] = useState<SamplingValves>(() => {
    try {
      const saved = localStorage.getItem(VALVES_STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_SAMPLING_VALVES, ...JSON.parse(saved) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SAMPLING_VALVES;
  });
  const [valvesModalOpen, setValvesModalOpen] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<ArtifactItem | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(VALVES_STORAGE_KEY, JSON.stringify(valves));
    } catch {
      // ignore
    }
  }, [valves]);

  // Arena Model Selector & Verification State
  const [selectedModelId, setSelectedModelId] = useState<ArenaModelId>(() => {
    try {
      const saved = localStorage.getItem(MODEL_STORAGE_KEY);
      if (
        saved === 'auto' ||
        saved === 'flash-lite' ||
        saved === 'hydrogen-balanced' ||
        saved === 'hydrogen-deep' ||
        saved === 'hydrogen-verified'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'auto';
  });
  const [arenaMode, setArenaMode] = useState(false);
  const [arenaModelA, setArenaModelA] = useState<ArenaModelId>('chatgpt-4o');
  const [arenaModelB, setArenaModelB] = useState<ArenaModelId>('claude-sonnet-4');
  const [customOpenLlmModels, setCustomOpenLlmModels] = useState<ArenaModelOption[]>(() =>
    getCustomOpenLlmModels()
  );
  const [providerAvailability, setProviderAvailability] = useState<ProviderAvailability | undefined>(
    undefined
  );
  const [composerMode, setComposerMode] = useState<'chat' | 'image' | 'video'>('chat');
  const [chatAspectRatio, setChatAspectRatio] = useState<'16:9' | '1:1' | '4:3' | '9:16'>('16:9');

  useEffect(() => {
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, selectedModelId);
    } catch {
      // ignore
    }
  }, [selectedModelId]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.providers) {
          setProviderAvailability(data.providers);
        }
      })
      .catch(() => {
        // ignore offline check
      });
  }, []);

  // Chat & Grounding state
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [isDictating, setIsDictating] = useState(false);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Thinking lens lives behind the scenes automatically
  const [activeLens, setActiveLens] = useState<FocusAreaId>('all');
  const [imageStudioOpen, setImageStudioOpen] = useState(false);
  const [imageStudioPrompt, setImageStudioPrompt] = useState('');
  const [videoStudioOpen, setVideoStudioOpen] = useState(false);
  const [videoStudioPrompt, setVideoStudioPrompt] = useState('');
  const [videoReferenceImage, setVideoReferenceImage] = useState<string | null>(null);
  const [voiceScriptSeed, setVoiceScriptSeed] = useState('');
  const [reaInspectorOpen, setReaInspectorOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);

  const fileTriggerRef = useRef<(() => void) | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dictationRecRef = useRef<any>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const composerMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
      if (composerMenuRef.current && !composerMenuRef.current.contains(e.target as Node)) {
        setComposerMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        setComposerMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Install passive REA runtime network observer (modeled on morluto/rea)
  useEffect(() => {
    installReaNetworkObserver();
  }, []);

  // Track Firebase Authentication state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Attach Firestore real-time listeners once authenticated
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified) return;

    const unsubscribeVault = subscribeToUserVault(currentUser.uid, {
      onThreadsAndMessages: (threadsMeta, messagesByThread) => {
        if (threadsMeta.length === 0) {
          if (!seededCloudRef.current) {
            seededCloudRef.current = true;
            threads.forEach((t) => {
              saveThreadToFirestore(t).then(() => {
                t.messages.forEach((m) => saveMessageToFirestore(t.id, m));
              });
            });
            customEts.forEach((et) => saveCustomEtToFirestore(et));
            memoryItems.forEach((mem) => saveMemoryToFirestore(mem));
          }
          return;
        }

        setThreads((prev) => {
          const prevStreamingMap = new Map<string, Message[]>();
          prev.forEach((pt) => {
            if (pt.messages.some((m) => m.isStreaming)) {
              prevStreamingMap.set(pt.id, pt.messages);
            }
          });

          const merged: Thread[] = threadsMeta.map((meta) => {
            const activeStreamingMsgs = prevStreamingMap.get(meta.id);
            const cloudMsgs = messagesByThread[meta.id] || [];
            return {
              ...meta,
              messages: activeStreamingMsgs || cloudMsgs,
            };
          });

          // Keep the user's open fresh blank prompt session pinned at index 0 so cloud sync never pulls them into an old thread
          const currentActive = prev.find((pt) => pt.id === activeThreadIdRef.current);
          if (
            currentActive &&
            currentActive.messages.length === 0 &&
            !merged.some((m) => m.id === currentActive.id)
          ) {
            return [currentActive, ...merged];
          }

          return merged;
        });
      },
      onCustomEts: (cloudEts) => {
        if (cloudEts.length > 0) {
          const cloudIds = new Set(cloudEts.map((e) => e.id));
          const missingBuiltIns = DEFAULT_CUSTOM_ETS.filter((d) => !cloudIds.has(d.id));
          setCustomEts([...cloudEts, ...missingBuiltIns]);
        }
      },
      onMemories: (cloudMemories) => {
        if (cloudMemories.length > 0) {
          setMemoryItems(cloudMemories);
        } else if (DEFAULT_MEMORY_ITEMS.length > 0 && !seededCloudRef.current) {
          DEFAULT_MEMORY_ITEMS.forEach((m) => saveMemoryToFirestore(m));
        }
      },
    });

    return () => unsubscribeVault();
  }, [authReady, currentUser]);

  // Sync threads to local storage cache
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(threads));
    } catch (e) {
      console.error('Failed to save threads to localStorage', e);
    }
  }, [threads]);

  // Sync Custom ETs to local storage cache
  useEffect(() => {
    saveCustomETs(customEts);
  }, [customEts]);

  // Sync Memory items to local storage cache
  useEffect(() => {
    saveMemoryItems(memoryItems);
  }, [memoryItems]);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0];
  const activeCustomEt = customEts.find((et) => et.id === activeEtId);

  useEffect(() => {
    if (activeThread?.focusArea) {
      setActiveLens((activeThread.focusArea as FocusAreaId) || 'all');
    }
    if (activeThread?.customEtId !== undefined) {
      setActiveEtId(activeThread.customEtId || null);
    }
  }, [activeThreadId]);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (activeTab === 'chat') {
      scrollToBottom();
    }
  }, [activeThread?.messages, isStreaming, activeTab]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [input]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err: any) {
      console.error('Google Sign-In error:', err);
      setNoticeBanner('Sign-in was cancelled or blocked by popup settings.');
      setTimeout(() => setNoticeBanner(null), 4000);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
    } catch (err) {
      console.error('Sign-out error:', err);
    }
  };

  const handleNewThread = (etIdToUse?: string | null) => {
    const targetEtId = etIdToUse !== undefined ? etIdToUse : activeEtId;
    const targetEt = customEts.find((et) => et.id === targetEtId);

    const newThread: Thread = {
      id: `thread-${Date.now()}`,
      title: targetEt ? `${targetEt.name} Session` : 'New ChatET Session',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      focusArea: targetEt?.focusArea || 'all',
      customEtId: targetEtId || undefined,
      messages: [],
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newThread.id);
    setActiveLens(targetEt?.focusArea || 'all');
    setActiveTab('chat');
    saveThreadToFirestore(newThread);
  };

  const handleSelectEt = (etId: string | null) => {
    setActiveEtId(etId);
    const selectedEt = customEts.find((et) => et.id === etId);
    // Automatically set the behind-the-scenes lens from the Custom ET or default to 'all'
    setActiveLens(selectedEt?.focusArea || 'all');

    if (activeThread.messages.length === 0) {
      const updatedThread: Thread = {
        ...activeThread,
        customEtId: etId || undefined,
        title: selectedEt ? `${selectedEt.name} Session` : 'New ChatET Session',
        focusArea: selectedEt?.focusArea || 'all',
      };
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? updatedThread : t))
      );
      saveThreadToFirestore(updatedThread);
    }
  };

  const handleSaveCustomEt = (savedEt: CustomET) => {
    setCustomEts((prev) => {
      const idx = prev.findIndex((et) => et.id === savedEt.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = savedEt;
        return next;
      }
      return [savedEt, ...prev];
    });
    saveCustomEtToFirestore(savedEt);
    handleSelectEt(savedEt.id);
  };

  const handleDeleteCustomEt = (id: string) => {
    setCustomEts((prev) => prev.filter((et) => et.id !== id));
    deleteCustomEtFromFirestore(id);
    if (activeEtId === id) {
      setActiveEtId(null);
    }
  };

  const handleAddMemory = (newMem: Omit<MemoryItem, 'id' | 'createdAt'>) => {
    const item: MemoryItem = {
      id: `mem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: Date.now(),
      ...newMem,
    };
    setMemoryItems((prev) => [item, ...prev]);
    saveMemoryToFirestore(item);
  };

  const handleDeleteMemory = (id: string) => {
    setMemoryItems((prev) => prev.filter((m) => m.id !== id));
    deleteMemoryFromFirestore(id);
  };

  const handleMemoryDetected = (category: string, content: string) => {
    setMemoryItems((prev) => {
      if (prev.some((m) => m.content.toLowerCase().trim() === content.toLowerCase().trim())) {
        return prev;
      }
      const item: MemoryItem = {
        id: `mem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        category: (category as any) || 'personal',
        content: content.trim(),
        createdAt: Date.now(),
      };
      saveMemoryToFirestore(item);
      return [item, ...prev];
    });
  };

  const handleDeleteThread = (id: string) => {
    const target = threads.find((t) => t.id === id);
    const msgIds = target?.messages.map((m) => m.id) || [];
    deleteThreadFromFirestore(id, msgIds);

    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh: Thread = {
          id: `thread-${Date.now()}`,
          title: 'New ChatET Session',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          focusArea: 'all',
          messages: [],
        };
        setActiveThreadId(fresh.id);
        saveThreadToFirestore(fresh);
        return [fresh];
      }
      if (activeThreadId === id) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleTogglePin = (id: string) => {
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id === id) {
          const updated = { ...t, pinned: !t.pinned };
          saveThreadToFirestore(updated);
          return updated;
        }
        return t;
      })
    );
  };

  const handleStopStream = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  };

  const toggleQuickDictation = () => {
    if (isDictating) {
      if (dictationRecRef.current) {
        try {
          dictationRecRef.current.stop();
        } catch {
          // ignore
        }
        dictationRecRef.current = null;
      }
      setIsDictating(false);
      return;
    }

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setVoiceScriptSeed('');
      setIsVoiceModalOpen(true);
      return;
    }

    try {
      const rec = new SpeechRecognitionAPI();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';

      rec.onresult = (event: any) => {
        const spoken = event.results?.[0]?.[0]?.transcript || '';
        if (spoken) {
          setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
        }
      };

      rec.onend = () => {
        setIsDictating(false);
        dictationRecRef.current = null;
      };

      rec.onerror = () => {
        setIsDictating(false);
        dictationRecRef.current = null;
      };

      rec.start();
      dictationRecRef.current = rec;
      setIsDictating(true);
    } catch {
      setVoiceScriptSeed('');
      setIsVoiceModalOpen(true);
    }
  };

  const processFileList = async (files: FileList | File[]) => {
    const processed: FileAttachment[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 15 * 1024 * 1024) {
        setNoticeBanner(`File "${file.name}" exceeds 15MB limit.`);
        setTimeout(() => setNoticeBanner(null), 4000);
        continue;
      }
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      if (file.type.startsWith('image/')) {
        const base64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        processed.push({
          id,
          name: file.name,
          size: file.size,
          type: file.type,
          base64,
          previewUrl: base64,
        });
      } else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const base64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        processed.push({
          id,
          name: file.name,
          size: file.size,
          type: 'application/pdf',
          base64,
        });
      } else {
        const textContent = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsText(file);
        });
        processed.push({
          id,
          name: file.name,
          size: file.size,
          type: file.type || 'text/plain',
          textContent,
        });
      }
    }
    if (processed.length > 0) {
      setAttachments((prev) => [...prev, ...processed]);
    }
  };

  const detectChatMediaIntent = (text: string): 'chat' | 'image' | 'video' => {
    const trimmed = text.trim();
    if (/^\/(imagine|img|image)\b/i.test(trimmed)) return 'image';
    if (/^\/(animate|vid|video)\b/i.test(trimmed)) return 'video';
    if (composerMode !== 'chat') return composerMode;

    // Preserve text prompt generation requests (e.g. Budderfly Etsy POD prompt batches or TikTok scripts)
    if (
      /\b(image generation prompts?|prompt engineering|write .* prompts?|video script|tiktok script|reels script)\b/i.test(
        trimmed
      )
    ) {
      return 'chat';
    }

    if (
      /\b(generate|create|make|render|animate|turn .* into)\s+(an?\s+)?(short\s+|cinematic\s+|10s\s+|15s\s+)?(video|videos|clip|clips|animation|reel|movie)\b/i.test(
        trimmed
      ) ||
      /^(animate|video)\s*:/i.test(trimmed)
    ) {
      return 'video';
    }

    if (
      /\b(generate|create|make|draw|render|design|paint|illustrate|show me|produce)\s+(an?\s+)?(high[- ]res\s+|hd\s+|4k\s+|8k\s+)?(image|images|picture|pictures|pic|pics|photo|photos|artwork|illustration|mockup|portrait|poster|wallpaper|logo|visual)\b/i.test(
        trimmed
      ) ||
      /^(draw|render|imagine)\s*:/i.test(trimmed)
    ) {
      return 'image';
    }

    return 'chat';
  };

  const runSingleModelStream = async (params: {
    messagesHistory: Array<{ role: 'user' | 'model'; content: string; attachments?: FileAttachment[] }>;
    currentPrompt: string;
    focusArea: string;
    attachments: FileAttachment[];
    isVoiceMode: boolean;
    customEtPayload: any;
    memoryPayload: any[];
    samplingPayload: { temperature: number; topP: number; maxOutputTokens: number };
    modelId: ArenaModelId;
    signal: AbortSignal;
    onUpdate: (
      accumulated: string,
      sources?: GroundingSource[],
      meta?: { modelUsed?: string; modelLabel?: string; latencyMs?: number }
    ) => void;
  }) => {
    const startTs = Date.now();
    let accumulatedText = '';
    let latestSources: GroundingSource[] | undefined = undefined;
    const modelOption = getArenaModelOption(params.modelId, customOpenLlmModels);
    let resolvedMeta: { modelUsed?: string; modelLabel?: string; latencyMs?: number } = {
      modelLabel: modelOption.label,
    };

    let clientFallbackRequested = false;

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: params.messagesHistory,
          currentPrompt: params.currentPrompt,
          focusArea: params.focusArea,
          attachments: params.attachments,
          useWebSearch,
          isVoiceMode: params.isVoiceMode,
          customEt: params.customEtPayload,
          memoryItems: params.memoryPayload,
          samplingParams: params.samplingPayload,
          modelId: params.modelId,
          customModelSpec: modelOption,
          clientLocalTime: getLivePacificTimeString(),
        }),
        signal: params.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Server status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let sseError: string | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const lines = decoder.decode(value, { stream: true }).split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.replace('data: ', '').trim();
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.clientFallbackRequired) {
              clientFallbackRequested = true;
            }
            if (parsed.error || parsed.clientFallbackRequired) {
              sseError = parsed.error || 'SERVER_FALLBACK_REQUIRED';
            }
            if (parsed.text) accumulatedText += parsed.text;
            if (Array.isArray(parsed.sources) && parsed.sources.length > 0) {
              latestSources = parsed.sources;
            }
            if (parsed.modelUsed || parsed.modelLabel || parsed.latencyMs) {
              resolvedMeta = {
                modelUsed: parsed.modelUsed ?? resolvedMeta.modelUsed,
                modelLabel: parsed.modelLabel ?? resolvedMeta.modelLabel,
                latencyMs: parsed.latencyMs ?? resolvedMeta.latencyMs,
              };
            }
            params.onUpdate(accumulatedText, latestSources, resolvedMeta);
          } catch {
            // ignore partial JSON chunk
          }
        }
      }

      if (sseError && !accumulatedText) {
        throw new Error(sseError);
      }
    } catch (serverErr: any) {
      if (serverErr?.name === 'AbortError') throw serverErr;
      if (!accumulatedText) {
        await streamChatDirectFallback({
          messages: params.messagesHistory,
          currentPrompt: params.currentPrompt,
          focusArea: params.focusArea,
          attachments: params.attachments,
          useWebSearch,
          isVoiceMode: params.isVoiceMode,
          customEt: params.customEtPayload,
          memoryItems: params.memoryPayload,
          samplingParams: params.samplingPayload,
          modelId: params.modelId,
          customModelSpec: modelOption,
          skipServerChat: clientFallbackRequested,
          onChunk: (delta, sourcesUpdate, meta) => {
            if (delta) accumulatedText += delta;
            if (Array.isArray(sourcesUpdate) && sourcesUpdate.length > 0) {
              latestSources = sourcesUpdate;
            }
            if (meta) resolvedMeta = { ...resolvedMeta, ...meta };
            params.onUpdate(accumulatedText, latestSources, resolvedMeta);
          },
        });
      }
    }

    return {
      text: accumulatedText || 'Analysis complete.',
      sources: latestSources,
      modelUsed: resolvedMeta.modelUsed,
      modelLabel: resolvedMeta.modelLabel || modelOption.label,
      latencyMs: resolvedMeta.latencyMs ?? Date.now() - startTs,
    };
  };

  const handleSendMessage = async (
    customPrompt?: string,
    customAttachments?: FileAttachment[],
    isVoiceMode = false,
    onCompleteCallback?: (finalText: string) => void,
    overrideEtId?: string | null
  ) => {
    const promptToSend = (customPrompt !== undefined ? customPrompt : input).trim();
    const attachmentsToSend = customAttachments !== undefined ? customAttachments : attachments;

    if ((!promptToSend && attachmentsToSend.length === 0) || isStreaming) return;

    const effectiveEtId = overrideEtId !== undefined ? overrideEtId : activeEtId;
    const effectiveCustomEt = customEts.find((et) => et.id === effectiveEtId);
    const effectiveLens = effectiveCustomEt?.focusArea || activeLens || 'all';

    if (customPrompt === undefined) {
      setInput('');
      setAttachments([]);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    } else if (customAttachments === undefined) {
      setAttachments([]);
    }

    const nowTs = Date.now();
    const userMessage: Message = {
      id: `msg-${nowTs}`,
      role: 'user',
      content:
        promptToSend ||
        `[Analyzed ${attachmentsToSend.length} attached document${attachmentsToSend.length > 1 ? 's' : ''}]`,
      timestamp: nowTs,
      focusArea: effectiveLens,
      attachments: attachmentsToSend.length > 0 ? [...attachmentsToSend] : undefined,
    };

    let updatedTitle = activeThread.title;
    if (
      activeThread.messages.length === 0 ||
      activeThread.title === 'New Advisory Inquiry' ||
      activeThread.title === 'Fresh Strategic Session' ||
      activeThread.title === 'Executive Advisory Session' ||
      activeThread.title === 'New ChatET Session' ||
      activeThread.title.endsWith('Consultation') ||
      activeThread.title.endsWith('Session')
    ) {
      const summaryTitle =
        promptToSend ||
        (attachmentsToSend[0]?.name ? `Audit: ${attachmentsToSend[0].name}` : 'ChatET Session');
      if (effectiveCustomEt) {
        updatedTitle =
          `${effectiveCustomEt.name}: ${summaryTitle.slice(0, 30)}` +
          (summaryTitle.length > 30 ? '...' : '');
      } else {
        updatedTitle = summaryTitle.slice(0, 42) + (summaryTitle.length > 42 ? '...' : '');
      }
    }

    const mediaIntent = isVoiceMode ? 'chat' : detectChatMediaIntent(promptToSend);
    const modelMsgId = `msg-model-${nowTs + 1}`;
    const targetThreadId = activeThread.id;

    // 1. In-Chat High-Res Image Generation Route
    if (mediaIntent === 'image') {
      const cleanMediaPrompt = promptToSend.replace(/^\/(imagine|img|image)\s*/i, '').trim();
      const placeholderImgMsg: Message = {
        id: modelMsgId,
        role: 'model',
        content: `Rendering high-resolution visuals (${chatAspectRatio}) for **"${cleanMediaPrompt || 'attached reference'}"**...`,
        timestamp: nowTs + 1,
        focusArea: effectiveLens,
        modelLabel: 'Open-Gen High-Res · Flux',
        isStreaming: true,
      };

      const updatedThreadMeta: Thread = {
        ...activeThread,
        title: updatedTitle,
        customEtId: effectiveEtId || undefined,
        focusArea: effectiveLens,
        updatedAt: nowTs,
        messages: [...activeThread.messages, userMessage, placeholderImgMsg],
      };
      setThreads((prev) => prev.map((t) => (t.id === targetThreadId ? updatedThreadMeta : t)));
      saveThreadToFirestore(updatedThreadMeta).then(() => saveMessageToFirestore(targetThreadId, userMessage));

      setIsStreaming(true);
      const startTs = Date.now();
      try {
        const res = await fetch('/api/chat/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: cleanMediaPrompt,
            aspectRatio: chatAspectRatio,
            modelStyle: 'flux',
            count: 2,
            attachments: attachmentsToSend,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !Array.isArray(data.images) || data.images.length === 0) {
          throw new Error(data?.error || `Image service unavailable (HTTP ${res.status})`);
        }

        let resolvedImages = data.images;
        if (data.clientFallbackRequired || resolvedImages.some((img: any) => img.clientRenderRequired)) {
          const browserRendered = await Promise.all(
            resolvedImages.map(async (img: any) => {
              if (!img.clientRenderRequired) return img;
              const rendered = await renderImageViaBrowserDiffusion({
                prompt: img.prompt || cleanMediaPrompt || 'High resolution visual artwork',
                width: img.width || 1280,
                height: img.height || 720,
                seed: img.seed,
              });
              if (rendered) {
                return {
                  ...img,
                  url: rendered.url,
                  model: rendered.model,
                  width: rendered.width,
                  height: rendered.height,
                  clientRenderRequired: false,
                };
              }
              return img;
            })
          );
          resolvedImages = browserRendered;
        }

        const finalizedMsg: Message = {
          ...placeholderImgMsg,
          content: data.summary || `Generated ${resolvedImages.length} high-resolution concepts.`,
          generatedImages: resolvedImages,
          latencyMs: Date.now() - startTs,
          isStreaming: false,
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? finalizedMsg : m)) }
              : t
          )
        );
        saveMessageToFirestore(targetThreadId, finalizedMsg);
        onCompleteCallback?.(finalizedMsg.content);
      } catch (err: any) {
        // Automatic browser-IP diffusion recovery if server request failed (e.g., Vercel timeout or 500)
        const fallbackW = chatAspectRatio === '9:16' ? 768 : chatAspectRatio === '1:1' ? 1024 : 1280;
        const fallbackH = chatAspectRatio === '9:16' ? 1344 : chatAspectRatio === '1:1' ? 1024 : 720;
        const seed = Math.floor(Math.random() * 900000);
        const promptForRender = cleanMediaPrompt || 'Editorial high-resolution visual artwork';
        const clientResult = await renderImageViaBrowserDiffusion({
          prompt: promptForRender,
          width: fallbackW,
          height: fallbackH,
          seed,
        });

        if (clientResult) {
          const recoveredMsg: Message = {
            ...placeholderImgMsg,
            content: `Generated high-resolution concept for **"${promptForRender}"**.`,
            generatedImages: [
              {
                id: `client-recovered-${Date.now()}`,
                url: clientResult.url,
                fallbackUrl: `/api/image/proxy?prompt=${encodeURIComponent(promptForRender)}&width=${clientResult.width}&height=${clientResult.height}&seed=${seed}`,
                prompt: promptForRender,
                width: clientResult.width,
                height: clientResult.height,
                model: clientResult.model,
                seed,
              },
            ],
            latencyMs: Date.now() - startTs,
            isStreaming: false,
          };
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? recoveredMsg : m)) }
                : t
            )
          );
          saveMessageToFirestore(targetThreadId, recoveredMsg);
          onCompleteCallback?.(recoveredMsg.content);
        } else {
          const errMsg: Message = {
            ...placeholderImgMsg,
            content: `Could not complete high-res image render: ${err?.message || 'Image engines are temporarily busy. Please try again shortly.'}`,
            isStreaming: false,
          };
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? errMsg : m)) }
                : t
            )
          );
        }
      } finally {
        setIsStreaming(false);
        setComposerMode('chat');
      }
      return;
    }

    // 2. In-Chat Storyboard Video Generation Route
    if (mediaIntent === 'video') {
      const cleanVidPrompt = promptToSend.replace(/^\/(animate|vid|video)\s*/i, '').trim();
      const videoRatio = chatAspectRatio === '4:3' ? '16:9' : chatAspectRatio;
      const placeholderVidMsg: Message = {
        id: modelMsgId,
        role: 'model',
        content: `Directing a 3-beat motion storyboard (${videoRatio}) for **"${cleanVidPrompt || 'attached reference'}"**...`,
        timestamp: nowTs + 1,
        focusArea: effectiveLens,
        modelLabel: 'Wan2.1 Storyboard + Motion Canvas',
        isStreaming: true,
      };

      const updatedThreadMeta: Thread = {
        ...activeThread,
        title: updatedTitle,
        customEtId: effectiveEtId || undefined,
        focusArea: effectiveLens,
        updatedAt: nowTs,
        messages: [...activeThread.messages, userMessage, placeholderVidMsg],
      };
      setThreads((prev) => prev.map((t) => (t.id === targetThreadId ? updatedThreadMeta : t)));
      saveThreadToFirestore(updatedThreadMeta).then(() => saveMessageToFirestore(targetThreadId, userMessage));

      setIsStreaming(true);
      const startTs = Date.now();
      try {
        const res = await fetch('/api/chat/generate-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: cleanVidPrompt,
            aspectRatio: videoRatio,
            duration: 10,
            cameraMotion: 'zoom_in',
            attachments: attachmentsToSend,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.videoSpec) {
          throw new Error(data?.error || `Video service unavailable (HTTP ${res.status})`);
        }

        const rawFrames = Array.isArray(data.videoSpec.frames) ? data.videoSpec.frames : [];
        const resolvedFrames = await Promise.all(
          rawFrames.map(async (f: any) => {
            if (!f.clientRenderRequired) return f;
            const rendered = await renderImageViaBrowserDiffusion({
              prompt: f.prompt || cleanVidPrompt || 'Cinematic motion frame',
              width: f.width || 1280,
              height: f.height || 720,
              seed: f.seed,
            });
            return rendered ? { ...f, url: rendered.url, clientRenderRequired: false } : f;
          })
        );

        const finalizedMsg: Message = {
          ...placeholderVidMsg,
          content: data.summary || `Storyboard clip ready for **"${cleanVidPrompt}"**.`,
          generatedVideo: { ...data.videoSpec, frames: resolvedFrames },
          latencyMs: Date.now() - startTs,
          isStreaming: false,
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? finalizedMsg : m)) }
              : t
          )
        );
        saveMessageToFirestore(targetThreadId, finalizedMsg);
        onCompleteCallback?.(finalizedMsg.content);
      } catch (err: any) {
        const vw = videoRatio === '9:16' ? 720 : videoRatio === '1:1' ? 1024 : 1280;
        const vh = videoRatio === '9:16' ? 1280 : videoRatio === '1:1' ? 1024 : 720;
        const vidPrompt = cleanVidPrompt || 'Cinematic motion sequence';
        const clientFrame = await renderImageViaBrowserDiffusion({
          prompt: vidPrompt,
          width: vw,
          height: vh,
          seed: Math.floor(Math.random() * 900000),
        });
        if (clientFrame) {
          const recoveredVidMsg: Message = {
            ...placeholderVidMsg,
            content: `Rendered motion storyboard clip for **"${vidPrompt}"**.`,
            generatedVideo: {
              title: vidPrompt.slice(0, 56),
              duration: 10,
              aspectRatio: videoRatio as '16:9' | '9:16' | '1:1',
              cameraMotion: 'zoom_in',
              engine: 'Wan2.1 Storyboard + Motion Canvas',
              frames: [{ url: clientFrame.url, caption: 'Beat 1 · Motion Sequence' }],
              voiceoverScript: `Here is the motion concept for ${vidPrompt.slice(0, 48)}.`,
              cliCommand: `python generate.py --model_path models/Wan2.1-T2V-14B --prompt "${vidPrompt.replace(/"/g, '\\"')}"`,
            },
            latencyMs: Date.now() - startTs,
            isStreaming: false,
          };
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? recoveredVidMsg : m)) }
                : t
            )
          );
          saveMessageToFirestore(targetThreadId, recoveredVidMsg);
          onCompleteCallback?.(recoveredVidMsg.content);
        } else {
          const errMsg: Message = {
            ...placeholderVidMsg,
            content: `Could not complete storyboard video: ${err?.message || 'Try again shortly.'}`,
            isStreaming: false,
          };
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? errMsg : m)) }
                : t
            )
          );
        }
      } finally {
        setIsStreaming(false);
        setComposerMode('chat');
      }
      return;
    }

    // 3. Standard Single-Model OR Side-by-Side Arena Battle Chat
    const leftOpt = getArenaModelOption(arenaModelA, customOpenLlmModels);
    const rightOpt = getArenaModelOption(arenaModelB, customOpenLlmModels);
    const activeOpt = getArenaModelOption(selectedModelId, customOpenLlmModels);

    const placeholderModelMessage: Message = arenaMode && !isVoiceMode
      ? {
          id: modelMsgId,
          role: 'model',
          content: '',
          timestamp: nowTs + 1,
          focusArea: effectiveLens,
          isStreaming: true,
          arenaComparison: {
            active: true,
            left: {
              modelId: arenaModelA,
              modelLabel: leftOpt.label,
              content: '',
              isStreaming: true,
            },
            right: {
              modelId: arenaModelB,
              modelLabel: rightOpt.label,
              content: '',
              isStreaming: true,
            },
          },
        }
      : {
          id: modelMsgId,
          role: 'model',
          content: '',
          timestamp: nowTs + 1,
          focusArea: effectiveLens,
          modelId: selectedModelId,
          modelLabel: activeOpt.label,
          isStreaming: true,
        };

    const updatedThreadMeta: Thread = {
      ...activeThread,
      title: updatedTitle,
      customEtId: effectiveEtId || undefined,
      focusArea: effectiveLens,
      updatedAt: nowTs,
      messages: [...activeThread.messages, userMessage, placeholderModelMessage],
    };

    setThreads((prev) =>
      prev.map((t) => (t.id === targetThreadId ? updatedThreadMeta : t))
    );

    saveThreadToFirestore(updatedThreadMeta).then(() => {
      saveMessageToFirestore(targetThreadId, userMessage);
    });

    setIsStreaming(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const messagesHistory = activeThread.messages.map((m) => ({
      role: m.role,
      content: m.content,
      attachments: m.attachments,
    }));

    const customEtPayload = effectiveCustomEt
      ? {
          name: effectiveCustomEt.name,
          tagline: effectiveCustomEt.tagline,
          instructions: effectiveCustomEt.instructions,
          files: effectiveCustomEt.files,
        }
      : undefined;

    const memoryPayload = memoryItems.map((m) => ({
      id: m.id,
      category: m.category,
      content: m.content,
    }));

    const samplingPayload = {
      temperature: valves.temperature,
      topP: valves.topP,
      maxOutputTokens: valves.maxOutputTokens,
    };

    try {
      if (arenaMode && !isVoiceMode) {
        const [leftRes, rightRes] = await Promise.all([
          runSingleModelStream({
            messagesHistory,
            currentPrompt: promptToSend,
            focusArea: effectiveLens,
            attachments: attachmentsToSend,
            isVoiceMode: false,
            customEtPayload,
            memoryPayload,
            samplingPayload,
            modelId: arenaModelA,
            signal: controller.signal,
            onUpdate: (acc, srcs, meta) => {
              setThreads((prev) =>
                prev.map((t) => {
                  if (t.id !== targetThreadId) return t;
                  return {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === modelMsgId && m.arenaComparison
                        ? {
                            ...m,
                            arenaComparison: {
                              ...m.arenaComparison,
                              left: {
                                ...m.arenaComparison.left,
                                content: acc,
                                sources: srcs,
                                modelUsed: meta?.modelUsed,
                                latencyMs: meta?.latencyMs,
                              },
                            },
                          }
                        : m
                    ),
                  };
                })
              );
            },
          }),
          runSingleModelStream({
            messagesHistory,
            currentPrompt: promptToSend,
            focusArea: effectiveLens,
            attachments: attachmentsToSend,
            isVoiceMode: false,
            customEtPayload,
            memoryPayload,
            samplingPayload,
            modelId: arenaModelB,
            signal: controller.signal,
            onUpdate: (acc, srcs, meta) => {
              setThreads((prev) =>
                prev.map((t) => {
                  if (t.id !== targetThreadId) return t;
                  return {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === modelMsgId && m.arenaComparison
                        ? {
                            ...m,
                            arenaComparison: {
                              ...m.arenaComparison,
                              right: {
                                ...m.arenaComparison.right,
                                content: acc,
                                sources: srcs,
                                modelUsed: meta?.modelUsed,
                                latencyMs: meta?.latencyMs,
                              },
                            },
                          }
                        : m
                    ),
                  };
                })
              );
            },
          }),
        ]);

        const finalizedArenaMsg: Message = {
          ...placeholderModelMessage,
          content: `**${leftRes.modelLabel}:**\n${leftRes.text}\n\n---\n\n**${rightRes.modelLabel}:**\n${rightRes.text}`,
          isStreaming: false,
          arenaComparison: {
            active: true,
            left: {
              modelId: arenaModelA,
              modelLabel: leftRes.modelLabel,
              modelUsed: leftRes.modelUsed,
              content: leftRes.text,
              sources: leftRes.sources,
              latencyMs: leftRes.latencyMs,
              isStreaming: false,
            },
            right: {
              modelId: arenaModelB,
              modelLabel: rightRes.modelLabel,
              modelUsed: rightRes.modelUsed,
              content: rightRes.text,
              sources: rightRes.sources,
              latencyMs: rightRes.latencyMs,
              isStreaming: false,
            },
          },
        };

        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? finalizedArenaMsg : m)) }
              : t
          )
        );
        saveMessageToFirestore(targetThreadId, finalizedArenaMsg);
        onCompleteCallback?.(leftRes.text);
      } else {
        const result = await runSingleModelStream({
          messagesHistory,
          currentPrompt: promptToSend,
          focusArea: effectiveLens,
          attachments: attachmentsToSend,
          isVoiceMode,
          customEtPayload,
          memoryPayload,
          samplingPayload,
          modelId: selectedModelId,
          signal: controller.signal,
          onUpdate: (acc, srcs, meta) => {
            setThreads((prev) =>
              prev.map((t) => {
                if (t.id !== targetThreadId) return t;
                return {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === modelMsgId
                      ? {
                          ...m,
                          content: acc,
                          sources: srcs,
                          modelUsed: meta?.modelUsed ?? m.modelUsed,
                          modelLabel: meta?.modelLabel ?? m.modelLabel,
                          latencyMs: meta?.latencyMs ?? m.latencyMs,
                        }
                      : m
                  ),
                };
              })
            );
          },
        });

        const initialAlt: MessageAlternative = {
          id: modelMsgId,
          content: result.text,
          timestamp: placeholderModelMessage.timestamp,
          sources: result.sources,
          rating: null,
          samplingParams: samplingPayload,
          modelId: selectedModelId,
          modelLabel: result.modelLabel,
          modelUsed: result.modelUsed,
          latencyMs: result.latencyMs,
        };

        const finalizedModelMsg: Message = {
          ...placeholderModelMessage,
          content: result.text,
          sources: result.sources,
          modelId: selectedModelId,
          modelLabel: result.modelLabel,
          modelUsed: result.modelUsed,
          latencyMs: result.latencyMs,
          isStreaming: false,
          samplingParams: samplingPayload,
          alternatives: [initialAlt],
          activeAltIndex: 0,
        };

        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? finalizedModelMsg : m)) }
              : t
          )
        );

        saveMessageToFirestore(targetThreadId, finalizedModelMsg);
        onCompleteCallback?.(result.text);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('Stream aborted');
      } else {
        console.error('Error fetching stream', err);
        const errorModelMsg: Message = {
          ...placeholderModelMessage,
          content: `Connection note: Unable to retrieve response. ${err?.message || 'Please check your connection.'}`,
          isStreaming: false,
        };

        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: t.messages.map((m) => (m.id === modelMsgId ? errorModelMsg : m)) }
              : t
          )
        );
        onCompleteCallback?.(errorModelMsg.content);
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  // Confidence & Claim Audit handler
  const handleVerifyMessage = async (messageId: string) => {
    const modelIdx = activeThread.messages.findIndex((m) => m.id === messageId);
    if (modelIdx < 0) return;
    const targetMsg = activeThread.messages[modelIdx];
    let questionText = '';
    for (let i = modelIdx - 1; i >= 0; i--) {
      if (activeThread.messages[i].role === 'user') {
        questionText = activeThread.messages[i].content;
        break;
      }
    }

    try {
      const res = await fetch('/api/chat/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: questionText,
          answer: targetMsg.content,
          sources: targetMsg.sources || [],
        }),
      });
      if (!res.ok) throw new Error('Verification audit failed');
      const audit: ClaimAuditResult = await res.json();

      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== activeThread.id) return t;
          return {
            ...t,
            messages: t.messages.map((m) =>
              m.id === messageId ? { ...m, claimAudit: audit } : m
            ),
          };
        })
      );
    } catch (err: any) {
      setNoticeBanner(err?.message || 'Could not run claim verification audit.');
      setTimeout(() => setNoticeBanner(null), 4000);
    }
  };

  // Arena Second-Opinion Comparison on an existing response
  const handleCompareMessage = async (messageId: string, compareModelId?: ArenaModelId) => {
    const modelIdx = activeThread.messages.findIndex((m) => m.id === messageId);
    if (modelIdx < 0 || isStreaming) return;
    const targetMsg = activeThread.messages[modelIdx];

    let userIdx = -1;
    for (let i = modelIdx - 1; i >= 0; i--) {
      if (activeThread.messages[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx < 0) return;

    const leftModelId: ArenaModelId = targetMsg.modelId || selectedModelId;
    const rightModelId: ArenaModelId =
      compareModelId ||
      (leftModelId.startsWith('claude')
        ? 'chatgpt-4o'
        : leftModelId.startsWith('chatgpt')
        ? 'claude-sonnet-4'
        : leftModelId.startsWith('deepseek')
        ? 'claude-sonnet-4'
        : 'claude-sonnet-4');
    const rightOpt = getArenaModelOption(rightModelId, customOpenLlmModels);
    const targetThreadId = activeThread.id;

    // Put message into active comparison layout immediately
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== targetThreadId) return t;
        return {
          ...t,
          messages: t.messages.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  arenaComparison: {
                    active: true,
                    left: {
                      modelId: leftModelId,
                      modelLabel: m.modelLabel || getArenaModelOption(leftModelId, customOpenLlmModels).label,
                      modelUsed: m.modelUsed,
                      content: m.content,
                      sources: m.sources,
                      latencyMs: m.latencyMs,
                      isStreaming: false,
                    },
                    right: {
                      modelId: rightModelId,
                      modelLabel: rightOpt.label,
                      content: '',
                      isStreaming: true,
                    },
                  },
                }
              : m
          ),
        };
      })
    );

    const controller = new AbortController();
    const effectiveCustomEt = customEts.find((et) => et.id === activeEtId);
    const effectiveLens = effectiveCustomEt?.focusArea || activeLens || 'all';

    try {
      const rightResult = await runSingleModelStream({
        messagesHistory: activeThread.messages.slice(0, userIdx).map((m) => ({
          role: m.role,
          content: m.content,
          attachments: m.attachments,
        })),
        currentPrompt: activeThread.messages[userIdx].content,
        focusArea: effectiveLens,
        attachments: activeThread.messages[userIdx].attachments || [],
        isVoiceMode: false,
        customEtPayload: effectiveCustomEt
          ? {
              name: effectiveCustomEt.name,
              tagline: effectiveCustomEt.tagline,
              instructions: effectiveCustomEt.instructions,
              files: effectiveCustomEt.files,
            }
          : undefined,
        memoryPayload: memoryItems.map((m) => ({
          id: m.id,
          category: m.category,
          content: m.content,
        })),
        samplingPayload: {
          temperature: valves.temperature,
          topP: valves.topP,
          maxOutputTokens: valves.maxOutputTokens,
        },
        modelId: rightModelId,
        signal: controller.signal,
        onUpdate: (acc, srcs, meta) => {
          setThreads((prev) =>
            prev.map((t) =>
              t.id !== targetThreadId
                ? t
                : {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === messageId && m.arenaComparison
                        ? {
                            ...m,
                            arenaComparison: {
                              ...m.arenaComparison,
                              right: {
                                ...m.arenaComparison.right,
                                content: acc,
                                sources: srcs,
                                modelUsed: meta?.modelUsed,
                                latencyMs: meta?.latencyMs,
                              },
                            },
                          }
                        : m
                    ),
                  }
            )
          );
        },
      });

      setThreads((prev) =>
        prev.map((t) =>
          t.id !== targetThreadId
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === messageId && m.arenaComparison
                    ? {
                        ...m,
                        arenaComparison: {
                          ...m.arenaComparison,
                          right: {
                            modelId: rightModelId,
                            modelLabel: rightResult.modelLabel,
                            modelUsed: rightResult.modelUsed,
                            content: rightResult.text,
                            sources: rightResult.sources,
                            latencyMs: rightResult.latencyMs,
                            isStreaming: false,
                          },
                        },
                      }
                    : m
                ),
              }
        )
      );
    } catch (err: any) {
      setNoticeBanner(err?.message || 'Comparison model failed to respond.');
      setTimeout(() => setNoticeBanner(null), 4000);
    }
  };

  const handleArenaVote = (messageId: string, winner: 'left' | 'right' | 'tie') => {
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== activeThread.id) return t;
        return {
          ...t,
          messages: t.messages.map((m) =>
            m.id === messageId && m.arenaComparison
              ? {
                  ...m,
                  arenaComparison: {
                    ...m.arenaComparison,
                    winner,
                  },
                }
              : m
          ),
        };
      })
    );
  };

  const handleArenaSynthesize = async (messageId: string) => {
    const modelIdx = activeThread.messages.findIndex((m) => m.id === messageId);
    if (modelIdx < 0) return;
    const msg = activeThread.messages[modelIdx];
    if (!msg.arenaComparison) return;

    let question = '';
    for (let i = modelIdx - 1; i >= 0; i--) {
      if (activeThread.messages[i].role === 'user') {
        question = activeThread.messages[i].content;
        break;
      }
    }

    try {
      const res = await fetch('/api/chat/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          leftLabel: msg.arenaComparison.left.modelLabel,
          leftAnswer: msg.arenaComparison.left.content,
          rightLabel: msg.arenaComparison.right.modelLabel,
          rightAnswer: msg.arenaComparison.right.content,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || `Synthesis failed (HTTP ${res.status})`);

      setThreads((prev) =>
        prev.map((t) =>
          t.id !== activeThread.id
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === messageId && m.arenaComparison
                    ? {
                        ...m,
                        arenaComparison: {
                          ...m.arenaComparison,
                          synthesis: data.synthesis,
                        },
                      }
                    : m
                ),
              }
        )
      );
    } catch (err: any) {
      setNoticeBanner(err?.message || 'Could not synthesize responses.');
      setTimeout(() => setNoticeBanner(null), 4000);
    }
  };

  const handleAnimateImageInChat = (_imageUrl: string, prompt: string) => {
    setComposerMode('video');
    handleSendMessage(`/animate ${prompt}`);
  };

  // LAION Open-Assistant: RLHF preference thumbs feedback
  const handleRateMessage = (messageId: string, rating: 'up' | 'down' | null) => {
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== activeThread.id) return t;
        const msgs = t.messages.map((m) => {
          if (m.id !== messageId) return m;
          const alts = m.alternatives ? [...m.alternatives] : [];
          const activeIdx = m.activeAltIndex ?? Math.max(0, alts.length - 1);
          if (alts[activeIdx]) {
            alts[activeIdx] = { ...alts[activeIdx], rating };
          }
          return {
            ...m,
            rating,
            alternatives: alts.length > 0 ? alts : m.alternatives,
          };
        });
        return { ...t, messages: msgs };
      })
    );
  };

  // LAION Open-Assistant: Navigate between alternative response branches (< 1 / N >)
  const handleSwitchBranch = (messageId: string, nextIndex: number) => {
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== activeThread.id) return t;
        const msgs = t.messages.map((m) => {
          if (m.id !== messageId || !m.alternatives || !m.alternatives[nextIndex]) return m;
          const chosen = m.alternatives[nextIndex];
          return {
            ...m,
            content: chosen.content,
            sources: chosen.sources,
            rating: chosen.rating ?? null,
            activeAltIndex: nextIndex,
          };
        });
        return { ...t, messages: msgs };
      })
    );
  };

  // LAION Open-Assistant: Fork conversation tree up to selected message into a new thread
  const handleForkFromMessage = (messageId: string) => {
    const idx = activeThread.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;

    const forkedMessages = activeThread.messages.slice(0, idx + 1).map((m) => ({
      ...m,
      isStreaming: false,
    }));

    const forkedThread: Thread = {
      id: `thread-fork-${Date.now()}`,
      title: `Fork: ${activeThread.title.slice(0, 34)}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      focusArea: activeThread.focusArea,
      customEtId: activeThread.customEtId,
      messages: forkedMessages,
    };

    setThreads((prev) => [forkedThread, ...prev]);
    setActiveThreadId(forkedThread.id);
    setActiveTab('chat');
    saveThreadToFirestore(forkedThread).then(() => {
      forkedMessages.forEach((m) => saveMessageToFirestore(forkedThread.id, m));
    });
    setNoticeBanner('Forked conversation branch into a new thread.');
    setTimeout(() => setNoticeBanner(null), 3200);
  };

  // LAION Open-Assistant: Regenerate message as a new alternative branch
  const handleRegenerateMessage = async (messageId: string) => {
    if (isStreaming) return;
    const modelIdx = activeThread.messages.findIndex((m) => m.id === messageId);
    if (modelIdx < 0) return;

    let userIdx = -1;
    for (let i = modelIdx - 1; i >= 0; i--) {
      if (activeThread.messages[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx < 0) return;

    const userMsg = activeThread.messages[userIdx];
    const targetMsg = activeThread.messages[modelIdx];
    const targetThreadId = activeThread.id;

    const existingBranches: MessageAlternative[] =
      targetMsg.alternatives && targetMsg.alternatives.length > 0
        ? [...targetMsg.alternatives]
        : [
            {
              id: targetMsg.id,
              content: targetMsg.content,
              timestamp: targetMsg.timestamp,
              sources: targetMsg.sources,
              rating: targetMsg.rating ?? null,
              samplingParams: targetMsg.samplingParams,
            },
          ];

    const bumpedTemp = Math.min(1.4, Number((valves.temperature + 0.15).toFixed(2)));
    const branchSampling = {
      temperature: bumpedTemp,
      topP: valves.topP,
      maxOutputTokens: valves.maxOutputTokens,
    };

    const newBranchId = `alt-${Date.now()}`;
    const newIndex = existingBranches.length;
    const seedBranches: MessageAlternative[] = [
      ...existingBranches,
      {
        id: newBranchId,
        content: '',
        timestamp: Date.now(),
        rating: null,
        samplingParams: branchSampling,
      },
    ];

    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== targetThreadId) return t;
        const msgs = [...t.messages];
        msgs[modelIdx] = {
          ...msgs[modelIdx],
          content: '',
          sources: undefined,
          rating: null,
          isStreaming: true,
          alternatives: seedBranches,
          activeAltIndex: newIndex,
        };
        return { ...t, messages: msgs };
      })
    );

    setIsStreaming(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let accumulatedText = '';
    let latestSources: GroundingSource[] | undefined = undefined;

    const applyBranchUpdate = (textDelta: string, sourcesUpdate?: GroundingSource[]) => {
      if (textDelta) accumulatedText += textDelta;
      if (Array.isArray(sourcesUpdate) && sourcesUpdate.length > 0) {
        latestSources = sourcesUpdate;
      }
      if (textDelta || sourcesUpdate) {
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== targetThreadId) return t;
            const msgs = [...t.messages];
            const curr = msgs[modelIdx];
            if (!curr) return t;
            const alts = curr.alternatives ? [...curr.alternatives] : [...seedBranches];
            if (alts[newIndex]) {
              alts[newIndex] = {
                ...alts[newIndex],
                content: accumulatedText,
                sources: latestSources,
              };
            }
            msgs[modelIdx] = {
              ...curr,
              content: accumulatedText,
              sources: latestSources,
              alternatives: alts,
              activeAltIndex: newIndex,
            };
            return { ...t, messages: msgs };
          })
        );
      }
    };

    try {
      const messagesHistory = activeThread.messages.slice(0, userIdx).map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments,
      }));

      const effectiveCustomEt = customEts.find((et) => et.id === activeEtId);
      const effectiveLens = effectiveCustomEt?.focusArea || activeLens || 'all';
      const customEtPayload = effectiveCustomEt
        ? {
            name: effectiveCustomEt.name,
            tagline: effectiveCustomEt.tagline,
            instructions: effectiveCustomEt.instructions,
            files: effectiveCustomEt.files,
          }
        : undefined;
      const memoryPayload = memoryItems.map((m) => ({
        id: m.id,
        category: m.category,
        content: m.content,
      }));

      let branchClientFallbackRequested = false;
      try {
        const response = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: messagesHistory,
            currentPrompt: userMsg.content,
            focusArea: effectiveLens,
            attachments: userMsg.attachments || [],
            useWebSearch,
            isVoiceMode: false,
            customEt: customEtPayload,
            memoryItems: memoryPayload,
            samplingParams: branchSampling,
            clientLocalTime: getLivePacificTimeString(),
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`Server status ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let branchSseError: string | null = null;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = decoder.decode(value, { stream: true }).split('\n');
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const jsonStr = line.replace('data: ', '').trim();
              if (!jsonStr) continue;
              try {
                const parsed = JSON.parse(jsonStr);
                if (parsed.clientFallbackRequired) {
                  branchClientFallbackRequested = true;
                }
                if (parsed.error || parsed.clientFallbackRequired) {
                  branchSseError = parsed.error || 'SERVER_FALLBACK_REQUIRED';
                }
                applyBranchUpdate(parsed.text || '', parsed.sources);
              } catch {
                // ignore malformed SSE chunk
              }
            }
          }
        }
        if (branchSseError && !accumulatedText) {
          throw new Error(branchSseError);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
        if (!accumulatedText) {
          await streamChatDirectFallback({
            messages: messagesHistory,
            currentPrompt: userMsg.content,
            focusArea: effectiveLens,
            attachments: userMsg.attachments || [],
            useWebSearch,
            isVoiceMode: false,
            customEt: customEtPayload,
            memoryItems: memoryPayload,
            samplingParams: branchSampling,
            skipServerChat: branchClientFallbackRequested,
            onChunk: (d, s) => applyBranchUpdate(d, s),
          });
        }
      }

      const finalText = accumulatedText || 'Alternative branch generation complete.';
      let finalizedMsg: Message | null = null;
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== targetThreadId) return t;
          const msgs = [...t.messages];
          const curr = msgs[modelIdx];
          if (!curr) return t;
          const alts = curr.alternatives ? [...curr.alternatives] : [...seedBranches];
          if (alts[newIndex]) {
            alts[newIndex] = {
              ...alts[newIndex],
              content: finalText,
              sources: latestSources,
            };
          }
          finalizedMsg = {
            ...curr,
            content: finalText,
            sources: latestSources,
            isStreaming: false,
            alternatives: alts,
            activeAltIndex: newIndex,
          };
          msgs[modelIdx] = finalizedMsg;
          return { ...t, messages: msgs };
        })
      );

      if (finalizedMsg) {
        saveMessageToFirestore(targetThreadId, finalizedMsg);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setNoticeBanner(`Could not regenerate alternative branch: ${err?.message || 'Retry shortly.'}`);
        setTimeout(() => setNoticeBanner(null), 4000);
      }
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== targetThreadId) return t;
          const msgs = [...t.messages];
          if (msgs[modelIdx]) {
            msgs[modelIdx] = { ...msgs[modelIdx], isStreaming: false };
          }
          return { ...t, messages: msgs };
        })
      );
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  // Open WebUI Slash Command Palette options when input starts with '/'
  interface SlashOption {
    command: string;
    title: string;
    subtitle: string;
    run: () => void;
  }

  const slashQuery = input.startsWith('/') && !input.includes('\n') ? input.slice(1).toLowerCase() : null;

  const builtInSlashCommands: SlashOption[] = [
    {
      command: '/imagine',
      title: 'Generate High-Res Images Right in Chat',
      subtitle: '1920×1080 / 1536×1536 Flux & Realism variations right here',
      run: () => {
        setComposerMode('image');
        setInput('');
        setTimeout(() => textareaRef.current?.focus(), 20);
      },
    },
    {
      command: '/animate',
      title: 'Generate Storyboard Video Right in Chat',
      subtitle: '3-beat motion animation + voiceover + .webm download',
      run: () => {
        setComposerMode('video');
        setInput('');
        setTimeout(() => textareaRef.current?.focus(), 20);
      },
    },
    {
      command: '/valves',
      title: 'Model Valves & Sampling Controls',
      subtitle: `Temp ${valves.temperature} · Top-P ${valves.topP} · Max ${valves.maxOutputTokens}`,
      run: () => {
        setInput('');
        setValvesModalOpen(true);
      },
    },
    {
      command: '/rea',
      title: 'Open REA Data Inspector',
      subtitle: 'morluto/rea state & JoasASantos REA-Prompts',
      run: () => {
        setInput('');
        setReaInspectorOpen(true);
      },
    },
    {
      command: '/visual',
      title: 'Launch Image Studio (Open-Gen)',
      subtitle: 'Flux/SDXL image synthesis, img2img & Etsy POD studio',
      run: () => {
        setInput('');
        setImageStudioPrompt('');
        setImageStudioOpen(true);
      },
    },
    {
      command: '/video',
      title: 'Launch Video Studio (Open-Gen)',
      subtitle: 'Wan2.1 & VideoX motion generation + WebM export',
      run: () => {
        setInput('');
        setVideoReferenceImage(null);
        setVideoStudioPrompt('');
        setVideoStudioOpen(true);
      },
    },
    {
      command: '/memory',
      title: 'Open Memory Bank',
      subtitle: `${memoryItems.length} persistent personal & business facts`,
      run: () => {
        setInput('');
        setIsMemoryBankModalOpen(true);
      },
    },
    {
      command: '/prompts',
      title: 'Browse Full Prompt Library',
      subtitle: `${PROMPT_LIBRARY_ITEMS.length} curated playbooks`,
      run: () => {
        setInput('');
        setActiveTab('prompts');
      },
    },
  ];

  const promptSlashCommands: SlashOption[] = PROMPT_LIBRARY_ITEMS.map((item) => ({
    command: `/${item.id.replace(/^pl-/, '')}`,
    title: item.title,
    subtitle: item.categoryLabel,
    run: () => {
      if (item.recommendedEtId) {
        handleSelectEt(item.recommendedEtId);
      }
      if (item.requiresWebSearch) {
        setUseWebSearch(true);
      }
      setInput(item.prompt);
      setTimeout(() => textareaRef.current?.focus(), 20);
    },
  }));

  const slashCommands: SlashOption[] =
    slashQuery !== null
      ? [...builtInSlashCommands, ...promptSlashCommands]
          .filter(
            (opt) =>
              opt.command.toLowerCase().includes(`/${slashQuery}`) ||
              opt.title.toLowerCase().includes(slashQuery) ||
              opt.subtitle.toLowerCase().includes(slashQuery)
          )
          .slice(0, 6)
      : [];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % slashCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((prev) => (prev - 1 + slashCommands.length) % slashCommands.length);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault();
        const picked = slashCommands[Math.min(slashIndex, slashCommands.length - 1)];
        picked?.run();
        setSlashIndex(0);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleExportTranscript = () => {
    if (activeThread.messages.length === 0) return;
    const transcript = activeThread.messages
      .map((m) => {
        const roleName = m.role === 'user' ? 'ERIC THOMAS' : 'CHATET';
        const dateStr = new Date(m.timestamp).toLocaleString();
        return `### ${roleName} [${dateStr}]\n\n${m.content}\n\n---\n`;
      })
      .join('\n');

    const header = `# ChatET Transcript: ${activeThread.title}\nDate: ${new Date().toLocaleDateString()}\n\n---\n\n`;
    const fullText = header + transcript;

    const blob = new Blob([fullText], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chatet-${activeThread.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // LAION Open-Assistant: Export conversation tree with alternative branches & RLHF ratings (.jsonl)
  const handleExportRlhfTree = () => {
    if (activeThread.messages.length === 0) return;
    const lines = activeThread.messages.map((m, idx) =>
      JSON.stringify({
        message_tree_id: activeThread.id,
        message_id: m.id,
        parent_id: idx > 0 ? activeThread.messages[idx - 1].id : null,
        role: m.role === 'model' ? 'assistant' : 'prompter',
        text: m.content,
        created_at: new Date(m.timestamp).toISOString(),
        rlhf_rating: m.rating ?? null,
        sampling_params: m.samplingParams ?? null,
        active_branch_index: m.activeAltIndex ?? 0,
        branches: (m.alternatives || []).map((alt) => ({
          id: alt.id,
          text: alt.content,
          rlhf_rating: alt.rating ?? null,
          sampling_params: alt.samplingParams ?? null,
        })),
      })
    );

    const blob = new Blob([lines.join('\n')], { type: 'application/x-ndjson;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chatet-tree-${activeThread.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.jsonl`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-[100dvh] w-full chatet-cosmic-bg text-slate-100 overflow-hidden font-sans">
      {/* Sidebar Drawer / Menu */}
      <SidebarThreads
        threads={threads}
        activeThreadId={activeThreadId}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onSelectThread={(id) => {
          setActiveThreadId(id);
          const selected = threads.find((t) => t.id === id);
          if (selected?.customEtId !== undefined) {
            setActiveEtId(selected.customEtId || null);
          }
        }}
        onNewThread={() => handleNewThread(null)}
        onDeleteThread={handleDeleteThread}
        onTogglePin={handleTogglePin}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        customEts={customEts}
        activeEtId={activeEtId}
        onSelectEt={handleSelectEt}
        onCreateCustomEt={() => {
          setEditingCustomEt(null);
          setIsCustomEtModalOpen(true);
        }}
        onOpenMemoryBank={() => setIsMemoryBankModalOpen(true)}
        onOpenVisualStudio={() => {
          setImageStudioPrompt('');
          setImageStudioOpen(true);
        }}
        onOpenVideoStudio={() => {
          setVideoReferenceImage(null);
          setVideoStudioPrompt('');
          setVideoStudioOpen(true);
        }}
        onOpenReaInspector={() => setReaInspectorOpen(true)}
        onOpenVoiceMode={() => {
          setVoiceScriptSeed('');
          setIsVoiceModalOpen(true);
        }}
        onOpenValves={() => setValvesModalOpen(true)}
        onExportTranscript={handleExportTranscript}
        onExportRlhfTree={handleExportRlhfTree}
        onRunSuggestion={(promptText) => {
          setActiveTab('chat');
          handleSendMessage(promptText);
        }}
        memoryCount={memoryItems.length}
        theme={theme}
        onToggleTheme={toggleTheme}
        currentUser={currentUser}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-72 relative h-full">
        {/* Clean Minimal Gemini + Arena Header */}
        <header className="h-14 px-3 sm:px-6 bg-[#040814]/90 border-b border-sky-500/15 backdrop-blur-md flex items-center justify-between gap-2 z-20 flex-shrink-0">
          {/* Left: Mobile Menu + Brand + Model/ET Switcher */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
              title="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              onClick={() => setActiveTab('chat')}
              className="font-heading font-extrabold text-base tracking-tight text-white hidden md:inline-block shrink-0 whitespace-nowrap"
            >
              Chat<span className="text-sky-400">ET</span>
            </button>

            <ArenaModelSelector
              selectedModelId={selectedModelId}
              onSelectModel={setSelectedModelId}
              arenaMode={arenaMode}
              onToggleArenaMode={setArenaMode}
              arenaModelA={arenaModelA}
              arenaModelB={arenaModelB}
              onChangeArenaPair={(a, b) => {
                setArenaModelA(a);
                setArenaModelB(b);
              }}
              customModels={customOpenLlmModels}
              onAddCustomModel={(model) => {
                const updated = saveCustomOpenLlmModel(model);
                setCustomOpenLlmModels(updated);
              }}
              onDeleteCustomModel={(id) => {
                const updated = deleteCustomOpenLlmModel(id);
                setCustomOpenLlmModels(updated);
                if (selectedModelId === id) setSelectedModelId('auto');
              }}
              providerAvailability={providerAvailability}
            />

            <CustomEtSelector
              customEts={customEts}
              activeEtId={activeEtId}
              onSelectEt={(id) => {
                handleSelectEt(id);
                setActiveTab('chat');
              }}
              onCreateNew={() => {
                setEditingCustomEt(null);
                setIsCustomEtModalOpen(true);
              }}
              onEditEt={(et) => {
                setEditingCustomEt(et);
                setIsCustomEtModalOpen(true);
              }}
            />

            {activeTab !== 'chat' && (
              <button
                onClick={() => setActiveTab('chat')}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-900 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Chat</span>
              </button>
            )}
          </div>

          {/* Right: Clean Tools Dropdown + Theme Toggle + New Chat */}
          <div className="flex items-center gap-2">
            {/* Consolidated Tools Dropdown */}
            <div className="relative" ref={toolsMenuRef}>
              <button
                type="button"
                onClick={() => setToolsMenuOpen((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  toolsMenuOpen
                    ? 'bg-slate-800 text-white border-cyan-500/50'
                    : 'bg-slate-900/90 hover:bg-slate-800 text-slate-300 border-slate-800'
                }`}
                title="Open Tools, Prompt Library, Studios & Data Inspector"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline">Tools</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    toolsMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {toolsMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-[#0d1522] border border-slate-700/90 shadow-[0_12px_36px_rgba(0,0,0,0.55)] py-1.5 z-50 text-xs text-slate-200">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Workspace &amp; Prompts
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('prompts');
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4 text-cyan-400" />
                      <span>Prompt Library</span>
                    </span>
                    <span className="text-[11px] text-slate-500">{PROMPT_LIBRARY_ITEMS.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('custom_ets');
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Layers className="w-4 h-4 text-cyan-400" />
                      <span>Custom ETs</span>
                    </span>
                    <span className="text-[11px] text-slate-500">{customEts.length}</span>
                  </button>

                  <div className="my-1 border-t border-slate-800/80" />
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Studios &amp; Inspector
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setImageStudioPrompt('');
                      setImageStudioOpen(true);
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                  >
                    <Wand2 className="w-4 h-4 text-cyan-400" />
                    <span>Image Studio (Open-Gen)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoReferenceImage(null);
                      setVideoStudioPrompt('');
                      setVideoStudioOpen(true);
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                  >
                    <Film className="w-4 h-4 text-cyan-400" />
                    <span>Video Studio (Open-Gen)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReaInspectorOpen(true);
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                  >
                    <Terminal className="w-4 h-4 text-emerald-400" />
                    <span>Data Inspector (REA)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMemoryBankModalOpen(true);
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Brain className="w-4 h-4 text-cyan-400" />
                      <span>Memory Bank</span>
                    </span>
                    <span className="text-[11px] text-slate-500">{memoryItems.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceScriptSeed('');
                      setIsVoiceModalOpen(true);
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                  >
                    <Radio className="w-4 h-4 text-sky-400" />
                    <span>Voice Studio &amp; Clone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValvesModalOpen(true);
                      setToolsMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                      <span>Valves &amp; Sampling</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      T:{valves.temperature}
                    </span>
                  </button>

                  {activeThread.messages.length > 0 && (
                    <>
                      <div className="my-1 border-t border-slate-800/80" />
                      <button
                        type="button"
                        onClick={() => {
                          handleExportTranscript();
                          setToolsMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                      >
                        <Download className="w-4 h-4 text-slate-400" />
                        <span>Export Transcript (.md)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleExportRlhfTree();
                          setToolsMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                      >
                        <GitFork className="w-4 h-4 text-sky-400" />
                        <span>Export RLHF Tree (.jsonl)</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            <button
              onClick={() => handleNewThread(null)}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-xs font-semibold text-white transition-all flex items-center gap-1 whitespace-nowrap"
              title="Start a clean new ChatET conversation"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>
        </header>

        {/* Notice Banner (Only when active) */}
        {noticeBanner && (
          <div className="mx-4 sm:mx-6 mt-2 px-3 py-2 rounded-xl bg-amber-950/80 border border-amber-700/60 text-xs text-amber-200 flex items-center justify-between">
            <span>{noticeBanner}</span>
            <button
              onClick={() => setNoticeBanner(null)}
              className="text-amber-300 hover:text-white text-[11px] font-mono"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Tab Views */}
        {activeTab === 'prompts' ? (
          <PromptLibraryView
            onRunPrompt={(promptText, recommendedEtId, enableWebSearch) => {
              if (recommendedEtId !== undefined) {
                handleSelectEt(recommendedEtId);
              }
              if (enableWebSearch) {
                setUseWebSearch(true);
              }
              setActiveTab('chat');
              setTimeout(() => {
                handleSendMessage(
                  promptText,
                  [],
                  false,
                  undefined,
                  recommendedEtId !== undefined ? recommendedEtId : activeEtId
                );
              }, 20);
            }}
            onLoadPromptIntoInput={(promptText, recommendedEtId) => {
              if (recommendedEtId !== undefined) {
                handleSelectEt(recommendedEtId);
              }
              setInput(promptText);
              setActiveTab('chat');
              setTimeout(() => {
                textareaRef.current?.focus();
              }, 50);
            }}
          />
        ) : activeTab === 'custom_ets' ? (
          <CustomEtsView
            customEts={customEts}
            activeEtId={activeEtId}
            onSelectEtAndChat={(etId, starterPrompt) => {
              handleSelectEt(etId);
              setActiveTab('chat');
              if (starterPrompt) {
                setTimeout(() => {
                  handleSendMessage(starterPrompt, [], false, undefined, etId);
                }, 20);
              }
            }}
            onCreateNew={() => {
              setEditingCustomEt(null);
              setIsCustomEtModalOpen(true);
            }}
            onEditEt={(et) => {
              setEditingCustomEt(et);
              setIsCustomEtModalOpen(true);
            }}
          />
        ) : (
          /* Clean Gemini-Style Chat Workspace + Open WebUI Artifact Split Canvas */
          <div className="flex-1 flex min-h-0 overflow-hidden">
          <div
            className="flex-1 flex flex-col min-w-0 min-h-0 relative"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
            }}
            onDrop={async (e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                await processFileList(e.dataTransfer.files);
              }
            }}
          >
            {isDraggingOver && (
              <div className="absolute inset-4 z-30 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sky-400 bg-slate-950/95 backdrop-blur-md pointer-events-none">
                <FileUp className="w-12 h-12 text-sky-400 mb-3 animate-bounce" />
                <div className="text-base font-bold text-slate-100">
                  Drop Documents or Images into ChatET
                </div>
                <p className="text-xs text-slate-400 mt-1 max-w-sm text-center">
                  Attach PDFs, contracts, pitch decks, spreadsheets, or visual mockups.
                </p>
              </div>
            )}

            {activeThread.messages.length === 0 ? (
              /* Clean Gemini / ChatGPT Homescreen with Uncropped 3:4 ChatET Artwork */
              <div className="flex-1 overflow-y-auto px-3 sm:px-6 flex flex-col items-center justify-center py-4 sm:pb-10">
                <div className="w-full max-w-3xl mx-auto flex flex-col items-center">
                  <div className="mb-3 sm:mb-4 relative flex justify-center">
                    {!heroImgError ? (
                      <div className="h-36 sm:h-48 aspect-[3/4] rounded-2xl overflow-hidden border border-sky-400/40 shadow-[0_0_40px_rgba(56,189,248,0.28)] shrink-0">
                        <img
                          src="/assets/aistudio/Gemini_Generated_Image_w89zfpw89zfpw89z_ca745922.jpeg"
                          alt="ChatET — The AI Assistant"
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgError(true)}
                          className="block w-full h-full object-cover object-center"
                        />
                      </div>
                    ) : (
                      <div className="w-24 h-24 rounded-full bg-gradient-to-br from-sky-400/30 via-sky-600/20 to-[#040814] border border-sky-400/50 flex items-center justify-center shadow-[0_0_40px_rgba(56,189,248,0.28)]">
                        <span className="font-heading font-extrabold text-xl text-white">
                          Chat<span className="text-sky-400">ET</span>
                        </span>
                      </div>
                    )}
                  </div>

                  <h1 className="text-xl sm:text-3xl font-semibold font-heading text-white tracking-tight text-center mb-1">
                    {activeCustomEt ? activeCustomEt.name : 'Hi Eric, what can I help with?'}
                  </h1>

                  <p className="text-xs sm:text-sm text-slate-400 text-center max-w-lg mb-5">
                    {activeCustomEt?.tagline ||
                      (arenaMode
                        ? `Arena Battle: ${getArenaModelOption(arenaModelA, customOpenLlmModels).shortLabel} vs ${getArenaModelOption(arenaModelB, customOpenLlmModels).shortLabel}`
                        : 'Ask anything, compare models, or generate images & video right inside chat.')}
                  </p>

                  {/* Centered Clean Gemini / ChatGPT Composer + Slash Command Palette */}
                  <div className="w-full relative">
                    {slashCommands.length > 0 && (
                      <div className="mb-2 w-full rounded-2xl bg-[#0a1326] border border-sky-500/30 shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-hidden z-40">
                        <div className="px-3.5 py-1.5 border-b border-sky-500/15 text-[10px] font-semibold uppercase tracking-wider text-sky-400 flex items-center justify-between">
                          <span>Slash Commands &amp; Playbooks</span>
                          <span className="text-slate-400 font-mono">↑↓ · Enter / Tab</span>
                        </div>
                        <div className="max-h-56 overflow-y-auto py-1">
                          {slashCommands.map((cmd, idx) => (
                            <button
                              key={cmd.command}
                              type="button"
                              onClick={() => {
                                cmd.run();
                                setSlashIndex(0);
                              }}
                              className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 transition-colors ${
                                idx === slashIndex
                                  ? 'bg-sky-950 text-white'
                                  : 'hover:bg-slate-800/70 text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{cmd.title}</div>
                                <div className="text-[11px] text-slate-400 truncate">{cmd.subtitle}</div>
                              </div>
                              <span className="text-[11px] font-mono text-sky-400 shrink-0">
                                {cmd.command}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <FileAttachmentBar
                      attachments={attachments}
                      onAddAttachments={(newAtts) => setAttachments((prev) => [...prev, ...newAtts])}
                      onRemoveAttachment={(id) =>
                        setAttachments((prev) => prev.filter((a) => a.id !== id))
                      }
                      onTriggerRef={(trigger) => {
                        fileTriggerRef.current = trigger;
                      }}
                      disabled={isStreaming}
                    />

                    <div className="relative flex flex-col rounded-3xl bg-[#081124]/95 border border-sky-500/25 focus-within:border-sky-400/75 shadow-[0_8px_32px_rgba(4,8,20,0.5)] transition-all p-3 sm:p-3.5">
                      {composerMode !== 'chat' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 pb-2 mb-1.5 border-b border-sky-500/15">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-600 text-white font-medium">
                              {composerMode === 'image' ? (
                                <ImageIcon className="w-3.5 h-3.5" />
                              ) : (
                                <Film className="w-3.5 h-3.5" />
                              )}
                              <span>{composerMode === 'image' ? 'Image HD Mode' : 'Video Storyboard Mode'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setComposerMode('chat')}
                              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                              title="Return to standard chat"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1 text-[10px] font-mono">
                            {(['16:9', '1:1', '4:3', '9:16'] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setChatAspectRatio(r)}
                                className={`px-2 py-1 rounded-lg border transition-colors ${
                                  chatAspectRatio === r
                                    ? 'bg-sky-950 text-sky-300 border-sky-500/50'
                                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <textarea
                        ref={textareaRef}
                        autoFocus
                        value={input}
                        onChange={(e) => {
                          setInput(e.target.value);
                          setSlashIndex(0);
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder={
                          composerMode === 'image'
                            ? 'Describe a high-resolution image to render right here...'
                            : composerMode === 'video'
                            ? 'Describe a video scene to animate right in chat...'
                            : activeCustomEt
                            ? `Message ${activeCustomEt.name}...`
                            : 'Ask anything, or say "generate an image of..."'
                        }
                        rows={2}
                        className="w-full bg-transparent text-slate-100 text-sm sm:text-base px-2 py-1 focus:outline-none placeholder:text-slate-500 resize-none max-h-44"
                      />

                      <div className="flex items-center justify-between pt-2 px-1 mt-1">
                        <div className="flex items-center gap-1.5">
                          {/* + Attach, Media Modes & Suggestions Popover */}
                          <div className="relative" ref={composerMenuRef}>
                            <button
                              type="button"
                              onClick={() => setComposerMenuOpen((prev) => !prev)}
                              disabled={isStreaming}
                              className={`p-2 rounded-xl transition-colors flex items-center gap-1.5 text-xs border ${
                                composerMenuOpen
                                  ? 'bg-slate-800 text-cyan-300 border-cyan-500/50'
                                  : 'text-slate-400 hover:text-cyan-300 border-transparent hover:bg-slate-800'
                              }`}
                              title="Attach files, Generate Images/Video, or pick a tool"
                            >
                              <Plus className="w-4 h-4" />
                              <span className="hidden sm:inline font-medium">Create &amp; Tools</span>
                            </button>

                            {composerMenuOpen && (
                              <div className="absolute left-0 top-full mt-2 w-72 sm:w-80 max-h-[60vh] overflow-y-auto rounded-2xl bg-[#0d1522] border border-slate-700/90 shadow-[0_12px_36px_rgba(0,0,0,0.6)] py-2 z-50 text-xs text-slate-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerMenuOpen(false);
                                    fileTriggerRef.current?.();
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                                >
                                  <Paperclip className="w-4 h-4 text-cyan-400" />
                                  <span>Attach files (PDF, image, CSV, text)</span>
                                </button>

                                <div className="my-1.5 border-t border-slate-800/80" />
                                <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  Create In Chat
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 px-2.5 pb-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMode('image');
                                      setComposerMenuOpen(false);
                                      setTimeout(() => textareaRef.current?.focus(), 20);
                                    }}
                                    className="px-2.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" />
                                    <span className="font-medium">Image HD</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMode('video');
                                      setComposerMenuOpen(false);
                                      setTimeout(() => textareaRef.current?.focus(), 20);
                                    }}
                                    className="px-2.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Film className="w-4 h-4 text-cyan-400 shrink-0" />
                                    <span className="font-medium">Video Clip</span>
                                  </button>
                                </div>

                                <div className="my-1.5 border-t border-slate-800/80" />
                                <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  Suggestions
                                </div>
                                <div className="max-h-40 overflow-y-auto">
                                  {(activeCustomEt?.starterPrompts && activeCustomEt.starterPrompts.length > 0
                                    ? activeCustomEt.starterPrompts.slice(0, 3).map((p, i) => ({
                                        title: `${activeCustomEt.name.split(' ')[0]} Starter ${i + 1}`,
                                        prompt: p,
                                      }))
                                    : TAILORED_PROMPTS.slice(0, 3)
                                  ).map((item, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => {
                                        setComposerMenuOpen(false);
                                        handleSendMessage(item.prompt);
                                      }}
                                      className="w-full px-3.5 py-2 hover:bg-slate-800/80 text-left transition-colors"
                                    >
                                      <div className="text-[11px] font-semibold text-cyan-400 flex items-center gap-1.5">
                                        <Sparkles className="w-3 h-3 shrink-0" />
                                        <span className="truncate">{item.title}</span>
                                      </div>
                                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                        {item.prompt}
                                      </p>
                                    </button>
                                  ))}
                                </div>

                                <div className="my-1.5 border-t border-slate-800/80" />
                                <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  Studios &amp; Inspector
                                </div>
                                <div className="grid grid-cols-2 gap-1 px-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setImageStudioPrompt('');
                                      setImageStudioOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Wand2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                    <span>Image Studio</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setVideoReferenceImage(null);
                                      setVideoStudioPrompt('');
                                      setVideoStudioOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Film className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                    <span>Video Studio</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setReaInspectorOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    <span>REA Data</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setActiveTab('prompts');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <BookOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                    <span>Prompts</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setUseWebSearch(!useWebSearch)}
                            disabled={isStreaming}
                            className={`p-1.5 px-2.5 rounded-xl transition-colors flex items-center gap-1.5 text-xs border ${
                              useWebSearch
                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                                : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-800'
                            }`}
                            title={
                              useWebSearch
                                ? 'Live Web Grounding Active'
                                : 'Enable Live Web Grounding'
                            }
                          >
                            <Globe
                              className={`w-3.5 h-3.5 ${
                                useWebSearch ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            />
                            <span className="text-xs">{useWebSearch ? 'Web' : 'Offline'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={toggleQuickDictation}
                            disabled={isStreaming}
                            className={`p-1.5 px-2.5 rounded-xl transition-colors flex items-center gap-1.5 text-xs border ${
                              isDictating
                                ? 'bg-red-950/80 text-red-300 border-red-600/60 animate-pulse'
                                : 'text-slate-400 hover:text-cyan-300 border-transparent hover:bg-slate-800'
                            }`}
                            title="Dictate voice prompt"
                          >
                            <Mic className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline text-xs">
                              {isDictating ? 'Listening...' : 'Mic'}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleSendMessage()}
                            disabled={!input.trim() && attachments.length === 0}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-white font-semibold text-xs tracking-wide disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
                          >
                            <span>Send</span>
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Active Conversation Feed + Clean Docked Composer */
              <>
                <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
                  <div
                    className={`${
                      activeThread.messages.some((m) => m.arenaComparison?.active)
                        ? 'max-w-5xl'
                        : 'max-w-3xl'
                    } mx-auto space-y-4`}
                  >
                    {activeThread.messages.map((msg) => (
                      <ChatMessage
                        key={msg.id}
                        message={msg}
                        onClarify={(clarifyText) => handleSendMessage(clarifyText)}
                        onOpenImageStudioWithPrompt={(p) => {
                          setImageStudioPrompt(p);
                          setImageStudioOpen(true);
                        }}
                        onMemoryDetected={handleMemoryDetected}
                        onRegenerate={handleRegenerateMessage}
                        onSwitchBranch={handleSwitchBranch}
                        onRateMessage={handleRateMessage}
                        onForkFromMessage={handleForkFromMessage}
                        onOpenArtifact={(art) => setActiveArtifact(art)}
                        onVerifyMessage={handleVerifyMessage}
                        onCompareMessage={handleCompareMessage}
                        onArenaVote={handleArenaVote}
                        onArenaSynthesize={handleArenaSynthesize}
                        onAnimateImageInChat={handleAnimateImageInChat}
                        onSendToVoiceStudio={(script) => {
                          setVoiceScriptSeed(script);
                          setIsVoiceModalOpen(true);
                        }}
                        onOpenVideoStudioWithFrame={(vPrompt, frameUrl) => {
                          setVideoReferenceImage(frameUrl || null);
                          setVideoStudioPrompt(vPrompt);
                          setVideoStudioOpen(true);
                        }}
                        showTreeControls={valves.showTreeControls}
                        autoArtifacts={valves.autoArtifacts}
                        isBusyStreaming={isStreaming}
                      />
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                </div>

                {/* Docked Gemini / ChatGPT Composer */}
                <div className="px-3 sm:px-6 pb-3 sm:pb-4 pt-2 flex-shrink-0">
                  <div
                    className={`${
                      activeThread.messages.some((m) => m.arenaComparison?.active)
                        ? 'max-w-5xl'
                        : 'max-w-3xl'
                    } mx-auto relative`}
                  >
                    {slashCommands.length > 0 && (
                      <div className="absolute left-0 right-0 bottom-full mb-2 rounded-2xl bg-[#0a1326] border border-sky-500/30 shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-hidden z-40">
                        <div className="px-3.5 py-1.5 border-b border-sky-500/15 text-[10px] font-semibold uppercase tracking-wider text-sky-400 flex items-center justify-between">
                          <span>Slash Commands &amp; Playbooks</span>
                          <span className="text-slate-400 font-mono">↑↓ · Enter / Tab</span>
                        </div>
                        <div className="max-h-56 overflow-y-auto py-1">
                          {slashCommands.map((cmd, idx) => (
                            <button
                              key={cmd.command}
                              type="button"
                              onClick={() => {
                                cmd.run();
                                setSlashIndex(0);
                              }}
                              className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 transition-colors ${
                                idx === slashIndex
                                  ? 'bg-sky-950 text-white'
                                  : 'hover:bg-slate-800/70 text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{cmd.title}</div>
                                <div className="text-[11px] text-slate-400 truncate">{cmd.subtitle}</div>
                              </div>
                              <span className="text-[11px] font-mono text-sky-400 shrink-0">
                                {cmd.command}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <FileAttachmentBar
                      attachments={attachments}
                      onAddAttachments={(newAtts) => setAttachments((prev) => [...prev, ...newAtts])}
                      onRemoveAttachment={(id) =>
                        setAttachments((prev) => prev.filter((a) => a.id !== id))
                      }
                      onTriggerRef={(trigger) => {
                        fileTriggerRef.current = trigger;
                      }}
                      disabled={isStreaming}
                    />

                    <div className="relative flex flex-col rounded-3xl bg-[#081124]/95 border border-sky-500/25 focus-within:border-sky-400/75 transition-all p-2.5 sm:p-3">
                      {composerMode !== 'chat' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 pb-1.5 mb-1 border-b border-sky-500/10">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-600 text-white font-medium">
                              {composerMode === 'image' ? (
                                <ImageIcon className="w-3 h-3" />
                              ) : (
                                <Film className="w-3 h-3" />
                              )}
                              <span>{composerMode === 'image' ? 'Image HD' : 'Video Clip'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setComposerMode('chat')}
                              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                              title="Return to standard chat"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1 text-[10px] font-mono">
                            {(['16:9', '1:1', '4:3', '9:16'] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setChatAspectRatio(r)}
                                className={`px-1.5 py-0.5 rounded border transition-colors ${
                                  chatAspectRatio === r
                                    ? 'bg-sky-950 text-sky-300 border-sky-500/50'
                                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <textarea
                        ref={textareaRef}
                        value={input}
                        onChange={(e) => {
                          setInput(e.target.value);
                          setSlashIndex(0);
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder={
                          composerMode === 'image'
                            ? 'Describe a high-resolution image to render in chat...'
                            : composerMode === 'video'
                            ? 'Describe a video scene to animate in chat...'
                            : activeCustomEt
                            ? `Message ${activeCustomEt.name}...`
                            : 'Ask anything, or say "generate an image of..."'
                        }
                        rows={1}
                        className="w-full bg-transparent text-slate-100 text-sm px-2.5 py-1 focus:outline-none placeholder:text-slate-500 resize-none max-h-44"
                      />

                      <div className="flex items-center justify-between pt-2 px-1 mt-1">
                        <div className="flex items-center gap-1.5">
                          <div className="relative" ref={composerMenuRef}>
                            <button
                              type="button"
                              onClick={() => setComposerMenuOpen((prev) => !prev)}
                              disabled={isStreaming}
                              className={`p-1.5 px-2 rounded-xl transition-colors flex items-center gap-1 text-xs border ${
                                composerMenuOpen
                                  ? 'bg-slate-800 text-cyan-300 border-cyan-500/50'
                                  : 'text-slate-400 hover:text-cyan-300 border-transparent hover:bg-slate-800'
                              }`}
                              title="Attach files, Generate Images/Video, or pick a tool"
                            >
                              <Plus className="w-4 h-4" />
                              <span className="hidden sm:inline text-xs font-medium">Create &amp; Tools</span>
                            </button>

                            {composerMenuOpen && (
                              <div className="absolute left-0 bottom-full mb-2 w-72 sm:w-80 max-h-[60vh] overflow-y-auto rounded-2xl bg-[#0d1522] border border-slate-700/90 shadow-[0_12px_36px_rgba(0,0,0,0.6)] py-2 z-50 text-xs text-slate-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerMenuOpen(false);
                                    fileTriggerRef.current?.();
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
                                >
                                  <Paperclip className="w-4 h-4 text-cyan-400" />
                                  <span>Attach files (PDF, image, CSV, text)</span>
                                </button>

                                <div className="my-1.5 border-t border-slate-800/80" />
                                <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  Create In Chat
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 px-2.5 pb-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMode('image');
                                      setComposerMenuOpen(false);
                                      setTimeout(() => textareaRef.current?.focus(), 20);
                                    }}
                                    className="px-2.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" />
                                    <span className="font-medium">Image HD</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMode('video');
                                      setComposerMenuOpen(false);
                                      setTimeout(() => textareaRef.current?.focus(), 20);
                                    }}
                                    className="px-2.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Film className="w-4 h-4 text-cyan-400 shrink-0" />
                                    <span className="font-medium">Video Clip</span>
                                  </button>
                                </div>

                                <div className="my-1.5 border-t border-slate-800/80" />
                                <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  Studios &amp; Inspector
                                </div>
                                <div className="grid grid-cols-2 gap-1 px-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setImageStudioPrompt('');
                                      setImageStudioOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Wand2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                    <span>Image Studio</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setVideoReferenceImage(null);
                                      setVideoStudioPrompt('');
                                      setVideoStudioOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Film className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                    <span>Video Studio</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setReaInspectorOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    <span>REA Data</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setComposerMenuOpen(false);
                                      setActiveTab('prompts');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-2 text-left"
                                  >
                                    <BookOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                    <span>Prompts</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setUseWebSearch(!useWebSearch)}
                            disabled={isStreaming}
                            className={`p-1.5 px-2 rounded-xl transition-colors flex items-center gap-1 text-xs border ${
                              useWebSearch
                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                                : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-800'
                            }`}
                            title={
                              useWebSearch
                                ? 'Live Web Grounding Active'
                                : 'Enable Live Web Grounding'
                            }
                          >
                            <Globe
                              className={`w-3.5 h-3.5 ${
                                useWebSearch ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            />
                            <span className="text-xs">{useWebSearch ? 'Web' : 'Offline'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={toggleQuickDictation}
                            disabled={isStreaming}
                            className={`p-1.5 px-2 rounded-xl transition-colors flex items-center gap-1 text-xs border ${
                              isDictating
                                ? 'bg-red-950/80 text-red-300 border-red-600/60 animate-pulse'
                                : 'text-slate-400 hover:text-cyan-300 border-transparent hover:bg-slate-800'
                            }`}
                            title="Dictate voice prompt"
                          >
                            <Mic className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline text-xs">
                              {isDictating ? 'Listening...' : 'Mic'}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {isStreaming ? (
                            <button
                              onClick={handleStopStream}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-red-600 text-white text-xs font-medium hover:bg-red-500 transition-colors"
                            >
                              <Square className="w-3.5 h-3.5 fill-current" />
                              <span>Stop</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleSendMessage()}
                              disabled={!input.trim() && attachments.length === 0}
                              className="flex items-center gap-1.5 px-4 py-1.5 rounded-2xl bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-white font-semibold text-xs tracking-wide disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
                            >
                              <span>Send</span>
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
          <ArtifactPanel
            artifact={activeArtifact}
            onClose={() => setActiveArtifact(null)}
          />
          </div>
        )}
      </div>

      {/* Visual Image Studio Modal */}
      <ImageStudioModal
        isOpen={imageStudioOpen}
        onClose={() => setImageStudioOpen(false)}
        initialPrompt={imageStudioPrompt}
        onSendToVideoStudio={(imageUrl, imgPrompt) => {
          setVideoReferenceImage(imageUrl);
          setVideoStudioPrompt(imgPrompt);
          setVideoStudioOpen(true);
        }}
        onInsertToChat={(imageUrl, promptText) => {
          setActiveTab('chat');
          handleSendMessage(
            `Here is a generated visual concept for "${promptText}":\n\n![${promptText}](${imageUrl})\n\nGive me your strategic and creative critique of this concept. What are the key leverage points, aesthetic strengths, and potential vulnerabilities?`
          );
        }}
      />

      {/* VideoX-Fun & Wan2.1 Video Generation Studio */}
      <VideoStudioModal
        isOpen={videoStudioOpen}
        onClose={() => {
          setVideoStudioOpen(false);
          setVideoReferenceImage(null);
        }}
        initialPrompt={videoStudioPrompt}
        initialReferenceImage={videoReferenceImage}
        onSendToVoiceStudio={(voiceoverPrompt) => {
          setVoiceScriptSeed(voiceoverPrompt);
          setIsVoiceModalOpen(true);
        }}
        onInsertToChat={(videoUrl, promptText, videoSpec) => {
          setActiveTab('chat');
          const motionDetails = videoSpec
            ? `\n- Motion Control: ${videoSpec.cameraMotion}\n- Resolution: ${videoSpec.resolution}\n- Duration: ${videoSpec.duration}s\n- Model Engine: ${videoSpec.modelEngine}`
            : '';
          handleSendMessage(
            `Here is a VideoX-Fun motion video generation concept for "${promptText}":\n\nPreview Link: ${videoUrl}${motionDetails}\n\nBreak down how to maximize retention and conversion with this motion piece across TikTok/Reels or campaign ads.`
          );
        }}
      />

      {/* REA Data & Architecture Inspector Modal */}
      <ReaInspectorModal
        isOpen={reaInspectorOpen}
        onClose={() => setReaInspectorOpen(false)}
        threads={threads}
        customEts={customEts}
        memoryItems={memoryItems}
        theme={theme}
        activeEtId={activeEtId}
        userEmail={currentUser?.email}
        onSendEvidenceToChat={(promptText) => {
          setActiveTab('chat');
          handleSelectEt('et-rea-inspector');
          handleSendMessage(promptText);
        }}
        onLoadPromptToChat={(promptText) => {
          handleSelectEt('et-rea-inspector');
          setInput(promptText);
          setActiveTab('chat');
          setTimeout(() => {
            textareaRef.current?.focus();
          }, 50);
        }}
      />

      {/* Custom ET (Gems) Modal */}
      <CustomEtModal
        isOpen={isCustomEtModalOpen}
        onClose={() => {
          setIsCustomEtModalOpen(false);
          setEditingCustomEt(null);
        }}
        onSave={handleSaveCustomEt}
        onDelete={handleDeleteCustomEt}
        editingEt={editingCustomEt || undefined}
      />

      {/* Persistent Memory Bank Modal */}
      <MemoryBankModal
        isOpen={isMemoryBankModalOpen}
        onClose={() => setIsMemoryBankModalOpen(false)}
        memories={memoryItems}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
      />

      {/* Voice Studio, Cloning & Live Conversation Modal */}
      <VoiceAdvisorModal
        isOpen={isVoiceModalOpen}
        onClose={() => {
          setIsVoiceModalOpen(false);
          setVoiceScriptSeed('');
        }}
        activeCustomEt={activeCustomEt}
        activeLens={activeLens}
        useWebSearch={useWebSearch}
        initialScriptText={voiceScriptSeed}
        onVoiceTurnSubmit={async (spokenPrompt, onResponseReady) => {
          await handleSendMessage(spokenPrompt, [], true, (finalText) => {
            onResponseReady(finalText);
          });
        }}
      />

      {/* Open WebUI Valves & Sampling Parameters Modal */}
      <ValvesModal
        isOpen={valvesModalOpen}
        onClose={() => setValvesModalOpen(false)}
        valves={valves}
        onChangeValves={setValves}
      />
    </div>
  );
}
