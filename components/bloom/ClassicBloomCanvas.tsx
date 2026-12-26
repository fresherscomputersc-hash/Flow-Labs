'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import {
  ASCII_CORE_WORDS,
  LANG_TO_BCP47,
  MESSAGE_PRESETS,
  getPhaseFromProgress,
  type BloomPhase,
  type MessageType,
  type PhraseEntry,
} from '@/lib/bloom-data';
import type { AsciiCanvasMetrics, FoleyEvent } from './AsciiBloomCanvas';

export interface ClassicBloomCanvasProps {
  messageType: MessageType;
  photoUrl?: string | null;
  recipientName?: string | null;
  senderName?: string | null;
  customNote?: string | null;
  progress: number;
  isPlaying: boolean;
  getAudioEnergy?: () => number;
  onCaptureReady?: (captureFn: () => void) => void;
  onProgressChange?: (next: number) => void;
  onPhaseChange?: (phase: BloomPhase) => void;
  onFoley?: (event: FoleyEvent) => void;
  onMetrics?: (metrics: AsciiCanvasMetrics) => void;
  onLog?: (line: string) => void;
  showLanguagesOverlay?: boolean;
  onCloseLanguagesOverlay?: () => void;
  className?: string;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a high-contrast, volumetric studio-lit rose color/luminance map
 * used as a seamless fallback whenever /bloom/classic-rose.jpg is not present.
 * Pure shaded surface volume (zero flat outline strokes!).
 */
function buildVolumetricRoseMap(w: number, h: number): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const headCy = h * 0.33;
  const maxR = Math.min(w * 0.27, h * 0.2);

  // S-curved stem (rich deep emerald volume gradient)
  const stemLen = h * 0.42;
  const baseY = headCy + maxR * 0.68;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.bezierCurveTo(cx - maxR * 0.24, baseY + stemLen * 0.34, cx + maxR * 0.3, baseY + stemLen * 0.68, cx + maxR * 0.06, baseY + stemLen);
  ctx.strokeStyle = '#065f46';
  ctx.lineWidth = Math.max(10, maxR * 0.095);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 2, baseY);
  ctx.bezierCurveTo(cx - maxR * 0.24 - 2, baseY + stemLen * 0.34, cx + maxR * 0.3 - 2, baseY + stemLen * 0.68, cx + maxR * 0.06 - 2, baseY + stemLen);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = Math.max(4, maxR * 0.04);
  ctx.stroke();
  ctx.restore();

  // Two broad sculpted emerald leaves cleanly below the flower head
  const paintLeaf = (x: number, y: number, angle: number, len: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const lw = len * 0.42;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.24, -lw, len * 0.72, -lw * 0.72, len, 0);
    ctx.bezierCurveTo(len * 0.72, lw * 0.72, len * 0.24, lw, 0, 0);
    ctx.closePath();
    const lg = ctx.createLinearGradient(0, -lw * 0.8, len, lw * 0.6);
    lg.addColorStop(0, '#047857');
    lg.addColorStop(0.55, '#10b981');
    lg.addColorStop(1, '#6ee7b7');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.restore();
  };
  paintLeaf(cx - maxR * 0.14, baseY + stemLen * 0.42, Math.PI * 1.14, maxR * 0.92);
  paintLeaf(cx + maxR * 0.12, baseY + stemLen * 0.64, -Math.PI * 0.16, maxR * 0.86);

  // Soft dramatic top-left studio lighting over layered volumetric petals
  ctx.save();
  ctx.translate(cx, headCy);
  const rings = [
    { count: 9, rad: 1.08, width: 0.58, offset: 0.1, c0: '#3b0718', c1: '#be123c', c2: '#fda4af' },
    { count: 8, rad: 0.86, width: 0.52, offset: 0.52, c0: '#4c0519', c1: '#e11d48', c2: '#fecdd3' },
    { count: 7, rad: 0.64, width: 0.44, offset: 0.98, c0: '#5e0820', c1: '#f43f5e', c2: '#ffe4e6' },
    { count: 6, rad: 0.42, width: 0.34, offset: 1.45, c0: '#7f1d1d', c1: '#fb7185', c2: '#fff1f2' },
    { count: 5, rad: 0.24, width: 0.26, offset: 2.0, c0: '#9f1239', c1: '#fda4af', c2: '#ffffff' },
  ];

  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + ring.offset;
      const lightBias = 0.72 + 0.28 * Math.cos(a + Math.PI * 0.72); // chiaroscuro directional light
      const r = maxR * ring.rad;
      const pw = maxR * ring.width;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-pw * 0.86, -r * 0.3, -pw * 1.12, -r * 0.88, -pw * 0.22, -r * 1.02);
      ctx.quadraticCurveTo(0, -r * 0.94, pw * 0.22, -r * 1.02);
      ctx.bezierCurveTo(pw * 1.12, -r * 0.88, pw * 0.86, -r * 0.3, 0, 0);
      ctx.closePath();

      const pg = ctx.createRadialGradient(0, -r * 0.22, r * 0.04, 0, -r * 0.62, r * 0.96);
      pg.addColorStop(0, ring.c0);
      pg.addColorStop(0.55, ring.c1);
      pg.addColorStop(0.95, ring.c2);
      pg.addColorStop(1, '#fff1f2');
      ctx.globalAlpha = clamp01(0.76 + lightBias * 0.24);
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
  return off;
}

