'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Camera, Flame, Lock, RotateCcw, Send, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { BloomAudioEngine } from '@/lib/bloom-audio';
import AsciiBloomCanvas, { type FoleyEvent } from '@/components/bloom/AsciiBloomCanvas';
import { FLOWERS, isAsciiStyle, type BloomShareRecord } from '@/lib/bloom-data';

const BloomCanvas = dynamic(() => import('@/components/bloom/BloomCanvas'), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-[#050507]" />,
});

const REACTION_EMOJIS = ['❤️', '✨', '🥹', '🌸'] as const;

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d : ${pad(h)}h : ${pad(m)}m : ${pad(s)}s` : `${pad(h)} : ${pad(m)} : ${pad(s)}`;
}

function RecipientExperienceInner() {
  const searchParams = useSearchParams();
  const [slug, setSlug] = useState<string | null>(null);
  const [record, setRecord] = useState<BloomShareRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [expired, setExpired] = useState(false);

  // PIN gate state
  const [isLocked, setIsLocked] = useState(false);
  const [pinHint, setPinHint] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  // Time capsule countdown
  const [countdownMs, setCountdownMs] = useState(0);

  // Playback state
  const [opened, setOpened] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [burned, setBurned] = useState(false);

  // Reaction state
  const [selectedEmoji, setSelectedEmoji] = useState<string>('❤️');
  const [replyNote, setReplyNote] = useState('');
  const [reactionSent, setReactionSent] = useState(false);
  const [sendingReaction, setSendingReaction] = useState(false);

  const audioRef = useRef<BloomAudioEngine | null>(null);
  const captureFnRef = useRef<(() => void) | null>(null);
  const burnTriggeredRef = useRef(false);

  useEffect(() => {
    const pathPart = window.location.pathname.split('/s/')[1]?.split('/')[0]?.trim();
    const querySlug = searchParams.get('slug')?.trim();
    const resolved = pathPart || querySlug || null;
    setSlug(resolved);

    if (!resolved) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let active = true;
    void (async () => {
      const { data, error } = await supabase
        .from('bloom_shares')
        .select('*')
        .eq('slug', resolved)
        .maybeSingle();

      if (!active) return;
      if (error || !data) {
        setNotFound(true);
      } else {
        const row = data as BloomShareRecord;
        if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
          setExpired(true);
        } else if (row.pin_hash) {
          setIsLocked(true);
          setPinHint(row.pin_hint ?? null);
          setRecord({
            ...row,
            photo_url: null,
            photo_url_2: null,
            custom_note: null,
            audio_url: null,
            voice_note_url: null,
            pin_hash: null,
          });
        } else {
          setRecord(row);
          if (row.reveal_at) {
            setCountdownMs(Math.max(0, new Date(row.reveal_at).getTime() - Date.now()));
          }
          const flowerName = FLOWERS[row.flower_type]?.name ?? 'Bloom';
          document.title = row.recipient_name
            ? `A ${flowerName} for ${row.recipient_name} — The Flow Labs`
            : `A ${flowerName} for You — The Flow Labs`;
        }
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [searchParams]);

  // Countdown tick for time capsule
  useEffect(() => {
    if (countdownMs <= 0) return;
    const id = window.setInterval(() => {
      setCountdownMs((prev) => Math.max(0, prev - 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdownMs]);

  useEffect(() => {
    audioRef.current = new BloomAudioEngine();
    return () => {
      audioRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (progress >= 1 && isPlaying) {
      setIsPlaying(false);
    }
  }, [progress, isPlaying]);

  // Burn-after-reading when closing tab after finale completes
  useEffect(() => {
    if (!record?.burn_after_read || !slug || progress < 0.96 || burnTriggeredRef.current) return;
    const triggerBurn = () => {
      if (burnTriggeredRef.current) return;
      burnTriggeredRef.current = true;
      const payload = JSON.stringify({ slug });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/bloom-burn', new Blob([payload], { type: 'application/json' }));
      }
    };
    window.addEventListener('pagehide', triggerBurn);
    return () => window.removeEventListener('pagehide', triggerBurn);
  }, [record?.burn_after_read, slug, progress]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug || !pinInput.trim()) return;
    setUnlocking(true);
    setPinError(null);
    try {
      const resp = await fetch('/api/bloom-unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, pin: pinInput.trim() }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Incorrect PIN');
      const unlocked = json.record as BloomShareRecord;
      setRecord(unlocked);
      setIsLocked(false);
      if (unlocked.reveal_at) {
        setCountdownMs(Math.max(0, new Date(unlocked.reveal_at).getTime() - Date.now()));
      }
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to unlock');
    } finally {
      setUnlocking(false);
    }
  };

  const handleOpen = () => {
    if (!record) return;
    setOpened(true);
    setProgress(0);
    setIsPlaying(true);

    const engine = audioRef.current;
    if (engine) {
      if (record.audio_url) {
        engine.startCustomUrl(record.audio_url);
      } else if (record.audio_preset) {
        engine.startPreset(record.audio_preset);
      } else {
        engine.startPreset('velvet_pad');
      }

      if (record.voice_note_url) {
        window.setTimeout(() => {
          engine.playVoiceNote(record.voice_note_url!);
        }, 900);
      }
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    audioRef.current?.setMuted(next);
  };

  const handleReplay = () => {
    setProgress(0);
    setIsPlaying(true);
  };

  const handleBurnNow = async () => {
    if (!slug) return;
    burnTriggeredRef.current = true;
    await fetch('/api/bloom-burn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    }).catch(() => {});
    audioRef.current?.stop();
    setBurned(true);
  };

  const handleSendReaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug || reactionSent) return;
    setSendingReaction(true);
    try {
      const resp = await fetch('/api/bloom-react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          emoji: selectedEmoji,
          replyNote: replyNote.trim() || null,
        }),
      });
      if (resp.ok) setReactionSent(true);
    } finally {
      setSendingReaction(false);
    }
  };

  const getAudioEnergy = useCallback(() => {
    return audioRef.current?.getEnergy() ?? 0;
  }, []);

  const handleFoley = useCallback((event: FoleyEvent) => {
    const engine = audioRef.current;
    if (!engine) return;
    if (event === 'paper_rustle') engine.playPaperRustle();
    else if (event === 'seal_shatter') engine.playSealShatter();
    else if (event === 'bloom_shimmer') engine.playBloomShimmer();
  }, []);

  const handleCaptureReady = useCallback((fn: () => void) => {
    captureFnRef.current = fn;
  }, []);

  if (loading) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0A] flex items-center justify-center">
        <div className="text-xs font-mono uppercase tracking-[0.25em] text-white/40 animate-pulse">
          Loading Bloom...
        </div>
      </div>
    );
  }

  if (burned) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0A] text-white flex flex-col items-center justify-center px-6 text-center">
        <Flame className="w-6 h-6 text-amber-400/80 mb-4" />
        <h1
          className="text-2xl sm:text-3xl text-white/90 italic mb-2"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          This bloom has returned to dust
        </h1>
        <p className="text-sm text-white/50 max-w-sm">
          It was crafted as a one-time moment and has now been permanently removed.
        </p>
      </div>
    );
  }

  if (expired) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0A] text-white flex flex-col items-center justify-center px-6 text-center">
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-white/40 mb-3">Expired</p>
        <h1
          className="text-2xl sm:text-3xl text-white/90 italic mb-2"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          This bloom has faded
        </h1>
        <p className="text-sm text-white/50 max-w-sm mb-8">
          Its scheduled lifetime has ended and its media has been cleared.
        </p>
        <a
          href="https://theflowlabs.online"
          className="text-xs font-mono text-white/55 hover:text-white transition"
        >
          theflowlabs.online
        </a>
      </div>
    );
  }

  if (notFound || !record || !slug) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0A] text-white flex flex-col items-center justify-center px-6 text-center">
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-white/40 mb-3">404 · Not Found</p>
        <h1 className="text-xl sm:text-2xl font-medium text-white/90 mb-2">
          This bloom could not be found
        </h1>
        <p className="text-sm text-white/50 max-w-sm mb-8">
          The link may have expired or been mistyped.
        </p>
        <a
          href="https://theflowlabs.online"
          className="text-xs font-mono text-white/55 hover:text-white transition"
        >
          theflowlabs.online
        </a>
      </div>
    );
  }

  if (isLocked) {
    return (
      <div className="h-[100dvh] w-full bg-[#050507] text-white flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center mb-6">
          <Lock className="w-5 h-5 text-rose-300" />
        </div>
        <h1
          className="text-2xl sm:text-3xl text-white/95 italic mb-2"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          This bloom is locked
        </h1>
        {pinHint && <p className="text-xs font-mono text-white/55 mb-6">Hint: {pinHint}</p>}
        <form onSubmit={(e) => void handleUnlock(e)} className="w-full max-w-xs space-y-3">
          <input
            type="password"
            placeholder="Enter secret PIN or date"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            className="w-full text-center tracking-[0.25em] rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-base sm:text-sm text-white placeholder:tracking-normal placeholder:text-white/35 focus:outline-none focus:border-white/40"
          />
          {pinError && <p className="text-xs text-rose-300">{pinError}</p>}
          <button
            type="submit"
            disabled={unlocking}
            className="w-full rounded-xl bg-white text-[#050507] font-semibold text-xs py-3 hover:bg-white/90 disabled:opacity-50 transition"
          >
            {unlocking ? 'Unlocking...' : 'Unlock Bloom'}
          </button>
        </form>
      </div>
    );
  }

  if (countdownMs > 0) {
    return (
      <div className="h-[100dvh] w-full bg-[#050507] text-white flex flex-col items-center justify-center px-6 text-center">
        <Sparkles className="w-6 h-6 text-rose-300 animate-pulse mb-6" />
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-white/45 mb-2">
          Time-Capsule Bloom
        </p>
        <h1
          className="text-2xl sm:text-3xl text-white/95 italic mb-6"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          {record.recipient_name ? `Waiting to open for ${record.recipient_name}` : 'Waiting for the right moment'}
        </h1>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-4 font-mono text-xl sm:text-3xl tracking-widest text-white">
          {formatCountdown(countdownMs)}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] text-white">
      {isAsciiStyle(record.animation_style) ? (
        <AsciiBloomCanvas
          mode={record.animation_style}
          messageType={record.message_type}
          theme={record.theme ?? 'default'}
          photoUrl={record.photo_url}
          recipientName={record.recipient_name}
          senderName={record.sender_name}
          customNote={record.custom_note}
          progress={progress}
          isPlaying={isPlaying}
          getAudioEnergy={getAudioEnergy}
          onCaptureReady={handleCaptureReady}
          onFoley={handleFoley}
          onProgressChange={setProgress}
        />
      ) : (
        <BloomCanvas
          flowerType={record.flower_type}
          messageType={record.message_type}
          animationStyle={record.animation_style}
          theme={record.theme ?? 'default'}
          photoUrl={record.photo_url}
          photoUrl2={record.photo_url_2}
          recipientName={record.recipient_name}
          senderName={record.sender_name}
          customNote={record.custom_note}
          progress={progress}
          isPlaying={isPlaying}
          getAudioEnergy={getAudioEnergy}
          onCaptureReady={handleCaptureReady}
          onProgressChange={setProgress}
          showOverlays={opened}
        />
      )}

      {/* Atmospheric Tap-to-Open Gate */}
      {!opened && (
        <button
          onClick={handleOpen}
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#050507]/80 backdrop-blur-md px-6 text-center cursor-pointer transition hover:bg-[#050507]/70"
        >
          <div className="w-12 h-12 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center mb-6 shadow-2xl">
            <Sparkles className="w-5 h-5 text-rose-300 animate-pulse" />
          </div>

          {record.recipient_name && (
            <p
              className="text-2xl sm:text-4xl text-white/95 italic mb-2"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              For {record.recipient_name}
            </p>
          )}
          {record.sender_name && (
            <p className="text-xs font-mono uppercase tracking-[0.22em] text-white/55 mb-8">
              From {record.sender_name}
            </p>
          )}
          {!record.recipient_name && !record.sender_name && (
            <p
              className="text-2xl sm:text-3xl text-white/95 italic mb-8"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              A bloom crafted for you
            </p>
          )}

          {record.burn_after_read && (
            <p className="mb-4 text-[11px] font-mono text-amber-300/80 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              One-time bloom · disappears after viewing
            </p>
          )}

          <span className="rounded-full border border-white/20 bg-white/[0.06] px-6 py-2.5 text-xs font-mono uppercase tracking-[0.2em] text-white/90">
            Tap anywhere to begin
          </span>
        </button>
      )}

      {/* Minimal Recipient Controls */}
      {opened && (
        <>
          <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 sm:top-4 sm:right-4 z-20 flex items-center gap-2">
            <button
              onClick={() => captureFnRef.current?.()}
              aria-label="Save as wallpaper"
              title="Save 1080×1920 wallpaper"
              className="p-2.5 rounded-full border border-white/10 bg-[#0c0c10]/70 backdrop-blur-md text-white/80 hover:text-white transition"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="p-2.5 rounded-full border border-white/10 bg-[#0c0c10]/70 backdrop-blur-md text-white/80 hover:text-white transition"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={handleReplay}
              aria-label="Replay bloom"
              className="p-2.5 rounded-full border border-white/10 bg-[#0c0c10]/70 backdrop-blur-md text-white/80 hover:text-white transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            {record.burn_after_read && progress >= 0.92 && (
              <button
                onClick={() => void handleBurnNow()}
                title="Close & burn bloom"
                className="p-2.5 rounded-full border border-amber-400/30 bg-amber-500/15 backdrop-blur-md text-amber-200 hover:bg-amber-500/25 transition"
              >
                <Flame className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Finale Spark Reaction Bar */}
          {progress >= 0.94 && (
            <div className="absolute bottom-[max(3.25rem,calc(env(safe-area-inset-bottom)+2.5rem))] left-1/2 -translate-x-1/2 z-20 w-[min(92vw,360px)]">
              {reactionSent ? (
                <div className="rounded-full border border-emerald-400/30 bg-[#0c0c10]/80 backdrop-blur-md px-4 py-2 text-center text-xs font-mono text-emerald-300">
                  Spark sent back {selectedEmoji}
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleSendReaction(e)}
                  className="flex items-center gap-1.5 rounded-full border border-white/12 bg-[#0c0c10]/80 backdrop-blur-md p-1.5 shadow-xl"
                >
                  <div className="flex items-center gap-0.5 pl-1">
                    {REACTION_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setSelectedEmoji(em)}
                        className={`w-8 h-8 rounded-full text-sm transition ${
                          selectedEmoji === em ? 'bg-white/15 scale-110' : 'opacity-60 hover:opacity-100'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    maxLength={160}
                    placeholder="Reply (optional)"
                    value={replyNote}
                    onChange={(e) => setReplyNote(e.target.value)}
                    className="flex-1 min-w-0 bg-transparent px-2 text-base sm:text-xs text-white placeholder:text-white/35 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReaction}
                    aria-label="Send reaction"
                    className="p-1.5 rounded-full bg-white text-[#050507] hover:bg-white/90 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </div>
          )}

          {progress >= 0.94 && (
            <a
              href="/bloom"
              className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-4 z-20 text-[10px] font-mono tracking-wider text-white/55 hover:text-white transition"
            >
              Craft your own 3D Bloom →
            </a>
          )}

          <a
            href="https://theflowlabs.online"
            target="_blank"
            rel="noreferrer"
            className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-4 z-20 text-[10px] font-mono tracking-wider text-white/35 hover:text-white/70 transition"
          >
            Built by The Flow Labs
          </a>
        </>
      )}
    </div>
  );
}

export default function RecipientSharePage() {
  return (
    <Suspense fallback={<div className="h-[100dvh] w-full bg-[#0A0A0A]" />}>
      <RecipientExperienceInner />
    </Suspense>
  );
}
