import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Download,
  Copy,
  Check,
  X,
  RefreshCw,
  Wand2,
  Image as ImageIcon,
  ArrowRight,
  Palette,
  Upload,
  Lock,
  Unlock,
  Film,
  Trash2,
  Grid2x2,
} from 'lucide-react';
import { resolveImageWithFallback } from '../utils/clientImageRenderer';

interface ImageStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertToChat?: (imageUrl: string, prompt: string) => void;
  onSendToVideoStudio?: (imageUrl: string, prompt: string) => void;
  initialPrompt?: string;
}

export interface NanoBananaRecipe {
  id: string;
  title: string;
  category: 'illustration' | '3d' | 'editorial' | 'design' | 'surreal';
  tag: string;
  description: string;
  recommendedRatio: '16:9' | '1:1' | '4:3' | '9:16';
  stylePresetId: string;
  prompt: string;
}

interface ImageHistoryItem {
  id: string;
  url: string;
  prompt: string;
  modelLabel: string;
  seed: number;
  createdAt: number;
}

const IMAGE_HISTORY_KEY = 'chatet_image_history_v1';

const OPEN_GEN_MODELS = [
  { id: 'flux', label: 'Flux.1 Dev', desc: 'Balanced open-weights flagship', apiModel: 'flux' },
  { id: 'flux-realism', label: 'Flux Realism', desc: 'Photorealistic lighting & skin', apiModel: 'flux-realism' },
  { id: 'flux-3d', label: 'Flux 3D Render', desc: 'Octane/Blender depth & clay', apiModel: 'flux-3d' },
  { id: 'flux-anime', label: 'Flux Anime / 2D', desc: 'Stylized illustration & screenprint', apiModel: 'flux-anime' },
  { id: 'turbo', label: 'SDXL Turbo', desc: 'Rapid iterative ideation', apiModel: 'turbo' },
];

