import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Volume2,
  VolumeX,
  X,
  Sparkles,
  Square,
  Loader2,
  Radio,
  Globe,
  Download,
  Upload,
  Wand2,
  Users,
  AudioWaveform,
  Trash2,
  Plus,
} from 'lucide-react';
import {
  BaseVoicePersona,
  ClonedVoiceProfile,
  CustomET,
  FocusAreaId,
  GeneratedAudioItem,
  ProceduralSfxPlan,
} from '../types';
import {
  base64AudioToWavBlob,
  getClonedVoices,
  saveClonedVoices,
  speakTextWithGemini,
  stopActiveSpeech,
  synthesizeProceduralSfxWav,
} from '../utils/audioPlayer';

interface VoiceAdvisorModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCustomEt?: CustomET;
  activeLens: FocusAreaId;
  useWebSearch: boolean;
  initialScriptText?: string;
  onVoiceTurnSubmit: (
    spokenPrompt: string,
    onResponseReady: (responseText: string) => void
  ) => Promise<void>;
}

type StudioTab = 'live' | 'tts' | 'clone' | 'sts' | 'sfx_dialogue';

const BUILTIN_VOICES: Array<{ id: BaseVoicePersona; label: string; desc: string }> = [
  { id: 'Charon', label: 'Charon', desc: 'Deep Executive' },
  { id: 'Fenrir', label: 'Fenrir', desc: 'Bold Strategist' },
  { id: 'Kore', label: 'Kore', desc: 'Crisp Analyst' },
  { id: 'Zephyr', label: 'Zephyr', desc: 'Calm Sounding Board' },
  { id: 'Puck', label: 'Puck', desc: 'Bright Creator' },
];

