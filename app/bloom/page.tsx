'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { nanoid } from 'nanoid';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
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
  FLOWERS,
  MESSAGE_PRESETS,
  getPhaseFromProgress,
  type AnimationStyle,
  type AudioPreset,
  type BloomPhase,
  type FlowerType,
  type MessageType,
} from '@/lib/bloom-data';
import { BloomAudioEngine } from '@/lib/bloom-audio';

const BloomCanvas = dynamic(() => import('@/components/bloom/BloomCanvas'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#050507] text-xs font-mono text-white/40">
      Initializing WebGL Bloom Engine...
    </div>
  ),
});

export default function BloomStudioPage() {
  const [flowerType, setFlowerType] = useState<FlowerType>('rose');
  const [messageType, setMessageType] = useState<MessageType>('love');
  const [animationStyle, setAnimationStyle] = useState<AnimationStyle>('typographic');
  const [recipientName, setRecipientName] = useState('');
  const [senderName, setSenderName] = useState('');
  const [customNote, setCustomNote] = useState('');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [audioPreset, setAudioPreset] = useState<AudioPreset>('velvet_pad');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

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

  const appendLog = useCallback((line: string) => {
    setLogs((prev) => [...prev.slice(-14), line]);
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
      let uploadedAudioUrl: string | null = null;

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

      const { error: insertErr } = await supabase.from('bloom_shares').insert({
        slug,
        flower_type: flowerType,
        message_type: messageType,
        animation_style: animationStyle,
        recipient_name: recipientName.trim() || null,
        sender_name: senderName.trim() || null,
        custom_note: customNote.trim() || null,
        photo_url: uploadedPhotoUrl,
        audio_url: uploadedAudioUrl,
        audio_preset: uploadedAudioUrl ? null : audioPreset,
      });

      if (insertErr) throw new Error(insertErr.message);

      setGeneratedSlug(slug);
      appendLog(`share: created /s/${slug}`);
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

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] text-white flex flex-col lg:flex-row">
      {/* 3D Viewport */}
      <div className="relative flex-1 h-full min-h-[52dvh]">
        <BloomCanvas
          flowerType={flowerType}
          messageType={messageType}
          animationStyle={animationStyle}
          photoUrl={photoPreviewUrl}
          recipientName={recipientName}
          senderName={senderName}
          customNote={customNote}
          progress={progress}
          isPlaying={isPlaying}
          onProgressChange={setProgress}
          onLog={appendLog}
          showOverlays
        />

        {/* Top HUD: Brand & Phase Pills */}
        <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/10 bg-[#0c0c10]/75 backdrop-blur-md px-3.5 py-1.5">
            <Sparkles className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-xs font-mono tracking-wider text-white/90">FLOW LABS · BLOOM</span>
            <span className="hidden sm:inline text-[11px] font-mono text-white/40">
              {presetMeta.phrases.length} langs · 4,200 glyphs
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-[#0c0c10]/75 backdrop-blur-md p-1">
            {BLOOM_PHASES.map((phase) => {
              const active = currentPhase === phase.id;
              return (
                <button
                  key={phase.id}
                  onClick={() => handlePhaseJump(phase.start)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider transition ${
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

          <button
            onClick={() => setPanelOpen((v) => !v)}
            className="pointer-events-auto lg:hidden flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0c0c10]/80 backdrop-blur-md px-3 py-1.5 text-xs font-mono text-white/85"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {panelOpen ? 'Hide' : 'Studio'}
          </button>
        </div>

        {/* Bottom HUD: Playback Scrubber + Mini Terminal */}
        <div className="absolute bottom-4 left-4 right-4 z-20 flex flex-col gap-2 pointer-events-none">
          {terminalOpen && (
            <div className="pointer-events-auto max-w-md rounded-xl border border-white/10 bg-[#0a0a0d]/85 backdrop-blur-md p-3 font-mono text-[11px] text-emerald-300/85 shadow-xl">
              {logs.map((line, i) => (
                <div key={i} className="truncate leading-relaxed">
                  {line}
                </div>
              ))}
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
        <aside className="w-full lg:w-[400px] xl:w-[420px] max-h-[48dvh] lg:max-h-full overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0a0a0e]/95 backdrop-blur-xl p-5 flex flex-col gap-5 z-30">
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

          {/* 1. Flower Selector */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2">
              1 · Flower Species
            </label>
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
                        ? 'border-white/40 bg-white/10'
                        : 'border-white/8 bg-white/[0.02] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-white">{f.name}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: f.accent }}
                      />
                    </div>
                    <p className="text-[11px] text-white/45 mt-0.5 truncate">{f.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Message Preset */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2">
              2 · Multilingual Message
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              {(Object.keys(MESSAGE_PRESETS) as MessageType[]).map((key) => {
                const m = MESSAGE_PRESETS[key];
                const selected = messageType === key;
                return (
                  <button
                    key={key}
                    onClick={() => setMessageType(key)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      selected
                        ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                        : 'border-white/8 bg-white/[0.02] text-white/70 hover:text-white'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Animation Style */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2">
              3 · Particle Shader
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl border border-white/10 bg-white/[0.02]">
              {(['typographic', 'constellation'] as AnimationStyle[]).map((style) => (
                <button
                  key={style}
                  onClick={() => setAnimationStyle(style)}
                  className={`py-2 rounded-lg text-xs font-medium capitalize transition ${
                    animationStyle === style
                      ? 'bg-white text-[#050507]'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {style}
                </button>
              ))}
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
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
              />
              <input
                type="text"
                placeholder="From (Sender)"
                maxLength={40}
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
              />
            </div>
            <div className="relative">
              <textarea
                placeholder="Personal note (optional, max 160 chars)..."
                maxLength={160}
                rows={2}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30 resize-none"
              />
              <span className="absolute bottom-2 right-2.5 text-[10px] font-mono text-white/35">
                {customNote.length}/160
              </span>
            </div>
          </div>

          {/* 5. Photo-to-Pixel Morph */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-mono uppercase tracking-[0.18em] text-white/50">
                5 · Finale Pixel Photo (Optional)
              </label>
              {photoPreviewUrl && (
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
          </div>

          {/* 6. Music */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2">
              6 · Ambient Audio
            </label>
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
                          ? 'border-white/35 bg-white/10 text-white'
                          : 'border-white/8 bg-white/[0.02] text-white/55 hover:text-white'
                      }`}
                    >
                      {ap.name}
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] hover:border-white/25 py-2 text-[11px] text-white/55 cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Or upload custom .mp3 / .wav / .m4a (10 MB)</span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a"
                    className="hidden"
                    onChange={(e) => handleAudioSelect(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            )}
          </div>

          {shareError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {shareError}
            </div>
          )}

          {/* Generate Share Link */}
          <div className="pt-1 space-y-3">
            <button
              onClick={handleGenerateLink}
              disabled={isGenerating}
              className="w-full rounded-xl bg-white text-[#050507] hover:bg-white/90 disabled:opacity-50 font-semibold text-xs py-3 px-4 transition flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {isGenerating ? 'Packaging 3D Bloom...' : 'Generate Share Link'}
            </button>

            {generatedSlug && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                  Bloom Link Ready
                </p>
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
                <a
                  href={`/s/${generatedSlug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs text-white transition"
                >
                  <span>Preview Recipient Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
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
    </div>
  );
}