const NANO_BANANA_LIBRARY: NanoBananaRecipe[] = [
  {
    id: 'nano-ukiyoe',
    title: 'Ukiyoe Traditional Woodblock Flash Card',
    category: 'illustration',
    tag: 'Nano Banana Pro · Edo Japanese',
    description: 'Edo period Japanese woodblock print art with aged washi paper texture, bold outlines and sumi-e pigments.',
    recommendedRatio: '4:3',
    stylePresetId: 'nano_woodblock',
    prompt:
      'A majestic Japanese red-crowned crane landing amidst crashing waves beneath Mount Fuji at sunrise, traditional Ukiyoe woodblock print style, sumi-e ink contours, aged washi paper texture, organic indigo, vermilion, and ochre mineral pigments, delicate embossed bokashi gradient shading, no modern elements.',
  },
  {
    id: 'nano-consistent-identity',
    title: 'Character Consistency Multi-Angle Portrait',
    category: 'editorial',
    tag: 'Nano-consistent-150k Benchmark',
    description: 'Anchored facial symmetry and lighting designed to maintain human identity across diverse scene edits.',
    recommendedRatio: '1:1',
    stylePresetId: 'editorial',
    prompt:
      'Cinematic medium-close portrait of a distinguished African-American creative strategist in his late 40s wearing an understated charcoal cashmere sweater, natural daylight through tall studio windows, sharp catchlight in eyes, Hasselblad 80mm f/2.8 lens, authentic skin texture, ultra-high fidelity, photorealistic 8k.',
  },
  {
    id: 'nano-isometric-cutaway',
    title: 'Isometric Architectural Cutaway & Diorama',
    category: '3d',
    tag: 'Nano Banana 3D Spatial',
    description: 'Detailed 3D architectural cross-section with miniature diorama depth and soft ambient occlusion.',
    recommendedRatio: '16:9',
    stylePresetId: 'nano_isometric',
    prompt:
      'Detailed isometric 3D architectural cross-section cutaway of a modern two-story designer loft and book collector study, exposed oak timber beams, warm recessed floor lighting, miniature furniture, tiny potted bonsai trees, tilt-shift lens effect, soft ambient occlusion, clean museum diorama rendering.',
  },
  {
    id: 'nano-behind-the-scenes',
    title: 'Behind the Scenes of Studio Item Creation',
    category: 'editorial',
    tag: 'Nano Banana Creative Process',
    description: 'Overhead flat-lay workshop shot capturing authentic craft, raw materials, and tools of the trade.',
    recommendedRatio: '16:9',
    stylePresetId: 'documentary',
    prompt:
      'Overhead cinematic documentary still of an artisan printmaker workbench in an industrial brick loft, hand-carved lino blocks, brayers with sticky burnt-orange screen-print ink, test swatches of heavyweight cotton fabric, drying racks with vintage graphic prints, warm morning sunbeam dust particles.',
  },
  {
    id: 'nano-crystal-emoji',
    title: 'Crystal Glass & Iridescent Translucent Emoji',
    category: '3d',
    tag: 'Nano Banana Material Textures',
    description: 'Hyper-refractive translucent glass with chromatic caustics, dispersion and glowing internal core.',
    recommendedRatio: '1:1',
    stylePresetId: 'nano_banana',
    prompt:
      'A glowing translucent crystal glass hourglass emoji floating in dark space, iridescent rainbow refraction, diamond caustics, golden liquid light pouring inside, soft subsurface scattering, Octane 3D render, pristine dark slate background, ultra-sharp reflections.',
  },
  {
    id: 'nano-fluffy-plush',
    title: 'Fluffy Plush & Inflatable 3D Designer Toy',
    category: '3d',
    tag: 'Nano Banana Tactile 3D',
    description: 'Soft tactile plush felt fiber detail, warm studio rim-lighting and playful collectible toy aesthetic.',
    recommendedRatio: '1:1',
    stylePresetId: 'nano_banana',
    prompt:
      'A designer art toy figurine of a cute sleeping astronaut bear in a puffy felt spacesuit, tactile fluffy sherpa texture, soft fuzzy yarn fibers visible in macro focus, pastel studio lighting, warm rim light, clean matte pastel background, high-end vinyl toy aesthetic.',
  },
  {
    id: 'nano-exploded-knolling',
    title: 'Disassembled Exploded-View Knolling Display',
    category: 'design',
    tag: 'Nano Banana Engineering',
    description: 'Precision mechanical components floating in aligned exploded diagram with technical blueprint lighting.',
    recommendedRatio: '16:9',
    stylePresetId: 'nano_exploded',
    prompt:
      'Disassembled exploded-view knolling diagram of a vintage 1970s mechanical analog SLR camera, precision brass gears, glass lens elements, titanium shutter leaves floating in perfect symmetrical alignment, crisp blueprint grid background, museum exhibition lighting, razor-sharp focus 8k.',
  },
  {
    id: 'nano-golden-quote',
    title: 'Golden Quote Card & Swiss Typography',
    category: 'design',
    tag: 'Nano Banana Editorial Design',
    description: 'Swiss grid typography with embossed metallic gold foil on ultra-matte archival black cardstock.',
    recommendedRatio: '1:1',
    stylePresetId: 'minimalist',
    prompt:
      'High-end Swiss minimalist graphic design poster, bold stark typography reading "FIRST PRINCIPLES OVER CONSENSUS", debossed metallic champagne gold foil stamped on rich matte obsidian black cardstock, generous negative space, crisp tactile paper texture, architectural precision.',
  },
  {
    id: 'nano-movie-storyboard',
    title: 'Cinematic Movie Storyboard Strip (35mm)',
    category: 'editorial',
    tag: 'Nano Banana Cinematic Direction',
    description: 'Sequential anamorphic widescreen film frames with director lighting cues and atmospheric grain.',
    recommendedRatio: '16:9',
    stylePresetId: 'documentary',
    prompt:
      'Cinematic storyboard frame of an intense late-night strategy meeting in a glass skyscraper above Tokyo rain, dramatic cyan and amber neon reflections, shallow depth of field, anamorphic widescreen 2.39:1 aspect, authentic Kodak 500T film grain, moody cinematic atmosphere.',
  },
  {
    id: 'dalle-mini-brainstorm',
    title: 'DALL-E Mini / Craiyon 3x3 Conceptual Grid',
    category: 'surreal',
    tag: 'DALL-E Mini (Craiyon Architecture)',
    description: 'Surrealist visual brainstorming grid with expressive juxtaposed tokens and vintage digital art texture.',
    recommendedRatio: '1:1',
    stylePresetId: 'dalle_mini',
    prompt:
      'DALL-E Mini vintage conceptual illustration of an astronaut playing chess with a giant glowing neon owl on an asteroid, retro surrealist digital art style, expressive 3x3 brainstorm aesthetic, vivid saturated color contrast, analog digital art artifacts.',
  },
  {
    id: 'nano-blackboard-chalk',
    title: 'Blackboard Chalk Technical Blueprint',
    category: 'design',
    tag: 'Nano Banana Mathematical Art',
    description: 'Hand-drawn white and pastel chalk diagrams, funnel formulas and system flowcharts on slate.',
    recommendedRatio: '16:9',
    stylePresetId: 'minimalist',
    prompt:
      'Hand-drawn white and cyan chalk architectural system diagram on a weathered dark slate blackboard, intricate unit-economics formulas, funnel arrows, mathematical equations, authentic chalk dust smudges and eraser marks, crisp studio contrast.',
  },
  {
    id: 'nano-retro-pod-tee',
    title: 'Budderfly 70s Vintage Screen-Print Shirt',
    category: 'illustration',
    tag: 'Budderfly Collection POD Standard',
    description: 'Faded 70s screen-print graphic isolated on pure white background with distressed halftone ink.',
    recommendedRatio: '1:1',
    stylePresetId: 'retro_screenprint',
    prompt:
      'A charming vintage cartoon skeleton curled up in a mid-century velvet armchair reading a spellbook while sipping an iced coffee, distressed halftone texture, retro vintage screen print style, faded 70s colors, burnt orange, mustard yellow, muted teal palette, no text, no lettering in the image, isolate on a plain white background.',
  },
];