export const VoiceAdvisorModal: React.FC<VoiceAdvisorModalProps> = ({
  isOpen,
  onClose,
  activeCustomEt,
  useWebSearch,
  initialScriptText = '',
  onVoiceTurnSubmit,
}) => {
  const [studioTab, setStudioTab] = useState<StudioTab>(initialScriptText ? 'tts' : 'live');

  // Cloned Voice Vault (Seed-VC style profiles persisted in localStorage)
  const [clonedVoices, setClonedVoices] = useState<ClonedVoiceProfile[]>(getClonedVoices);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('Charon');

  // Shared Audio Generation History
  const [audioHistory, setAudioHistory] = useState<GeneratedAudioItem[]>([]);
  const [studioError, setStudioError] = useState<string | null>(null);

  // Tab 1: Live Voice Advisor state
  const [status, setStatus] = useState<'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking'>('idle');
  const [transcript, setTranscript] = useState('');
  const [advisorReply, setAdvisorReply] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const transcriptRef = useRef('');

  // Tab 2: ElevenLabs Text-to-Speech state
  const [ttsText, setTtsText] = useState(
    initialScriptText ||
      'Welcome back to ChatET Voice Studio. Every insight starts with sharp signal and clean execution.'
  );
  const [ttsStylePrompt, setTtsStylePrompt] = useState('');
  const [isSynthesizingTts, setIsSynthesizingTts] = useState(false);

  // Tab 3: Instant Voice Cloning (Seed-VC) state
  const [cloneName, setCloneName] = useState('');
  const [cloneNotes, setCloneNotes] = useState('');
  const [cloneSampleBase64, setCloneSampleBase64] = useState<string | null>(null);
  const [cloneSampleMime, setCloneSampleMime] = useState<string>('audio/webm');
  const [cloneSampleName, setCloneSampleName] = useState<string>('');
  const [isRecordingClone, setIsRecordingClone] = useState(false);
  const [isCloning, setIsCloning] = useState(false);
  const cloneRecorderRef = useRef<MediaRecorder | null>(null);
  const cloneChunksRef = useRef<Blob[]>([]);
  const cloneFileInputRef = useRef<HTMLInputElement>(null);

  // Tab 4: Speech-to-Speech (Voice Changer) state
  const [stsSourceBase64, setStsSourceBase64] = useState<string | null>(null);
  const [stsSourceMime, setStsSourceMime] = useState<string>('audio/webm');
  const [stsSourceName, setStsSourceName] = useState<string>('');
  const [isRecordingSts, setIsRecordingSts] = useState(false);
  const [isConvertingSts, setIsConvertingSts] = useState(false);
  const [stsTranscript, setStsTranscript] = useState('');
  const stsRecorderRef = useRef<MediaRecorder | null>(null);
  const stsChunksRef = useRef<Blob[]>([]);
  const stsFileInputRef = useRef<HTMLInputElement>(null);

  // Tab 5: SFX & Dual-Speaker Podcast state
  const [subAudioTool, setSubAudioTool] = useState<'sfx' | 'dialogue'>('sfx');
  const [sfxPrompt, setSfxPrompt] = useState('Cinematic deep bass boom with subtle atmospheric shimmer');
  const [sfxDuration, setSfxDuration] = useState<number>(2.5);
  const [isGeneratingSfx, setIsGeneratingSfx] = useState(false);

  const [speaker1Name, setSpeaker1Name] = useState('Eric');
  const [speaker1Voice, setSpeaker1Voice] = useState<BaseVoicePersona>('Charon');
  const [speaker1Text, setSpeaker1Text] = useState(
    'Today we are stress-testing our Q4 product launch. <breath> Where is the real bottleneck?'
  );
  const [speaker2Name, setSpeaker2Name] = useState('Maya');
  const [speaker2Voice, setSpeaker2Voice] = useState<BaseVoicePersona>('Kore');
  const [speaker2Text, setSpeaker2Text] = useState(
    '|yeah| Distribution speed matters way more than extra features right now.'
  );
  const [isGeneratingDialogue, setIsGeneratingDialogue] = useState(false);

  useEffect(() => {
    saveClonedVoices(clonedVoices);
  }, [clonedVoices]);

  useEffect(() => {
    if (initialScriptText) {
      setTtsText(initialScriptText);
      setStudioTab('tts');
    }
  }, [initialScriptText]);

  useEffect(() => {
    if (!isOpen) {
      stopListeningCleanup();
      stopActiveSpeech();
      setStatus('idle');
      setStudioError(null);
    }
  }, [isOpen]);

  // Helper to resolve either a built-in persona or a cloned voice profile
  const resolveSelectedVoice = (id: string): { voiceName: BaseVoicePersona; stylePrompt?: string; label: string } => {
    const cloned = clonedVoices.find((c) => c.id === id);
    if (cloned) {
      return {
        voiceName: cloned.baseVoice,
        stylePrompt: cloned.stylePrompt,
        label: `${cloned.name} (Clone)`,
      };
    }
    const builtin = BUILTIN_VOICES.find((v) => v.id === id);
    return {
      voiceName: (builtin?.id || 'Charon') as BaseVoicePersona,
      label: builtin?.label || 'Charon',
    };
  };

  const pushAudioHistory = (item: GeneratedAudioItem) => {
    setAudioHistory((prev) => [item, ...prev.slice(0, 14)]);
  };

  const stopListeningCleanup = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
  };

  // --- Tab 1: Live Talk Handlers ---
  const startListening = async () => {
    stopActiveSpeech();
    setStudioError(null);
    setTranscript('');
    transcriptRef.current = '';
    setAdvisorReply('');

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognitionAPI) {
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        recognition.onresult = (event: any) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript + ' ';
          }
          const clean = combined.trim();
          transcriptRef.current = clean;
          setTranscript(clean);
        };
        recognition.start();
        recognitionRef.current = recognition;
        setStatus('listening');
        return;
      } catch {
        // fallback below
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setStatus('listening');
    } catch {
      setStudioError('Microphone access denied or unavailable.');
      setStatus('idle');
    }
  };

  const finishListeningAndSend = async () => {
    if (status !== 'listening') return;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      const finalSpoken = transcriptRef.current.trim();
      if (!finalSpoken) {
        setStatus('idle');
        setStudioError('No speech detected.');
        return;
      }
      await submitSpokenInquiry(finalSpoken);
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      setStatus('transcribing');
      const recorder = mediaRecorderRef.current;
      await new Promise<void>((resolve) => {
        recorder.onstop = () => {
          recorder.stream.getTracks().forEach((t) => t.stop());
          resolve();
        };
        recorder.stop();
      });

      const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
      try {
        const base64Audio = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(audioBlob);
        });
        const res = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64Audio,
            mimeType: audioBlob.type || 'audio/webm',
          }),
        });
        if (!res.ok) throw new Error('Transcription failed');
        const data = await res.json();
        const text = (data.text || '').trim();
        if (!text) {
          setStatus('idle');
          setStudioError('Could not transcribe speech clearly.');
          return;
        }
        setTranscript(text);
        await submitSpokenInquiry(text);
      } catch (err: any) {
        setStatus('idle');
        setStudioError(err?.message || 'Unable to transcribe audio.');
      }
    }
  };

  const submitSpokenInquiry = async (spokenText: string) => {
    setStatus('thinking');
    setAdvisorReply('');
    const resolved = resolveSelectedVoice(selectedVoiceId);

    await onVoiceTurnSubmit(spokenText, async (finalResponseText) => {
      setAdvisorReply(finalResponseText);
      if (autoSpeak && finalResponseText) {
        setStatus('speaking');
        await speakTextWithGemini(finalResponseText, {
          voiceName: resolved.voiceName,
          stylePrompt: resolved.stylePrompt,
          useProTts: Boolean(resolved.stylePrompt),
          onStart: () => setStatus('speaking'),
          onEnd: () => setStatus('idle'),
        });
      } else {
        setStatus('idle');
      }
    });
  };

  // --- Tab 2: Text-to-Speech Generator (ElevenLabs StyleTTS2 + Voice Design) ---
  const handleGenerateTts = async () => {
    if (!ttsText.trim() || isSynthesizingTts) return;
    setIsSynthesizingTts(true);
    setStudioError(null);
    const resolved = resolveSelectedVoice(selectedVoiceId);
    const combinedStyle = [resolved.stylePrompt, ttsStylePrompt.trim()].filter(Boolean).join('. ');

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: ttsText.trim(),
          voiceName: resolved.voiceName,
          stylePrompt: combinedStyle || undefined,
          useProTts: Boolean(combinedStyle),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Speech generation failed');
      }
      const wavBlob = base64AudioToWavBlob(data.audioBase64, data.mimeType, data.sampleRate || 24000);
      const url = URL.createObjectURL(wavBlob);
      pushAudioHistory({
        id: `tts-${Date.now()}`,
        mode: 'tts',
        title: ttsText.trim().slice(0, 48),
        voiceLabel: resolved.label,
        audioUrl: url,
        createdAt: Date.now(),
      });
      const audio = new Audio(url);
      audio.play().catch(() => {});
    } catch (err: any) {
      setStudioError(err?.message || 'Unable to generate speech.');
    } finally {
      setIsSynthesizingTts(false);
    }
  };

  // --- Tab 3: Instant Voice Cloning (Record or Upload Sample) ---
  const toggleCloneRecording = async () => {
    if (isRecordingClone) {
      cloneRecorderRef.current?.stop();
      setIsRecordingClone(false);
      return;
    }
    setStudioError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      cloneChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) cloneChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(cloneChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setCloneSampleBase64(reader.result as string);
          setCloneSampleMime(blob.type || 'audio/webm');
          setCloneSampleName('Recorded Reference Sample');
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      cloneRecorderRef.current = recorder;
      setIsRecordingClone(true);
    } catch {
      setStudioError('Microphone access denied for voice sample recording.');
    }
  };

  const handleUploadCloneSample = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setCloneSampleBase64(reader.result as string);
      setCloneSampleMime(file.type || 'audio/mp3');
      setCloneSampleName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleCreateClonedVoice = async () => {
    if (!cloneSampleBase64 || !cloneName.trim() || isCloning) return;
    setIsCloning(true);
    setStudioError(null);
    try {
      const res = await fetch('/api/voice/clone-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: cloneSampleBase64,
          mimeType: cloneSampleMime,
          voiceName: cloneName.trim(),
          notes: cloneNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.profile) {
        throw new Error(data.error || 'Voice cloning analysis failed');
      }
      setClonedVoices((prev) => [data.profile, ...prev]);
      setSelectedVoiceId(data.profile.id);
      setCloneName('');
      setCloneNotes('');
      setCloneSampleBase64(null);
      setCloneSampleName('');
    } catch (err: any) {
      setStudioError(err?.message || 'Failed to clone voice profile.');
    } finally {
      setIsCloning(false);
    }
  };

  // --- Tab 4: Speech-to-Speech Voice Changer ---
  const toggleStsRecording = async () => {
    if (isRecordingSts) {
      stsRecorderRef.current?.stop();
      setIsRecordingSts(false);
      return;
    }
    setStudioError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      stsChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) stsChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(stsChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setStsSourceBase64(reader.result as string);
          setStsSourceMime(blob.type || 'audio/webm');
          setStsSourceName('Recorded Source Audio');
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      stsRecorderRef.current = recorder;
      setIsRecordingSts(true);
    } catch {
      setStudioError('Microphone access denied for Speech-to-Speech.');
    }
  };

  const handleUploadStsSource = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setStsSourceBase64(reader.result as string);
      setStsSourceMime(file.type || 'audio/mp3');
      setStsSourceName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleConvertSpeechToSpeech = async () => {
    if (!stsSourceBase64 || isConvertingSts) return;
    setIsConvertingSts(true);
    setStudioError(null);
    const resolved = resolveSelectedVoice(selectedVoiceId);
    try {
      const res = await fetch('/api/voice/speech-to-speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: stsSourceBase64,
          mimeType: stsSourceMime,
          targetVoice: resolved.voiceName,
          targetStylePrompt: resolved.stylePrompt || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Voice conversion failed');
      }
      setStsTranscript(data.transcript || '');
      const wavBlob = base64AudioToWavBlob(data.audioBase64, data.mimeType, data.sampleRate || 24000);
      const url = URL.createObjectURL(wavBlob);
      pushAudioHistory({
        id: `sts-${Date.now()}`,
        mode: 'sts',
        title: `Voice Swap: ${(data.transcript || 'Converted speech').slice(0, 40)}`,
        voiceLabel: resolved.label,
        audioUrl: url,
        createdAt: Date.now(),
      });
      const audio = new Audio(url);
      audio.play().catch(() => {});
    } catch (err: any) {
      setStudioError(err?.message || 'Failed to transform speech.');
    } finally {
      setIsConvertingSts(false);
    }
  };

  // --- Tab 5A: Sound Effects Generator (Make-An-Audio Procedural WAV) ---
  const handleGenerateSfx = async () => {
    if (!sfxPrompt.trim() || isGeneratingSfx) return;
    setIsGeneratingSfx(true);
    setStudioError(null);
    try {
      const res = await fetch('/api/sfx/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: sfxPrompt.trim(), durationSec: sfxDuration }),
      });
      const plan: ProceduralSfxPlan = await res.json();
      const { url } = await synthesizeProceduralSfxWav(plan);
      pushAudioHistory({
        id: `sfx-${Date.now()}`,
        mode: 'sfx',
        title: `SFX: ${plan.title || sfxPrompt.slice(0, 36)}`,
        voiceLabel: `${sfxDuration}s WAV`,
        audioUrl: url,
        createdAt: Date.now(),
      });
      const audio = new Audio(url);
      audio.play().catch(() => {});
    } catch (err: any) {
      setStudioError(err?.message || 'SFX synthesis failed.');
    } finally {
      setIsGeneratingSfx(false);
    }
  };

  // --- Tab 5B: Dual-Speaker Podcast Dialogue ---
  const handleGenerateDialogue = async () => {
    if (!speaker1Text.trim() || !speaker2Text.trim() || isGeneratingDialogue) return;
    setIsGeneratingDialogue(true);
    setStudioError(null);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: speaker1Text.trim(),
          voiceName: speaker1Voice,
          speaker1Name,
          speaker2Text: speaker2Text.trim(),
          speaker2Name,
          speaker2Voice,
          useProTts: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Dual-speaker generation failed');
      }
      const wavBlob = base64AudioToWavBlob(data.audioBase64, data.mimeType, data.sampleRate || 24000);
      const url = URL.createObjectURL(wavBlob);
      pushAudioHistory({
        id: `dlg-${Date.now()}`,
        mode: 'dialogue',
        title: `${speaker1Name} & ${speaker2Name}: ${speaker1Text.slice(0, 30)}`,
        voiceLabel: `${speaker1Voice} + ${speaker2Voice}`,
        audioUrl: url,
        createdAt: Date.now(),
      });
      const audio = new Audio(url);
      audio.play().catch(() => {});
    } catch (err: any) {
      setStudioError(err?.message || 'Dialogue generation failed.');
    } finally {
      setIsGeneratingDialogue(false);
    }
  };

  if (!isOpen) return null;

  const activeVoiceInfo = resolveSelectedVoice(selectedVoiceId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-lg animate-in fade-in duration-150">
      <div className="relative w-full max-w-4xl max-h-[92vh] rounded-3xl bg-[#081124] border border-sky-500/25 shadow-[0_0_60px_rgba(56,189,248,0.2)] overflow-hidden flex flex-col text-slate-100">
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-sky-500/15 flex items-center justify-between bg-[#040814]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-950 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
              <AudioWaveform className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold font-heading text-white truncate">
                  ChatET Voice Studio
                </h2>
                {useWebSearch && studioTab === 'live' && (
                  <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1 shrink-0">
                    <Globe className="w-3 h-3" />
                    Web Grounded
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                ElevenLabs-Clone Suite · Speech Synthesis, Seed-VC Voice Cloning, Voice Changer, SFX &amp; Live Talk
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopListeningCleanup();
              stopActiveSpeech();
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean 5-Workspace Navigation Tabs */}
        <div className="px-6 border-b border-sky-500/15 bg-[#060c1a] flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'live', label: 'Live Talk', icon: Radio },
              { id: 'tts', label: 'Text to Speech', icon: Volume2 },
              { id: 'clone', label: 'Voice Cloning', icon: Plus },
              { id: 'sts', label: 'Voice Changer', icon: AudioWaveform },
              { id: 'sfx_dialogue', label: 'SFX & Podcast', icon: Users },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = studioTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setStudioTab(t.id);
                  setStudioError(null);
                }}
                className={`px-3.5 py-2.5 text-xs font-medium flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-sky-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-400' : ''}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Shared Active Voice Picker Strip (used by Live, TTS, Voice Changer) */}
        {(studioTab === 'live' || studioTab === 'tts' || studioTab === 'sts') && (
          <div className="px-6 py-2.5 bg-slate-950/60 border-b border-sky-500/15 flex items-center justify-between gap-3 flex-wrap text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-mono uppercase text-slate-400 mr-1">Voice:</span>
              {BUILTIN_VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVoiceId(v.id)}
                  title={v.desc}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                    selectedVoiceId === v.id
                      ? 'bg-sky-950 text-sky-300 border border-sky-500/50'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  {v.label}
                </button>
              ))}
              {clonedVoices.map((cv) => (
                <button
                  key={cv.id}
                  type="button"
                  onClick={() => setSelectedVoiceId(cv.id)}
                  title={cv.description}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-all flex items-center gap-1 ${
                    selectedVoiceId === cv.id
                      ? 'bg-amber-950 text-amber-300 border border-amber-500/60'
                      : 'bg-slate-900 text-amber-400/80 hover:text-amber-200 border border-amber-500/30'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{cv.name}</span>
                </button>
              ))}
            </div>

            {studioTab === 'live' && (
              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) stopActiveSpeech();
                  setAutoSpeak(!autoSpeak);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition-all ${
                  autoSpeak
                    ? 'bg-sky-950/60 text-sky-300 border-sky-700/50'
                    : 'bg-slate-900 text-slate-500 border-slate-800'
                }`}
              >
                {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{autoSpeak ? 'Voice Output On' : 'Muted'}</span>
              </button>
            )}
          </div>
        )}

        {/* Scrollable Studio Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {studioError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-950/70 border border-amber-700/60 text-xs text-amber-200">
              {studioError}
            </div>
          )}

          {/* TAB 1: LIVE TALK */}
          {studioTab === 'live' && (
            <div className="py-4 flex flex-col items-center justify-center text-center min-h-[280px]">
              <div className="relative mb-6 flex items-center justify-center">
                {status === 'listening' && (
                  <>
                    <div className="absolute w-32 h-32 rounded-full bg-sky-500/20 animate-ping" />
                    <div className="absolute w-24 h-24 rounded-full bg-sky-400/30 animate-pulse" />
                  </>
                )}
                {status === 'speaking' && (
                  <>
                    <div className="absolute w-32 h-32 rounded-full bg-cyan-500/20 animate-pulse" />
                    <div className="absolute w-28 h-28 rounded-full border border-sky-400/40 animate-spin" />
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (status === 'listening') {
                      finishListeningAndSend();
                    } else if (status === 'speaking') {
                      stopActiveSpeech();
                      setStatus('idle');
                    } else if (status === 'idle') {
                      startListening();
                    }
                  }}
                  disabled={status === 'thinking' || status === 'transcribing'}
                  className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-2xl ${
                    status === 'listening'
                      ? 'bg-red-600 hover:bg-red-500 text-white scale-105'
                      : status === 'speaking'
                      ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                      : status === 'thinking' || status === 'transcribing'
                      ? 'bg-slate-800 text-sky-400 border border-sky-500/40 cursor-wait'
                      : 'bg-gradient-to-br from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 text-white hover:scale-105'
                  }`}
                >
                  {status === 'listening' ? (
                    <Square className="w-7 h-7 fill-current" />
                  ) : status === 'thinking' || status === 'transcribing' ? (
                    <Loader2 className="w-8 h-8 animate-spin" />
                  ) : status === 'speaking' ? (
                    <Volume2 className="w-8 h-8 animate-bounce" />
                  ) : (
                    <Mic className="w-8 h-8" />
                  )}
                </button>
              </div>

              <div className="text-xs font-mono uppercase tracking-widest text-sky-400 mb-3">
                {status === 'idle' && `Tap Microphone · Speaking as ${activeVoiceInfo.label}`}
                {status === 'listening' && 'Listening... Tap Stop When Finished'}
                {status === 'transcribing' && 'Transcribing via Gemini...'}
                {status === 'thinking' && 'Formulating Counsel...'}
                {status === 'speaking' && `Speaking (${activeVoiceInfo.label}) · Tap to Interrupt`}
              </div>

              {activeCustomEt && (
                <p className="text-[11px] text-slate-400 mb-3">Active Persona: {activeCustomEt.name}</p>
              )}

              {transcript && (
                <div className="w-full max-w-lg p-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-left mb-3">
                  <div className="text-[10px] font-mono uppercase text-slate-400 mb-1">Spoken:</div>
                  <p className="text-xs text-slate-100 leading-relaxed">&ldquo;{transcript}&rdquo;</p>
                </div>
              )}

              {advisorReply && (
                <div className="w-full max-w-lg p-3.5 rounded-2xl bg-sky-950/40 border border-sky-500/30 text-left max-h-44 overflow-y-auto">
                  <div className="text-[10px] font-mono uppercase text-sky-400 mb-1">ChatET Response:</div>
                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {advisorReply.replace(/\[MEMORY_RECORD:.*?\]/gi, '').trim()}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ELEVENLABS TEXT-TO-SPEECH */}
          {studioTab === 'tts' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Speech Script
                  </label>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400">Insert vocal cue:</span>
                    {['<breath>', '<laugh>', '|mhm|'].map((cue) => (
                      <button
                        key={cue}
                        type="button"
                        onClick={() => setTtsText((prev) => `${prev.trim()} ${cue} `)}
                        className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 font-mono text-sky-300"
                      >
                        {cue}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  rows={4}
                  placeholder="Enter narration, TikTok ad read, or podcast script..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400 resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Voice Design / Delivery Direction (Optional)
                </label>
                <input
                  type="text"
                  value={ttsStylePrompt}
                  onChange={(e) => setTtsStylePrompt(e.target.value)}
                  placeholder="E.g. Warm late-night FM host, punchy 15-second TikTok hook, calm stoic narrator..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <button
                type="button"
                onClick={handleGenerateTts}
                disabled={isSynthesizingTts || !ttsText.trim()}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 disabled:opacity-50 text-white font-bold text-xs tracking-wide transition-all flex items-center justify-center gap-2"
              >
                {isSynthesizingTts ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Synthesizing Speech (.wav)...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>Generate Speech as {activeVoiceInfo.label}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* TAB 3: INSTANT VOICE CLONING (SEED-VC STYLE) */}
          {studioTab === 'clone' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-sky-500/20 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-100">Instant Voice Cloner</h3>
                  <p className="text-xs text-slate-400">
                    Record or upload a 5–20 second clean voice clip. ChatET analyzes timbre, cadence, and register to save a reusable cloned voice persona.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300 uppercase">Voice Name</label>
                    <input
                      type="text"
                      value={cloneName}
                      onChange={(e) => setCloneName(e.target.value)}
                      placeholder="E.g. Eric Brand Narrator"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300 uppercase">
                      Vocal Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={cloneNotes}
                      onChange={(e) => setCloneNotes(e.target.value)}
                      placeholder="Warm baritone, measured pacing, Southern California tone"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                <input
                  ref={cloneFileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadCloneSample}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleCloneRecording}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                      isRecordingClone
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {isRecordingClone ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-sky-400" />}
                    <span>{isRecordingClone ? 'Stop Sample Recording' : 'Record Voice Sample'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => cloneFileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" />
                    <span>Upload Audio (.mp3 / .wav)</span>
                  </button>

                  {cloneSampleName && (
                    <span className="text-xs text-emerald-400 font-mono truncate max-w-[220px]">
                      Ready: {cloneSampleName}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCreateClonedVoice}
                  disabled={!cloneSampleBase64 || !cloneName.trim() || isCloning}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2"
                >
                  {isCloning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Extracting Acoustic Profile...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      <span>Clone &amp; Save Voice Profile</span>
                    </>
                  )}
                </button>
              </div>

              {/* Saved Cloned Voice Profiles */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Your Cloned Voice Vault ({clonedVoices.length})
                </h4>
                {clonedVoices.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-800 text-xs text-slate-500 text-center">
                    No cloned voice profiles saved yet. Record or upload a sample above to create your first custom voice.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {clonedVoices.map((cv) => (
                      <div
                        key={cv.id}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-100">{cv.name}</span>
                            <span className="text-[10px] font-mono text-amber-400">Base: {cv.baseVoice}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">{cv.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVoiceId(cv.id);
                              setStudioTab('tts');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-sky-950 hover:bg-sky-900 text-sky-300 border border-sky-500/40 text-[11px] font-medium"
                          >
                            Use Voice
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setClonedVoices((prev) => prev.filter((item) => item.id !== cv.id));
                              if (selectedVoiceId === cv.id) setSelectedVoiceId('Charon');
                            }}
                            className="p-1 rounded text-slate-500 hover:text-rose-400"
                            title="Delete cloned voice"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SPEECH-TO-SPEECH VOICE CHANGER (SEED-VC STYLE) */}
          {studioTab === 'sts' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-sky-500/20 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-100">Speech-to-Speech Voice Changer</h3>
                  <p className="text-xs text-slate-400">
                    Record or upload spoken dialogue, then transform your delivery into <strong>{activeVoiceInfo.label}</strong> while preserving phrasing and emphasis.
                  </p>
                </div>

                <input
                  ref={stsFileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadStsSource}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleStsRecording}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                      isRecordingSts
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {isRecordingSts ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-sky-400" />}
                    <span>{isRecordingSts ? 'Stop Source Recording' : 'Record Performance'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => stsFileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" />
                    <span>Upload Source Audio</span>
                  </button>

                  {stsSourceName && (
                    <span className="text-xs text-emerald-400 font-mono truncate max-w-[220px]">
                      Source: {stsSourceName}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleConvertSpeechToSpeech}
                  disabled={!stsSourceBase64 || isConvertingSts}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2"
                >
                  {isConvertingSts ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Converting Voice Persona...</span>
                    </>
                  ) : (
                    <>
                      <AudioWaveform className="w-4 h-4" />
                      <span>Convert Speech to {activeVoiceInfo.label}</span>
                    </>
                  )}
                </button>

                {stsTranscript && (
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                    <span className="text-[10px] font-mono uppercase text-sky-400 block mb-1">
                      Captured Transcript:
                    </span>
                    <p className="text-slate-200">&ldquo;{stsTranscript}&rdquo;</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: SOUND EFFECTS (MAKE-AN-AUDIO) & DUAL-SPEAKER PODCAST */}
          {studioTab === 'sfx_dialogue' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs max-w-sm">
                <button
                  type="button"
                  onClick={() => setSubAudioTool('sfx')}
                  className={`py-1.5 px-3 rounded-lg font-medium transition-colors ${
                    subAudioTool === 'sfx' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Sound Effects (SFX)
                </button>
                <button
                  type="button"
                  onClick={() => setSubAudioTool('dialogue')}
                  className={`py-1.5 px-3 rounded-lg font-medium transition-colors ${
                    subAudioTool === 'dialogue' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  2-Speaker Podcast
                </button>
              </div>

              {subAudioTool === 'sfx' ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Sound Effect Prompt (Make-An-Audio Synthesizer)
                    </label>
                    <input
                      type="text"
                      value={sfxPrompt}
                      onChange={(e) => setSfxPrompt(e.target.value)}
                      placeholder="E.g. Sci-fi warp door whoosh, retro 8-bit level up chime, heavy thunder rumble..."
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 text-xs">
                    <span className="text-slate-300 font-medium">Duration: {sfxDuration}s</span>
                    <input
                      type="range"
                      min={0.5}
                      max={8}
                      step={0.5}
                      value={sfxDuration}
                      onChange={(e) => setSfxDuration(parseFloat(e.target.value))}
                      className="flex-1 accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateSfx}
                    disabled={isGeneratingSfx || !sfxPrompt.trim()}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    {isGeneratingSfx ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Synthesizing 44.1kHz WAV SFX...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Generate Sound Effect (.wav)</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={speaker1Name}
                          onChange={(e) => setSpeaker1Name(e.target.value)}
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-slate-100"
                        />
                        <select
                          value={speaker1Voice}
                          onChange={(e) => setSpeaker1Voice(e.target.value as BaseVoicePersona)}
                          className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-sky-300"
                        >
                          {BUILTIN_VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        value={speaker1Text}
                        onChange={(e) => setSpeaker1Text(e.target.value)}
                        rows={3}
                        className="w-full rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400 resize-none"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={speaker2Name}
                          onChange={(e) => setSpeaker2Name(e.target.value)}
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-slate-100"
                        />
                        <select
                          value={speaker2Voice}
                          onChange={(e) => setSpeaker2Voice(e.target.value as BaseVoicePersona)}
                          className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-sky-300"
                        >
                          {BUILTIN_VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        value={speaker2Text}
                        onChange={(e) => setSpeaker2Text(e.target.value)}
                        rows={3}
                        className="w-full rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400 resize-none"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateDialogue}
                    disabled={isGeneratingDialogue || !speaker1Text.trim() || !speaker2Text.trim()}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    {isGeneratingDialogue ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Rendering Multi-Speaker Podcast...</span>
                      </>
                    ) : (
                      <>
                        <Users className="w-4 h-4" />
                        <span>Generate 2-Speaker Podcast (.wav)</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Audio Output & History Strip (Shown whenever clips have been generated) */}
          {audioHistory.length > 0 && (
            <div className="pt-4 border-t border-sky-500/15 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-slate-400">
                  Generated Audio History ({audioHistory.length})
                </span>
              </div>
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {audioHistory.map((clip) => (
                  <div
                    key={clip.id}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-slate-200 truncate">{clip.title}</div>
                      <div className="text-[10px] font-mono text-sky-400">{clip.voiceLabel}</div>
                    </div>
                    <audio controls src={clip.audioUrl} className="h-8 max-w-[200px]" />
                    <a
                      href={clip.audioUrl}
                      download={`chatet-${clip.mode}-${clip.createdAt}.wav`}
                      className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 shrink-0"
                      title="Download .wav"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
