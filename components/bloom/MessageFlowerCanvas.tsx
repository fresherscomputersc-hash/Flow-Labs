'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Languages, X } from 'lucide-react';
import {
  BLOOM_THEMES,
  FLOWERS,
  LANG_TO_BCP47,
  getMessageFlowerPhrases,
  type BloomArrangement,
  type BloomTheme,
  type FlowerType,
  type MessageType,
  type PhraseEntry,
} from '@/lib/bloom-data';

export interface MessageFlowerCanvasProps {
  flowerType: FlowerType;
  arrangement?: BloomArrangement;
  messageType: MessageType;
  theme?: BloomTheme;
  customPhrase?: string | null;
  customLanguage?: string | null;
  progress: number;
  isPlaying?: boolean;
  onProgressChange?: (next: number) => void;
  className?: string;
}

const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (a: number, b: number, p: number) => {
  const t = clamp01((p - a) / Math.max(0.0001, b - a));
  return t * t * (3 - 2 * t);
};

interface FlowerMaskPalette {
  bg: string;
  bgGlow: string;
  dark: string;
  mid: string;
  light: string;
  core: string;
  stem: string;
}

function getPalette(flower: FlowerType, theme: BloomTheme): FlowerMaskPalette {
  const baseBg = BLOOM_THEMES[theme].bgHex;
  const themeTint = BLOOM_THEMES[theme].tint;
  if (themeTint) {
    return {
      bg: baseBg,
      bgGlow: `${themeTint[1]}28`,
      dark: themeTint[0],
      mid: themeTint[1],
      light: themeTint[2],
      core: themeTint[2],
      stem: BLOOM_THEMES[theme].stemTint ?? '#4a7055',
    };
  }
  switch (flower) {
    case 'sunflower':
      return { bg: '#16110b', bgGlow: '#e7a53528', dark: '#8d4c12', mid: '#e2a332', light: '#ffe28d', core: '#3c2110', stem: '#4d6a3e' };
    case 'lotus':
      return { bg: '#150d12', bgGlow: '#d97d9326', dark: '#7c3449', mid: '#d9889e', light: '#fce7e1', core: '#e5b864', stem: '#3d634a' };
    case 'sakura':
      return { bg: '#160d10', bgGlow: '#f2b8c326', dark: '#8d364d', mid: '#e39aa6', light: '#fff2ec', core: '#f0b8a8', stem: '#614433' };
    default:
      return { bg: '#160c10', bgGlow: '#be345529', dark: '#4d1124', mid: '#b62e4d', light: '#f4a2ab', core: '#f8d0cf', stem: '#3f5a42' };
  }
}