const STYLE_PRESETS = [
  {
    id: 'editorial',
    label: 'Luxury & Editorial (Hasselblad)',
    desc: 'Hasselblad, architectural, minimalist lighting, 8k',
    modifier: 'luxury architectural editorial photography, 8k resolution, Leica 50mm, Hasselblad, sharp focus, natural elegant lighting',
  },
  {
    id: 'documentary',
    label: 'Cinematic Documentary (35mm)',
    desc: '35mm film still, evocative, authentic grain',
    modifier: 'award-winning cinematic documentary still, 35mm Kodak film grain, authentic atmosphere, evocative lighting, 8k',
  },
  {
    id: 'dalle_mini',
    label: 'DALL-E Mini / Craiyon Surrealism',
    desc: 'Retro conceptual illustration, surreal juxtaposed tokens, 3x3 brainstorm',
    modifier: 'DALL-E Mini / Craiyon vintage conceptual illustration style, 3x3 visual brainstorming grid, textured dreamlike digital art, expressive surrealist composition',
  },
  {
    id: 'nano_banana',
    label: 'Nano Banana Pro High-Consistency',
    desc: 'Hyper-detailed material textures, ultra-sharp subject isolation, 8k',
    modifier: 'Nano Banana Pro high-consistency generation style, ultra-sharp subject isolation, hyper-detailed material textures, studio lighting, award-winning concept art, 8k',
  },
  {
    id: 'nano_woodblock',
    label: 'Nano Banana Ukiyoe Woodblock',
    desc: 'Edo Japanese woodblock print, sumi-e ink, aged washi paper',
    modifier: 'Nano Banana Ukiyoe traditional woodblock print style, sumi-e line art, aged washi paper texture, bold graphic outlines, organic earth pigments',
  },
  {
    id: 'nano_isometric',
    label: 'Nano Banana Isometric 3D Cutaway',
    desc: 'Miniature diorama, 3D architectural cross-section, tilt-shift',
    modifier: 'Nano Banana isometric cutaway miniature diorama, tilt-shift lens, 3D cross-section architectural model, precision micro-detailing, soft ambient occlusion',
  },
  {
    id: 'nano_exploded',
    label: 'Nano Banana Disassembled Knolling',
    desc: 'Exploded view product display, precision mechanical alignment',
    modifier: 'Nano Banana disassembled exploded-view product layout, knolling technical display, floating mechanical components, precision blueprint lighting',
  },
  {
    id: 'retro_screenprint',
    label: 'Budderfly 70s Screen-Print (POD)',
    desc: 'Distressed halftone, faded 70s colors, isolated on white',
    modifier: 'Budderfly Collection retro vintage screen print style, faded 70s colors, distressed halftone texture, no text, no lettering, isolated on plain white background',
  },
  {
    id: 'etdigital',
    label: 'ChatET Cosmic Midnight',
    desc: 'Deep cosmic #040814, ice-cyan energy, futuristic studio glow',
    modifier: 'cinematic cosmic midnight aesthetic, glowing ice-cyan starlight glow, deep obsidian backdrop, futuristic studio lighting, Octane render 8k',
  },
  {
    id: 'minimalist',
    label: 'Minimalist Swiss Graphic',
    desc: 'Negative space, Swiss typography, stark contrast',
    modifier: 'high-end minimalist Scandinavian design, clean geometric lines, generous negative space, museum exhibition quality',
  },
];

