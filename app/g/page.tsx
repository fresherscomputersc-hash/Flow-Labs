'use client';

import React, { Suspense, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { FLOWERS, isAsciiStyle, type BloomShareRecord } from '@/lib/bloom-data';

const BloomCanvas = dynamic(() => import('@/components/bloom/BloomCanvas'), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-[#050507]" />,
});

const AsciiBloomCanvas = dynamic(() => import('@/components/bloom/AsciiBloomCanvas'), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-[#050305]" />,
});

interface GardenRow {
  id: string;
  slug: string;
  title: string | null;
  recipient_name: string | null;
  expires_at: string;
}

function GardenViewerInner() {
  const searchParams = useSearchParams();
  const [garden, setGarden] = useState<GardenRow | null>(null);
  const [blooms, setBlooms] = useState<BloomShareRecord[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const pathPart = window.location.pathname.split('/g/')[1]?.split('/')[0]?.trim();
    const querySlug = searchParams.get('slug')?.trim();
    const resolved = pathPart || querySlug || null;

    if (!resolved) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let active = true;
    void (async () => {
      const { data: gRow, error: gErr } = await supabase
        .from('bloom_gardens')
        .select('id, slug, title, recipient_name, expires_at')
        .eq('slug', resolved)
        .maybeSingle();

      if (!active) return;
      if (gErr || !gRow) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setGarden(gRow as GardenRow);
      document.title = gRow.title
        ? `${gRow.title} — 3D Garden · The Flow Labs`
        : '3D Bouquet Garden — The Flow Labs';

      const { data: shareRows } = await supabase
        .from('bloom_shares')
        .select(
          'id, slug, flower_type, message_type, animation_style, theme, recipient_name, sender_name, custom_note, photo_url, photo_url_2, audio_url, audio_preset, expires_at, created_at'
        )
        .eq('garden_id', gRow.id)
        .order('created_at', { ascending: true });

      if (!active) return;
      setBlooms((shareRows as BloomShareRecord[]) || []);
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [searchParams]);

  if (loading) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0A] flex items-center justify-center">
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-white/40 animate-pulse">
          Gathering Bouquet...
        </p>
      </div>
    );
  }

  if (notFound || !garden) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0A] text-white flex flex-col items-center justify-center px-6 text-center">
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-white/40 mb-3">404</p>
        <h1 className="text-xl sm:text-2xl font-medium text-white/90 mb-2">
          This bouquet garden could not be found
        </h1>
        <a
          href="/bloom"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-5 py-2 text-xs font-mono text-white hover:bg-white/10 transition"
        >
          Start your own Bloom
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  const activeBloom = blooms[selectedIdx] ?? null;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] text-white">
      {activeBloom ? (
        isAsciiStyle(activeBloom.animation_style) ? (
          <AsciiBloomCanvas
            key={activeBloom.id}
            mode={activeBloom.animation_style}
            messageType={activeBloom.message_type}
            theme={activeBloom.theme ?? 'default'}
            photoUrl={activeBloom.photo_url}
            recipientName={activeBloom.recipient_name || garden.recipient_name}
            senderName={activeBloom.sender_name}
            customNote={activeBloom.custom_note}
            progress={0.85}
            isPlaying
          />
        ) : (
          <BloomCanvas
            key={activeBloom.id}
            flowerType={activeBloom.flower_type}
            messageType={activeBloom.message_type}
            animationStyle={activeBloom.animation_style}
            theme={activeBloom.theme ?? 'default'}
            photoUrl={activeBloom.photo_url}
            photoUrl2={activeBloom.photo_url_2}
            recipientName={activeBloom.recipient_name || garden.recipient_name}
            senderName={activeBloom.sender_name}
            customNote={activeBloom.custom_note}
            progress={0.72}
            isPlaying
            showOverlays
          />
        )
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center">
          <Sparkles className="w-6 h-6 text-rose-300 mb-4" />
          <h1
            className="text-2xl sm:text-4xl italic text-white/95 mb-2"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {garden.title || 'This garden is waiting for its first bloom'}
          </h1>
          <p className="text-sm text-white/55 mb-6">
            Share the invite link so everyone can add a flower to this bouquet.
          </p>
          <a
            href={`/bloom?garden=${garden.slug}`}
            className="inline-flex items-center gap-2 rounded-full bg-white text-[#050507] font-semibold text-xs px-5 py-2.5 hover:bg-white/90 transition"
          >
            <Plus className="w-4 h-4" />
            Add the First Bloom
          </a>
        </div>
      )}

      {/* Top Garden Header */}
      <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto rounded-full border border-white/10 bg-[#0c0c10]/75 backdrop-blur-md px-4 py-1.5">
          <span className="text-xs font-mono text-white/90">
            {garden.title || 'Group Bouquet'}
          </span>
          <span className="ml-2 text-[11px] font-mono text-white/45">
            {blooms.length} {blooms.length === 1 ? 'bloom' : 'blooms'}
          </span>
        </div>

        <a
          href={`/bloom?garden=${garden.slug}`}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-white/20 backdrop-blur-md px-3.5 py-1.5 text-xs font-mono text-white transition"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Your Bloom
        </a>
      </div>

      {/* Bottom Contributor Selector Ring */}
      {blooms.length > 0 && (
        <div className="absolute bottom-[max(3.25rem,calc(env(safe-area-inset-bottom)+2.5rem))] inset-x-3 sm:inset-x-4 z-20 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 overflow-x-auto max-w-2xl rounded-2xl border border-white/10 bg-[#0c0c10]/78 backdrop-blur-md p-2">
            {blooms.map((b, idx) => {
              const active = idx === selectedIdx;
              const f = FLOWERS[b.flower_type];
              return (
                <button
                  key={b.id}
                  onClick={() => setSelectedIdx(idx)}
                  className={`shrink-0 flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition ${
                    active
                      ? 'border-white/40 bg-white/12 text-white'
                      : 'border-white/8 bg-white/[0.02] text-white/60 hover:text-white'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: f?.accent ?? '#f43f5e' }}
                  />
                  <span>{b.sender_name || f?.name || 'Bloom'}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Subtle Flow Labs Virality Footer */}
      <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-4 z-20 flex items-center justify-between text-[10px] font-mono text-white/40 pointer-events-none">
        <a
          href="/bloom"
          className="pointer-events-auto hover:text-white/80 transition"
        >
          Craft your own 3D Bloom →
        </a>
        <a
          href="https://theflowlabs.online"
          target="_blank"
          rel="noreferrer"
          className="pointer-events-auto hover:text-white/80 transition"
        >
          Built by The Flow Labs
        </a>
      </div>
    </div>
  );
}

export default function GardenPage() {
  return (
    <Suspense fallback={<div className="h-[100dvh] w-full bg-[#0A0A0A]" />}>
      <GardenViewerInner />
    </Suspense>
  );
}