/** Draw a single volumetric shaded flower silhouette used to mask & light the text lines. */
function paintFlowerMask(
  ctx: CanvasRenderingContext2D,
  flower: FlowerType,
  cx: number,
  cy: number,
  radius: number,
  open: number,
  pal: FlowerMaskPalette,
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle curved stem & two leaves beneath the bloom
  const stemLen = radius * 1.15;
  ctx.strokeStyle = pal.stem;
  ctx.lineWidth = Math.max(2, radius * 0.055);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, radius * 0.25);
  ctx.quadraticCurveTo(radius * 0.1, radius * 0.72, -radius * 0.05, radius * 0.25 + stemLen);
  ctx.stroke();

  const drawLeaf = (side: number, atY: number, len: number) => {
    ctx.save();
    ctx.translate(radius * 0.02, atY);
    ctx.rotate(side * (0.65 + open * 0.2));
    const lg = ctx.createLinearGradient(0, 0, side * len, -len * 0.2);
    lg.addColorStop(0, '#2a3d2d');
    lg.addColorStop(1, pal.stem);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * len * 0.45, -len * 0.34, side * len, 0);
    ctx.quadraticCurveTo(side * len * 0.45, len * 0.28, 0, 0);
    ctx.fill();
    ctx.restore();
  };
  drawLeaf(-1, radius * 0.75, radius * 0.56 * (0.5 + open * 0.5));
  drawLeaf(1, radius * 0.92, radius * 0.48 * (0.5 + open * 0.5));

  const scale = 0.52 + open * 0.48;
  ctx.scale(scale, scale);

  if (flower === 'sunflower') {
    const count = 18;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      ctx.save();
      ctx.rotate(a);
      const pg = ctx.createLinearGradient(0, 0, 0, -radius * 0.98);
      pg.addColorStop(0, pal.dark);
      pg.addColorStop(0.45, pal.mid);
      pg.addColorStop(1, pal.light);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.26);
      ctx.quadraticCurveTo(radius * 0.16, -radius * 0.62, 0, -radius * 0.98);
      ctx.quadraticCurveTo(-radius * 0.16, -radius * 0.62, 0, -radius * 0.26);
      ctx.fill();
      ctx.restore();
    }
    const dg = ctx.createRadialGradient(-radius * 0.08, -radius * 0.08, radius * 0.05, 0, 0, radius * 0.38);
    dg.addColorStop(0, '#c89143');
    dg.addColorStop(0.55, pal.dark);
    dg.addColorStop(1, pal.core);
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.37, 0, TAU);
    ctx.fill();
  } else if (flower === 'lotus') {
    const layers = [
      { n: 8, len: 0.96, wid: 0.28, rot: 0 },
      { n: 8, len: 0.80, wid: 0.25, rot: Math.PI / 8 },
      { n: 6, len: 0.56, wid: 0.22, rot: 0.2 },
    ];
    layers.forEach((layer, idx) => {
      for (let i = 0; i < layer.n; i++) {
        const a = (i / layer.n) * TAU + layer.rot;
        ctx.save();
        ctx.rotate(a);
        const pg = ctx.createLinearGradient(0, 0, 0, -radius * layer.len);
        pg.addColorStop(0, idx === 2 ? pal.core : pal.dark);
        pg.addColorStop(0.5, pal.mid);
        pg.addColorStop(1, pal.light);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.06);
        ctx.bezierCurveTo(radius * layer.wid, -radius * layer.len * 0.42, radius * layer.wid * 0.68, -radius * layer.len * 0.84, 0, -radius * layer.len);
        ctx.bezierCurveTo(-radius * layer.wid * 0.68, -radius * layer.len * 0.84, -radius * layer.wid, -radius * layer.len * 0.42, 0, -radius * 0.06);
        ctx.fill();
        ctx.restore();
      }
    });
  } else if (flower === 'sakura') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      ctx.save();
      ctx.rotate(a);
      const pg = ctx.createLinearGradient(0, 0, 0, -radius * 0.94);
      pg.addColorStop(0, pal.dark);
      pg.addColorStop(0.42, pal.mid);
      pg.addColorStop(1, pal.light);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.06);
      ctx.bezierCurveTo(radius * 0.34, -radius * 0.3, radius * 0.36, -radius * 0.86, radius * 0.09, -radius * 0.94);
      ctx.lineTo(0, -radius * 0.78);
      ctx.lineTo(-radius * 0.09, -radius * 0.94);
      ctx.bezierCurveTo(-radius * 0.36, -radius * 0.86, -radius * 0.34, -radius * 0.3, 0, -radius * 0.06);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.14, 0, TAU);
    ctx.fill();
  } else {
    // Classic layered spiral rose volume
    const rings = [
      { n: 7, r: 0.56, wid: 0.46, shift: 0.25, c0: pal.dark, c1: pal.mid },
      { n: 6, r: 0.42, wid: 0.38, shift: 0.72, c0: pal.mid, c1: pal.light },
      { n: 5, r: 0.28, wid: 0.28, shift: 1.15, c0: pal.dark, c1: pal.light },
      { n: 4, r: 0.15, wid: 0.18, shift: 1.65, c0: pal.mid, c1: pal.core },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.n; i++) {
        const a = (i / ring.n) * TAU + ring.shift;
        ctx.save();
        ctx.rotate(a);
        const pg = ctx.createRadialGradient(0, -radius * ring.r * 0.82, radius * 0.04, 0, -radius * ring.r * 0.55, radius * ring.r * 1.1);
        pg.addColorStop(0, ring.c1);
        pg.addColorStop(0.65, pal.mid);
        pg.addColorStop(1, ring.c0);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, -radius * ring.r * 0.62, radius * ring.wid, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

export function MessageFlowerCanvas({
  flowerType,
  arrangement = 'single',
  messageType,
  theme = 'default',
  customPhrase,
  customLanguage,
  progress,
  isPlaying = false,
  onProgressChange,
  className,
}: MessageFlowerCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tiltRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const progressRef = useRef(clamp01(progress));
  const reportRef = useRef(onProgressChange);
  const [showList, setShowList] = useState(false);

  const phrases = useMemo<PhraseEntry[]>(
    () => getMessageFlowerPhrases(messageType, customPhrase, customLanguage),
    [messageType, customPhrase, customLanguage],
  );
  const palette = useMemo(() => getPalette(flowerType, theme), [flowerType, theme]);

  useEffect(() => { reportRef.current = onProgressChange; }, [onProgressChange]);
  useEffect(() => { progressRef.current = clamp01(progress); }, [progress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maskCanvas = document.createElement('canvas');
    const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!maskCtx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cachedMaskOpen = -1;

    const buildMask = (open: number) => {
      maskCanvas.width = width;
      maskCanvas.height = height;
      maskCtx.clearRect(0, 0, width, height);
      const minDim = Math.min(width, height);
      if (arrangement === 'bouquet') {
        const spots = [
          { dx: -0.22, dy: -0.02, r: 0.24 },
          { dx: 0.22, dy: -0.02, r: 0.24 },
          { dx: -0.14, dy: -0.18, r: 0.23 },
          { dx: 0.14, dy: -0.18, r: 0.23 },
          { dx: 0, dy: -0.08, r: 0.30 },
        ];
        spots.forEach((s) => {
          paintFlowerMask(maskCtx, flowerType, width * 0.5 + minDim * s.dx, height * 0.44 + minDim * s.dy, minDim * s.r, open, palette);
        });
      } else {
        paintFlowerMask(maskCtx, flowerType, width * 0.5, height * 0.42, minDim * 0.37, open, palette);
      }
      cachedMaskOpen = Math.round(open * 40);
    };

    const draw = (ts: number) => {
      rafId = requestAnimationFrame(draw);
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      if (isPlaying && progressRef.current < 1) {
        const next = clamp01(progressRef.current + dt / 20);
        progressRef.current = next;
        reportRef.current?.(next);
      }

      const nextW = host.clientWidth;
      const nextH = host.clientHeight;
      if (nextW < 4 || nextH < 4) return;
      if (nextW !== width || nextH !== height) {
        width = nextW;
        height = nextH;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        cachedMaskOpen = -1;
      }

      const tilt = tiltRef.current;
      tilt.x += (tilt.tx - tilt.x) * 0.08;
      tilt.y += (tilt.ty - tilt.y) * 0.08;

      const p = progressRef.current;
      const open = ease(0.04, 0.62, p);
      if (Math.round(open * 40) !== cachedMaskOpen) buildMask(open);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, width, height);

      // Soft warm radial studio vignette
      const bgGrad = ctx.createRadialGradient(width * 0.46, height * 0.38, width * 0.05, width * 0.5, height * 0.46, Math.max(width, height) * 0.65);
      bgGrad.addColorStop(0, palette.bgGlow);
      bgGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const breathe = 1 + Math.sin(ts * 0.0014) * 0.012;
      const ox = tilt.x * 16;
      const oy = tilt.y * 12;

      // Subtle ghost silhouette behind the crisp text lines so the flower form reads instantly
      ctx.save();
      ctx.translate(width * 0.5 + ox * 0.55, height * 0.5 + oy * 0.55);
      ctx.scale(breathe, breathe);
      ctx.translate(-width * 0.5, -height * 0.5);
      ctx.globalAlpha = 0.24 + open * 0.22;
      ctx.drawImage(maskCanvas, 0, 0);
      ctx.restore();

      // Build crisp typographic layer clipped inside the flower volume
      const textLayer = document.createElement('canvas');
      textLayer.width = width;
      textLayer.height = height;
      const tctx = textLayer.getContext('2d');
      if (!tctx) return;

      const fontSize = Math.max(10.5, Math.min(14.5, width / (arrangement === 'bouquet' ? 42 : 34)));
      const lineStep = fontSize * 1.18;
      tctx.font = `600 ${fontSize}px Georgia, "Noto Sans Devanagari", "Noto Sans Oriya", "Noto Sans Tamil", "Noto Sans Bengali", "Noto Sans Telugu", "Hiragino Sans", "Malgun Gothic", sans-serif`;
      tctx.textBaseline = 'middle';
      tctx.fillStyle = '#fff5ee';

      const revealRows = Math.ceil((height / lineStep) * ease(0.08, 0.78, p));
      let idx = 0;
      for (let row = 0; row * lineStep < height + lineStep; row++) {
        if (row > revealRows) break;
        const y = row * lineStep + lineStep * 0.5;
        let x = -((row * 47) % 120);
        while (x < width + 80) {
          const phrase = phrases[idx % phrases.length];
          idx++;
          const word = `${phrase.text}  ·  `;
          tctx.fillText(word, x, y);
          x += Math.max(60, tctx.measureText(word).width);
        }
      }

      // Clip text to exact flower silhouette & tint text with volumetric petal colors
      tctx.globalCompositeOperation = 'source-in';
      tctx.drawImage(maskCanvas, 0, 0);

      // Draw lit typographic flower with subtle 3D parallax
      ctx.save();
      ctx.translate(width * 0.5 + ox, height * 0.5 + oy);
      ctx.scale(breathe, breathe);
      ctx.translate(-width * 0.5, -height * 0.5);
      ctx.drawImage(textLayer, 0, 0);
      // Add slight crisp luminance lift pass
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.28 + open * 0.22;
      ctx.drawImage(textLayer, 0, 0);
      ctx.restore();

      // Subtle primary featured phrase anchored cleanly at bottom edge
      const hero = phrases[0];
      if (hero) {
        const heroAlpha = ease(0.32, 0.72, p);
        ctx.save();
        ctx.globalAlpha = heroAlpha;
        ctx.font = `italic 500 ${Math.max(15, Math.min(24, width * 0.042))}px "Playfair Display", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = palette.light;
        ctx.fillText(hero.text, width * 0.5, height - Math.max(20, height * 0.065));
        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [arrangement, flowerType, isPlaying, palette, phrases]);

  return (
    <div
      ref={hostRef}
      className={`relative h-full w-full overflow-hidden select-none ${className ?? ''}`}
      role="img"
      aria-label={`${FLOWERS[flowerType].name}${arrangement === 'bouquet' ? ' bouquet' : ''} written in ${phrases.length} language${phrases.length === 1 ? '' : 's'}`}
      style={{ backgroundColor: palette.bg, touchAction: 'pan-y' }}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          tiltRef.current.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
          tiltRef.current.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
        }
      }}
      onPointerLeave={() => {
        tiltRef.current.tx = 0;
        tiltRef.current.ty = 0;
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {phrases.length > 1 && (
        <button
          type="button"
          onClick={() => setShowList((v) => !v)}
          className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-[#f5e7dc] backdrop-blur-md transition hover:bg-black/65"
          aria-expanded={showList}
        >
          <Languages className="size-3.5" aria-hidden="true" />
          {phrases.length} languages
        </button>
      )}

      {showList && (
        <div
          role="dialog"
          aria-label="Messages woven into this flower"
          className="absolute inset-x-3 bottom-3 max-h-[62%] overflow-y-auto rounded-lg border border-white/15 bg-[#181214]/92 p-3 text-[#f6e9df] shadow-2xl backdrop-blur-md"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-[#e8c6bc]">Woven in {phrases.length} languages</span>
            <button
              type="button"
              onClick={() => setShowList(false)}
              aria-label="Close languages"
              className="rounded p-1 hover:bg-white/10"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            {phrases.map((entry) => (
              <li key={`${entry.lang}-${entry.text}`} className="min-w-0">
                <span className="block text-[10px] text-[#c7aaa2]">{entry.lang}</span>
                <span lang={LANG_TO_BCP47[entry.lang]} dir="auto" className="block truncate font-medium text-[#fff4ec]">
                  {entry.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default MessageFlowerCanvas;