const ASPECT_RATIOS = [
  { id: '16:9', label: '16:9 HD Landscape (1920×1080)', width: 1920, height: 1080 },
  { id: '1:1', label: '1:1 High-Res Square (1536×1536)', width: 1536, height: 1536 },
  { id: '4:3', label: '4:3 Editorial (1600×1200)', width: 1600, height: 1200 },
  { id: '9:16', label: '9:16 Vertical HD (1080×1920)', width: 1080, height: 1920 },
];

export const ImageStudioModal: React.FC<ImageStudioModalProps> = ({
  isOpen,
  onClose,
  onInsertToChat,
  onSendToVideoStudio,
  initialPrompt = '',
}) => {
  const [activeTab, setActiveTab] = useState<'studio' | 'nano_library' | 'history'>('studio');
  const [generationMode, setGenerationMode] = useState<'t2i' | 'i2i'>('t2i');
  const [openModel, setOpenModel] = useState(OPEN_GEN_MODELS[0].id);
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [negativePrompt, setNegativePrompt] = useState('blurry, watermark, signature, distorted anatomy');
  const [refImageName, setRefImageName] = useState<string | null>(null);
  const [refImageUrl, setRefImageUrl] = useState<string | null>(null);
  const [refStrength, setRefStrength] = useState<number>(0.65);

  const [selectedStyle, setSelectedStyle] = useState('editorial');
  const [selectedRatio, setSelectedRatio] = useState('16:9');
  const [batchCount, setBatchCount] = useState<1 | 2 | 4>(1);
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 900000));
  const [lockSeed, setLockSeed] = useState(false);

  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [batchResults, setBatchResults] = useState<string[]>([]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [enhancedPrompt, setEnhancedPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [history, setHistory] = useState<ImageHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(IMAGE_HISTORY_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
    }
  }, [initialPrompt]);

  useEffect(() => {
    try {
      localStorage.setItem(IMAGE_HISTORY_KEY, JSON.stringify(history.slice(0, 12)));
    } catch {
      // ignore
    }
  }, [history]);

  if (!isOpen) return null;

  const handleApplyRecipe = (recipe: NanoBananaRecipe) => {
    setPrompt(recipe.prompt);
    setSelectedRatio(recipe.recommendedRatio);
    setSelectedStyle(recipe.stylePresetId);
    setActiveTab('studio');
  };

  const handleUploadReference = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRefImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setRefImageUrl(reader.result as string);
      setGenerationMode('i2i');
    };
    reader.readAsDataURL(file);
  };

  const handleEnhancePrompt = async () => {
    if (!prompt.trim() || isEnhancing) return;
    setIsEnhancing(true);
    try {
      const style = STYLE_PRESETS.find((s) => s.id === selectedStyle);
      const res = await fetch('/api/creative/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          mode: 'image',
          styleHint: style?.label || '',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.enhancedPrompt) {
          setPrompt(data.enhancedPrompt);
        }
      }
    } catch (err) {
      console.warn('Prompt enhance warning:', err);
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    try {
      const ratio = ASPECT_RATIOS.find((r) => r.id === selectedRatio) || ASPECT_RATIOS[0];
      const style = STYLE_PRESETS.find((s) => s.id === selectedStyle) || STYLE_PRESETS[0];
      const modelObj = OPEN_GEN_MODELS.find((m) => m.id === openModel) || OPEN_GEN_MODELS[0];

      const i2iCue =
        generationMode === 'i2i' && refImageName
          ? `reimagined variation matching layout and mood of uploaded reference (${Math.round(
              refStrength * 100
            )}% fidelity)`
          : '';
      const negCue = negativePrompt.trim() ? `, avoid: ${negativePrompt.trim()}` : '';
      const fullPrompt = `${prompt.trim()}, ${style.modifier}${i2iCue ? `, ${i2iCue}` : ''}${negCue}`;

      const baseSeed = lockSeed ? seed : Math.floor(Math.random() * 900000);
      if (!lockSeed) setSeed(baseSeed);

      const proxyUrls = Array.from({ length: batchCount }, (_, idx) => {
        const variantSeed = baseSeed + idx;
        return `/api/image/proxy?prompt=${encodeURIComponent(fullPrompt)}&width=${
          ratio.width
        }&height=${ratio.height}&model=${encodeURIComponent(modelObj.apiModel)}&seed=${variantSeed}`;
      });

      const resolvedResults = await Promise.all(
        proxyUrls.map(async (serverUrl, idx) => {
          const variantSeed = baseSeed + idx;
          const resolved = await resolveImageWithFallback({
            serverUrl,
            prompt: fullPrompt,
            width: ratio.width,
            height: ratio.height,
            seed: variantSeed,
            model: modelObj.apiModel,
          });
          return resolved?.url || serverUrl;
        })
      );

      setBatchResults(resolvedResults);
      setSelectedImage(resolvedResults[0]);
      setEnhancedPrompt(fullPrompt);

      const historyItem: ImageHistoryItem = {
        id: `img-${Date.now()}`,
        url: resolvedResults[0],
        prompt: prompt.trim(),
        modelLabel: modelObj.label,
        seed: baseSeed,
        createdAt: Date.now(),
      };
      setHistory((prev) => [historyItem, ...prev.slice(0, 11)]);
    } catch (err) {
      console.error('Image generation error:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyLink = () => {
    if (!selectedImage) return;
    navigator.clipboard.writeText(selectedImage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async (targetUrl?: string) => {
    const imgUrl = targetUrl || selectedImage;
    if (!imgUrl) return;
    try {
      const response = await fetch(imgUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `chatet-visual-${Date.now()}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch {
      const link = document.createElement('a');
      link.href = imgUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    }
  };

  const filteredNanoRecipes = NANO_BANANA_LIBRARY.filter(
    (r) =>
      r.title.toLowerCase().includes(librarySearch.toLowerCase()) ||
      r.description.toLowerCase().includes(librarySearch.toLowerCase()) ||
      r.tag.toLowerCase().includes(librarySearch.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#081124] border border-sky-500/25 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-sky-500/15 bg-[#040814]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-sky-950 border border-sky-500/40 text-sky-400 shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-100 font-heading truncate">
                ChatET Open-Generative Image Studio
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Open-Generative-AI multi-model studio · Flux.1, SDXL Turbo, Image-to-Image, Batch Grids &amp; Workflow Chaining
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'studio'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Image Studio
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('nano_library')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'nano_library'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>Nano Banana</span>
                <span className="text-[10px] opacity-80">{NANO_BANANA_LIBRARY.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                History ({history.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        {activeTab === 'studio' ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Mode Switcher (Text-to-Image vs Image-to-Image) & Open Model Selector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-4 space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Pipeline Mode
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setGenerationMode('t2i')}
                    className={`py-2 px-3 rounded-lg font-medium transition-colors ${
                      generationMode === 't2i'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Text-to-Image
                  </button>
                  <button
                    type="button"
                    onClick={() => setGenerationMode('i2i')}
                    className={`py-2 px-3 rounded-lg font-medium transition-colors ${
                      generationMode === 'i2i'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Image-to-Image
                  </button>
                </div>
              </div>

              <div className="lg:col-span-8 space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Open-Generative-AI Model Engine
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {OPEN_GEN_MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setOpenModel(m.id)}
                      className={`px-2.5 py-2 rounded-xl border text-left transition-all ${
                        openModel === m.id
                          ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-[11px] font-semibold truncate">{m.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Reference Image Upload for Image-to-Image */}
            {generationMode === 'i2i' && (
              <div className="p-3.5 rounded-xl bg-slate-950/80 border border-sky-500/25 flex flex-col sm:flex-row items-center gap-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadReference}
                  className="hidden"
                />
                {refImageUrl ? (
                  <img
                    src={refImageUrl}
                    alt="Reference"
                    className="w-16 h-16 rounded-lg object-cover border border-sky-400/50 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-slate-900 border border-dashed border-slate-700 flex items-center justify-center text-slate-500 shrink-0">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-1.5 w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200 truncate">
                      {refImageName ? `Reference: ${refImageName}` : 'Upload reference frame or sketch'}
                    </span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-sky-950 hover:bg-sky-900 border border-sky-500/40 text-sky-300 text-xs flex items-center gap-1.5 shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{refImageUrl ? 'Replace Image' : 'Choose Image'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span className="shrink-0">Reference Influence: {Math.round(refStrength * 100)}%</span>
                    <input
                      type="range"
                      min={0.2}
                      max={0.95}
                      step={0.05}
                      value={refStrength}
                      onChange={(e) => setRefStrength(parseFloat(e.target.value))}
                      className="flex-1 accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Prompt Input + Creative Agent Enhance */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Visual Prompt / Scene Description
                </label>
                <button
                  type="button"
                  onClick={handleEnhancePrompt}
                  disabled={isEnhancing || !prompt.trim()}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-sky-500/30 text-sky-300 text-xs flex items-center gap-1.5 disabled:opacity-40 transition-colors"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isEnhancing ? 'animate-spin' : ''}`} />
                  <span>{isEnhancing ? 'Agent Enhancing...' : 'Enhance with AI Agent'}</span>
                </button>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="E.g. Retro 70s screenprint of a skeleton reading a book and sipping iced coffee, faded burnt orange & mustard, no text, plain white background..."
                rows={3}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400 resize-none"
              />
            </div>

            {/* Negative Prompt + Seed Lock + Batch Controls */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Negative Prompt (Exclude Artifacts)
                </label>
                <input
                  type="text"
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="watermark, text overlays, blurry, low contrast..."
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Seed Control
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value) || 0)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setLockSeed(!lockSeed)}
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      lockSeed
                        ? 'bg-sky-950 border-sky-500/50 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                    title={lockSeed ? 'Seed Locked' : 'Randomize seed per run'}
                  >
                    {lockSeed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Grid2x2 className="w-3 h-3 text-sky-400" />
                  <span>Batch Variations</span>
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {([1, 2, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setBatchCount(cnt)}
                      className={`py-2 rounded-lg border text-xs font-mono transition-colors ${
                        batchCount === cnt
                          ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cnt}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Aesthetic Style & Aspect Ratio Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                  <span>Aesthetic Lens</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('nano_library')}
                    className="text-[11px] text-amber-400 hover:text-amber-300 font-medium normal-case flex items-center gap-1"
                  >
                    <Palette className="w-3 h-3" />
                    <span>Browse Nano Banana Recipes</span>
                  </button>
                </label>
                <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {STYLE_PRESETS.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => setSelectedStyle(style.id)}
                      className={`flex items-start gap-2 p-2 rounded-lg border text-left text-xs transition-all ${
                        selectedStyle === style.id
                          ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="mt-1">
                        <div
                          className={`w-2 h-2 rounded-full ${
                            selectedStyle === style.id ? 'bg-sky-400' : 'bg-slate-700'
                          }`}
                        />
                      </div>
                      <div>
                        <div className="font-semibold text-slate-200">{style.label}</div>
                        <div className="text-[10px] text-slate-400">{style.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 flex flex-col justify-between">
                <div>
                  <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-2">
                    Aspect Ratio
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {ASPECT_RATIOS.map((ratio) => (
                      <button
                        key={ratio.id}
                        type="button"
                        onClick={() => setSelectedRatio(ratio.id)}
                        className={`p-2.5 rounded-lg border text-xs font-medium text-center transition-all ${
                          selectedRatio === ratio.id
                            ? 'bg-sky-950 border-sky-400/80 text-sky-200'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating || !prompt.trim()}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 disabled:opacity-50 text-white font-bold text-sm tracking-wide shadow-[0_0_24px_rgba(56,189,248,0.3)] transition-all flex items-center justify-center gap-2"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Rendering {batchCount > 1 ? `${batchCount} Variations` : 'Visual Artifact'}...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      <span>Generate {batchCount > 1 ? `${batchCount} Variations` : 'Image Now'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Generated Result & Batch Selector View */}
            {selectedImage && (
              <div className="space-y-3 pt-4 border-t border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-sky-400" />
                    Render Output ({OPEN_GEN_MODELS.find((m) => m.id === openModel)?.label})
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 transition-colors"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? 'Copied' : 'Copy URL'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload()}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </button>
                    {onSendToVideoStudio && (
                      <button
                        type="button"
                        onClick={() => {
                          onSendToVideoStudio(selectedImage, prompt);
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-950 border border-sky-500/40 text-sky-300 hover:bg-sky-900/60 text-xs flex items-center gap-1 transition-colors"
                        title="Open-Generative-AI Workflow Chain: Animate image in Video Studio"
                      >
                        <Film className="w-3.5 h-3.5 text-sky-400" />
                        <span>Animate in Video Studio</span>
                      </button>
                    )}
                    {onInsertToChat && (
                      <button
                        type="button"
                        onClick={() => {
                          onInsertToChat(selectedImage, prompt);
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Send to Chat</span>
                      </button>
                    )}
                  </div>
                </div>

                {batchResults.length > 1 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {batchResults.map((u, idx) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setSelectedImage(u)}
                        className={`relative rounded-xl overflow-hidden border aspect-square bg-black transition-all ${
                          selectedImage === u
                            ? 'border-sky-400 ring-2 ring-sky-400/40'
                            : 'border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <img
                          src={u}
                          alt={`Variation ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                          #{idx + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-black max-h-[380px] flex items-center justify-center">
                  <img
                    src={selectedImage}
                    alt={prompt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain max-h-[380px]"
                  />
                </div>

                {enhancedPrompt && (
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400 font-mono">
                    <span className="text-sky-400 font-semibold">Full Render Spec (Seed {seed}): </span>
                    {enhancedPrompt}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeTab === 'nano_library' ? (
          /* Nano Banana Image Library Gallery */
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Awesome Nano Banana Curated Prompts
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Hand-crafted prompt engineering recipes ready to load into Open-Generative Image Studio.
                </p>
              </div>

              <input
                type="text"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Filter Nano Banana recipes..."
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 w-full sm:w-64"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredNanoRecipes.map((recipe) => (
                <div
                  key={recipe.id}
                  className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-amber-500/50 transition-all flex flex-col justify-between gap-3 group"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="text-amber-400">{recipe.tag}</span>
                      <span className="text-slate-500">{recipe.recommendedRatio}</span>
                    </div>

                    <h4 className="text-xs font-bold text-slate-200 group-hover:text-amber-300 transition-colors">
                      {recipe.title}
                    </h4>

                    <p className="text-[11px] text-slate-400 leading-relaxed">{recipe.description}</p>

                    <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[10px] text-slate-300 font-mono leading-relaxed line-clamp-3">
                      &ldquo;{recipe.prompt}&rdquo;
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(recipe.prompt);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-medium transition-colors"
                    >
                      Copy Prompt
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyRecipe(recipe)}
                      className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold flex items-center gap-1 transition-all"
                    >
                      <span>Load into Studio</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Creation History */
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100">Session Visual History</h3>
                <p className="text-xs text-slate-400">
                  Revisit, download, or animate any image generated in this browser.
                </p>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 text-xs flex items-center gap-1 border border-slate-800"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear History</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-500">
                No visual creations yet. Generate an image in the Studio tab to build your history.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex flex-col"
                  >
                    <div className="aspect-video bg-black overflow-hidden">
                      <img
                        src={item.url}
                        alt={item.prompt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2 text-xs">
                      <div>
                        <div className="text-[10px] font-mono text-sky-400 mb-1">
                          {item.modelLabel} · Seed {item.seed}
                        </div>
                        <p className="text-slate-300 line-clamp-2">{item.prompt}</p>
                      </div>
                      <div className="flex items-center gap-1.5 pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedImage(item.url);
                            setBatchResults([item.url]);
                            setPrompt(item.prompt);
                            setActiveTab('studio');
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-medium"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(item.url)}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300"
                          title="Download"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {onSendToVideoStudio && (
                          <button
                            type="button"
                            onClick={() => {
                              onSendToVideoStudio(item.url, item.prompt);
                              onClose();
                            }}
                            className="p-1.5 rounded-lg bg-sky-950 hover:bg-sky-900 text-sky-300 border border-sky-500/30"
                            title="Animate in Video Studio"
                          >
                            <Film className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
