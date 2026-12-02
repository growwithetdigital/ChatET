import React, { useState, useEffect, useRef } from 'react';
import {
  Film,
  Sparkles,
  Download,
  Copy,
  Check,
  X,
  Play,
  Pause,
  RefreshCw,
  Video,
  Camera,
  MonitorPlay,
  Upload,
  Mic,
  Image as ImageIcon,
} from 'lucide-react';
import { resolveImageWithFallback } from '../utils/clientImageRenderer';

interface VideoStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertToChat?: (videoUrl: string, prompt: string, videoSpec?: any) => void;
  onSendToVoiceStudio?: (voiceoverSeedPrompt: string) => void;
  initialPrompt?: string;
  initialReferenceImage?: string | null;
}

interface VideoPreset {
  id: string;
  name: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  duration: number;
  cameraMotion: string;
  prompt: string;
}

const VIDEO_PRESETS: VideoPreset[] = [
  {
    id: 'preset-pod-reels',
    name: 'Budderfly 15s TikTok / Reels Shirt Reveal',
    aspectRatio: '9:16',
    duration: 15,
    cameraMotion: 'zoom_in',
    prompt:
      'High-energy vertical fashion reveal of a premium heavyweight washed-black graphic t-shirt with retro 70s screen-print art. Camera starts with extreme close-up of textured distressed ink and cotton fibers, then smoothly orbits around model wearing the shirt in warm golden hour studio lighting, cinematic motion blur, 60fps photorealistic.',
  },
  {
    id: 'preset-cinema-doc',
    name: 'Cinematic 35mm Documentary Tracking Shot',
    aspectRatio: '16:9',
    duration: 10,
    cameraMotion: 'pan_right',
    prompt:
      'Cinematic 35mm documentary film footage, warm amber tungsten lighting in an authentic analog music mastering studio. Camera slowly dollies past vintage reel-to-reel tape machines towards an artisan mixing console, subtle lens flare, Kodak film grain.',
  },
  {
    id: 'preset-luxury-drone',
    name: 'Luxury Penthouse Aerial Glide',
    aspectRatio: '16:9',
    duration: 10,
    cameraMotion: 'drone',
    prompt:
      'Slow, majestic drone glide through floor-to-ceiling glass of a modern minimalist penthouse overlooking Manhattan skyline at dusk. Warm architectural lighting, twilight reflections, ultra-smooth stabilized gimbal motion.',
  },
  {
    id: 'preset-product-turntable',
    name: 'Minimalist Product 360 Turntable',
    aspectRatio: '1:1',
    duration: 5,
    cameraMotion: 'orbit',
    prompt:
      'Precision 360-degree turntable product showcase of a luxury matte black textured ceramic mug on a brushed titanium pedestal. Dramatic edge rim lighting, soft shadow falloff, commercial studio environment.',
  },
];

const CAMERA_MOTIONS = [
  { id: 'zoom_in', label: 'Dramatic Zoom In', desc: 'Pushes inward focusing on subject detail' },
  { id: 'pan_right', label: 'Smooth Pan Right', desc: 'Horizontal tracking across the scene' },
  { id: 'tilt_up', label: 'Cinematic Tilt Up', desc: 'Vertical upward tilt revealing scale' },
  { id: 'orbit', label: '360 Dynamic Orbit', desc: 'Slow parallax drift around focal subject' },
  { id: 'drone', label: 'Drone Aerial Glide', desc: 'Sweeping high-altitude stabilized glide' },
  { id: 'static', label: 'Locked Static Camera', desc: 'Subtle atmospheric shimmer only' },
];

const OPEN_VIDEO_ENGINES = [
  'Wan2.1-Fun',
  'HunyuanVideo',
  'CogVideoX-Fun',
  'LTX-Video',
  'Mochi-1',
] as const;

