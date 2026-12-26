'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Languages,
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
  EXPIRY_OPTIONS,
  MESSAGE_PRESETS,
  STYLE_OPTIONS,
  getPhaseFromProgress,
  type AsciiMode,
  type AudioPreset,
  type BloomPhase,
  type ExpiryOption,
  type MessageType,
} from '@/lib/bloom-data';
import { BloomAudioEngine } from '@/lib/bloom-audio';
import AsciiBloomCanvas, {
  type AsciiCanvasMetrics,
  type FoleyEvent,
} from '@/components/bloom/AsciiBloomCanvas';
import ClassicBloomCanvas from '@/components/bloom/ClassicBloomCanvas';
import VoiceRecorder from '@/components/bloom/VoiceRecorder';
import GiftCardModal from '@/components/bloom/GiftCardModal';

export default function BloomStudioPage() {
  const [mode, setMode] = useState<'classic_rose' | AsciiMode>('classic_rose');
  const [messageType, setMessageType] = useState<MessageType>('love');
  const [recipientName, setRecipientName] = useState('');
  const [senderName, setSenderName] = useState('');
  const [customNote, setCustomNote] = useState('');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [audioPreset, setAudioPreset] = useState<AudioPreset>('velvet_pad');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

  const [expiryOption, setExpiryOption] = useState<ExpiryOption>('72h');
  const [revealAt, setRevealAt] = useState('');
  const [burnAfterRead, setBurnAfterRead] = useState(false);
  const [pinCode, setPinCode] = useState('');
  const [pinHint, setPinHint] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [languagesOpen, setLanguagesOpen] = useState(false);
  const [metrics, setMetrics] = useState<AsciiCanvasMetrics>({ fps: 60, particles: 0, cols: 0, rows: 0 });
  const [logs, setLogs] = useState<string[]>([
    '~/flow-labs $ bloom studio ready',
    'engine: 2d high-dpi luminous canvas',
  ]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [generatedSlug, setGeneratedSlug] = useState<string | null>(null);
  const [generatedExpiry, setGeneratedExpiry] = useState<string | null>(null);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showGiftCard, setShowGiftCard] = useState(false);

  const [statusData, setStatusData] = useState<{
    share: {
      slug: string;
      recipient_name: string | null;
      opened_at: string | null;
      expires_at: string;
      burn_after_read: boolean;
    };
    reactions: { id: string; emoji: string; reply_note: string | null; created_at: string }[];
  } | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [gardenContext, setGardenContext] = useState<{ id: string; slug: string; title: string | null } | null>(null);
  const [creatingGarden, setCreatingGarden] = useState(false);
  const [createdGardenSlug, setCreatedGardenSlug] = useState<string | null>(null);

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
    setLogs((prev) => [...prev.slice(-8), line]);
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
      appendLog('audio: muted');
    } else {
      if (audioPreviewUrl) {
        engine.startCustomUrl(audioPreviewUrl);
        appendLog('audio: custom track');
      } else {
        engine.startPreset(audioPreset);
        appendLog(`audio: ${audioPreset}`);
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
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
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
    appendLog(`photo: staged (${(file.size / 1024).toFixed(0)} KB)`);
  };

  const clearPhoto = () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
  };

  const handleAudioSelect = (file: File | null) => {
    if (!file) return;
    if (!/\.(mp3|wav|m4a)$/i.test(file.name) && !file.type.startsWith('audio/')) {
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
    appendLog(`audio: staged (${(file.size / 1024).toFixed(0)} KB)`);
  };

  const clearAudio = () => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(null);
    setAudioPreviewUrl(null);
  };

  const handleGenerateLink = async () => {
    setIsGenerating(true);
    setShareError(null);
    setGeneratedSlug(null);
    const slug = nanoid(8);

    try {
      let uploadedPhotoUrl: string | null = null;
      let uploadedAudioUrl: string | null = null;
      let uploadedVoiceUrl: string | null = null;

      if (photoFile) {
        const ext = photoFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const path = `${slug}/photo.${ext}`;
        const { error } = await supabase.storage
          .from('bloom-assets')
          .upload(path, photoFile, { upsert: true, contentType: photoFile.type });
        if (error) throw new Error(`Photo upload failed: ${error.message}`);
        uploadedPhotoUrl = supabase.storage.from('bloom-assets').getPublicUrl(path).data.publicUrl;
      }

      if (audioFile) {
        const ext = audioFile.name.split('.').pop()?.toLowerCase() || 'mp3';
        const path = `${slug}/audio.${ext}`;
        const { error } = await supabase.storage
          .from('bloom-assets')
          .upload(path, audioFile, { upsert: true, contentType: audioFile.type || 'audio/mpeg' });
        if (error) throw new Error(`Audio upload failed: ${error.message}`);
        uploadedAudioUrl = supabase.storage.from('bloom-assets').getPublicUrl(path).data.publicUrl;
      }

      if (voiceBlob) {
        const ext = voiceBlob.type.includes('mp4') ? 'm4a' : 'webm';
        const path = `${slug}/voice.${ext}`;
        const { error } = await supabase.storage
          .from('bloom-assets')
          .upload(path, voiceBlob, { upsert: true, contentType: voiceBlob.type || 'audio/webm' });
        if (error) throw new Error(`Voice note upload failed: ${error.message}`);
        uploadedVoiceUrl = supabase.storage.from('bloom-assets').getPublicUrl(path).data.publicUrl;
      }

      const hours = EXPIRY_OPTIONS.find((opt) => opt.id === expiryOption)?.hours ?? 72;
      const expiresAtIso = new Date(Date.now() + Math.min(hours, 72) * 3600 * 1000).toISOString();
      const revealAtIso = revealAt ? new Date(revealAt).toISOString() : null;

      const resp = await fetch('/api/bloom-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          flower_type: 'rose',
          message_type: messageType,
          animation_style: mode,
          theme: 'default',
          recipient_name: recipientName.trim() || null,
          sender_name: senderName.trim() || null,
          custom_note: customNote.trim() || null,
          photo_url: uploadedPhotoUrl,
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
      appendLog(`share: /s/${slug} (${expiryOption})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate share link';
      setShareError(msg);
      appendLog(`error: ${msg}`);
    } finally {
      setIsGenerating(false);
    }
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
      appendLog(`garden: /g/${gSlug}`);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Failed to create garden');
    } finally {
      setCreatingGarden(false);
    }
  };

  const shareUrl = generatedSlug ? `https://theflowlabs.online/s/${generatedSlug}` : '';
  const copyShareUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] text-white flex flex-col lg:flex-row">
      {/* Live 2D High-DPI Canvas Viewport */}
      <div className="relative flex-1 h-full min-h-[52dvh]">
        {mode === 'classic_rose' ? (
          <ClassicBloomCanvas
            messageType={messageType}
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
            showLanguagesOverlay={languagesOpen}
            onCloseLanguagesOverlay={() => setLanguagesOpen(false)}
          />
        ) : (
          <AsciiBloomCanvas
            mode={mode}
            messageType={messageType}
            theme="default"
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
            showLanguagesOverlay={languagesOpen}
            onCloseLanguagesOverlay={() => setLanguagesOpen(false)}
          />
        )}

        {/* Top HUD */}
        <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-[#0c0c10]/80 backdrop-blur-md px-3 py-1.5">
            <Sparkles className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="text-[11px] sm:text-xs font-mono tracking-wider text-white/90">BLOOM</span>
            <span className="hidden sm:inline text-[11px] font-mono text-white/45">
              {presetMeta.phrases.length} langs · {metrics.fps} fps
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="pointer-events-auto lg:hidden flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0c0c10]/85 backdrop-blur-md px-3 py-1.5 text-[11px] font-mono text-white/90"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {panelOpen ? 'Full View' : 'Customize'}
          </button>

          <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto max-w-full rounded-full border border-white/10 bg-[#0c0c10]/78 backdrop-blur-md p-1 order-3 sm:order-2">
            {BLOOM_PHASES.map((phase) => {
              const active = currentPhase === phase.id;
              return (
                <button
                  key={phase.id}
                  type="button"
                  onClick={() => {
                    setProgress(phase.start + 0.01);
                    setIsPlaying(true);
                  }}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-mono uppercase tracking-wider transition ${
                    active ? 'bg-white text-[#050507] font-semibold' : 'text-white/55 hover:text-white'
                  }`}
                >
                  {phase.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Collapsible Code Telemetry Strip (positioned clear of captions) */}
        {terminalOpen && (
          <div className="absolute bottom-[4.75rem] left-3 sm:left-4 z-20 max-w-xs sm:max-w-sm rounded-xl border border-white/10 bg-[#0a0a0d]/90 backdrop-blur-md p-2.5 font-mono text-[10px] shadow-xl space-y-1">
            <div className="flex items-center justify-between text-white/45 border-b border-white/10 pb-1">
              <span>mode: {mode}</span>
              <span className="text-emerald-300/90">
                {metrics.fps} fps · {metrics.particles} pts
              </span>
            </div>
            <div className="text-emerald-300/80 truncate">
              phase: <span className="text-white">{currentPhase}</span> ({Math.round(progress * 100)}%)
            </div>
            {logs.slice(-1).map((line, i) => (
              <div key={i} className="truncate text-white/45">
                {line}
              </div>
            ))}
          </div>
        )}

        {/* Bottom Playback Bar */}
        <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 z-20 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0c0c10]/80 backdrop-blur-md px-3 py-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setProgress(0);
                setIsPlaying(true);
              }}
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

            <span className="text-[11px] font-mono text-white/55 w-10 text-right">
              {Math.round(progress * 100)}%
            </span>

            <button
              type="button"
              onClick={() => setLanguagesOpen((v) => !v)}
              aria-label="Tap to listen in 32 languages"
              title="Tap to listen (32 Languages)"
              className={`p-1.5 rounded-lg transition ${
                languagesOpen ? 'bg-white text-[#050507]' : 'bg-white/5 text-white/65 hover:text-white'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleAudioPreview}
              aria-label={isAudioPlaying ? 'Mute audio' : 'Play ambient audio'}
              className={`p-1.5 rounded-lg transition ${
                isAudioPlaying ? 'bg-rose-500/25 text-rose-300' : 'bg-white/5 text-white/65 hover:text-white'
              }`}
            >
              {isAudioPlaying ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setTerminalOpen((t) => !t)}
              aria-label="Toggle telemetry bar"
              className={`p-1.5 rounded-lg transition ${
                terminalOpen ? 'bg-white/15 text-white' : 'bg-white/5 text-white/65 hover:text-white'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Minimal Right / Mobile Bottom Configuration Sidebar */}
      {panelOpen && (
        <aside className="relative w-full lg:w-[390px] xl:w-[410px] max-h-[50dvh] lg:max-h-full border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0a0a0e]/96 backdrop-blur-xl flex flex-col z-30 rounded-t-3xl lg:rounded-none shadow-2xl">
          <div className="lg:hidden flex justify-center pt-2.5">
            <span className="w-10 h-1 rounded-full bg-white/20" />
          </div>

          {/* Scrollable controls container with pb-24 so Advanced Options clears sticky CTA */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 pt-4 pb-24 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-base font-semibold tracking-tight text-white">Bloom Studio</h1>
                <p className="text-xs text-white/50">Classic velvet rose & ASCII art</p>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="lg:hidden p-1.5 rounded-lg bg-white/5 text-white/60"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            {gardenContext && (
              <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-100">
                Adding to <span className="font-semibold">{gardenContext.title || 'Group Garden'}</span>
              </div>
            )}

            {/* 1 · Style */}
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2">
                1 · Style
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {STYLE_OPTIONS.map((style) => {
                  const active = mode === style.id;
                  const hint =
                    style.id === 'ascii_heart'
                      ? `Heart + ${presetMeta.phrases.length} langs`
                      : style.hint;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        setMode(style.id);
                        setProgress(0);
                        setIsPlaying(true);
                      }}
                      className={`text-left rounded-xl border px-2.5 py-2.5 transition ${
                        active
                          ? 'border-white/70 bg-white text-[#050507] shadow-[0_0_20px_rgba(255,255,255,0.12)]'
                          : 'border-white/10 bg-white/[0.02] text-white/75 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <p className="text-[11px] font-semibold truncate">{style.label}</p>
                      <p className={`text-[9px] truncate mt-0.5 ${active ? 'text-[#050507]/65' : 'text-white/45'}`}>
                        {hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2 · Message */}
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2">
                2 · Message
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(MESSAGE_PRESETS) as MessageType[]).map((key) => {
                  const m = MESSAGE_PRESETS[key];
                  const selected = messageType === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMessageType(key)}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                        selected
                          ? 'border-white/70 bg-white text-[#050507]'
                          : 'border-white/10 bg-white/[0.02] text-white/70 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {m.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 · Personalize */}
            <div className="space-y-2.5">
              <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50">
                3 · Personalize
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

            {/* 4 · Photo & Voice/Audio */}
            <div className="space-y-3">
              <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50">
                4 · Photo & Voice/Audio
              </label>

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
                      <p className="text-[10px] font-mono text-white/45">High-density ASCII ready</p>
                    </div>
                  </div>
                  <button
                    type="button"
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
                  <span>
                    {mode === 'ascii_portrait'
                      ? 'Upload eyes or portrait photo (5 MB)'
                      : mode === 'classic_rose'
                        ? 'Real photo reveal (JPG/PNG/WebP, 5 MB)'
                        : 'Optional photo (JPG/PNG/WebP, 5 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handlePhotoSelect(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}

              {audioPreviewUrl ? (
                <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/[0.04] p-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Music className="w-4 h-4 text-rose-300 shrink-0" />
                    <span className="text-xs text-white truncate">{audioFile?.name}</span>
                  </div>
                  <button
                    type="button"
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
                        type="button"
                        onClick={() => setAudioPreset(ap.id)}
                        className={`rounded-xl border px-2 py-2 text-[11px] font-medium transition ${
                          audioPreset === ap.id
                            ? 'border-white/70 bg-white text-[#050507]'
                            : 'border-white/10 bg-white/[0.02] text-white/60 hover:text-white'
                        }`}
                      >
                        {ap.name}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] hover:border-white/25 py-2 text-[11px] text-white/55 cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload .mp3 / .wav / .m4a (10 MB)</span>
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
                        appendLog(`voice: whisper (${(blob.size / 1024).toFixed(0)} KB)`);
                      }
                    }}
                  />
                </div>
              )}
            </div>

            {/* Advanced Options Accordion (clears sticky CTA cleanly via pb-24!) */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-[11px] font-mono uppercase tracking-[0.16em] text-white/70 hover:text-white transition"
              >
                <span>Advanced Options</span>
                {advancedOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {advancedOpen && (
                <div className="px-3.5 pb-3.5 pt-2 space-y-3 border-t border-white/8">
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-[0.16em] text-white/45 mb-1.5">
                      Auto-Delete After (3 Days Max)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {EXPIRY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setExpiryOption(opt.id)}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                            expiryOption === opt.id
                              ? 'border-white/70 bg-white text-[#050507]'
                              : 'border-white/10 bg-[#050507] text-white/60 hover:text-white'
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
                    type="button"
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

          {/* Sticky Bottom Footer CTA */}
          <div className="absolute bottom-0 inset-x-0 px-4 sm:px-5 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] bg-[#0a0a0e]/95 backdrop-blur-xl border-t border-white/10">
            <button
              type="button"
              onClick={handleGenerateLink}
              disabled={isGenerating}
              className="w-full rounded-xl bg-white text-[#050507] hover:bg-white/90 disabled:opacity-50 font-semibold text-xs py-3 px-4 transition flex items-center justify-center gap-2 shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              {isGenerating ? 'Packaging Bloom...' : 'Generate Share Link'}
            </button>
          </div>
        </aside>
      )}

      {!panelOpen && (
        <button
          type="button"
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
          flowerType="rose"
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
