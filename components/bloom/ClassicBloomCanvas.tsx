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

function drawVelvetPetal(
  ctx: CanvasRenderingContext2D,
  angle: number,
  radius: number,
  width: number,
  openAmount: number,
  ringRatio: number, // 0 = inner bud, 1 = outer reflexed petal
  ruffleSeed: number
) {
  ctx.save();
  ctx.rotate(angle);

  // Subtle organic ruffle asymmetry
  const asymL = 1 + (hash1(ruffleSeed * 3.1) - 0.5) * 0.14;
  const asymR = 1 + (hash1(ruffleSeed * 7.3) - 0.5) * 0.14;
  const r = radius * (0.28 + 0.72 * openAmount);
  const w = width * (0.45 + 0.55 * openAmount);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  // Broad cupped rose petal contour with subtle heart-like dip at top lip
  ctx.bezierCurveTo(
    -w * 0.85 * asymL,
    -r * 0.28,
    -w * 1.15 * asymL,
    -r * 0.86,
    -w * 0.22 * asymL,
    -r * 1.02
  );
  ctx.quadraticCurveTo(0, -r * (0.94 + ringRatio * 0.04), w * 0.22 * asymR, -r * 1.02);
  ctx.bezierCurveTo(
    w * 1.15 * asymR,
    -r * 0.86,
    w * 0.85 * asymR,
    -r * 0.28,
    0,
    0
  );
  ctx.closePath();

  // Fast depth-separation occlusion stroke (60fps even on budget phones)
  ctx.save();
  ctx.strokeStyle = 'rgba(18, 2, 10, 0.55)';
  ctx.lineWidth = 5 + ringRatio * 3;
  ctx.stroke();
  ctx.restore();

  // Radial velvet gradient: deep burgundy core -> crimson -> luminous rose lip
  const grad = ctx.createRadialGradient(0, -r * 0.18, r * 0.04, 0, -r * 0.58, r * 0.92);
  if (ringRatio > 0.72) {
    grad.addColorStop(0, '#3a0617');
    grad.addColorStop(0.42, '#881337');
    grad.addColorStop(0.76, '#be123c');
    grad.addColorStop(0.93, '#f43f5e');
    grad.addColorStop(1, '#fda4af');
  } else if (ringRatio > 0.35) {
    grad.addColorStop(0, '#4c0519');
    grad.addColorStop(0.46, '#9f1239');
    grad.addColorStop(0.8, '#e11d48');
    grad.addColorStop(1, '#fb7185');
  } else {
    grad.addColorStop(0, '#5e0820');
    grad.addColorStop(0.55, '#be123c');
    grad.addColorStop(0.88, '#fb7185');
    grad.addColorStop(1, '#ffe4e6');
  }

  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp luminous rim highlight along the curled outer edge
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle =
    ringRatio > 0.5
      ? 'rgba(254, 205, 211, 0.42)'
      : 'rgba(255, 228, 230, 0.58)';
  ctx.lineWidth = ringRatio > 0.5 ? 1.15 : 1.3;
  ctx.stroke();

  // Delicate center crease sheen
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.14);
  ctx.quadraticCurveTo(w * 0.06, -r * 0.55, 0, -r * 0.88);
  ctx.strokeStyle = 'rgba(255, 241, 242, 0.09)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

function drawLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  scale: number
) {
  if (scale <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  const w = length * 0.42;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(length * 0.25, -w * 0.95, length * 0.72, -w * 0.68, length, 0);
  ctx.bezierCurveTo(length * 0.72, w * 0.68, length * 0.25, w * 0.95, 0, 0);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, -w, length, w);
  grad.addColorStop(0, '#064e3b');
  grad.addColorStop(0.5, '#047857');
  grad.addColorStop(0.85, '#10b981');
  grad.addColorStop(1, '#34d399');

  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(110, 231, 183, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Midrib vein
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.45, -w * 0.08, length * 0.94, 0);
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Fine lateral veins
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.28)';
  ctx.lineWidth = 0.7;
  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    const vx = t * length * 0.85;
    const span = Math.sin(t * Math.PI) * w * 0.62;
    ctx.beginPath();
    ctx.moveTo(vx, 0);
    ctx.quadraticCurveTo(vx + 6, -span * 0.5, vx + 12, -span);
    ctx.moveTo(vx, 0);
    ctx.quadraticCurveTo(vx + 6, span * 0.5, vx + 12, span);
    ctx.stroke();
  }

  ctx.restore();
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
  const lastPhaseRef = useRef<BloomPhase | null>(null);
  const lastFoleyRef = useRef(false);
  const [speakingLang, setSpeakingLang] = useState<string | null>(null);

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
    lastPhaseRef.current = currentPhase;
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

    const resize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      isMobile = width < 768;
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    window.addEventListener('resize', resize);
    onLog?.('classic: velvet botanical rose booted');

    const pointer = { nx: 0, ny: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.nx = (e.clientX - rect.left) / Math.max(1, rect.width) * 2 - 1;
      pointer.ny = (e.clientY - rect.top) / Math.max(1, rect.height) * 2 - 1;
    };
    canvas.addEventListener('pointermove', handlePointerMove, { passive: true });

    // Pre-seeded falling petals & golden bokeh dust
    const fallingPetals = Array.from({ length: isMobile ? 10 : 18 }, (_, i) => ({
      xFrac: hash1(i * 1.9),
      speed: 22 + hash1(i * 3.7) * 28,
      drift: 18 + hash1(i * 5.3) * 22,
      size: 7 + hash1(i * 7.1) * 9,
      phase: hash1(i * 9.3) * Math.PI * 2,
    }));

    const bokehDots = Array.from({ length: isMobile ? 18 : 32 }, (_, i) => ({
      xFrac: hash1(i * 4.1 + 99),
      yFrac: hash1(i * 6.3 + 42),
      r: 1.5 + hash1(i * 2.9) * 3.2,
      phase: hash1(i * 8.1) * Math.PI * 2,
    }));

    const drawFrame = (timeSec: number, p: number) => {
      const energy = getAudioEnergyRef.current?.() ?? 0;
      const sway = Math.sin(timeSec * 0.75) * 0.025 + pointer.nx * 0.035;

      if (p >= 0.32 && !lastFoleyRef.current) {
        lastFoleyRef.current = true;
        onFoley?.('bloom_shimmer');
      } else if (p < 0.08) {
        lastFoleyRef.current = false;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Warm studio obsidian-crimson backdrop
      const bg = ctx.createRadialGradient(
        width / 2,
        height * 0.4,
        10,
        width / 2,
        height * 0.45,
        Math.max(width, height) * 0.78
      );
      bg.addColorStop(0, '#2a0814');
      bg.addColorStop(0.38, '#14060b');
      bg.addColorStop(1, '#050406');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Soft warm glowing rim light behind rose
      const bloomU = smoothstep(0.18, 0.72, p);
      const headCx = width / 2 + pointer.nx * 8;
      const headCy = height * (isMobile ? 0.38 : 0.41) + pointer.ny * 6;
      const maxR = Math.min(width * (isMobile ? 0.3 : 0.17), height * 0.22) * (1 + energy * 0.04);

      const halo = ctx.createRadialGradient(headCx, headCy, maxR * 0.15, headCx, headCy, maxR * 2.4);
      halo.addColorStop(0, `rgba(244, 63, 94, ${0.22 + bloomU * 0.14 + energy * 0.12})`);
      halo.addColorStop(0.5, `rgba(159, 18, 57, ${0.08 + bloomU * 0.06})`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      // Ambient golden bokeh motes
      for (const b of bokehDots) {
        const bx = b.xFrac * width + Math.sin(timeSec * 0.35 + b.phase) * 16;
        const by = b.yFrac * height + Math.cos(timeSec * 0.28 + b.phase) * 12;
        const alpha = 0.08 + 0.22 * (0.5 + 0.5 * Math.sin(timeSec * 1.3 + b.phase));
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 215, 170, ${alpha})`;
        ctx.fill();
      }

      // S-curved botanical green stem (grows 0% -> 38%)
      const stemGrowth = smoothstep(0.0, 0.36, p);
      const stemLen = height * (isMobile ? 0.3 : 0.36);
      if (stemGrowth > 0.02) {
        const baseX = headCx - Math.sin(sway * 10) * 6;
        const baseY = headCy + maxR * 0.55;
        const endY = baseY + stemLen * stemGrowth;
        const ctrl1X = baseX - maxR * 0.32;
        const ctrl1Y = baseY + stemLen * 0.35 * stemGrowth;
        const ctrl2X = baseX + maxR * 0.38;
        const ctrl2Y = baseY + stemLen * 0.72 * stemGrowth;
        const endX = baseX + maxR * 0.08;

        // Cylindrical shadowed stem
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.bezierCurveTo(ctrl1X, ctrl1Y, ctrl2X, ctrl2Y, endX, endY);
        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = Math.max(6, maxR * 0.075);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(baseX - 1.5, baseY);
        ctx.bezierCurveTo(ctrl1X - 1.5, ctrl1Y, ctrl2X - 1.5, ctrl2Y, endX - 1.5, endY);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = Math.max(2.5, maxR * 0.026);
        ctx.stroke();
        ctx.restore();

        // Veined serrated botanical leaves unfurling along the stem
        const leafU1 = smoothstep(0.18, 0.45, p);
        const leafU2 = smoothstep(0.24, 0.52, p);
        drawLeaf(
          ctx,
          baseX - maxR * 0.14,
          baseY + stemLen * 0.32,
          Math.PI * 1.15 + sway,
          maxR * 0.85,
          leafU1
        );
        drawLeaf(
          ctx,
          baseX + maxR * 0.15,
          baseY + stemLen * 0.56,
          -Math.PI * 0.18 + sway,
          maxR * 0.78,
          leafU2
        );
      }

      // Rose head: back-to-front solid velvet sculpted petals + glistening dewdrops
      ctx.save();
      ctx.translate(headCx, headCy);
      ctx.rotate(sway);

      // 5 pointed recurved calyx sepals cradling the underside of the rose
      const sepalU = smoothstep(0.14, 0.4, p);
      if (sepalU > 0.02) {
        for (let i = 0; i < 5; i++) {
          const sa = (i / 5) * Math.PI * 2 + 0.3;
          ctx.save();
          ctx.rotate(sa);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(-maxR * 0.16, maxR * 0.55 * sepalU, 0, maxR * 1.05 * sepalU);
          ctx.quadraticCurveTo(maxR * 0.16, maxR * 0.55 * sepalU, 0, 0);
          ctx.fillStyle = '#047857';
          ctx.fill();
          ctx.restore();
        }
      }

      // 4 concentric sculpted whorls (outer reflexed -> mid cupped -> inner spiral bud)
      const rings = [
        { count: 8, rad: 1.04, width: 0.54, startP: 0.16, endP: 0.62, offset: 0.12, ratio: 0.92 },
        { count: 7, rad: 0.82, width: 0.48, startP: 0.24, endP: 0.68, offset: 0.48, ratio: 0.66 },
        { count: 6, rad: 0.58, width: 0.39, startP: 0.32, endP: 0.74, offset: 0.95, ratio: 0.4 },
        { count: 5, rad: 0.36, width: 0.28, startP: 0.38, endP: 0.78, offset: 1.42, ratio: 0.18 },
      ];

      const gentleBreath = 1 + Math.sin(timeSec * 1.1) * 0.015 + energy * 0.03;
      ctx.scale(gentleBreath, gentleBreath);

      for (const ring of rings) {
        const openAmt = smoothstep(ring.startP, ring.endP, p);
        if (openAmt <= 0.02) continue;
        for (let i = 0; i < ring.count; i++) {
          const angle = (i / ring.count) * Math.PI * 2 + ring.offset + Math.sin(timeSec * 0.3 + i) * 0.01;
          drawVelvetPetal(
            ctx,
            angle,
            maxR * ring.rad,
            maxR * ring.width,
            openAmt,
            ring.ratio,
            ring.offset * 10 + i
          );
        }
      }

      // Tight spiral velvet heart center
      const coreU = smoothstep(0.32, 0.72, p);
      if (coreU > 0.05) {
        const cg = ctx.createRadialGradient(-2, -2, 1, 0, 0, maxR * 0.22 * coreU);
        cg.addColorStop(0, '#ffe4e6');
        cg.addColorStop(0.35, '#fb7185');
        cg.addColorStop(0.75, '#be123c');
        cg.addColorStop(1, '#4c0519');
        ctx.beginPath();
        ctx.arc(0, 0, maxR * 0.2 * coreU, 0, Math.PI * 2);
        ctx.fillStyle = cg;
        ctx.fill();

        // Spiral fold strokes
        ctx.strokeStyle = 'rgba(76, 5, 25, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let t = 0; t < Math.PI * 4.5; t += 0.25) {
          const sr = (t / (Math.PI * 4.5)) * maxR * 0.19 * coreU;
          const sx = Math.cos(t) * sr;
          const sy = Math.sin(t) * sr;
          if (t === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Tiny glistening dewdrop highlights on petals
        const dewAlpha = smoothstep(0.5, 0.8, p) * 0.85;
        [
          { x: maxR * 0.48, y: -maxR * 0.36, r: 3.1 },
          { x: -maxR * 0.56, y: maxR * 0.18, r: 2.5 },
          { x: maxR * 0.16, y: maxR * 0.54, r: 2.1 },
        ].forEach((d) => {
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 241, 242, ${dewAlpha * 0.65})`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.3, d.r * 0.35, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${dewAlpha})`;
          ctx.fill();
        });
      }

      ctx.restore();

      // Gentle falling real rose petals (smooth curved solids — NO ASCII symbols!)
      if (p > 0.28) {
        const petalFade = smoothstep(0.28, 0.5, p);
        for (const fp of fallingPetals) {
          const fy = ((timeSec * fp.speed + fp.phase * 140) % (height + 80)) - 40;
          const fx = fp.xFrac * width + Math.sin(timeSec * 0.9 + fp.phase) * fp.drift;
          const rot = timeSec * 0.7 + fp.phase;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(rot);
          ctx.scale(1, 0.6 + 0.4 * Math.sin(timeSec * 1.4 + fp.phase));
          ctx.globalAlpha = petalFade * 0.55;
          ctx.beginPath();
          ctx.moveTo(0, -fp.size);
          ctx.bezierCurveTo(fp.size, -fp.size * 0.5, fp.size * 0.9, fp.size * 0.8, 0, fp.size);
          ctx.bezierCurveTo(-fp.size * 0.9, fp.size * 0.8, -fp.size, -fp.size * 0.5, 0, -fp.size);
          ctx.fillStyle = '#e11d48';
          ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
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
        octx.fillStyle = '#080406';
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
        a.download = 'bloom-classic-rose.png';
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
        onMetrics?.({ fps: fpsFrames, particles: 26, cols: 0, rows: 0 });
        fpsFrames = 0;
        fpsLast = now;
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', handlePointerMove);
    };
  }, [coreWords.letterFallback, customNote, onCaptureReady, onFoley, onLog, onMetrics, onProgressChange, recipientName]);

  const showPhotoReveal = Boolean(photoUrl && progress >= 0.7);
  const noteBody = customNote?.trim() || coreWords.letterFallback;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden bg-[#080406] ${className}`}
      style={{ touchAction: 'none' }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Always-readable Foreground Name Badge (frame 1!) */}
      {(recipientName || senderName) && (
        <div className="pointer-events-none absolute top-[max(4rem,calc(env(safe-area-inset-top)+3.25rem))] inset-x-4 z-10 flex justify-center">
          <div className="rounded-full border border-[#f5d08a]/25 bg-[#120a0e]/75 backdrop-blur-md px-4 py-1 text-[11px] font-mono uppercase tracking-[0.2em] text-[#fde68a]/90 shadow-lg">
            {recipientName ? `For ${recipientName}` : ''}
            {recipientName && senderName ? ' · ' : ''}
            {senderName ? `From ${senderName}` : ''}
          </div>
        </div>
      )}

      {/* Real Crisp Photo Reveal (100% unmistakably recognizable — zero dot/ASCII degradation!) */}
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

      {/* Warm Luxury Stationery Note Card (when no photo finale covers it) */}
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
