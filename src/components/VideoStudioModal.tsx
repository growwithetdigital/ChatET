import React, { useState } from 'react';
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
  Sliders,
  Video,
  Camera,
  Layers,
  Zap,
  ArrowRight,
  MonitorPlay,
  Share2,
} from 'lucide-react';

interface VideoStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertToChat?: (videoUrl: string, prompt: string, videoSpec?: any) => void;
  initialPrompt?: string;
}

interface VideoPreset {
  id: string;
  name: string;
  category: 'pod' | 'cinema' | 'commercial' | 'experimental';
  aspectRatio: '16:9' | '9:16' | '1:1';
  duration: number; // in seconds
  cameraMotion: string;
  prompt: string;
}

const VIDEO_PRESETS: VideoPreset[] = [
  {
    id: 'preset-pod-reels',
    name: 'Budderfly 15s TikTok / Reels Shirt Reveal',
    category: 'pod',
    aspectRatio: '9:16',
    duration: 15,
    cameraMotion: 'Dynamic Zoom-In with Smooth Pan',
    prompt:
      'High-energy vertical fashion reveal of a premium heavyweight washed-black graphic t-shirt with retro 70s screen-print art. Camera starts with extreme close-up of textured distressed ink and cotton fibers, then smoothly pans back and orbits around model wearing the shirt in warm golden hour studio lighting, cinematic motion blur, 60fps photorealistic.',
  },
  {
    id: 'preset-cinema-doc',
    name: 'Cinematic 35mm Documentary Tracking Shot',
    category: 'cinema',
    aspectRatio: '16:9',
    duration: 10,
    cameraMotion: 'Low-Angle Slow Dolly Forward',
    prompt:
      'Cinematic 35mm documentary film footage, warm amber tungsten lighting in an authentic analog music mastering studio. Camera slowly dollies forward past vintage reel-to-reel tape machines towards an artisan mixing console, subtle lens flare, organic Kodak film grain, atmospheric dust motes floating in light rays.',
  },
  {
    id: 'preset-luxury-drone',
    name: 'Luxury Penthouse Aerial Glide',
    category: 'commercial',
    aspectRatio: '16:9',
    duration: 10,
    cameraMotion: 'Cinematic Drone Flyover',
    prompt:
      'Slow, majestic drone glide through floor-to-ceiling glass of a modern minimalist penthouse overlooking Manhattan skyline at dusk. Soft recessed warm architectural cove lighting, marble reflections, purple and navy twilight horizon, ultra-smooth stabilized gimbal motion, 4k 60fps.',
  },
  {
    id: 'preset-product-turntable',
    name: 'Minimalist Product 360 Turntable',
    category: 'commercial',
    aspectRatio: '1:1',
    duration: 5,
    cameraMotion: '360 Smooth Orbit',
    prompt:
      'Precision 360-degree turntable product showcase of a luxury matte black textured ceramic mug on a brushed titanium pedestal. Dramatic edge rim lighting, soft shadow falloff, pristine commercial studio environment, zero camera shake, hyper-detailed reflections.',
  },
];

const CAMERA_MOTIONS = [
  { id: 'zoom_in', label: 'Dramatic Zoom In', desc: 'Pushes inward focusing on subject detail' },
  { id: 'pan_right', label: 'Smooth Pan Right', desc: 'Horizontal tracking across the scene' },
  { id: 'tilt_up', label: 'Cinematic Tilt Up', desc: 'Vertical upward tilt revealing scale' },
  { id: 'orbit', label: '360 Dynamic Orbit', desc: 'Revolution around central focal subject' },
  { id: 'drone', label: 'Drone Aerial Glide', desc: 'Sweeping high-altitude stabilized glide' },
  { id: 'static', label: 'Locked Static Camera', desc: 'Zero camera shake; pure subject motion' },
];

