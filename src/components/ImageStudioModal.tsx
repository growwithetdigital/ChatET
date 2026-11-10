import React, { useState } from 'react';
import {
  Sparkles,
  Download,
  Copy,
  Check,
  X,
  Maximize2,
  ExternalLink,
  RefreshCw,
  Wand2,
  Image as ImageIcon,
  BookOpen,
  Layers,
  ArrowRight,
  Flame,
  Palette,
} from 'lucide-react';

interface ImageStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertToChat?: (imageUrl: string, prompt: string) => void;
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
    modifier: 'DALL-E Mini / Craiyon vintage conceptual illustration style, 3x3 visual brainstorming grid, textured dreamlike digital art, expressive surrealist composition, vivid color contrast, analog digital artifacts',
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
    label: 'ET Digital Cyber-Slate',
    desc: 'Deep slate, turquoise & cyan neon circuits, sleek tech',
    modifier: 'cinematic dark tech aesthetic, turquoise and cyan circuit glow, deep slate backdrop, futuristic studio lighting, Octane render 8k',
  },
  {
    id: 'minimalist',
    label: 'Minimalist Swiss Graphic',
    desc: 'Negative space, Swiss typography, stark contrast',
    modifier: 'high-end minimalist Scandinavian design, clean geometric lines, generous negative space, museum exhibition quality',
  },
];

const ASPECT_RATIOS = [
  { id: '16:9', label: '16:9 Landscape', width: 1200, height: 675 },
  { id: '1:1', label: '1:1 Square (Etsy/Social)', width: 1024, height: 1024 },
  { id: '4:3', label: '4:3 Classic Editorial', width: 1200, height: 900 },
  { id: '9:16', label: '9:16 Vertical / Mobile', width: 675, height: 1200 },
];