/**
 * Composites dense, multi-script multilingual love phrases directly THROUGH
 * the rose photo/map so EVERY petal, highlight, stem & leaf is literally formed
 * by the message ("I love you" / "I'm sorry" / "I miss you" / "Thank you") in 32 languages!
 */
function compositeWordRoseLayer(
  roseSource: HTMLImageElement | HTMLCanvasElement,
  phrases: PhraseEntry[],
  w: number,
  h: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  // 1. Tile crisp dense 32-language phrases across the entire canvas
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const rowStep = Math.max(10, Math.floor(h / 72));
  let phraseIdx = 0;

  for (let y = rowStep * 0.5; y < h; y += rowStep) {
    const fSz = Math.max(8, rowStep * (0.86 + (phraseIdx % 2) * 0.08));
    ctx.font = `700 ${fSz}px "Inter", "Noto Sans", system-ui, sans-serif`;
    let x = -((phraseIdx * 47) % 140);
    while (x < w + 60) {
      const text = phrases[phraseIdx % phrases.length].text;
      ctx.fillText(text, x, y);
      const measured = ctx.measureText(text).width;
      x += measured + Math.max(6, fSz * 0.55);
      phraseIdx++;
    }
  }

  // 2. Mask & colorize every single word with the real rose photograph / volume map!
  ctx.globalCompositeOperation = 'source-in';

  // Cover/contain center rose nicely preserving aspect ratio
  const sw = roseSource instanceof HTMLImageElement ? roseSource.naturalWidth : roseSource.width;
  const sh = roseSource instanceof HTMLImageElement ? roseSource.naturalHeight : roseSource.height;
  const scale = Math.min(w / Math.max(1, sw), h / Math.max(1, sh));
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(roseSource, (w - dw) / 2, (h - dh) / 2, dw, dh);

  // Boost luminance slightly so dark burgundy folds stay readable in text
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.35;
  ctx.drawImage(roseSource, (w - dw) / 2, (h - dh) / 2, dw, dh);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  return out;
}