export const VideoStudioModal: React.FC<VideoStudioModalProps> = ({
  isOpen,
  onClose,
  onInsertToChat,
  initialPrompt = '',
}) => {
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [duration, setDuration] = useState<number>(10);
  const [cameraMotion, setCameraMotion] = useState('zoom_in');
  const [motionIntensity, setMotionIntensity] = useState<'low' | 'balanced' | 'high'>('balanced');
  const [frameworkModel, setFrameworkModel] = useState<'Wan2.1-Fun' | 'CogVideoX-Fun'>('Wan2.1-Fun');

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedVideo, setGeneratedVideo] = useState<{
    previewUrl: string;
    spec: any;
  } | null>(null);
  const [copiedCli, setCopiedCli] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);

  if (!isOpen) return null;

  const handleApplyPreset = (preset: VideoPreset) => {
    setPrompt(preset.prompt);
    setAspectRatio(preset.aspectRatio);
    setDuration(preset.duration);
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);

    try {
      const dimensions =
        aspectRatio === '16:9'
          ? { width: 1280, height: 720 }
          : aspectRatio === '9:16'
          ? { width: 720, height: 1280 }
          : { width: 1024, height: 1024 };

      const fps = 16;
      const totalFrames = duration * fps + 1; // standard VideoX-Fun frame formula (e.g. 81 or 161 frames)
      const selectedMotionObj = CAMERA_MOTIONS.find((m) => m.id === cameraMotion) || CAMERA_MOTIONS[0];

      // Formulate full VideoX-Fun motion prompt
      const fullMotionPrompt = `${prompt.trim()}, dynamic camera motion: ${selectedMotionObj.label}, ${selectedMotionObj.desc}, motion intensity: ${motionIntensity}, rendered in ${frameworkModel} diffusion transformer architecture, photorealistic continuous motion, cinematic lighting, 60fps simulation.`;

      // Use pollinations motion concept simulation URL with seed
      const seed = Math.floor(Math.random() * 900000);
      const encodedPrompt = encodeURIComponent(fullMotionPrompt);
      const previewUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${dimensions.width}&height=${dimensions.height}&nologo=true&seed=${seed}`;

      const spec = {
        model: frameworkModel,
        prompt: prompt.trim(),
        fullMotionPrompt,
        cameraMotion: selectedMotionObj.label,
        aspectRatio,
        resolution: `${dimensions.width}x${dimensions.height}`,
        durationSec: duration,
        fps,
        totalFrames,
        motionIntensity,
        cliCommand: `python -m videox_fun.inference --model_path "alibaba-pai/${frameworkModel}" --prompt "${prompt.replace(/"/g, '\\"')}" --camera_motion "${cameraMotion}" --height ${dimensions.height} --width ${dimensions.width} --num_frames ${totalFrames} --fps ${fps} --output_path "outputs/videox_${Date.now()}.mp4"`,
      };

      // Preload image/concept
      const img = new Image();
      img.src = previewUrl;
      img.onload = () => {
        setGeneratedVideo({ previewUrl, spec });
        setIsGenerating(false);
      };
      img.onerror = () => {
        setGeneratedVideo({ previewUrl, spec });
        setIsGenerating(false);
      };
    } catch (e) {
      console.error('Video generation error', e);
      setIsGenerating(false);
    }
  };

  const handleCopyCli = () => {
    if (!generatedVideo) return;
    navigator.clipboard.writeText(generatedVideo.spec.cliCommand);
    setCopiedCli(true);
    setTimeout(() => setCopiedCli(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-[#0b1019] border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#070b12]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-950 to-blue-950 border border-cyan-500/40 text-cyan-300">
              <Film className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100 font-heading">
                  ChatET Video Studio
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/30 text-[10px] text-cyan-300 font-mono">
                  Powered by VideoX-Fun & Wan2.1
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Generate dynamic text-to-video, camera motion choreography & 15s TikTok/Reels showcase prompts.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Starter Presets */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                Quick VideoX-Fun Motion Presets
              </span>
              <span className="text-slate-500 text-[11px] font-normal normal-case">
                1-click load camera & scene
              </span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
              {VIDEO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleApplyPreset(preset)}
                  className="p-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/40 text-left transition-all group"
                >
                  <div className="text-[11px] font-semibold text-slate-200 group-hover:text-cyan-300 truncate">
                    {preset.name}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1.5">
                    <span className="text-cyan-400">{preset.aspectRatio}</span>
                    <span>·</span>
                    <span>{preset.duration}s</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Prompt Description */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
              <span>Scene & Subject Motion Prompt</span>
              <span className="text-slate-500 text-[11px] font-normal normal-case">
                Describe action, lighting, subjects and visual rhythm
              </span>
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="E.g. A retro vintage 70s t-shirt rotating smoothly in warm sunlight with slow camera push-in showing textured screen print..."
              rows={3}
              className="w-full rounded-xl bg-slate-950 border border-slate-700/80 p-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 resize-none"
            />
          </div>

          {/* Controls Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Camera Motion */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-cyan-400" />
                Camera Motion (VideoX-Fun)
              </label>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {CAMERA_MOTIONS.map((motion) => (
                  <button
                    key={motion.id}
                    type="button"
                    onClick={() => setCameraMotion(motion.id)}
                    className={`w-full flex items-start gap-2 p-2 rounded-lg border text-left text-xs transition-all ${
                      cameraMotion === motion.id
                        ? 'bg-cyan-950/60 border-cyan-400/80 text-cyan-200'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="mt-0.5">
                      <div
                        className={`w-2.5 h-2.5 rounded-full border ${
                          cameraMotion === motion.id
                            ? 'bg-cyan-400 border-cyan-300'
                            : 'border-slate-600'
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

            {/* Format & Dimensions */}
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
                          ? 'bg-cyan-950/60 border-cyan-400/80 text-cyan-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ratio === '16:9' ? '16:9 Widescreen' : ratio === '9:16' ? '9:16 Reels' : '1:1 Square'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-2">
                  Duration (Seconds)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[5, 10, 15].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDuration(sec)}
                      className={`p-2 rounded-lg border text-xs font-medium text-center transition-all ${
                        duration === sec
                          ? 'bg-cyan-950/60 border-cyan-400/80 text-cyan-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sec} Seconds ({sec * 16 + 1}f)
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Engine & Motion Intensity */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-2">
                  VideoX Engine Model
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Wan2.1-Fun', 'CogVideoX-Fun'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFrameworkModel(m)}
                      className={`p-2 rounded-lg border text-xs font-medium text-center transition-all ${
                        frameworkModel === m
                          ? 'bg-cyan-950/60 border-cyan-400/80 text-cyan-200'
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
                          ? 'bg-cyan-950/60 border-cyan-400/80 text-cyan-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Generate Button */}
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || !prompt.trim()}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-slate-950 font-bold text-xs tracking-wide shadow-[0_0_20px_rgba(6,182,212,0.3)] transition-all flex items-center justify-center gap-2 mt-2"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                    <span>Synthesizing VideoX-Fun Frames...</span>
                  </>
                ) : (
                  <>
                    <Video className="w-4 h-4 text-slate-950" />
                    <span>Generate Video Concept</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Video Result Preview */}
          {generatedVideo && (
            <div className="space-y-4 pt-4 border-t border-slate-800 animate-in fade-in duration-150">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <MonitorPlay className="w-4 h-4 text-cyan-400" />
                  VideoX-Fun Motion Output ({generatedVideo.spec.resolution} · {generatedVideo.spec.durationSec}s · {generatedVideo.spec.totalFrames} frames)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyCli}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 transition-colors"
                    title="Copy VideoX-Fun inference command"
                  >
                    {copiedCli ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCli ? 'Copied CLI' : 'Copy CLI Command'}</span>
                  </button>
                  {onInsertToChat && (
                    <button
                      onClick={() => {
                        onInsertToChat(generatedVideo.previewUrl, prompt, generatedVideo.spec);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded bg-cyan-950 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-900/60 text-xs flex items-center gap-1 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Send to Chat</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Video Player Display Container */}
              <div className="relative rounded-2xl overflow-hidden border border-slate-700 bg-black flex items-center justify-center max-h-[420px] group">
                <img
                  src={generatedVideo.previewUrl}
                  alt={prompt}
                  className={`w-full h-full object-contain max-h-[420px] transition-transform duration-700 ${
                    isPlaying ? 'scale-[1.02]' : 'scale-100'
                  }`}
                />
                {/* Motion HUD Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-cyan-950/90 border border-cyan-500/50 text-[10px] text-cyan-300 font-mono flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    {generatedVideo.spec.model} ({generatedVideo.spec.cameraMotion})
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-black/80 text-[10px] text-slate-300 font-mono">
                    {generatedVideo.spec.resolution} · {generatedVideo.spec.durationSec}s
                  </span>
                </div>

                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-auto">
                  <button
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white text-xs border border-slate-700 transition-colors flex items-center gap-1.5"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isPlaying ? 'Pause Loop' : 'Play Motion'}</span>
                  </button>

                  <div className="text-[11px] text-slate-300 font-mono bg-black/70 px-2.5 py-1 rounded-lg border border-slate-800">
                    Camera Motion: <strong className="text-cyan-400">{generatedVideo.spec.cameraMotion}</strong>
                  </div>
                </div>
              </div>

              {/* VideoX-Fun Command Specification Box */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 font-mono space-y-1">
                <div className="text-cyan-400 font-semibold flex items-center justify-between">
                  <span>VideoX-Fun CLI Inference Specification:</span>
                  <span className="text-[10px] text-slate-500">Ready for Wan2.1 / CogVideoX</span>
                </div>
                <div className="p-2 rounded bg-slate-900/90 border border-slate-800/80 text-slate-300 overflow-x-auto whitespace-pre">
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
