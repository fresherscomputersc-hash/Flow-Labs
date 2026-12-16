'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { BloomAudioEngine } from '@/lib/bloom-audio';
import { FLOWERS, type BloomShareRecord } from '@/lib/bloom-data';

const BloomCanvas = dynamic(() => import('@/components/bloom/BloomCanvas'), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-[#050507]" />,
});

function RecipientExperienceInner() {
  const searchParams = useSearchParams();
  const [slug, setSlug] = useState<string | null>(null);
  const [record, setRecord] = useState<BloomShareRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [opened, setOpened] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const audioRef = useRef<BloomAudioEngine | null>(null);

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
        setRecord(data as BloomShareRecord);
        const flowerName = FLOWERS[(data as BloomShareRecord).flower_type]?.name ?? 'Bloom';
        const recipient = (data as BloomShareRecord).recipient_name;
        document.title = recipient
          ? `A ${flowerName} for ${recipient} — The Flow Labs`
          : `A ${flowerName} for You — The Flow Labs`;
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [searchParams]);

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

  if (loading) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0A] flex items-center justify-center">
        <div className="text-xs font-mono uppercase tracking-[0.25em] text-white/40 animate-pulse">
          Loading Bloom...
        </div>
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

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] text-white">
      <BloomCanvas
        flowerType={record.flower_type}
        messageType={record.message_type}
        animationStyle={record.animation_style}
        photoUrl={record.photo_url}
        recipientName={record.recipient_name}
        senderName={record.sender_name}
        customNote={record.custom_note}
        progress={progress}
        isPlaying={isPlaying}
        onProgressChange={setProgress}
        showOverlays={opened}
      />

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

          <span className="rounded-full border border-white/20 bg-white/[0.06] px-6 py-2.5 text-xs font-mono uppercase tracking-[0.2em] text-white/90">
            Tap anywhere to begin
          </span>
        </button>
      )}

      {/* Minimal Recipient Controls */}
      {opened && (
        <>
          <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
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
          </div>

          <a
            href="https://theflowlabs.online"
            target="_blank"
            rel="noreferrer"
            className="absolute bottom-4 right-4 z-20 text-[10px] font-mono tracking-wider text-white/35 hover:text-white/70 transition"
          >
            powered by theflowlabs.online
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
