import React, { useState, useEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import {
  Copy,
  Check,
  ShieldCheck,
  ShieldAlert,
  User,
  CornerDownRight,
  Maximize2,
  Download,
  ExternalLink,
  FileText,
  File,
  X,
  Volume2,
  Square,
  Pause,
  Play,
  Globe,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  GitFork,
  Code2,
  Scale,
  Sparkles,
  Film,
} from 'lucide-react';
import { ArenaModelId, ArtifactItem, GeneratedImageAsset, Message } from '../types';
import { speakWithWebSpeech, stopActiveSpeech, isWebSpeechSupported } from '../utils/audioPlayer';
import { InlineChatVideoCard } from './InlineChatVideoCard';
import { renderImageViaBrowserDiffusion } from '../utils/clientImageRenderer';

interface ChatMessageProps {
  message: Message;
  onClarify?: (text: string) => void;
  onOpenImageStudioWithPrompt?: (prompt: string) => void;
  onMemoryDetected?: (category: string, content: string) => void;
  onRegenerate?: (messageId: string) => void;
  onSwitchBranch?: (messageId: string, nextIndex: number) => void;
  onRateMessage?: (messageId: string, rating: 'up' | 'down' | null) => void;
  onForkFromMessage?: (messageId: string) => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  onVerifyMessage?: (messageId: string) => Promise<void>;
  onCompareMessage?: (messageId: string, compareModelId?: ArenaModelId) => Promise<void>;
  onArenaVote?: (messageId: string, winner: 'left' | 'right' | 'tie') => void;
  onArenaSynthesize?: (messageId: string) => Promise<void>;
  onAnimateImageInChat?: (imageUrl: string, prompt: string) => void;
  onSendToVoiceStudio?: (script: string) => void;
  onOpenVideoStudioWithFrame?: (prompt: string, imageUrl?: string) => void;
  showTreeControls?: boolean;
  autoArtifacts?: boolean;
  isBusyStreaming?: boolean;
}

const GeneratedImageAssetCard: React.FC<{
  asset: GeneratedImageAsset;
  onOpenLightbox: (src: string, alt: string) => void;
  onAnimateImage?: (imageUrl: string, prompt: string) => void;
}> = ({ asset, onOpenLightbox, onAnimateImage }) => {
  const [imgSrc, setImgSrc] = useState(asset.url);
  const [failed, setFailed] = useState(false);
  const [isRecovering, setIsRecovering] = useState(false);
  const attemptedBrowserRecoveryRef = useRef(false);

  useEffect(() => {
    setImgSrc(asset.url);
    setFailed(false);
    setIsRecovering(false);
    attemptedBrowserRecoveryRef.current = false;
  }, [asset.url]);

  const recoverViaBrowser = async () => {
    if (isRecovering) return;
    setIsRecovering(true);
    setFailed(false);
    try {
      const recovered = await renderImageViaBrowserDiffusion({
        prompt: asset.prompt,
        width: asset.width || 1280,
        height: asset.height || 720,
        seed: asset.seed,
      });
      if (recovered?.url) {
        setImgSrc(recovered.url);
        setFailed(false);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setIsRecovering(false);
    }
  };

  const handleImageError = () => {
    if (asset.fallbackUrl && imgSrc !== asset.fallbackUrl && !attemptedBrowserRecoveryRef.current) {
      setImgSrc(asset.fallbackUrl);
      return;
    }
    if (!attemptedBrowserRecoveryRef.current) {
      attemptedBrowserRecoveryRef.current = true;
      recoverViaBrowser();
      return;
    }
    setFailed(true);
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const response = await fetch(imgSrc);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chatet-${asset.width}x${asset.height}-${asset.seed}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      const a = document.createElement('a');
      a.href = imgSrc;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  return (
    <div className="rounded-xl overflow-hidden border border-sky-500/25 bg-[#040814] shadow-lg flex flex-col">
      <div
        className="relative cursor-pointer bg-[#040814] flex items-center justify-center min-h-[180px] max-h-[380px] overflow-hidden group/img"
        onClick={() => !failed && !isRecovering && onOpenLightbox(imgSrc, asset.prompt)}
      >
        {isRecovering ? (
          <div className="p-8 flex flex-col items-center justify-center gap-2 text-xs text-sky-300">
            <RefreshCw className="w-5 h-5 animate-spin text-sky-400" />
            <span>Rendering image via backup engine...</span>
          </div>
        ) : !failed ? (
          <img
            src={imgSrc}
            alt={asset.prompt}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={handleImageError}
            className="w-full h-full max-h-[380px] object-contain transition-transform duration-300 group-hover/img:scale-[1.01]"
          />
        ) : (
          <div className="p-6 text-center text-xs text-slate-400 flex flex-col items-center gap-2.5">
            <span>Image render timed out on external engine.</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                recoverViaBrowser();
              }}
              className="px-3 py-1.5 rounded-lg bg-sky-950 hover:bg-sky-900 border border-sky-500/40 text-sky-300 flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Render</span>
            </button>
          </div>
        )}
      </div>

      <div className="px-3 py-2 bg-[#081124] border-t border-sky-500/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="text-slate-400 font-mono truncate">
          {asset.width}×{asset.height} · {asset.model}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenLightbox(imgSrc, asset.prompt)}
            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1 transition-colors"
            title="Inspect full resolution"
          >
            <Maximize2 className="w-3 h-3 text-sky-400" />
            <span>Full Res</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1 transition-colors"
            title="Download image"
          >
            <Download className="w-3 h-3 text-cyan-400" />
            <span>Save</span>
          </button>
          {onAnimateImage && (
            <button
              type="button"
              onClick={() => onAnimateImage(imgSrc, asset.prompt)}
              className="px-2 py-1 rounded-lg bg-sky-950 hover:bg-sky-900 border border-sky-500/40 text-sky-300 flex items-center gap-1 transition-colors"
              title="Animate this image into a storyboard video right in chat"
            >
              <Film className="w-3 h-3" />
              <span>Animate</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  onClarify,
  onMemoryDetected,
  onRegenerate,
  onSwitchBranch,
  onRateMessage,
  onForkFromMessage,
  onOpenArtifact,
  onVerifyMessage,
  onCompareMessage,
  onArenaVote,
  onArenaSynthesize,
  onAnimateImageInChat,
  onSendToVoiceStudio,
  onOpenVideoStudioWithFrame,
  showTreeControls = true,
  autoArtifacts = true,
  isBusyStreaming = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeLightboxImg, setActiveLightboxImg] = useState<{ src: string; alt?: string } | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const isSpeakingRef = useRef(false);
  const isModel = message.role === 'model';

  // Preload browser speechSynthesis voices and clean up if unmounted while speaking
  useEffect(() => {
    if (isWebSpeechSupported()) {
      window.speechSynthesis.getVoices();
    }
    return () => {
      if (isSpeakingRef.current) {
        stopActiveSpeech();
      }
    };
  }, []);

  // Parse out any [MEMORY_RECORD: category="..." | content="..."] tags
  let cleanedContent = message.content;
  const memoryMatches: Array<{ category: string; content: string }> = [];
  const memoryRegex = /\[MEMORY_RECORD:\s*category="([^"]+)"\s*\|\s*content="([^"]+)"\]/gi;

  let match;
  while ((match = memoryRegex.exec(message.content)) !== null) {
    memoryMatches.push({
      category: match[1],
      content: match[2],
    });
  }

  if (memoryMatches.length > 0) {
    cleanedContent = cleanedContent.replace(memoryRegex, '').trim();
  }

  // Trigger auto-save if newly detected
  useEffect(() => {
    if (isModel && !message.isStreaming && memoryMatches.length > 0 && onMemoryDetected) {
      for (const mem of memoryMatches) {
        onMemoryDetected(mem.category, mem.content);
      }
    }
  }, [isModel, message.isStreaming, message.content]);

  const handleCopy = () => {
    navigator.clipboard.writeText(cleanedContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleSpeak = () => {
    if (isSpeaking) {
      stopActiveSpeech();
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setIsPaused(false);
      return;
    }

    isSpeakingRef.current = true;
    setIsSpeaking(true);
    setIsPaused(false);

    speakWithWebSpeech(cleanedContent, {
      onStart: () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
      },
      onEnd: () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setIsPaused(false);
      },
      onError: () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setIsPaused(false);
      },
    });
  };

  const handleTogglePause = () => {
    if (!isSpeaking || !isWebSpeechSupported()) return;
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  };

  const formattedTime = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: 'numeric',
    hour12: true,
  }).format(new Date(message.timestamp));

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Custom Image Renderer for Markdown with uncropped object-contain, zoom, download, and lightbox capabilities
  const renderMarkdownImage = (props: React.ImgHTMLAttributes<HTMLImageElement>) => {
    const { src, alt } = props;
    if (!src) return null;

    const handleDownload = async (e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        const response = await fetch(src);
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `chatet-render-${Date.now()}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } catch {
        const a = document.createElement('a');
        a.href = src;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
      }
    };

    return (
      <div className="my-4 group/img relative rounded-xl overflow-hidden border border-slate-700 bg-[#040814] shadow-xl">
        <div
          className="relative cursor-pointer max-h-[480px] overflow-hidden flex items-center justify-center bg-[#040814]"
          onClick={() => setActiveLightboxImg({ src, alt })}
        >
          <img
            src={src}
            alt={alt || 'Visual render'}
            referrerPolicy="no-referrer"
            className="w-full h-auto object-contain max-h-[480px] transition-transform duration-300 group-hover/img:scale-[1.01]"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover/img:opacity-100 transition-opacity flex items-end justify-between p-3">
            <div className="text-xs text-slate-200 font-medium truncate max-w-[70%]">
              {alt || 'Generated visual concept'}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDownload}
                className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 text-xs flex items-center gap-1 border border-slate-700"
                title="Download high-res image"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveLightboxImg({ src, alt });
                }}
                className="p-1.5 rounded-lg bg-cyan-950/90 hover:bg-cyan-900 text-cyan-300 text-xs flex items-center gap-1 border border-cyan-700/60"
                title="View full size"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
        {alt && (
          <div className="px-3 py-1.5 bg-slate-950/90 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
            <span className="truncate italic">{alt}</span>
            <span className="text-[10px] text-cyan-400 font-mono shrink-0 ml-2">Visual Concept</span>
          </div>
        )}
      </div>
    );
  };

  const branches = message.alternatives || [];
  const activeBranchIdx = message.activeAltIndex ?? (branches.length > 0 ? branches.length - 1 : 0);
  const currentBranch = branches.length > 0 ? branches[activeBranchIdx] : undefined;
  const activeRating = currentBranch ? currentBranch.rating ?? message.rating : message.rating;
  const displayModelLabel = currentBranch?.modelLabel || message.modelLabel;
  const displayLatencyMs = currentBranch?.latencyMs ?? message.latencyMs;

  const renderMarkdownPre = (preProps: React.HTMLAttributes<HTMLPreElement>) => {
    const child = React.Children.toArray(preProps.children)[0] as React.ReactElement<any> | undefined;
    const className = child?.props?.className || '';
    const langMatch = /language-([a-zA-Z0-9_-]+)/.exec(className);
    const language = langMatch ? langMatch[1] : 'text';
    const rawCode =
      typeof child?.props?.children === 'string'
        ? child.props.children
        : Array.isArray(child?.props?.children)
        ? child.props.children.join('')
        : '';

    const trimmed = rawCode.replace(/\n$/, '');
    const isMultiLine = trimmed.includes('\n') || trimmed.length > 80;

    if (!isMultiLine || !autoArtifacts) {
      return (
        <pre className="rounded-xl bg-[#040814] border border-sky-500/20 p-3 overflow-x-auto text-xs font-mono text-sky-100">
          {preProps.children}
        </pre>
      );
    }

    return (
      <div className="my-3 rounded-xl overflow-hidden border border-sky-500/25 bg-[#040814] not-prose">
        <div className="px-3 py-1.5 bg-[#081226] border-b border-sky-500/15 flex items-center justify-between text-[11px]">
          <span className="font-mono text-sky-300 uppercase">{language}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(trimmed)}
              className="px-2 py-0.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-1 transition-colors"
              title="Copy code"
            >
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </button>
            {onOpenArtifact && (
              <button
                type="button"
                onClick={() =>
                  onOpenArtifact({
                    id: `art-${message.id}-${language}`,
                    title: `${language.toUpperCase()} Artifact`,
                    language,
                    code: trimmed,
                  })
                }
                className="px-2 py-0.5 rounded bg-sky-600/90 hover:bg-sky-500 text-white font-medium flex items-center gap-1 transition-colors"
                title="Open in Open WebUI Artifact Canvas"
              >
                <Code2 className="w-3 h-3" />
                <span>Open Artifact</span>
              </button>
            )}
          </div>
        </div>
        <pre className="p-3 overflow-x-auto text-xs font-mono text-sky-100 leading-relaxed">
          {trimmed}
        </pre>
      </div>
    );
  };

  const hasArenaComparison = Boolean(message.arenaComparison?.active);

  return (
    <>
      <div
        className={`group relative flex flex-col w-full my-3 transition-all ${
          isModel ? 'items-start' : 'items-end'
        }`}
      >
        {/* Sender Header */}
        <div className={`flex items-center gap-2 mb-1.5 px-1 text-xs flex-wrap ${isModel ? 'flex-row' : 'flex-row-reverse'}`}>
          {isModel ? (
            <div className="flex items-center gap-2">
              <img
                src="/assets/aistudio/Gemini_Generated_Image_w89zfpw89zfpw89z_ca745922.jpeg"
                alt="ChatET"
                referrerPolicy="no-referrer"
                className="block w-7 h-7 rounded-full object-cover object-[center_30%] border border-sky-400/60 shrink-0"
              />
              <span className="font-semibold text-slate-200 tracking-wide">ChatET</span>
              {displayModelLabel && !hasArenaComparison && (
                <span className="text-[11px] font-mono text-sky-400/90">
                  · {displayModelLabel}
                </span>
              )}
              {typeof displayLatencyMs === 'number' && !message.isStreaming && !hasArenaComparison && (
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  · {(displayLatencyMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-300">Eric Thomas</span>
              <div className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[10px]">
                <User className="w-3 h-3" />
              </div>
            </div>
          )}
          <span className="text-[10px] text-slate-400 font-mono tabular-nums">{formattedTime}</span>

          {isModel && !message.isStreaming && cleanedContent && isWebSpeechSupported() && (
            <button
              type="button"
              onClick={handleToggleSpeak}
              className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                isSpeaking
                  ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/50'
                  : 'text-slate-400 hover:text-cyan-300 hover:bg-slate-800/70'
              }`}
              title={isSpeaking ? 'Stop audio playback' : 'Listen to ChatET response (Web Speech API)'}
            >
              {isSpeaking ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current text-cyan-400" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3" />
                  <span>Listen</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Message Bubble Container */}
        <div
          className={`relative rounded-2xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-sm leading-relaxed ${
            hasArenaComparison
              ? 'w-full bg-[#081124]/95 text-slate-100 border border-sky-500/25 shadow-[0_4px_24px_rgba(4,8,20,0.45)]'
              : isModel
              ? 'w-full sm:w-auto max-w-full sm:max-w-[92%] bg-[#081124]/95 text-slate-100 border border-sky-500/20 shadow-[0_4px_24px_rgba(4,8,20,0.45)]'
              : 'max-w-[92%] sm:max-w-[82%] bg-gradient-to-r from-sky-950/75 to-[#0a152e] text-slate-100 border border-sky-400/30'
          }`}
        >
          {/* User Attachments Display */}
          {!isModel && message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {message.attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 p-1.5 pr-2.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-xs"
                >
                  {att.type.startsWith('image/') && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="w-8 h-8 rounded object-contain bg-black border border-slate-700"
                    />
                  ) : att.type === 'application/pdf' ? (
                    <div className="p-1 rounded bg-rose-950/60 text-rose-400">
                      <FileText className="w-4 h-4" />
                    </div>
                  ) : (
                    <div className="p-1 rounded bg-blue-950/60 text-blue-400">
                      <File className="w-4 h-4" />
                    </div>
                  )}
                  <div className="flex flex-col text-left">
                    <span className="font-medium text-slate-200 truncate max-w-[150px]">{att.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">{formatFileSize(att.size)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Arena Side-by-Side Comparison View */}
          {isModel && message.arenaComparison?.active ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {(['left', 'right'] as const).map((side) => {
                  const branch = message.arenaComparison![side];
                  const isWinner = message.arenaComparison?.winner === side;
                  return (
                    <div
                      key={side}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${
                        isWinner
                          ? 'bg-sky-950/40 border-sky-400/70'
                          : 'bg-[#040814]/80 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-800/80">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                side === 'left'
                                  ? 'bg-sky-950 text-sky-300'
                                  : 'bg-cyan-950 text-cyan-300'
                              }`}
                            >
                              {side === 'left' ? 'MODEL A' : 'MODEL B'}
                            </span>
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {branch.modelLabel}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                            {branch.isStreaming
                              ? 'Streaming...'
                              : typeof branch.latencyMs === 'number'
                              ? `${(branch.latencyMs / 1000).toFixed(1)}s`
                              : ''}
                          </div>
                        </div>

                        <div className="prose prose-invert prose-sm max-w-none text-slate-200 text-sm leading-relaxed prose-p:my-1.5 prose-strong:text-cyan-200 prose-code:text-cyan-300">
                          <Markdown
                            components={{
                              img: renderMarkdownImage,
                              pre: renderMarkdownPre,
                            }}
                          >
                            {branch.content || (branch.isStreaming ? '' : branch.error || '')}
                          </Markdown>
                          {branch.isStreaming && (
                            <span className="inline-block w-2 h-4 ml-1 bg-cyan-400 animate-pulse align-middle" />
                          )}
                        </div>
                      </div>

                      {branch.sources && branch.sources.length > 0 && (
                        <div className="mt-3 pt-2 border-t border-slate-800/70 text-[11px] text-emerald-400 font-mono">
                          {branch.sources.length} Verified Web Sources
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Arena Vote & Synthesize Controls */}
              {!message.arenaComparison.left.isStreaming && !message.arenaComparison.right.isStreaming && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-slate-400 font-mono mr-1">Arena Vote:</span>
                    {onArenaVote && (
                      <>
                        <button
                          type="button"
                          onClick={() => onArenaVote(message.id, 'left')}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                            message.arenaComparison.winner === 'left'
                              ? 'bg-sky-600 text-white border-sky-400'
                              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          A is Better
                        </button>
                        <button
                          type="button"
                          onClick={() => onArenaVote(message.id, 'tie')}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                            message.arenaComparison.winner === 'tie'
                              ? 'bg-sky-600 text-white border-sky-400'
                              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          Tie
                        </button>
                        <button
                          type="button"
                          onClick={() => onArenaVote(message.id, 'right')}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                            message.arenaComparison.winner === 'right'
                              ? 'bg-sky-600 text-white border-sky-400'
                              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          B is Better
                        </button>
                      </>
                    )}
                  </div>

                  {onArenaSynthesize && (
                    <button
                      type="button"
                      disabled={isSynthesizing}
                      onClick={async () => {
                        setIsSynthesizing(true);
                        try {
                          await onArenaSynthesize(message.id);
                        } finally {
                          setIsSynthesizing(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 text-white font-semibold text-[11px] flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${isSynthesizing ? 'animate-spin' : ''}`} />
                      <span>{isSynthesizing ? 'Synthesizing...' : 'Synthesize Best Answer (MoA)'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Mixture-of-Agents Synthesized Verdict */}
              {message.arenaComparison.synthesis && (
                <div className="p-3.5 rounded-xl bg-sky-950/35 border border-sky-400/40 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-sky-300">
                    <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                    <span>Mixture-of-Agents Synthesis</span>
                  </div>
                  <div className="prose prose-invert prose-sm max-w-none text-slate-100 leading-relaxed">
                    <Markdown components={{ img: renderMarkdownImage, pre: renderMarkdownPre }}>
                      {message.arenaComparison.synthesis}
                    </Markdown>
                  </div>
                </div>
              )}
            </div>
          ) : isModel ? (
            /* Standard Single-Model Markdown Output + In-Chat Media */
            <div className="space-y-3">
              {(cleanedContent || message.isStreaming) && (
                <div className="prose prose-invert prose-sm max-w-none space-y-2.5 text-slate-200 text-sm leading-relaxed prose-headings:font-heading prose-headings:text-slate-100 prose-headings:font-bold prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5 prose-strong:text-cyan-200 prose-code:text-cyan-300 prose-code:bg-slate-950 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:border prose-code:border-slate-800">
                  <Markdown
                    components={{
                      img: renderMarkdownImage,
                      pre: renderMarkdownPre,
                    }}
                  >
                    {cleanedContent}
                  </Markdown>
                  {message.isStreaming && (
                    <span className="inline-block w-2 h-4 ml-1 bg-cyan-400 animate-pulse align-middle" />
                  )}
                </div>
              )}

              {/* High-Resolution In-Chat Image Grid */}
              {message.generatedImages && message.generatedImages.length > 0 && (
                <div
                  className={`grid gap-3 pt-1 ${
                    message.generatedImages.length === 1
                      ? 'grid-cols-1'
                      : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {message.generatedImages.map((img) => (
                    <GeneratedImageAssetCard
                      key={img.id}
                      asset={img}
                      onOpenLightbox={(src, alt) => setActiveLightboxImg({ src, alt })}
                      onAnimateImage={onAnimateImageInChat}
                    />
                  ))}
                </div>
              )}

              {/* In-Chat Animated Storyboard Video Player */}
              {message.generatedVideo && (
                <InlineChatVideoCard
                  videoSpec={message.generatedVideo}
                  onSendToVoiceStudio={onSendToVoiceStudio}
                  onOpenVideoStudio={onOpenVideoStudioWithFrame}
                />
              )}

              {/* Claim & Fact Verification Audit Panel */}
              {message.claimAudit && (
                <div className="mt-3 p-3 rounded-xl bg-[#040814]/90 border border-sky-500/25 space-y-2 not-prose text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {message.claimAudit.confidenceLevel === 'High' ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-amber-400" />
                      )}
                      <span
                        className={
                          message.claimAudit.confidenceLevel === 'High'
                            ? 'text-emerald-300'
                            : message.claimAudit.confidenceLevel === 'Moderate'
                            ? 'text-sky-300'
                            : 'text-amber-300'
                        }
                      >
                        Confidence Audit: {message.claimAudit.confidenceLevel}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      Self-Verification Check
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{message.claimAudit.summary}</p>
                  {message.claimAudit.verifiedClaims.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                        Verified / Directly Supported
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
                        {message.claimAudit.verifiedClaims.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {message.claimAudit.assumptionsOrGaps.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                        Assumptions / Confirm Before Acting
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-400">
                        {message.claimAudit.assumptionsOrGaps.map((g, idx) => (
                          <li key={idx}>{g}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Google Search Grounding Sources */}
              {message.sources && message.sources.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-800/70 not-prose">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-emerald-400 mb-2">
                    <Globe className="w-3 h-3" />
                    <span>Verified Web Sources ({message.sources.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {message.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 hover:bg-slate-800 text-xs text-cyan-300 border border-slate-800 hover:border-cyan-500/40 transition-all max-w-[260px]"
                        title={src.uri}
                      >
                        <span className="truncate">{src.title || src.uri}</span>
                        <ExternalLink className="w-3 h-3 flex-shrink-0 text-slate-400" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Memory Recorded Notice Badge */}
              {memoryMatches.length > 0 && (
                <div className="mt-3 pt-2 space-y-1.5 not-prose">
                  {memoryMatches.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-xl bg-cyan-950/60 border border-cyan-800/70 text-[11px] text-cyan-200 flex items-center gap-2"
                    >
                      <span className="text-xs">🧠</span>
                      <span>
                        <strong className="text-cyan-300 font-mono uppercase">Saved to Memory:</strong> &ldquo;{m.content}&rdquo;
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="whitespace-pre-wrap text-slate-100 font-medium">
              {message.content}
            </div>
          )}

          {/* Bottom Controls: Verification, Arena Compare, Open-Assistant Tree Controls & Audio */}
          {isModel && !message.isStreaming && (
            <div className="mt-3 pt-2.5 border-t border-sky-500/15 flex items-center justify-between gap-2 text-xs text-slate-400 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11px] text-sky-400/90 font-mono">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                  7 Rules
                </span>

                {showTreeControls && branches.length > 1 && onSwitchBranch && (
                  <>
                    <span aria-hidden="true">·</span>
                    <div className="inline-flex items-center gap-0.5 font-mono tabular-nums text-[11px] text-slate-300">
                      <button
                        type="button"
                        onClick={() =>
                          onSwitchBranch(
                            message.id,
                            (activeBranchIdx - 1 + branches.length) % branches.length
                          )
                        }
                        className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-sky-300 transition-colors"
                        title="Previous branch response"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1">
                        {activeBranchIdx + 1} / {branches.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onSwitchBranch(message.id, (activeBranchIdx + 1) % branches.length)
                        }
                        className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-sky-300 transition-colors"
                        title="Next branch response"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}

                {message.sources && message.sources.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[11px] text-emerald-400 font-mono">
                      Web Grounded
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {/* Confidence / Fact Verification Audit */}
                {onVerifyMessage && cleanedContent && !hasArenaComparison && (
                  <button
                    type="button"
                    disabled={isVerifying || isBusyStreaming}
                    onClick={async () => {
                      setIsVerifying(true);
                      try {
                        await onVerifyMessage(message.id);
                      } finally {
                        setIsVerifying(false);
                      }
                    }}
                    className={`p-1 px-2 rounded transition-colors flex items-center gap-1 text-[11px] disabled:opacity-40 ${
                      message.claimAudit
                        ? 'text-emerald-300 bg-emerald-950/40'
                        : 'hover:bg-slate-800 hover:text-emerald-300'
                    }`}
                    title="Verify factual claims, sources, and confidence"
                  >
                    <ShieldCheck className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
                    <span className="text-[10px]">
                      {isVerifying ? 'Auditing...' : message.claimAudit ? 'Re-Verify' : 'Verify'}
                    </span>
                  </button>
                )}

                {/* Arena Compare Second Opinion */}
                {onCompareMessage && cleanedContent && !hasArenaComparison && !message.generatedImages && !message.generatedVideo && (
                  <button
                    type="button"
                    disabled={isComparing || isBusyStreaming}
                    onClick={async () => {
                      setIsComparing(true);
                      try {
                        await onCompareMessage(message.id);
                      } finally {
                        setIsComparing(false);
                      }
                    }}
                    className="p-1 px-2 rounded hover:bg-slate-800 hover:text-sky-300 transition-colors flex items-center gap-1 text-[11px] disabled:opacity-40"
                    title="Run a second Arena model side-by-side for comparison"
                  >
                    <Scale className={`w-3.5 h-3.5 ${isComparing ? 'animate-spin' : ''}`} />
                    <span className="text-[10px]">{isComparing ? 'Comparing...' : 'Compare'}</span>
                  </button>
                )}

                {/* RLHF Thumbs Up / Down (Open-Assistant) */}
                {showTreeControls && onRateMessage && (
                  <div className="inline-flex items-center gap-0.5 mr-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onRateMessage(message.id, activeRating === 'up' ? null : 'up')
                      }
                      className={`p-1 rounded transition-colors ${
                        activeRating === 'up'
                          ? 'text-emerald-400 bg-emerald-950/60'
                          : 'hover:bg-slate-800 hover:text-emerald-300'
                      }`}
                      title="Open-Assistant RLHF: Helpful response"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRateMessage(message.id, activeRating === 'down' ? null : 'down')
                      }
                      className={`p-1 rounded transition-colors ${
                        activeRating === 'down'
                          ? 'text-rose-400 bg-rose-950/60'
                          : 'hover:bg-slate-800 hover:text-rose-300'
                      }`}
                      title="Open-Assistant RLHF: Needs improvement"
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Regenerate Alternative Branch */}
                {showTreeControls && onRegenerate && !hasArenaComparison && (
                  <button
                    type="button"
                    disabled={isBusyStreaming}
                    onClick={() => onRegenerate(message.id)}
                    className="p-1 px-1.5 rounded hover:bg-slate-800 hover:text-sky-300 transition-colors flex items-center gap-1 text-[11px] disabled:opacity-40"
                    title="Regenerate as new Open-Assistant branch"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span className="text-[10px] hidden sm:inline">Regenerate</span>
                  </button>
                )}

                {/* Fork Thread From Message */}
                {showTreeControls && onForkFromMessage && (
                  <button
                    type="button"
                    disabled={isBusyStreaming}
                    onClick={() => onForkFromMessage(message.id)}
                    className="p-1 px-1.5 rounded hover:bg-slate-800 hover:text-sky-300 transition-colors flex items-center gap-1 text-[11px] disabled:opacity-40"
                    title="Fork new conversation branch from here"
                  >
                    <GitFork className="w-3 h-3" />
                    <span className="text-[10px] hidden sm:inline">Fork</span>
                  </button>
                )}

                {isWebSpeechSupported() && cleanedContent && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleToggleSpeak}
                      className={`p-1 px-1.5 rounded transition-colors flex items-center gap-1 text-[11px] ${
                        isSpeaking
                          ? 'bg-sky-950 text-sky-300 border border-sky-600/50'
                          : 'hover:bg-slate-800 hover:text-sky-300'
                      }`}
                      title={
                        isSpeaking
                          ? 'Stop audio playback'
                          : 'Listen to response using Web Speech API'
                      }
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="w-3 h-3 fill-current text-sky-400" />
                          <span className="text-[10px] font-medium">Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span className="text-[10px] hidden sm:inline">Listen</span>
                        </>
                      )}
                    </button>

                    {isSpeaking && (
                      <button
                        type="button"
                        onClick={handleTogglePause}
                        className="p-1 px-2 rounded bg-slate-800/90 hover:bg-slate-700 text-sky-300 border border-slate-700 transition-colors flex items-center gap-1 text-[11px]"
                        title={isPaused ? 'Resume audio playback' : 'Pause audio playback'}
                      >
                        {isPaused ? (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span className="text-[10px]">Resume</span>
                          </>
                        ) : (
                          <>
                            <Pause className="w-3 h-3" />
                            <span className="text-[10px]">Pause</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCopy}
                  className="p-1 px-1.5 rounded hover:bg-slate-800 hover:text-slate-200 transition-colors flex items-center gap-1 text-[11px]"
                  title="Copy response text"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400 text-[10px]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="text-[10px] hidden sm:inline">Copy</span>
                    </>
                  )}
                </button>

                {onClarify && (
                  <button
                    type="button"
                    onClick={() => onClarify('Could you drill deeper into the specific tradeoffs and missing variables here?')}
                    className="p-1 px-1.5 rounded hover:bg-slate-800 hover:text-sky-300 transition-colors flex items-center gap-1 text-[11px]"
                    title="Prompt follow-up depth"
                  >
                    <CornerDownRight className="w-3 h-3" />
                    <span className="text-[10px] hidden sm:inline">Drill Deeper</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Modal for Full Size Viewing */}
      {activeLightboxImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => setActiveLightboxImg(null)}
        >
          <div className="relative max-w-5xl max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setActiveLightboxImg(null)}
              className="absolute -top-10 right-0 p-2 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={activeLightboxImg.src}
              alt={activeLightboxImg.alt || 'Full size'}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[85vh] object-contain rounded-xl border border-slate-700 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
            {activeLightboxImg.alt && (
              <div className="mt-3 px-4 py-1.5 rounded-full bg-slate-900/90 border border-slate-700 text-xs text-slate-300 max-w-xl truncate text-center">
                {activeLightboxImg.alt}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