export default function ClassicBloomCanvas({
  messageType,
  photoUrl,
  recipientName,
  senderName,
  customNote,
  progress,
  isPlaying,
  getAudioEnergy,
  onCaptureReady,
  onProgressChange,
  onPhaseChange,
  onFoley,
  onMetrics,
  onLog,
  showLanguagesOverlay = false,
  onCloseLanguagesOverlay,
  className = '',
}: ClassicBloomCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const isPlayingRef = useRef(isPlaying);
  const getAudioEnergyRef = useRef(getAudioEnergy);
  const lastFoleyRef = useRef(false);
  const realPhotoRef = useRef<HTMLImageElement | null>(null);
  const [hasRealRosePhoto, setHasRealRosePhoto] = useState(false);
  const [speakingLang, setSpeakingLang] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    getAudioEnergyRef.current = getAudioEnergy;
  }, [getAudioEnergy]);

  useEffect(() => {
    if (!showLanguagesOverlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseLanguagesOverlay?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLanguagesOverlay, onCloseLanguagesOverlay]);

  const currentPhase = useMemo(() => getPhaseFromProgress(progress), [progress]);
  const preset = MESSAGE_PRESETS[messageType];
  const coreWords = ASCII_CORE_WORDS[messageType];

  useEffect(() => {
    onPhaseChange?.(currentPhase);
  }, [currentPhase, onPhaseChange]);

  const handleSpeakPhrase = (entry: PhraseEntry) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(entry.text);
    utter.lang = LANG_TO_BCP47[entry.lang] ?? 'en-US';
    utter.rate = 0.88;
    setSpeakingLang(entry.lang);
    utter.onend = () => setSpeakingLang(null);
    utter.onerror = () => setSpeakingLang(null);
    window.speechSynthesis.speak(utter);
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let isMobile = width < 768;
    let dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);

    let roseSource: HTMLImageElement | HTMLCanvasElement = buildVolumetricRoseMap(
      Math.max(320, Math.floor(width)),
      Math.max(420, Math.floor(height))
    );
    let wordRoseLayer: HTMLCanvasElement = compositeWordRoseLayer(
      roseSource,
      preset.phrases,
      Math.max(320, Math.floor(width)),
      Math.max(420, Math.floor(height))
    );

    const rebuildLayers = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      isMobile = width < 768;
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      if (!realPhotoRef.current) {
        roseSource = buildVolumetricRoseMap(Math.max(320, Math.floor(width)), Math.max(420, Math.floor(height)));
      }
      wordRoseLayer = compositeWordRoseLayer(
        roseSource,
        preset.phrases,
        Math.max(320, Math.floor(width)),
        Math.max(420, Math.floor(height))
      );
    };
    rebuildLayers();

    // Try loading user-dropped real studio macro rose photograph (/bloom/classic-rose.jpg or .png)
    const tryLoad = (src: string, fallback?: () => void) => {
      const img = new Image();
      img.onload = () => {
        realPhotoRef.current = img;
        roseSource = img;
        setHasRealRosePhoto(true);
        wordRoseLayer = compositeWordRoseLayer(
          img,
          preset.phrases,
          Math.max(320, Math.floor(width)),
          Math.max(420, Math.floor(height))
        );
        onLog?.(`classic: loaded real photo ${src} (${preset.phrases.length} langs masked)`);
      };
      img.onerror = () => fallback?.();
      img.src = src;
    };
    tryLoad('/bloom/classic-rose.jpg', () => tryLoad('/bloom/classic-rose.png'));

    window.addEventListener('resize', rebuildLayers);

    const pointer = { nx: 0, ny: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      pointer.nx = nx;
      pointer.ny = ny;
      setTilt({ rx: -ny * 6, ry: nx * 7 });
    };
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      const nx = Math.max(-1, Math.min(1, e.gamma / 28));
      const ny = Math.max(-1, Math.min(1, (e.beta - 45) / 28));
      pointer.nx = nx;
      pointer.ny = ny;
      setTilt({ rx: -ny * 5, ry: nx * 6 });
    };
    canvas.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });

    const fallingPetals = Array.from({ length: isMobile ? 10 : 18 }, (_, i) => ({
      xFrac: hash1(i * 1.9),
      speed: 22 + hash1(i * 3.7) * 26,
      drift: 16 + hash1(i * 5.3) * 20,
      size: 6 + hash1(i * 7.1) * 8,
      phase: hash1(i * 9.3) * Math.PI * 2,
    }));

    const bokehDots = Array.from({ length: isMobile ? 16 : 28 }, (_, i) => ({
      xFrac: hash1(i * 4.1 + 99),
      yFrac: hash1(i * 6.3 + 42),
      r: 1.5 + hash1(i * 2.9) * 3.0,
      phase: hash1(i * 8.1) * Math.PI * 2,
    }));

    const drawFrame = (timeSec: number, p: number) => {
      const energy = getAudioEnergyRef.current?.() ?? 0;
      const breath = 1 + Math.sin(timeSec * 1.1) * 0.012 + energy * 0.025;

      if (p >= 0.35 && !lastFoleyRef.current) {
        lastFoleyRef.current = true;
        onFoley?.('bloom_shimmer');
      } else if (p < 0.08) {
        lastFoleyRef.current = false;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep luxury studio obsidian backdrop
      const bg = ctx.createRadialGradient(
        width / 2,
        height * 0.4,
        12,
        width / 2,
        height * 0.45,
        Math.max(width, height) * 0.78
      );
      bg.addColorStop(0, '#230711');
      bg.addColorStop(0.45, '#0e0408');
      bg.addColorStop(1, '#050406');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Ambient warm halo
      const halo = ctx.createRadialGradient(width / 2, height * 0.4, 15, width / 2, height * 0.4, Math.min(width, height) * 0.55);
      halo.addColorStop(0, `rgba(244, 63, 94, ${0.18 + energy * 0.14})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      // Golden bokeh motes
      for (const b of bokehDots) {
        const bx = b.xFrac * width + Math.sin(timeSec * 0.35 + b.phase) * 14;
        const by = b.yFrac * height + Math.cos(timeSec * 0.28 + b.phase) * 10;
        const alpha = 0.08 + 0.2 * (0.5 + 0.5 * Math.sin(timeSec * 1.2 + b.phase));
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 215, 170, ${alpha})`;
        ctx.fill();
      }

      // Draw optional real macro rose photograph softly UNDER the multilingual text mask
      const revealU = smoothstep(0.0, 0.42, p);
      const photoBlendU = smoothstep(0.55, 0.95, p) * (realPhotoRef.current ? 0.52 : 0.08);

      ctx.save();
      ctx.translate(width / 2 + pointer.nx * 10, height / 2 + pointer.ny * 8);
      ctx.scale(breath * (0.94 + 0.06 * revealU), breath * (0.94 + 0.06 * revealU));
      ctx.translate(-width / 2, -height / 2);

      if (photoBlendU > 0.01) {
        const sw = roseSource instanceof HTMLImageElement ? roseSource.naturalWidth : roseSource.width;
        const sh = roseSource instanceof HTMLImageElement ? roseSource.naturalHeight : roseSource.height;
        const scale = Math.min(width / Math.max(1, sw), height / Math.max(1, sh));
        const dw = sw * scale;
        const dh = sh * scale;
        ctx.globalAlpha = photoBlendU;
        ctx.drawImage(roseSource, (width - dw) / 2, (height - dh) / 2, dw, dh);
      }

      // Main 32-language typographic rose layer weaving bottom-to-top!
      const clipTop = height * (1 - revealU);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, clipTop, width, height - clipTop);
      ctx.clip();

      ctx.globalAlpha = 0.96;
      ctx.drawImage(wordRoseLayer, 0, 0, width, height);

      // Diagonal luminous light shimmer across the multilingual rose
      const sweepPos = ((timeSec * 0.28) % 1.6) - 0.3;
      const gx = width * sweepPos;
      const shimmer = ctx.createLinearGradient(gx - 120, 0, gx + 120, height);
      shimmer.addColorStop(0, 'rgba(255,241,242,0)');
      shimmer.addColorStop(0.5, 'rgba(255,241,242,0.12)');
      shimmer.addColorStop(1, 'rgba(255,241,242,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = shimmer;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      ctx.restore();

      // Gentle falling petals
      if (p > 0.22) {
        const petalFade = smoothstep(0.22, 0.48, p);
        for (const fp of fallingPetals) {
          const fy = ((timeSec * fp.speed + fp.phase * 140) % (height + 80)) - 40;
          const fx = fp.xFrac * width + Math.sin(timeSec * 0.9 + fp.phase) * fp.drift;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(timeSec * 0.7 + fp.phase);
          ctx.scale(1, 0.6 + 0.4 * Math.sin(timeSec * 1.4 + fp.phase));
          ctx.globalAlpha = petalFade * 0.52;
          ctx.beginPath();
          ctx.moveTo(0, -fp.size);
          ctx.bezierCurveTo(fp.size, -fp.size * 0.5, fp.size * 0.9, fp.size * 0.8, 0, fp.size);
          ctx.bezierCurveTo(-fp.size * 0.9, fp.size * 0.8, -fp.size, -fp.size * 0.5, 0, -fp.size);
          ctx.fillStyle = '#e11d48';
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    };

    if (onCaptureReady) {
      onCaptureReady(() => {
        drawFrame(performance.now() / 1000, progressRef.current);
        const out = document.createElement('canvas');
        out.width = 1080;
        out.height = 1920;
        const octx = out.getContext('2d');
        if (!octx) return;
        octx.fillStyle = '#050406';
        octx.fillRect(0, 0, out.width, out.height);
        const scale = Math.max(out.width / canvas.width, out.height / canvas.height);
        const dw = canvas.width * scale;
        const dh = canvas.height * scale;
        octx.drawImage(canvas, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
        octx.textAlign = 'center';
        if (recipientName) {
          octx.font = '500 28px "JetBrains Mono", monospace';
          octx.fillStyle = 'rgba(255,255,255,0.68)';
          octx.fillText(`FOR ${recipientName.toUpperCase()}`, 540, 1520);
        }
        const quote = customNote?.trim() || coreWords.letterFallback;
        octx.font = 'italic 400 46px "Playfair Display", Georgia, serif';
        octx.fillStyle = 'rgba(255,255,255,0.96)';
        const lines = wrapLines(octx, `“${quote}”`, 860);
        lines.slice(0, 3).forEach((ln, idx) => octx.fillText(ln, 540, 1600 + idx * 60));
        octx.font = '500 22px "JetBrains Mono", monospace';
        octx.fillStyle = 'rgba(255,255,255,0.4)';
        octx.fillText('THEFLOWLABS.ONLINE', 540, 1850);
        const a = document.createElement('a');
        a.download = 'bloom-word-rose.png';
        a.href = out.toDataURL('image/png');
        a.click();
      });
    }

    let rafId = 0;
    let last = performance.now();
    let lastUiSync = 0;
    let fpsFrames = 0;
    let fpsLast = last;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (isPlayingRef.current) {
        const next = Math.min(1, progressRef.current + dt / 20);
        progressRef.current = next;
        if (now - lastUiSync > 66 || next >= 1) {
          lastUiSync = now;
          onProgressChange?.(next);
        }
      }

      drawFrame(now / 1000, progressRef.current);

      fpsFrames++;
      if (now - fpsLast >= 1000) {
        onMetrics?.({ fps: fpsFrames, particles: preset.phrases.length, cols: 0, rows: 0 });
        fpsFrames = 0;
        fpsLast = now;
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', rebuildLayers);
      window.removeEventListener('deviceorientation', handleOrientation);
      canvas.removeEventListener('pointermove', handlePointerMove);
    };
  }, [coreWords.letterFallback, customNote, onCaptureReady, onFoley, onLog, onMetrics, onProgressChange, preset.phrases, recipientName]);

  const showPhotoReveal = Boolean(photoUrl && progress >= 0.72);
  const noteBody = customNote?.trim() || coreWords.letterFallback;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden bg-[#050406] ${className}`}
      style={{ perspective: '1000px', touchAction: 'none' }}
    >
      <div
        className="w-full h-full transition-transform duration-150 ease-out"
        style={{ transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` }}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>

      {/* Subtle hint only when custom studio photo isn't yet dropped into /public/bloom/ */}
      {!hasRealRosePhoto && (
        <div className="pointer-events-none hidden" aria-hidden="true" />
      )}

      {/* Always-readable Foreground Name Badge (frame 1!) */}
      {(recipientName || senderName) && (
        <div className="pointer-events-none absolute top-[max(4rem,calc(env(safe-area-inset-top)+3.25rem))] inset-x-4 z-10 flex justify-center">
          <div className="rounded-full border border-[#f5d08a]/25 bg-[#120a0e]/78 backdrop-blur-md px-4 py-1 text-[11px] font-mono uppercase tracking-[0.2em] text-[#fde68a]/90 shadow-lg">
            {recipientName ? `For ${recipientName}` : ''}
            {recipientName && senderName ? ' · ' : ''}
            {senderName ? `From ${senderName}` : ''}
          </div>
        </div>
      )}

      {/* Real Crisp Uploaded Photo Reveal (100% unmistakably recognizable!) */}
      {showPhotoReveal && photoUrl && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-6 pb-20">
          <div className="w-full max-w-[270px] sm:max-w-[300px] rounded-2xl border border-[#f5d08a]/40 bg-[#140e11]/95 p-3 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
            <div className="overflow-hidden rounded-xl bg-black aspect-[4/5]">
              <img
                src={photoUrl}
                alt={recipientName ? `Memory for ${recipientName}` : 'Shared memory'}
                className="w-full h-full object-cover"
              />
            </div>
            {(recipientName || customNote?.trim()) && (
              <p
                className="mt-3 text-center text-sm italic text-[#fffbeb]/95 leading-snug"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                “{noteBody}”
              </p>
            )}
            {senderName && (
              <p className="mt-1.5 text-center text-[10px] font-mono uppercase tracking-[0.18em] text-[#f5d08a]/70">
                — {senderName}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Luxury Stationery Note Card */}
      {!showPhotoReveal && progress >= 0.4 && (
        <div className="pointer-events-none absolute inset-x-4 bottom-20 sm:bottom-24 z-10 flex justify-center">
          <div className="w-full max-w-md rounded-2xl border border-[#f5d08a]/30 bg-[#140d11]/88 backdrop-blur-md px-5 py-4 text-center shadow-2xl">
            <p
              className="text-base sm:text-lg italic text-[#fffbeb] leading-relaxed"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              “{noteBody}”
            </p>
            {senderName && (
              <p className="mt-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#f5d08a]/75">
                — {senderName}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Closable "Tap to listen · 32 Languages" Overlay */}
      {showLanguagesOverlay && (
        <div className="absolute inset-x-3 sm:inset-x-4 bottom-20 sm:bottom-24 z-30 flex justify-center">
          <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0c0c10]/92 backdrop-blur-xl px-4 py-3.5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-white/70">
                Tap to listen · {preset.phrases.length} Languages
              </div>
              <button
                type="button"
                onClick={onCloseLanguagesOverlay}
                aria-label="Close languages panel"
                className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-white/80 hover:text-white transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {preset.phrases.map((item) => {
                const isSpeaking = speakingLang === item.lang;
                return (
                  <button
                    key={item.lang}
                    type="button"
                    onClick={() => handleSpeakPhrase(item)}
                    className={`text-left rounded-xl border px-2.5 py-2 transition ${
                      isSpeaking
                        ? 'border-white/50 bg-white/15'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs sm:text-sm font-medium text-white truncate">{item.text}</p>
                      <Volume2
                        className={`w-3 h-3 shrink-0 ${
                          isSpeaking ? 'text-rose-300 animate-pulse' : 'text-white/35'
                        }`}
                      />
                    </div>
                    <p className="text-[10px] font-mono text-white/45 mt-0.5 truncate">{item.lang}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