export const ImageStudioModal: React.FC<ImageStudioModalProps> = ({
  isOpen,
  onClose,
  onInsertToChat,
  initialPrompt = '',
}) => {
  const [activeTab, setActiveTab] = useState<'studio' | 'nano_library'>('studio');
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [selectedStyle, setSelectedStyle] = useState('editorial');
  const [selectedRatio, setSelectedRatio] = useState('16:9');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [enhancedPrompt, setEnhancedPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');

  if (!isOpen) return null;

  const handleApplyRecipe = (recipe: NanoBananaRecipe) => {
    setPrompt(recipe.prompt);
    setSelectedRatio(recipe.recommendedRatio);
    setSelectedStyle(recipe.stylePresetId);
    setActiveTab('studio');
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    try {
      const ratio = ASPECT_RATIOS.find((r) => r.id === selectedRatio) || ASPECT_RATIOS[0];
      const style = STYLE_PRESETS.find((s) => s.id === selectedStyle) || STYLE_PRESETS[0];

      const fullPrompt = `${prompt.trim()}, ${style.modifier}`;
      const seed = Math.floor(Math.random() * 1000000);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        fullPrompt
      )}?width=${ratio.width}&height=${ratio.height}&nologo=true&seed=${seed}`;

      const img = new Image();
      img.src = url;
      img.onload = () => {
        setGeneratedImage(url);
        setEnhancedPrompt(fullPrompt);
        setIsGenerating(false);
      };
      img.onerror = () => {
        setGeneratedImage(url);
        setEnhancedPrompt(fullPrompt);
        setIsGenerating(false);
      };
    } catch (err) {
      console.error('Image generation error:', err);
      setIsGenerating(false);
    }
  };

  const handleCopyLink = () => {
    if (!generatedImage) return;
    navigator.clipboard.writeText(generatedImage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    if (!generatedImage) return;
    try {
      const response = await fetch(generatedImage);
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
      window.open(generatedImage, '_blank');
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
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-400">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100 font-heading">
                  ChatET Visual Studio
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-cyan-950 text-[10px] text-cyan-300 font-mono border border-cyan-500/30">
                  DALL-E Mini & Nano Banana Enabled
                </span>
              </div>
              <p className="text-xs text-slate-400">
                High-resolution conceptual rendering, DALL-E Mini surrealism, and curated Nano Banana image libraries.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab Switcher */}
            <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
              <button
                onClick={() => setActiveTab('studio')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeTab === 'studio'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Studio Generator
              </button>
              <button
                onClick={() => setActiveTab('nano_library')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
                  activeTab === 'nano_library'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>🍌 Nano Banana Library</span>
                <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                  {NANO_BANANA_LIBRARY.length}
                </span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        {activeTab === 'studio' ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Quick DALL-E Mini / Nano Banana Banner */}
            <div className="p-3 rounded-xl bg-gradient-to-r from-cyan-950/40 via-amber-950/30 to-slate-950 border border-cyan-800/40 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Palette className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Explore <strong className="text-white">Awesome-Nano-Banana</strong> curated prompts &amp; <strong className="text-cyan-300">DALL-E Mini</strong> 9-grid conceptual brainstorming.
                </span>
              </div>
              <button
                onClick={() => setActiveTab('nano_library')}
                className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold text-xs border border-amber-500/30 flex items-center gap-1 shrink-0 transition-colors"
              >
                <span>Browse Recipes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Prompt Input */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                <span>Visual Prompt / Scene Description</span>
                <span className="text-slate-400 normal-case font-normal text-[11px]">
                  Be descriptive (lighting, subjects, camera, textures)
                </span>
              </label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="E.g. A sleek luxury penthouse living room overlooking Manhattan at dusk, minimalist modern furniture, warm architectural recessed lighting, 8k..."
                rows={3}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 resize-none"
              />
            </div>

            {/* Controls Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Style Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                  <span>Aesthetic Lens</span>
                  <span className="text-slate-500 text-[10px] lowercase">includes DALL-E Mini & Nano Banana</span>
                </label>
                <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {STYLE_PRESETS.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => setSelectedStyle(style.id)}
                      className={`flex items-start gap-2 p-2.5 rounded-lg border text-left text-xs transition-all ${
                        selectedStyle === style.id
                          ? 'bg-cyan-950/50 border-cyan-400/80 text-cyan-200'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="mt-0.5">
                        <div
                          className={`w-2.5 h-2.5 rounded-full border ${
                            selectedStyle === style.id ? 'bg-cyan-400 border-cyan-300' : 'border-slate-600'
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

              {/* Aspect Ratio & Quick Action */}
              <div className="space-y-4">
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
                            ? 'bg-cyan-950/40 border-cyan-400/80 text-cyan-200'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Action Button */}
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating || !prompt.trim()}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-slate-950 font-bold text-sm tracking-wide shadow-[0_0_20px_rgba(6,182,212,0.3)] transition-all flex items-center justify-center gap-2 mt-4"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                      <span>Rendering Visual Artifact...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4 text-slate-950" />
                      <span>Generate Image Now</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Generated Result View */}
            {generatedImage && (
              <div className="space-y-3 pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-cyan-400" />
                    Render Output
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopyLink}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 transition-colors"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? 'Copied' : 'Copy URL'}</span>
                    </button>
                    <button
                      onClick={handleDownload}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </button>
                    {onInsertToChat && (
                      <button
                        onClick={() => {
                          onInsertToChat(generatedImage, prompt);
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded bg-cyan-950 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-900/60 text-xs flex items-center gap-1 transition-colors"
                      >
                        <Sparkles className="w-3 h-3 text-cyan-400" />
                        <span>Send to Chat</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-black max-h-[380px] flex items-center justify-center">
                  <img
                    src={generatedImage}
                    alt={prompt}
                    className="w-full h-full object-contain max-h-[380px]"
                  />
                </div>

                {enhancedPrompt && (
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400 font-mono">
                    <span className="text-cyan-400 font-semibold">Render Prompt: </span>
                    {enhancedPrompt}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Nano Banana Image Library Gallery */
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <span>🍌 Awesome Nano Banana Curated Prompts</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-600/30 text-[10px]">
                    Gemini-2.5 Image Benchmark
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Hand-crafted prompt engineering patterns from the Awesome-Nano-Banana open collection.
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-amber-400 font-mono">
                        {recipe.tag}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {recipe.recommendedRatio}
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-slate-200 group-hover:text-amber-300 transition-colors">
                      {recipe.title}
                    </h4>

                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {recipe.description}
                    </p>

                    <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-850 text-[10px] text-slate-300 font-mono leading-relaxed line-clamp-3">
                      &ldquo;{recipe.prompt}&rdquo;
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-850">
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
        )}
      </div>
    </div>
  );
};
