'use client';

import { useEffect, useRef, useState } from 'react';
import type { PhotoSubject, PixelStyle } from '@/lib/bloom-data';

export interface CrispPhotoRevealProps {
  photoUrl: string;
  subject?: PhotoSubject;
  pixelStyle?: PixelStyle;
  /** 0..1 reveal progress (1 = fully revealed sharp image). */
  progress?: number;
  /** Compact inline preview mode inside Studio/Crop modal. */
  compact?: boolean;
  className?: string;
}

const ASCII_RAMP = ' .:-=+*#%@';
const BRAILLE_BASE = 0x2800;
const BRAILLE_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] as const;

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * Loads image into an offscreen pixel buffer, runs percentile contrast stretch
 * and a light unsharp mask so irises, lashes, and facial edges stay crisp.
 */
function preprocessImage(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  isEye: boolean,
): { r: Uint8Array; g: Uint8Array; b: Uint8Array; lum: Float32Array; w: number; h: number } | null {
  const off = document.createElement('canvas');
  off.width = targetW;
  off.height = targetH;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  // Aspect-safe cover draw (zero stretching or squashing)
  const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dstRatio = targetW / Math.max(1, targetH);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (srcRatio > dstRatio) {
    sw = sh * dstRatio;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = sw / dstRatio;
    sy = (img.naturalHeight - sh) * 0.5;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
  const raw = ctx.getImageData(0, 0, targetW, targetH).data;
  const count = targetW * targetH;

  const r = new Uint8Array(count);
  const g = new Uint8Array(count);
  const b = new Uint8Array(count);
  const lumRaw = new Float32Array(count);
  const hist = new Uint32Array(256);

  for (let i = 0; i < count; i++) {
    const o = i * 4;
    r[i] = raw[o];
    g[i] = raw[o + 1];
    b[i] = raw[o + 2];
    const l = 0.2126 * raw[o] + 0.7152 * raw[o + 1] + 0.0722 * raw[o + 2];
    lumRaw[i] = l;
    hist[Math.min(255, Math.max(0, Math.round(l)))]++;
  }

  // Percentile p2..p98 stretch for strong natural contrast (no muddy mid-grey faces)
  const lowCut = Math.floor(count * (isEye ? 0.03 : 0.02));
  const highCut = Math.ceil(count * (isEye ? 0.97 : 0.98));
  let acc = 0;
  let pLo = 0;
  let pHi = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc <= lowCut) pLo = v;
    if (acc <= highCut) pHi = v;
  }
  const span = Math.max(24, pHi - pLo);

  const lum = new Float32Array(count);
  const gamma = isEye ? 0.88 : 0.94;
  for (let i = 0; i < count; i++) {
    const norm = Math.min(1, Math.max(0, (lumRaw[i] - pLo) / span));
    lum[i] = Math.pow(norm, gamma);
  }

  // Light 3x3 unsharp mask to preserve eyelashes, iris rim, lips, and eye catchlight
  const sharp = new Float32Array(lum);
  const amount = isEye ? 0.72 : 0.42;
  for (let y = 1; y < targetH - 1; y++) {
    for (let x = 1; x < targetW - 1; x++) {
      const idx = y * targetW + x;
      const blur =
        (lum[idx - targetW] + lum[idx + targetW] + lum[idx - 1] + lum[idx + 1] + lum[idx] * 2) / 6;
      sharp[idx] = Math.min(1, Math.max(0, lum[idx] + (lum[idx] - blur) * amount));
    }
  }

  // Apply gentle color contrast boost aligned with luminance stretch
  for (let i = 0; i < count; i++) {
    const gain = lumRaw[i] > 8 ? (sharp[i] * 255) / Math.max(10, lumRaw[i]) : 1;
    const clampedGain = Math.min(1.65, Math.max(0.45, gain * 0.65 + 0.35));
    r[i] = clamp255(Math.round(r[i] * clampedGain));
    g[i] = clamp255(Math.round(g[i] * clampedGain));
    b[i] = clamp255(Math.round(b[i] * clampedGain));
  }

  return { r, g, b, lum: sharp, w: targetW, h: targetH };
}

