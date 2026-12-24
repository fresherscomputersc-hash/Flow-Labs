'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { nanoid } from 'nanoid';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  Lock,
  Music,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  AUDIO_PRESETS,
  BLOOM_PHASES,
  BLOOM_THEMES,
  EXPIRY_OPTIONS,
  FLOWERS,
  MESSAGE_PRESETS,
  STYLE_OPTIONS,
  getPhaseFromProgress,
  isAsciiStyle,
  type AnimationStyle,
  type AudioPreset,
  type BloomPhase,
  type BloomTheme,
  type ExpiryOption,
  type FlowerType,
  type MessageType,
} from '@/lib/bloom-data';
import { BloomAudioEngine } from '@/lib/bloom-audio';
import AsciiBloomCanvas, { type AsciiCanvasMetrics, type FoleyEvent } from '@/components/bloom/AsciiBloomCanvas';
import VoiceRecorder from '@/components/bloom/VoiceRecorder';
import GiftCardModal from '@/components/bloom/GiftCardModal';

const BloomCanvas = dynamic(() => import('@/components/bloom/BloomCanvas'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#050507] text-xs font-mono text-white/40">
      Loading 3D WebGL scene...
    </div>
  ),
});

export default function BloomStudioPage() {
  const [flowerType, setFlowerType] = useState<FlowerType>('rose');
  const [messageType, setMessageType] = useState<MessageType>('love');
  const [animationStyle, setAnimationStyle] = useState<AnimationStyle>('ascii_heart');
  const [theme, setTheme] = useState<BloomTheme>('default');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [metrics, setMetrics] = useState<AsciiCanvasMetrics>({ fps: 60, particles: 0, cols: 0, rows: 0 });
  const [recipientName, setRecipientName] = useState('');
  const [senderName, setSenderName] = useState('');
  const [customNote, setCustomNote] = useState('');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoFile2, setPhotoFile2] = useState<File | null>(null);
  const [photoPreviewUrl2, setPhotoPreviewUrl2] = useState<string | null>(null);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [audioPreset, setAudioPreset] = useState<AudioPreset>('velvet_pad');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [expiryOption, setExpiryOption] = useState<ExpiryOption>('72h');
  const [generatedExpiry, setGeneratedExpiry] = useState<string | null>(null);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [revealAt, setRevealAt] = useState('');
  const [burnAfterRead, setBurnAfterRead] = useState(false);
  const [pinCode, setPinCode] = useState('');
  const [pinHint, setPinHint] = useState('');
  const [showGiftCard, setShowGiftCard] = useState(false);
  const [statusData, setStatusData] = useState<{
    share: { slug: string; recipient_name: string | null; opened_at: string | null; expires_at: string; burn_after_read: boolean };
    reactions: { id: string; emoji: string; reply_note: string | null; created_at: string }[];
  } | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [gardenContext, setGardenContext] = useState<{ id: string; slug: string; title: string | null } | null>(null);
  const [creatingGarden, setCreatingGarden] = useState(false);
  const [createdGardenSlug, setCreatedGardenSlug] = useState<string | null>(null);

  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [logs, setLogs] = useState<string[]>([
    '~/flow-labs $ npm run bloom',
    'webgl: 60fps shader pipeline ready',
  ]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [generatedSlug, setGeneratedSlug] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const audioEngineRef = useRef<BloomAudioEngine | null>(null);
  const currentPhase: BloomPhase = useMemo(() => getPhaseFromProgress(progress), [progress]);
  const presetMeta = MESSAGE_PRESETS[messageType];

  useEffect(() => {
    audioEngineRef.current = new BloomAudioEngine();
    return () => {
      audioEngineRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (progress >= 1 && isPlaying) {
      setIsPlaying(false);
    }
  }, [progress, isPlaying]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('status');
    if (token) {
      void fetch(`/api/bloom-status?token=${encodeURIComponent(token)}`)
        .then(async (r) => {
          const json = await r.json();
          if (!r.ok) throw new Error(json.error || 'Status unavailable');
          setStatusData(json);
        })
        .catch((err) => setStatusError(err instanceof Error ? err.message : 'Unable to load status'));
    }

    const gardenSlug = params.get('garden');
    if (gardenSlug) {
      void supabase
        .from('bloom_gardens')
        .select('id, slug, title')
        .eq('slug', gardenSlug)
        .maybeSingle()
        .then(({ data }) => {
          if (data) setGardenContext(data);
        });
    }
  }, []);

  const appendLog = useCallback((line: string) => {
    setLogs((prev) => [...prev.slice(-14), line]);
  }, []);

  const getAudioEnergy = useCallback(() => {
    return audioEngineRef.current?.getEnergy() ?? 0;
  }, []);

  const handleFoley = useCallback((event: FoleyEvent) => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (event === 'paper_rustle') engine.playPaperRustle();
    else if (event === 'seal_shatter') engine.playSealShatter();
    else if (event === 'bloom_shimmer') engine.playBloomShimmer();
  }, []);

  const toggleAudioPreview = () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (isAudioPlaying) {
      engine.stop();
      setIsAudioPlaying(false);
      appendLog('audio: stopped');
    } else {
      if (audioPreviewUrl) {
        engine.startCustomUrl(audioPreviewUrl);
        appendLog(`audio: playing custom track`);
      } else {
        engine.startPreset(audioPreset);
        appendLog(`audio: synth ${audioPreset}`);
      }
      setIsAudioPlaying(true);
    }
  };

  useEffect(() => {
    if (!isAudioPlaying || !audioEngineRef.current) return;
    if (audioPreviewUrl) {
      audioEngineRef.current.startCustomUrl(audioPreviewUrl);
    } else {
      audioEngineRef.current.startPreset(audioPreset);
    }
  }, [audioPreset, audioPreviewUrl, isAudioPlaying]);

  const handlePhotoSelect = (file: File | null) => {
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setShareError('Photo must be JPG, PNG, or WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setShareError('Photo must be under 5 MB.');
      return;
    }
    setShareError(null);
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    appendLog(`upload: staged photo (${(file.size / 1024).toFixed(0)} KB)`);
  };

  const clearPhoto = () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
  };

  const handlePhoto2Select = (file: File | null) => {
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setShareError('Second photo must be JPG, PNG, or WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setShareError('Second photo must be under 5 MB.');
      return;
    }
    setShareError(null);
    if (photoPreviewUrl2) URL.revokeObjectURL(photoPreviewUrl2);
    setPhotoFile2(file);
    setPhotoPreviewUrl2(URL.createObjectURL(file));
    appendLog(`upload: staged photo 2 (${(file.size / 1024).toFixed(0)} KB)`);
  };

  const clearPhoto2 = () => {
    if (photoPreviewUrl2) URL.revokeObjectURL(photoPreviewUrl2);
    setPhotoFile2(null);
    setPhotoPreviewUrl2(null);
  };

  const handleAudioSelect = (file: File | null) => {
    if (!file) return;
    const validExt = /\.(mp3|wav|m4a)$/i.test(file.name);
    if (!validExt && !file.type.startsWith('audio/')) {
      setShareError('Audio must be .mp3, .wav, or .m4a.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setShareError('Audio file must be under 10 MB.');
      return;
    }
    setShareError(null);
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(file);
    setAudioPreviewUrl(URL.createObjectURL(file));
    appendLog(`upload: staged audio (${(file.size / 1024).toFixed(0)} KB)`);
  };

  const clearAudio = () => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(null);
    setAudioPreviewUrl(null);
  };

  const handleReplay = () => {
    setProgress(0);
    setIsPlaying(true);
  };

  const handlePhaseJump = (start: number) => {
    setProgress(start + 0.01);
    setIsPlaying(true);
  };

  const handleGenerateLink = async () => {
    setIsGenerating(true);
    setShareError(null);
    setGeneratedSlug(null);
    const slug = nanoid(8);

    try {
      let uploadedPhotoUrl: string | null = null;
      let uploadedPhotoUrl2: string | null = null;
      let uploadedAudioUrl: string | null = null;
      let uploadedVoiceUrl: string | null = null;

      if (photoFile) {
        const ext = photoFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const path = `${slug}/photo.${ext}`;
        const { error: photoErr } = await supabase.storage
          .from('bloom-assets')
          .upload(path, photoFile, { upsert: true, contentType: photoFile.type });
        if (photoErr) throw new Error(`Photo upload failed: ${photoErr.message}`);
        const { data: pub } = supabase.storage.from('bloom-assets').getPublicUrl(path);
        uploadedPhotoUrl = pub.publicUrl;
      }

      if (photoFile2) {
        const ext = photoFile2.name.split('.').pop()?.toLowerCase() || 'jpg';
        const path = `${slug}/photo2.${ext}`;
        const { error: photoErr2 } = await supabase.storage
          .from('bloom-assets')
          .upload(path, photoFile2, { upsert: true, contentType: photoFile2.type });
        if (photoErr2) throw new Error(`Photo 2 upload failed: ${photoErr2.message}`);
        const { data: pub } = supabase.storage.from('bloom-assets').getPublicUrl(path);
        uploadedPhotoUrl2 = pub.publicUrl;
      }

      if (audioFile) {
        const ext = audioFile.name.split('.').pop()?.toLowerCase() || 'mp3';
        const path = `${slug}/audio.${ext}`;
        const { error: audioErr } = await supabase.storage
          .from('bloom-assets')
          .upload(path, audioFile, { upsert: true, contentType: audioFile.type || 'audio/mpeg' });
        if (audioErr) throw new Error(`Audio upload failed: ${audioErr.message}`);
        const { data: pub } = supabase.storage.from('bloom-assets').getPublicUrl(path);
        uploadedAudioUrl = pub.publicUrl;
      }

      if (voiceBlob) {
        const ext = voiceBlob.type.includes('mp4') ? 'm4a' : 'webm';
        const path = `${slug}/voice.${ext}`;
        const { error: voiceErr } = await supabase.storage
          .from('bloom-assets')
          .upload(path, voiceBlob, { upsert: true, contentType: voiceBlob.type || 'audio/webm' });
        if (voiceErr) throw new Error(`Voice note upload failed: ${voiceErr.message}`);
        const { data: pub } = supabase.storage.from('bloom-assets').getPublicUrl(path);
        uploadedVoiceUrl = pub.publicUrl;
      }

      const hours = EXPIRY_OPTIONS.find((opt) => opt.id === expiryOption)?.hours ?? 72;
      const expiresAtIso = new Date(Date.now() + Math.min(hours, 72) * 3600 * 1000).toISOString();
      const revealAtIso = revealAt ? new Date(revealAt).toISOString() : null;

      const resp = await fetch('/api/bloom-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          flower_type: flowerType,
          message_type: messageType,
          animation_style: animationStyle,
          theme,
          recipient_name: recipientName.trim() || null,
          sender_name: senderName.trim() || null,
          custom_note: customNote.trim() || null,
          photo_url: uploadedPhotoUrl,
          photo_url_2: uploadedPhotoUrl2,
          audio_url: uploadedAudioUrl,
          audio_preset: uploadedAudioUrl ? null : audioPreset,
          voice_note_url: uploadedVoiceUrl,
          reveal_at: revealAtIso,
          burn_after_read: burnAfterRead,
          pin: pinCode.trim() || null,
          pin_hint: pinHint.trim() || null,
          garden_id: gardenContext?.id ?? null,
          expires_at: expiresAtIso,
        }),
      });

      const created = await resp.json();
      if (!resp.ok) throw new Error(created.error || 'Failed to save bloom');

      setGeneratedSlug(slug);
      setGeneratedExpiry(expiresAtIso);
      setGeneratedToken(created.view_token || null);
      appendLog(`share: created /s/${slug} (expires ${expiryOption})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate share link';
      setShareError(msg);
      appendLog(`error: ${msg}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const shareUrl = generatedSlug ? `https://theflowlabs.online/s/${generatedSlug}` : '';

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreateGarden = async () => {
    setCreatingGarden(true);
    setShareError(null);
    const gSlug = nanoid(8);
    try {
      const { error } = await supabase.from('bloom_gardens').insert({
        slug: gSlug,
        title: recipientName.trim() ? `Bouquet for ${recipientName.trim()}` : 'Group Bouquet Garden',
        recipient_name: recipientName.trim() || null,
        expires_at: new Date(Date.now() + 3 * 86400 * 1000).toISOString(),
      });
      if (error) throw new Error(error.message);
      setCreatedGardenSlug(gSlug);
      appendLog(`garden: created /g/${gSlug}`);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Failed to create garden');
    } finally {
      setCreatingGarden(false);
    }
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] text-white flex flex-col lg:flex-row">
      {/* 3D Viewport */}
      <div className="relative flex-1 h-full min-h-[52dvh]">
        {isAsciiStyle(animationStyle) ? (
          <AsciiBloomCanvas
            mode={animationStyle}
            messageType={messageType}
            theme={theme}
            photoUrl={photoPreviewUrl}
            recipientName={recipientName}
            senderName={senderName}
            customNote={customNote}
            progress={progress}
            isPlaying={isPlaying}
            getAudioEnergy={getAudioEnergy}
            onProgressChange={setProgress}
            onFoley={handleFoley}
            onMetrics={setMetrics}
            onLog={appendLog}
          />
        ) : (
          <BloomCanvas
            flowerType={flowerType}
            messageType={messageType}
            animationStyle={animationStyle}
            theme={theme}
            photoUrl={photoPreviewUrl}
            photoUrl2={photoPreviewUrl2}
            recipientName={recipientName}
            senderName={senderName}
            customNote={customNote}
            progress={progress}
            isPlaying={isPlaying}
            getAudioEnergy={getAudioEnergy}
            onProgressChange={setProgress}
            onLog={appendLog}
            showOverlays
          />
        )}

        {/* Top HUD: Brand & Phase Pills */}
        <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-[#0c0c10]/80 backdrop-blur-md px-3 py-1.5">
            <Sparkles className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="text-[11px] sm:text-xs font-mono tracking-wider text-white/90">BLOOM</span>
            <span className="hidden sm:inline text-[11px] font-mono text-white/45">
              {presetMeta.phrases.length} langs · {metrics.particles ? `${metrics.particles.toLocaleString()} pts` : '60 fps'}
            </span>
          </div>

          <button
            onClick={() => setPanelOpen((v) => !v)}
            className="pointer-events-auto lg:hidden flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0c0c10]/85 backdrop-blur-md px-3 py-1.5 text-[11px] font-mono text-white/90"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {panelOpen ? 'Full 3D' : 'Customize'}
          </button>

          <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto max-w-full rounded-full border border-white/10 bg-[#0c0c10]/78 backdrop-blur-md p-1 order-3 sm:order-2">
            {BLOOM_PHASES.map((phase) => {
              const active = currentPhase === phase.id;
              return (
                <button
                  key={phase.id}
                  onClick={() => handlePhaseJump(phase.start)}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-mono uppercase tracking-wider transition ${
                    active
                      ? 'bg-white text-[#050507] font-semibold'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {phase.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom HUD: Playback Scrubber + Mini Terminal */}
        <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 z-20 flex flex-col gap-2 pointer-events-none">
          {terminalOpen && (
            <div className="pointer-events-auto max-w-lg rounded-xl border border-white/10 bg-[#0a0a0d]/88 backdrop-blur-md p-3 font-mono text-[11px] shadow-xl space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/45 border-b border-white/10 pb-1.5">
                <span>~/flow-labs $ bloom --mode {animationStyle}</span>
                <span className="text-emerald-300/90">
                  {metrics.fps} fps · {metrics.particles || 0} pts
                </span>
              </div>
              <div className="space-y-0.5 text-emerald-300/80">
                <div className="truncate">
                  <span className="text-white/35 mr-2">01</span>
                  phase: <span className="text-white">{currentPhase}</span> ({Math.round(progress * 100)}%)
                </div>
                <div className="truncate">
                  <span className="text-white/35 mr-2">02</span>
                  theme: {BLOOM_THEMES[theme].name.toLowerCase()} · langs: {presetMeta.phrases.length}
                </div>
                {logs.slice(-2).map((line, i) => (
                  <div key={i} className="truncate text-white/50">
                    <span className="text-white/25 mr-2">0{i + 3}</span>
                    {line}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#0c0c10]/75 backdrop-blur-md px-3.5 py-2.5">
            <button
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={handleReplay}
              aria-label="Replay"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/75 hover:text-white transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              onChange={(e) => {
                setIsPlaying(false);
                setProgress(Number(e.target.value) / 1000);
              }}
              className="flex-1 accent-rose-400 h-1 bg-white/15 rounded-lg cursor-pointer"
            />

            <span className="text-[11px] font-mono text-white/55 w-11 text-right">
              {Math.round(progress * 100)}%
            </span>

            <button
              onClick={toggleAudioPreview}
              aria-label={isAudioPlaying ? 'Mute audio' : 'Play ambient audio'}
              className={`p-1.5 rounded-lg transition ${
                isAudioPlaying ? 'bg-rose-500/25 text-rose-300' : 'bg-white/5 text-white/60 hover:text-white'
              }`}
            >
              {isAudioPlaying ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={() => setTerminalOpen((t) => !t)}
              aria-label="Toggle terminal log"
              className={`p-1.5 rounded-lg transition ${
                terminalOpen ? 'bg-white/15 text-white' : 'bg-white/5 text-white/60 hover:text-white'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Right / Bottom Configuration Panel */}
      {panelOpen && (
        <aside className="w-full lg:w-[400px] xl:w-[420px] max-h-[52dvh] lg:max-h-full overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0a0a0e]/95 backdrop-blur-xl px-4 sm:px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:py-5 flex flex-col gap-5 z-30 rounded-t-3xl lg:rounded-none shadow-2xl">
          <div className="lg:hidden flex justify-center -mt-1">
            <span className="w-10 h-1 rounded-full bg-white/20" />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">Creator Studio</h1>
              <p className="text-xs text-white/50">Craft a 3D WebGL gift & shareable link</p>
            </div>
            <button
              onClick={() => setPanelOpen(false)}
              className="lg:hidden p-1.5 rounded-lg bg-white/5 text-white/60"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {gardenContext && (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-100">
              Adding your flower to <span className="font-semibold">{gardenContext.title || 'Group Garden'}</span>
            </div>
          )}

          {/* 1. Style (ASCII Studio + 3D WebGL) */}
          <div className="space-y-2.5">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50">
              1 · Style
            </label>

            <div className="space-y-2">
              <p className="text-[10px] font-mono uppercase tracking-wider text-rose-300/80">
                ASCII Studio · Instant 60fps
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {STYLE_OPTIONS.filter((s) => s.group === 'ascii').map((style) => {
                  const active = animationStyle === style.id;
                  const dynamicHint =
                    style.id === 'ascii_heart'
                      ? `Heart + ${presetMeta.phrases.length} langs`
                      : style.hint;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        setAnimationStyle(style.id);
                        setProgress(0);
                        setIsPlaying(true);
                      }}
                      className={`text-left rounded-xl border px-2 py-2 transition ${
                        active
                          ? 'border-white/60 bg-white text-[#050507] shadow-[0_0_20px_rgba(255,255,255,0.12)]'
                          : 'border-white/10 bg-white/[0.02] text-white/70 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <p className="text-[11px] font-semibold truncate">{style.label}</p>
                      <p className={`text-[9px] truncate mt-0.5 ${active ? 'text-[#050507]/65' : 'text-white/40'}`}>
                        {dynamicHint}
                      </p>
                    </button>
                  );
                })}
              </div>

              <p className="text-[10px] font-mono uppercase tracking-wider text-white/40 pt-1">
                3D WebGL Flowers
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {STYLE_OPTIONS.filter((s) => s.group === '3d').map((style) => {
                  const active = animationStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        setAnimationStyle(style.id);
                        setProgress(0);
                        setIsPlaying(true);
                      }}
                      className={`py-2 rounded-xl border text-xs font-medium transition ${
                        active
                          ? 'border-white/60 bg-white text-[#050507] shadow-[0_0_20px_rgba(255,255,255,0.12)]'
                          : 'border-white/10 bg-white/[0.02] text-white/65 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Flower & Message */}
          <div className="space-y-3">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50">
              {!isAsciiStyle(animationStyle) ? '2 · Flower & Message' : '2 · Message'}
            </label>

            {!isAsciiStyle(animationStyle) && (
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(FLOWERS) as FlowerType[]).map((key) => {
                  const f = FLOWERS[key];
                  const selected = flowerType === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setFlowerType(key)}
                      className={`text-left rounded-xl border p-2.5 transition ${
                        selected
                          ? 'border-white/60 bg-white text-[#050507]'
                          : 'border-white/8 bg-white/[0.02] text-white hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{f.name}</span>
                        <span
                          className="w-2.5 h-2.5 rounded-full ring-1 ring-black/20"
                          style={{ backgroundColor: f.accent }}
                        />
                      </div>
                      <p className={`text-[10px] mt-0.5 truncate ${selected ? 'text-[#050507]/65' : 'text-white/45'}`}>
                        {f.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5">
              {(Object.keys(MESSAGE_PRESETS) as MessageType[]).map((key) => {
                const m = MESSAGE_PRESETS[key];
                const selected = messageType === key;
                return (
                  <button
                    key={key}
                    onClick={() => setMessageType(key)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      selected
                        ? 'border-white/60 bg-white text-[#050507]'
                        : 'border-white/8 bg-white/[0.02] text-white/70 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Mood Theme */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2">
              3 · Mood Theme
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {(Object.keys(BLOOM_THEMES) as BloomTheme[]).map((key) => {
                const t = BLOOM_THEMES[key];
                const active = theme === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTheme(key)}
                    title={t.name}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 transition ${
                      active
                        ? 'border-white/50 bg-white/10'
                        : 'border-white/8 bg-white/[0.02] hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-white/15"
                      style={{ background: t.swatch }}
                    />
                    <span className="text-[9px] font-mono text-white/65 truncate w-full text-center">
                      {t.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Personalization */}
          <div className="space-y-2.5">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50">
              4 · Personalize
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="For (Recipient)"
                maxLength={40}
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 sm:py-2 text-base sm:text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
              />
              <input
                type="text"
                placeholder="From (Sender)"
                maxLength={40}
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 sm:py-2 text-base sm:text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
              />
            </div>
            <div className="relative">
              <textarea
                placeholder="Personal note (optional, max 160 chars)..."
                maxLength={160}
                rows={2}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 sm:py-2 text-base sm:text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30 resize-none"
              />
              <span className="absolute bottom-2 right-2.5 text-[10px] font-mono text-white/35">
                {customNote.length}/160
              </span>
            </div>
          </div>

          {/* 5. Photo & Audio */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-mono uppercase tracking-[0.18em] text-white/50">
                  {animationStyle === 'ascii_portrait'
                    ? '5 · Photo & Audio (Eyes / Portrait)'
                    : '5 · Photo & Audio (Optional)'}
                </label>
                {photoPreviewUrl && animationStyle !== 'ascii_portrait' && (
                  <button
                    onClick={() => {
                      setProgress(0.95);
                      setIsPlaying(false);
                    }}
                    className="text-[11px] font-mono text-rose-300 hover:underline"
                  >
                    Preview Morph
                  </button>
                )}
              </div>
            {photoPreviewUrl ? (
              <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/[0.04] p-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={photoPreviewUrl}
                    alt="Uploaded preview"
                    className="w-9 h-9 rounded-lg object-cover border border-white/10"
                  />
                  <div className="min-w-0">
                    <p className="text-xs text-white truncate">{photoFile?.name}</p>
                    <p className="text-[10px] font-mono text-white/45">140×140 particle morph ready</p>
                  </div>
                </div>
                <button
                  onClick={clearPhoto}
                  className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handlePhotoSelect(e.dataTransfer.files?.[0] ?? null);
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.02] hover:border-white/30 px-3 py-3 text-xs text-white/60 cursor-pointer transition"
              >
                <ImageIcon className="w-4 h-4 text-white/45" />
                <span>Drop JPG/PNG/WebP (max 5 MB)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handlePhotoSelect(e.target.files?.[0] ?? null)}
                />
              </label>
            )}

            {photoPreviewUrl && (
              <div className="mt-2">
                {photoPreviewUrl2 ? (
                  <div className="flex items-center justify-between rounded-xl border border-white/12 bg-white/[0.03] p-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={photoPreviewUrl2}
                        alt="Second photo preview"
                        className="w-8 h-8 rounded-lg object-cover border border-white/10"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] text-white truncate">{photoFile2?.name}</p>
                        <p className="text-[10px] font-mono text-white/45">Photo 2 · Before → Now morph</p>
                      </div>
                    </div>
                    <button
                      onClick={clearPhoto2}
                      className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/12 bg-white/[0.02] hover:border-white/25 px-3 py-2 text-[11px] text-white/55 cursor-pointer transition">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>+ Add 2nd photo (Before → Now morph)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handlePhoto2Select(e.target.files?.[0] ?? null)}
                    />
                  </label>
                )}
              </div>
            )}
          </div>

            {/* Audio inside Section 5 */}
            {audioPreviewUrl ? (
              <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/[0.04] p-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Music className="w-4 h-4 text-rose-300 shrink-0" />
                  <span className="text-xs text-white truncate">{audioFile?.name}</span>
                </div>
                <button
                  onClick={clearAudio}
                  className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  {AUDIO_PRESETS.map((ap) => (
                    <button
                      key={ap.id}
                      onClick={() => setAudioPreset(ap.id)}
                      className={`rounded-xl border px-2 py-2 text-[11px] font-medium transition ${
                        audioPreset === ap.id
                          ? 'border-white/60 bg-white text-[#050507]'
                          : 'border-white/8 bg-white/[0.02] text-white/60 hover:text-white'
                      }`}
                    >
                      {ap.name}
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] hover:border-white/25 py-2 text-[11px] text-white/55 cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload custom .mp3 / .wav / .m4a (10 MB)</span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a"
                    className="hidden"
                    onChange={(e) => handleAudioSelect(e.target.files?.[0] ?? null)}
                  />
                </label>
                <VoiceRecorder
                  existingUrl={voicePreviewUrl}
                  onRecorded={(blob, url) => {
                    setVoiceBlob(blob);
                    setVoicePreviewUrl(url);
                    if (blob) {
                      appendLog(`voice: recorded whisper (${(blob.size / 1024).toFixed(0)} KB)`);
                    }
                  }}
                />
              </div>
            )}
          </div>

          {/* Closed Advanced Options Accordion */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-[11px] font-mono uppercase tracking-[0.16em] text-white/65 hover:text-white transition"
            >
              <span>Advanced Options</span>
              {advancedOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {advancedOpen && (
              <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-white/8">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-[0.16em] text-white/45 mb-1.5">
                    Auto-Delete After (3 Days Max)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {EXPIRY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setExpiryOption(opt.id)}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                          expiryOption === opt.id
                            ? 'border-white/60 bg-white text-[#050507]'
                            : 'border-white/8 bg-[#050507] text-white/60 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
                    <Lock className="w-3 h-3" />
                    <span>PIN / Date Lock & Scheduled Unlock</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="PIN (e.g. 1402)"
                      maxLength={12}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      className="rounded-lg border border-white/10 bg-[#050507] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/30"
                    />
                    <input
                      type="text"
                      placeholder="Hint (optional)"
                      maxLength={80}
                      value={pinHint}
                      onChange={(e) => setPinHint(e.target.value)}
                      className="rounded-lg border border-white/10 bg-[#050507] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/30"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-white/40 shrink-0" />
                    <input
                      type="datetime-local"
                      value={revealAt}
                      onChange={(e) => setRevealAt(e.target.value)}
                      style={{ colorScheme: 'dark' }}
                      className="flex-1 rounded-lg border border-white/10 bg-[#050507] px-2.5 py-1.5 text-[11px] text-white/85 focus:outline-none focus:border-white/30"
                    />
                  </div>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={burnAfterRead}
                    onClick={() => setBurnAfterRead((v) => !v)}
                    className="w-full flex items-center justify-between pt-1 text-left"
                  >
                    <span className="flex items-center gap-1.5 text-[11px] text-white/75">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      Burn after reading (one-time bloom)
                    </span>
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center transition ${
                        burnAfterRead
                          ? 'border-rose-400 bg-rose-500/30 text-rose-200'
                          : 'border-white/20 bg-[#050507]'
                      }`}
                    >
                      {burnAfterRead && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                </div>

                {!gardenContext && (
                  <div className="pt-2 border-t border-white/8">
                    {createdGardenSlug ? (
                      <div className="rounded-lg border border-white/15 bg-[#050507] p-2.5 space-y-1 text-[11px] font-mono">
                        <p className="text-white/85">Group Garden Created!</p>
                        <a
                          href={`/g/${createdGardenSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-emerald-300 hover:underline truncate"
                        >
                          View: /g/{createdGardenSlug}
                        </a>
                        <a
                          href={`/bloom?garden=${createdGardenSlug}`}
                          className="block text-white/60 hover:text-white truncate"
                        >
                          Invite: /bloom?garden={createdGardenSlug}
                        </a>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleCreateGarden()}
                        disabled={creatingGarden}
                        className="w-full rounded-lg border border-white/12 bg-[#050507] hover:bg-white/[0.06] disabled:opacity-50 py-2 text-[11px] font-mono text-white/75 hover:text-white transition"
                      >
                        {creatingGarden ? 'Creating Garden...' : 'Start a Group Bouquet Garden →'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {shareError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {shareError}
            </div>
          )}

          {/* Sticky Pinned Primary CTA */}
          <div className="sticky bottom-0 -mx-4 sm:-mx-5 px-4 sm:px-5 pt-3 pb-2 bg-[#0a0a0e]/95 backdrop-blur-xl border-t border-white/10 space-y-2.5 z-10">
            <button
              onClick={handleGenerateLink}
              disabled={isGenerating}
              className="w-full rounded-xl bg-white text-[#050507] hover:bg-white/90 disabled:opacity-50 font-semibold text-xs py-3 px-4 transition flex items-center justify-center gap-2 shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              {isGenerating ? 'Packaging Bloom...' : 'Generate Share Link'}
            </button>

            {generatedSlug && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                    Bloom Link Ready
                  </p>
                  {generatedExpiry && (
                    <span className="text-[10px] font-mono text-white/45">
                      Expires {new Date(generatedExpiry).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={shareUrl}
                    className="flex-1 rounded-lg border border-white/10 bg-[#050507] px-2.5 py-1.5 text-xs font-mono text-white/90 focus:outline-none"
                  />
                  <button
                    onClick={copyShareUrl}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                    title="Copy link"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGiftCard(true)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs text-white transition"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>QR Card</span>
                  </button>
                  <a
                    href={`/s/${generatedSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs text-white transition"
                  >
                    <span>Preview</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                {generatedToken && (
                  <a
                    href={`/bloom?status=${generatedToken}`}
                    className="block text-center text-[10px] font-mono text-white/55 hover:text-white pt-1 transition"
                  >
                    Save private reaction tracker link →
                  </a>
                )}
                {gardenContext && (
                  <a
                    href={`/g/${gardenContext.slug}`}
                    className="block text-center text-[10px] font-mono text-rose-200 hover:underline pt-1"
                  >
                    View Group Bouquet Garden →
                  </a>
                )}
              </div>
            )}
          </div>
        </aside>
      )}

      {!panelOpen && (
        <button
          onClick={() => setPanelOpen(true)}
          className="hidden lg:flex fixed bottom-5 right-5 z-30 items-center gap-2 rounded-full border border-white/15 bg-[#0c0c10]/85 backdrop-blur-md px-4 py-2 text-xs font-mono text-white shadow-xl"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          Open Studio
        </button>
      )}

      {showGiftCard && generatedSlug && (
        <GiftCardModal
          shareUrl={shareUrl}
          flowerType={flowerType}
          recipientName={recipientName.trim() || undefined}
          senderName={senderName.trim() || undefined}
          expiresAt={generatedExpiry}
          onClose={() => setShowGiftCard(false)}
        />
      )}

      {(statusData || statusError) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0c0c10] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Bloom Status & Reactions</h2>
              <button
                type="button"
                onClick={() => {
                  setStatusData(null);
                  setStatusError(null);
                }}
                className="p-1 rounded-lg bg-white/5 text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {statusError ? (
              <p className="text-xs text-rose-300">{statusError}</p>
            ) : (
              statusData && (
                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-1 font-mono text-[11px] text-white/70">
                    <p>Slug: /s/{statusData.share.slug}</p>
                    <p>For: {statusData.share.recipient_name || 'Someone special'}</p>
                    <p>Expires: {new Date(statusData.share.expires_at).toLocaleString()}</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-white/45">
                      Reactions ({statusData.reactions.length})
                    </p>
                    {statusData.reactions.length === 0 ? (
                      <p className="text-xs text-white/45">No spark sent back yet.</p>
                    ) : (
                      statusData.reactions.map((r) => (
                        <div key={r.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                          <span className="text-base mr-2">{r.emoji}</span>
                          <span className="text-white/85">{r.reply_note || 'Sent a spark'}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