export const VideoStudioModal: React.FC<VideoStudioModalProps> = ({
  isOpen,
  onClose,
  onInsertToChat,
  onSendToVoiceStudio,
  initialPrompt = '',
  initialReferenceImage = null,
}) => {
  const [videoMode, setVideoMode] = useState<'t2v' | 'i2v'>(
    initialReferenceImage ? 'i2v' : 't2v'
  );
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [negativePrompt, setNegativePrompt] = useState('flickering, distorted faces, static watermark');
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(
    initialReferenceImage || null
  );
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [duration, setDuration] = useState<number>(5);
  const [cameraMotion, setCameraMotion] = useState('zoom_in');
  const [motionIntensity, setMotionIntensity] = useState<'low' | 'balanced' | 'high'>('balanced');
  const [frameworkModel, setFrameworkModel] =
    useState<(typeof OPEN_VIDEO_ENGINES)[number]>('Wan2.1-Fun');

  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExportingWebm, setIsExportingWebm] = useState(false);
  const [generatedVideo, setGeneratedVideo] = useState<{
    previewUrl: string;
    spec: any;
  } | null>(null);
  const [copiedCli, setCopiedCli] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedFrameImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (initialReferenceImage) {
      setReferenceImageUrl(initialReferenceImage);
      setVideoMode('i2v');
    }
  }, [initialReferenceImage]);

  // Animate Canvas Motion Loop whenever generatedVideo is present
  useEffect(() => {
    if (!isOpen || !generatedVideo) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = generatedVideo.previewUrl;
    loadedFrameImgRef.current = img;

    let animId = 0;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const elapsedSec = isPlaying ? ((now - startTime) / 1000) % duration : 0;
      const progress = Math.min(1, Math.max(0, elapsedSec / duration));
      // Smooth sine ease
      const ease = 0.5 - 0.5 * Math.cos(progress * Math.PI * 2);

      const intensityScale =
        motionIntensity === 'low' ? 0.5 : motionIntensity === 'high' ? 1.45 : 1.0;

      ctx.fillStyle = '#040814';
      ctx.fillRect(0, 0, w, h);

      if (img.complete && img.naturalWidth > 0) {
        let scale = 1.08;
        let offsetX = 0;
        let offsetY = 0;

        if (cameraMotion === 'zoom_in') {
          scale = 1.0 + progress * 0.22 * intensityScale;
        } else if (cameraMotion === 'pan_right') {
          scale = 1.16;
          offsetX = (0.5 - progress) * w * 0.12 * intensityScale;
        } else if (cameraMotion === 'tilt_up') {
          scale = 1.16;
          offsetY = (progress - 0.5) * h * 0.12 * intensityScale;
        } else if (cameraMotion === 'orbit') {
          scale = 1.14 + ease * 0.06 * intensityScale;
          offsetX = Math.sin(progress * Math.PI * 2) * w * 0.04 * intensityScale;
          offsetY = Math.cos(progress * Math.PI * 2) * h * 0.03 * intensityScale;
        } else if (cameraMotion === 'drone') {
          scale = 1.18 - progress * 0.12 * intensityScale;
          offsetY = -progress * h * 0.05 * intensityScale;
        } else {
          scale = 1.03 + ease * 0.02;
        }

        const drawW = w * scale;
        const drawH = h * scale;
        const dx = (w - drawW) / 2 + offsetX;
        const dy = (h - drawH) / 2 + offsetY;
        ctx.drawImage(img, dx, dy, drawW, drawH);

        // Subtle atmospheric light sheen
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, `rgba(56, 189, 248, ${0.05 + ease * 0.05})`);
        grad.addColorStop(1, 'rgba(4, 8, 20, 0.12)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.font = '600 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Rendering motion canvas frame...', w / 2, h / 2);
      }

      if (isPlaying) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    img.onload = () => {
      drawFrame(performance.now());
    };

    animId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(animId);
  }, [isOpen, generatedVideo, isPlaying, cameraMotion, duration, motionIntensity]);

  if (!isOpen) return null;

  const handleApplyPreset = (preset: VideoPreset) => {
    setPrompt(preset.prompt);
    setAspectRatio(preset.aspectRatio);
    setDuration(preset.duration);
    setCameraMotion(preset.cameraMotion);
  };

  const handleUploadKeyframe = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setReferenceImageUrl(reader.result as string);
      setVideoMode('i2v');
    };
    reader.readAsDataURL(file);
  };

  const handleEnhanceMotionPrompt = async () => {
    if (!prompt.trim() || isEnhancing) return;
    setIsEnhancing(true);
    try {
      const selectedMotionObj = CAMERA_MOTIONS.find((m) => m.id === cameraMotion);
      const res = await fetch('/api/creative/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          mode: 'video',
          styleHint: `${frameworkModel} · ${selectedMotionObj?.label || ''}`,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.enhancedPrompt) setPrompt(data.enhancedPrompt);
      }
    } catch {
      // keep existing prompt
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() && !(videoMode === 'i2v' && referenceImageUrl)) return;
    setIsGenerating(true);

    try {
      const dimensions =
        aspectRatio === '16:9'
          ? { width: 960, height: 540 }
          : aspectRatio === '9:16'
          ? { width: 540, height: 960 }
          : { width: 768, height: 768 };

      const fps = 16;
      const totalFrames = duration * fps + 1;
      const selectedMotionObj = CAMERA_MOTIONS.find((m) => m.id === cameraMotion) || CAMERA_MOTIONS[0];
      const seed = Math.floor(Math.random() * 900000);

      let previewUrl = '';
      if (videoMode === 'i2v' && referenceImageUrl) {
        previewUrl = referenceImageUrl;
      } else {
        const fullMotionPrompt = `${prompt.trim()}, dynamic camera motion: ${selectedMotionObj.label}, rendered in ${frameworkModel}, cinematic lighting, avoid: ${negativePrompt}`;
        const serverProxyUrl = `/api/image/proxy?prompt=${encodeURIComponent(fullMotionPrompt)}&width=${
          dimensions.width
        }&height=${dimensions.height}&model=flux&seed=${seed}`;
        const resolved = await resolveImageWithFallback({
          serverUrl: serverProxyUrl,
          prompt: fullMotionPrompt,
          width: dimensions.width,
          height: dimensions.height,
          seed,
          model: 'flux',
        });
        previewUrl = resolved?.url || serverProxyUrl;
      }

      const spec = {
        mode: videoMode,
        modelEngine: frameworkModel,
        prompt: prompt.trim() || 'Animated keyframe camera motion',
        cameraMotion: selectedMotionObj.label,
        aspectRatio,
        resolution: `${dimensions.width}x${dimensions.height}`,
        duration,
        durationSec: duration,
        fps,
        totalFrames,
        motionIntensity,
        cliCommand: `python -m wan2gp.inference --model "${frameworkModel}" --task "${
          videoMode === 'i2v' ? 'i2v-14B' : 't2v-14B'
        }" --prompt "${(prompt || '').replace(/"/g, '\\"')}" --negative_prompt "${negativePrompt.replace(
          /"/g,
          '\\"'
        )}" --camera_motion "${cameraMotion}" --height ${dimensions.height} --width ${dimensions.width} --num_frames ${totalFrames} --fps ${fps} --seed ${seed}`,
      };

      setGeneratedVideo({ previewUrl, spec });
      setIsPlaying(true);
    } catch (e) {
      console.error('Video generation error', e);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExportWebm = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !generatedVideo || isExportingWebm) return;

    if (typeof (canvas as any).captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      return;
    }

    setIsExportingWebm(true);
    setIsPlaying(true);

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `chatet-${frameworkModel.toLowerCase()}-${Date.now()}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          resolve();
        };
      });

      recorder.start();
      const recordMs = Math.min(8000, Math.max(2500, duration * 1000));
      setTimeout(() => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }, recordMs);

      await donePromise;
    } catch (err) {
      console.error('WebM export failed:', err);
    } finally {
      setIsExportingWebm(false);
    }
  };

  const handleCopyCli = () => {
    if (!generatedVideo) return;
    navigator.clipboard.writeText(generatedVideo.spec.cliCommand);
    setCopiedCli(true);
    setTimeout(() => setCopiedCli(false), 2000);
  };

  const canvasDims =
    aspectRatio === '16:9'
      ? { w: 960, h: 540 }
      : aspectRatio === '9:16'
      ? { w: 450, h: 800 }
      : { w: 640, h: 640 };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#081124] border border-sky-500/25 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-sky-500/15 bg-[#040814]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-sky-950 border border-sky-500/40 text-sky-400 shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-100 font-heading truncate">
                ChatET Open-Generative Video Studio
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Open-Generative-AI · Wan2.1, HunyuanVideo, CogVideoX, LTX, Image-to-Video &amp; Playable WebM Export
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Pipeline Mode (T2V vs I2V) + Presets */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-4 space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Video Pipeline Mode
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setVideoMode('t2v')}
                  className={`py-2 px-3 rounded-lg font-medium transition-colors ${
                    videoMode === 't2v' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Text-to-Video
                </button>
                <button
                  type="button"
                  onClick={() => setVideoMode('i2v')}
                  className={`py-2 px-3 rounded-lg font-medium transition-colors ${
                    videoMode === 'i2v' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Image-to-Video
                </button>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Quick Motion Presets
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {VIDEO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/40 text-left transition-all"
                  >
                    <div className="text-[11px] font-semibold text-slate-200 truncate">{preset.name}</div>
                    <div className="text-[10px] text-sky-400 mt-0.5 font-mono">
                      {preset.aspectRatio} · {preset.duration}s
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Image-to-Video Starting Frame Upload */}
          {videoMode === 'i2v' && (
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-sky-500/25 flex flex-col sm:flex-row items-center gap-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadKeyframe}
                className="hidden"
              />
              {referenceImageUrl ? (
                <img
                  src={referenceImageUrl}
                  alt="Starting Keyframe"
                  referrerPolicy="no-referrer"
                  className="w-20 h-14 rounded-lg object-cover border border-sky-400/50 shrink-0"
                />
              ) : (
                <div className="w-20 h-14 rounded-lg bg-slate-900 border border-dashed border-slate-700 flex items-center justify-center text-slate-500 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 min-w-0 flex items-center justify-between gap-3 w-full">
                <div className="text-xs text-slate-300">
                  <div className="font-semibold">Starting Keyframe for Image-to-Video Animation</div>
                  <div className="text-[11px] text-slate-400">
                    Upload an image or chain directly from ChatET Image Studio.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-sky-950 hover:bg-sky-900 border border-sky-500/40 text-sky-300 text-xs flex items-center gap-1.5 shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{referenceImageUrl ? 'Replace Frame' : 'Upload Keyframe'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Prompt Description */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Scene &amp; Subject Motion Prompt
              </label>
              <button
                type="button"
                onClick={handleEnhanceMotionPrompt}
                disabled={isEnhancing || !prompt.trim()}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-sky-500/30 text-sky-300 text-xs flex items-center gap-1.5 disabled:opacity-40 transition-colors"
              >
                <Sparkles className={`w-3.5 h-3.5 ${isEnhancing ? 'animate-spin' : ''}`} />
                <span>{isEnhancing ? 'Agent Enhancing...' : 'Enhance Motion Prompt'}</span>
              </button>
            </div>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe motion choreography, lighting, and camera trajectory..."
              rows={2}
              className="w-full rounded-xl bg-slate-950 border border-slate-700/80 p-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400 resize-none"
            />
          </div>

          {/* Controls Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Camera Motion */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                <span>Camera Choreography</span>
              </label>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {CAMERA_MOTIONS.map((motion) => (
                  <button
                    key={motion.id}
                    type="button"
                    onClick={() => setCameraMotion(motion.id)}
                    className={`w-full flex items-start gap-2 p-2 rounded-lg border text-left text-xs transition-all ${
                      cameraMotion === motion.id
                        ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="mt-1">
                      <div
                        className={`w-2 h-2 rounded-full ${
                          cameraMotion === motion.id ? 'bg-sky-400' : 'bg-slate-700'
                        }`}
                      />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-200">{motion.label}</div>
                      <div className="text-[10px] text-slate-400">{motion.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Format & Duration */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-2">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['16:9', '9:16', '1:1'] as const).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspectRatio(ratio)}
                      className={`p-2 rounded-lg border text-xs font-medium text-center transition-all ${
                        aspectRatio === ratio
                          ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-2">
                  Clip Duration
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[5, 10, 15].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDuration(sec)}
                      className={`p-2 rounded-lg border text-xs font-medium text-center transition-all ${
                        duration === sec
                          ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sec}s ({sec * 16 + 1}f)
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  Negative Prompt
                </label>
                <input
                  type="text"
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            {/* Engine & Motion Intensity */}
            <div className="space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-2">
                    Open Video Model Engine
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {OPEN_VIDEO_ENGINES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setFrameworkModel(m)}
                        className={`p-2 rounded-lg border text-[11px] font-medium text-center transition-all truncate ${
                          frameworkModel === m
                            ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-2">
                    Motion Intensity
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'balanced', 'high'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setMotionIntensity(lvl)}
                        className={`p-2 rounded-lg border text-xs capitalize text-center transition-all ${
                          motionIntensity === lvl
                            ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || (!prompt.trim() && !(videoMode === 'i2v' && referenceImageUrl))}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 disabled:opacity-50 text-white font-bold text-xs tracking-wide shadow-[0_0_24px_rgba(56,189,248,0.3)] transition-all flex items-center justify-center gap-2"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Synthesizing {frameworkModel} Motion...</span>
                  </>
                ) : (
                  <>
                    <Video className="w-4 h-4" />
                    <span>Generate Motion Preview</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive Canvas Motion Preview + Real WebM Export */}
          {generatedVideo && (
            <div className="space-y-4 pt-4 border-t border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <MonitorPlay className="w-4 h-4 text-sky-400" />
                  {generatedVideo.spec.modelEngine} ({generatedVideo.spec.resolution} ·{' '}
                  {generatedVideo.spec.durationSec}s)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportWebm}
                    disabled={isExportingWebm}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isExportingWebm ? 'Rendering .webm...' : 'Export Video (.webm)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCli}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 transition-colors"
                  >
                    {copiedCli ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCli ? 'Copied CLI' : 'Copy Wan2GP CLI'}</span>
                  </button>
                  {onSendToVoiceStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        onSendToVoiceStudio(
                          `Write and perform a crisp ${duration}-second voiceover narration matching this video scene: ${prompt}`
                        );
                        onClose();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-950 border border-sky-500/40 text-sky-300 hover:bg-sky-900/60 text-xs flex items-center gap-1 transition-colors"
                      title="Open-Generative-AI Workflow Chain: Add Voiceover Audio"
                    >
                      <Mic className="w-3.5 h-3.5 text-sky-400" />
                      <span>Add Voiceover</span>
                    </button>
                  )}
                  {onInsertToChat && (
                    <button
                      type="button"
                      onClick={() => {
                        onInsertToChat(generatedVideo.previewUrl, prompt, generatedVideo.spec);
                        onClose();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 text-xs flex items-center gap-1 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                      <span>Send to Chat</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative rounded-2xl overflow-hidden border border-slate-700 bg-black flex items-center justify-center max-h-[420px]">
                <canvas
                  ref={canvasRef}
                  width={canvasDims.w}
                  height={canvasDims.h}
                  className="max-w-full max-h-[400px] object-contain"
                />

                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white text-xs border border-slate-700 transition-colors flex items-center gap-1.5"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isPlaying ? 'Pause' : 'Play Motion'}</span>
                  </button>

                  <div className="text-[11px] text-slate-300 font-mono bg-black/75 px-2.5 py-1 rounded-lg border border-slate-800">
                    Camera: <span className="text-sky-400">{generatedVideo.spec.cameraMotion}</span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 font-mono space-y-1">
                <div className="text-sky-400 font-semibold">Open-Generative-AI / Wan2GP Inference Spec:</div>
                <div className="p-2 rounded bg-slate-900/90 border border-slate-800 text-slate-300 overflow-x-auto whitespace-pre">
                  {generatedVideo.spec.cliCommand}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