/**
 * Strictly pixel/ASCII/Braille/dot-only canvas renderer.
 * Never mounts an <img> element into the DOM so recipients see ONLY the stylized artwork.
 */
export function CrispPhotoReveal({
  photoUrl,
  subject = 'portrait',
  pixelStyle,
  progress = 1,
  compact = false,
  className,
}: CrispPhotoRevealProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);

  const isEye = subject === 'eye';
  const mode: PixelStyle = pixelStyle ?? (isEye ? 'braille' : 'halftone');

  useEffect(() => {
    let active = true;
    setFailed(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (active && img.naturalWidth > 0 && img.naturalHeight > 0) setImage(img);
    };
    img.onerror = () => {
      if (active) {
        setImage(null);
        setFailed(true);
      }
    };
    img.src = photoUrl;
    return () => {
      active = false;
      img.onload = null;
      img.onerror = null;
    };
  }, [photoUrl]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas || !image) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const boxW = Math.max(120, host.clientWidth);
      const boxH = Math.max(80, host.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(boxW * dpr);
      canvas.height = Math.round(boxH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Rich deep matte charcoal background for maximum clarity & contrast
      ctx.fillStyle = '#0e0b0d';
      ctx.fillRect(0, 0, boxW, boxH);

      const pad = compact ? 8 : 16;
      const availW = boxW - pad * 2;
      const availH = boxH - pad * 2;
      const targetAspect = isEye ? 2.8 : image.naturalWidth / Math.max(1, image.naturalHeight);

      let drawW = availW;
      let drawH = drawW / targetAspect;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * targetAspect;
      }
      const ox = (boxW - drawW) * 0.5;
      const oy = (boxH - drawH) * 0.5;
      const rev = Math.min(1, Math.max(0, progress));

      const revealMask = (px: number, py: number) => {
        if (rev >= 0.995) return 1;
        const dx = (px - (ox + drawW * 0.5)) / (drawW * 0.55);
        const dy = (py - (oy + drawH * 0.5)) / (drawH * 0.55);
        const dist = Math.hypot(dx, dy);
        return Math.min(1, Math.max(0, (rev * 1.45 - dist * 0.72) * 3.5));
      };

      if (mode === 'braille') {
        // Ultra-sharp Unicode Braille (2x4 subpixels per character = 8x ASCII resolution!)
        const cols = Math.round(Math.max(36, Math.min(isEye ? 118 : 88, drawW / (compact ? 4.8 : 6.2))));
        const rows = Math.max(10, Math.round((cols * 2 / targetAspect) / 4));
        const cellW = drawW / cols;
        const cellH = drawH / rows;
        const pxW = cols * 2;
        const pxH = rows * 4;
        const data = preprocessImage(image, pxW, pxH, isEye);
        if (!data) return;

        ctx.font = `${Math.max(6, cellH * 1.02)}px "Segoe UI Symbol", "Apple Symbols", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = ox + (c + 0.5) * cellW;
            const cy = oy + (r + 0.5) * cellH;
            const a = revealMask(cx, cy);
            if (a <= 0.02) continue;

            let mask = 0;
            let sr = 0;
            let sg = 0;
            let sb = 0;
            let litCount = 0;
            for (let dy = 0; dy < 4; dy++) {
              for (let dx = 0; dx < 2; dx++) {
                const pi = (r * 4 + dy) * pxW + (c * 2 + dx);
                // Ordered Bayer-like micro threshold keeps smooth shading & crisp lashes/iris
                const bayer = ((dx * 3 + dy * 5) % 8) / 14 - 0.25;
                const val = data.lum[pi] + bayer * 0.26;
                if (val > 0.24) {
                  mask |= BRAILLE_BITS[dy][dx];
                  sr += data.r[pi];
                  sg += data.g[pi];
                  sb += data.b[pi];
                  litCount++;
                }
              }
            }
            if (!mask || !litCount) continue;
            const rr = clamp255(Math.round((sr / litCount) * 1.18 + 18));
            const gg = clamp255(Math.round((sg / litCount) * 1.16 + 15));
            const bb = clamp255(Math.round((sb / litCount) * 1.16 + 15));
            ctx.fillStyle = `rgba(${rr},${gg},${bb},${a})`;
            ctx.fillText(String.fromCharCode(BRAILLE_BASE + mask), cx, cy);
          }
        }
      } else if (mode === 'halftone') {
        // Variable-radius true-color halftone dots — remarkably crisp & editorial
        const cols = Math.round(Math.max(28, Math.min(isEye ? 84 : 62, drawW / (compact ? 4.5 : 7.0))));
        const rows = Math.max(10, Math.round(cols / targetAspect));
        const cellW = drawW / cols;
        const cellH = drawH / rows;
        const maxR = Math.min(cellW, cellH) * 0.52;
        const data = preprocessImage(image, cols, rows, isEye);
        if (!data) return;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const cx = ox + (c + 0.5) * cellW;
            const cy = oy + (r + 0.5) * cellH;
            const a = revealMask(cx, cy);
            if (a <= 0.02) continue;

            const rad = maxR * (0.14 + Math.pow(data.lum[idx], 0.72) * 0.86) * (0.4 + 0.6 * a);
            ctx.fillStyle = `rgba(${data.r[idx]},${data.g[idx]},${data.b[idx]},${a})`;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (mode === 'mosaic') {
        // Crisp fine micro pixel tiles preserving true photo clarity
        const cols = Math.round(Math.max(30, Math.min(isEye ? 92 : 66, drawW / (compact ? 4 : 6.2))));
        const rows = Math.max(10, Math.round(cols / targetAspect));
        const cellW = drawW / cols;
        const cellH = drawH / rows;
        const gap = Math.max(0.5, Math.min(cellW, cellH) * 0.14);
        const data = preprocessImage(image, cols, rows, isEye);
        if (!data) return;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const cx = ox + (c + 0.5) * cellW;
            const cy = oy + (r + 0.5) * cellH;
            const a = revealMask(cx, cy);
            if (a <= 0.02) continue;

            const w = Math.max(1, (cellW - gap) * (0.55 + 0.45 * a));
            const h = Math.max(1, (cellH - gap) * (0.55 + 0.45 * a));
            ctx.fillStyle = `rgba(${data.r[idx]},${data.g[idx]},${data.b[idx]},${a})`;
            ctx.fillRect(cx - w * 0.5, cy - h * 0.5, w, h);
          }
        }
      } else {
        // Calibrated high-density ASCII with exact aspect ratio & color tinting
        const cols = Math.round(Math.max(36, Math.min(isEye ? 112 : 84, drawW / (compact ? 4.8 : 6.6))));
        const charAspect = 1.48;
        const rows = Math.max(10, Math.round((cols / targetAspect) / charAspect));
        const cellW = drawW / cols;
        const cellH = drawH / rows;
        const data = preprocessImage(image, cols, rows, isEye);
        if (!data) return;

        ctx.font = `600 ${Math.max(6, cellH * 1.06)}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const cx = ox + (c + 0.5) * cellW;
            const cy = oy + (r + 0.5) * cellH;
            const a = revealMask(cx, cy);
            if (a <= 0.02) continue;
            const lum = data.lum[idx];
            if (lum < 0.08) continue;
            const ch = ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor(lum * ASCII_RAMP.length))];
            ctx.fillStyle = `rgba(${data.r[idx]},${data.g[idx]},${data.b[idx]},${a})`;
            ctx.fillText(ch, cx, cy);
          }
        }
      }
    };

    render();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(render);
    observer?.observe(host);
    return () => observer?.disconnect();
  }, [compact, image, isEye, mode, progress]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={isEye ? 'Close-up eye rendered as fine pixel art' : 'Photo rendered as fine pixel art'}
      className={`relative h-full w-full overflow-hidden bg-[#0e0b0d] ${className ?? ''}`}
    >
      {failed ? (
        <div className="grid h-full place-items-center p-4 text-center text-xs text-[#e0cbbb]">
          Could not render this image.
        </div>
      ) : (
        <canvas ref={canvasRef} className="block h-full w-full" />
      )}
    </div>
  );
}

export default CrispPhotoReveal;
