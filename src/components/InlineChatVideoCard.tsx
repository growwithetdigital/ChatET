import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Download,
  Film,
  Radio,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { GeneratedVideoSpec, GeneratedVideoFrame } from '../types';
import { renderImageViaBrowserDiffusion } from '../utils/clientImageRenderer';

interface InlineChatVideoCardProps {
  videoSpec: GeneratedVideoSpec;
  onSendToVoiceStudio?: (script: string) => void;
  onOpenVideoStudio?: (prompt: string, firstFrameUrl?: string) => void;
}

export const InlineChatVideoCard: React.FC<InlineChatVideoCardProps> = ({
  videoSpec,
  onSendToVoiceStudio,
  onOpenVideoStudio,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgsRef = useRef<HTMLImageElement[]>([]);
  const rafRef = useRef<number | null>(null);
  const progressRef = useRef(0);

  const [imagesReady, setImagesReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0..1
  const [isExporting, setIsExporting] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const dims =
    videoSpec.aspectRatio === '9:16'
      ? { w: 720, h: 1280 }
      : videoSpec.aspectRatio === '1:1'
      ? { w: 960, h: 960 }
      : { w: 1280, h: 720 };

  const frames = videoSpec.frames || [];
  const durationMs = Math.max(4000, (videoSpec.duration || 10) * 1000);

  // Preload all keyframe images (falling back cleanly to proxy URL on error)
  useEffect(() => {
    let cancelled = false;
    setImagesReady(false);

    const loadFrame = (frame: GeneratedVideoFrame) =>
      new Promise<HTMLImageElement>((resolve) => {
        const tryUrl = (targetUrl: string, onFail: () => void) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = onFail;
          img.src = targetUrl;
        };

        tryUrl(frame.url, async () => {
          if (frame.fallbackUrl && frame.fallbackUrl !== frame.url) {
            tryUrl(frame.fallbackUrl, async () => {
              if (frame.prompt) {
                const recovered = await renderImageViaBrowserDiffusion({
                  prompt: frame.prompt,
                  width: frame.width || dims.w,
                  height: frame.height || dims.h,
                  seed: frame.seed,
                });
                if (recovered?.url) {
                  tryUrl(recovered.url, () => resolve(new Image()));
                  return;
                }
              }
              resolve(new Image());
            });
          } else {
            resolve(new Image());
          }
        });
      });

    Promise.all(frames.map((f) => loadFrame(f))).then((imgs) => {
      if (cancelled) return;
      loadedImgsRef.current = imgs.filter((i) => i.complete && i.naturalWidth > 0);
      setImagesReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [videoSpec]);

  const drawCompositeFrame = (normT: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, w, h);

    const imgs = loadedImgsRef.current;
    if (imgs.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Preparing motion storyboard frames...', w / 2, h / 2);
      return;
    }

    const count = imgs.length;
    const scaled = Math.min(0.9999, Math.max(0, normT)) * count;
    const idx = Math.floor(scaled);
    const localT = scaled - idx;
    const nextIdx = Math.min(count - 1, idx + 1);

    const drawSingleWithMotion = (img: HTMLImageElement, beatProgress: number, alpha: number) => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      ctx.save();
      ctx.globalAlpha = alpha;

      const motion = (videoSpec.cameraMotion || 'zoom_in').toLowerCase();
      let scale = 1.06 + beatProgress * 0.08;
      let shiftX = 0;
      let shiftY = 0;

      if (motion.includes('pan')) {
        scale = 1.14;
        shiftX = (beatProgress - 0.5) * -0.07 * w;
      } else if (motion.includes('tilt')) {
        scale = 1.14;
        shiftY = (beatProgress - 0.5) * -0.07 * h;
      } else if (motion.includes('orbit')) {
        scale = 1.12;
        shiftX = Math.sin(beatProgress * Math.PI) * 0.03 * w;
        shiftY = Math.cos(beatProgress * Math.PI) * 0.02 * h;
      } else if (motion.includes('drone')) {
        scale = 1.18 - beatProgress * 0.1;
        shiftY = (1 - beatProgress) * -0.03 * h;
      }

      const imgRatio = img.naturalWidth / img.naturalHeight;
      const canvasRatio = w / h;
      let baseW = w;
      let baseH = h;
      if (imgRatio > canvasRatio) {
        baseH = h;
        baseW = h * imgRatio;
      } else {
        baseW = w;
        baseH = w / imgRatio;
      }

      const drawW = baseW * scale;
      const drawH = baseH * scale;
      const drawX = (w - drawW) / 2 + shiftX;
      const drawY = (h - drawH) / 2 + shiftY;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();
    };

    const crossfadeWindow = 0.22;
    if (localT > 1 - crossfadeWindow && nextIdx !== idx) {
      const fade = (localT - (1 - crossfadeWindow)) / crossfadeWindow;
      drawSingleWithMotion(imgs[idx], localT, 1);
      drawSingleWithMotion(imgs[nextIdx], 0, fade);
    } else {
      drawSingleWithMotion(imgs[idx], localT, 1);
    }

    // Subtle bottom cinema vignette + beat caption
    const grad = ctx.createLinearGradient(0, h * 0.72, 0, h);
    grad.addColorStop(0, 'rgba(4, 8, 20, 0)');
    grad.addColorStop(1, 'rgba(4, 8, 20, 0.85)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    const caption = frames[idx]?.caption || `Beat ${idx + 1}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    ctx.font = `600 ${Math.max(18, Math.round(w * 0.018))}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(caption, Math.round(w * 0.035), h - Math.round(h * 0.055));
  };

  useEffect(() => {
    if (!isPlaying) {
      drawCompositeFrame(progress);
    }
  }, [imagesReady, progress, videoSpec, isPlaying]);

  useEffect(() => {
    if (!isPlaying || !imagesReady) return;
    let startTimestamp: number | null = null;
    let lastUiSync = 0;
    const initialProgress = progressRef.current;

    const step = (ts: number) => {
      if (startTimestamp === null) startTimestamp = ts - initialProgress * durationMs;
      const elapsed = (ts - startTimestamp) % durationMs;
      const nextP = elapsed / durationMs;
      progressRef.current = nextP;
      drawCompositeFrame(nextP);
      if (ts - lastUiSync > 60) {
        lastUiSync = ts;
        setProgress(nextP);
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, imagesReady, durationMs]);

  const handleExportWebM = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isExporting || loadedImgsRef.current.length === 0) return;
    setIsExporting(true);
    const wasPlaying = isPlaying;
    setIsPlaying(false);

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();
      const exportDuration = Math.min(8000, durationMs);
      const recStart = performance.now();

      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          const p = Math.min(1, (now - recStart) / exportDuration);
          drawCompositeFrame(p);
          setProgress(p);
          if (p < 1) {
            requestAnimationFrame(tick);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(tick);
      });

      recorder.stop();
      await stopped;

      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chatet-video-${Date.now()}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('WebM export failed:', err);
    } finally {
      setIsExporting(false);
      if (wasPlaying) setIsPlaying(true);
    }
  };

  const activeBeatIndex = Math.min(
    Math.max(0, frames.length - 1),
    Math.floor(progress * Math.max(1, frames.length))
  );

  return (
    <div className="my-3 rounded-2xl overflow-hidden border border-sky-500/25 bg-[#040814] not-prose shadow-lg">
      {/* Canvas Stage */}
      <div className="relative bg-black flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={dims.w}
          height={dims.h}
          className={`w-full h-auto max-h-[400px] object-contain ${
            videoSpec.aspectRatio === '9:16' ? 'max-w-[260px]' : ''
          }`}
        />

        {!imagesReady && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#040814]/85 text-xs text-sky-300 gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Loading keyframe sequence...</span>
          </div>
        )}
      </div>

      {/* Controls & Timeline Bar */}
      <div className="px-3.5 py-2.5 bg-[#081124] border-t border-sky-500/15 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              disabled={!imagesReady || isExporting}
              className="p-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-40"
              title={isPlaying ? 'Pause motion preview' : 'Play motion preview'}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-100 truncate">
                {videoSpec.title}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                {videoSpec.duration}s · {videoSpec.aspectRatio} · {videoSpec.cameraMotion}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportWebM}
              disabled={!imagesReady || isExporting}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium flex items-center gap-1.5 disabled:opacity-40 transition-colors"
            >
              {isExporting ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin text-sky-400" />
                  <span>Recording...</span>
                </>
              ) : (
                <>
                  <Download className="w-3 h-3 text-sky-400" />
                  <span>Export .webm</span>
                </>
              )}
            </button>

            {onSendToVoiceStudio && videoSpec.voiceoverScript && (
              <button
                type="button"
                onClick={() => onSendToVoiceStudio(videoSpec.voiceoverScript)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium flex items-center gap-1.5 transition-colors"
              >
                <Radio className="w-3 h-3 text-cyan-400" />
                <span>Voiceover</span>
              </button>
            )}

            {onOpenVideoStudio && (
              <button
                type="button"
                onClick={() => onOpenVideoStudio(videoSpec.title, frames[0]?.url)}
                className="px-2.5 py-1.5 rounded-lg bg-sky-950 hover:bg-sky-900 border border-sky-500/40 text-sky-300 text-[11px] font-medium flex items-center gap-1.5 transition-colors"
              >
                <Film className="w-3 h-3" />
                <span>Studio</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrubber & Beat Pills */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(e) => {
              setIsPlaying(false);
              const val = Number(e.target.value) / 1000;
              setProgress(val);
              drawCompositeFrame(val);
            }}
            className="w-full accent-sky-400 cursor-pointer h-1.5"
          />

          {frames.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {frames.map((frame, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      const p = i / frames.length + 0.02;
                      setProgress(p);
                      drawCompositeFrame(p);
                    }}
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono whitespace-nowrap transition-colors ${
                      activeBeatIndex === i
                        ? 'bg-sky-950 text-sky-300 border-sky-500/50'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {frame.caption}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                className="text-[11px] text-slate-400 hover:text-sky-300 flex items-center gap-1 shrink-0"
              >
                <span>Script &amp; Spec</span>
                {showDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
          )}
        </div>

        {showDetails && (
          <div className="pt-2 border-t border-slate-800/80 space-y-2 text-xs">
            {videoSpec.voiceoverScript && (
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 mb-1">
                  Voiceover Script
                </div>
                <p className="leading-relaxed">&ldquo;{videoSpec.voiceoverScript}&rdquo;</p>
              </div>
            )}
            <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400 overflow-x-auto">
              <div className="flex items-center gap-1.5 text-sky-400 mb-1">
                <Terminal className="w-3 h-3" />
                <span>{videoSpec.engine}</span>
              </div>
              <code>{videoSpec.cliCommand}</code>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
