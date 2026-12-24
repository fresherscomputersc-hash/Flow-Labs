'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import {
  ASCII_CORE_WORDS,
  ASCII_TAPESTRY_PHRASES,
  BLOOM_THEMES,
  getPhaseFromProgress,
  type AsciiMode,
  type BloomPhase,
  type BloomTheme,
  type MessageType,
} from '@/lib/bloom-data';

export type FoleyEvent = 'paper_rustle' | 'seal_shatter' | 'bloom_shimmer';

export interface AsciiCanvasMetrics {
  fps: number;
  particles: number;
  cols: number;
  rows: number;
}

export interface AsciiBloomCanvasProps {
  mode: AsciiMode;
  messageType: MessageType;
  theme?: BloomTheme;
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
  className?: string;
}

const RAMP_RICH = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const RAMP_SOFT = ' .,:-~=+*x?%#&BWM@';
const CELL_ASPECT_ART = 1.65;
const CELL_ASPECT_PORTRAIT = 1.12; // tight-packed portrait grid, zero dead black gutters

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash2(r: number, c: number): number {
  const x = Math.sin(r * 127.1 + c * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function samplePalette(
  stops: [[number, number, number], [number, number, number], [number, number, number]],
  t: number
): [number, number, number] {
  const k = clamp01(t);
  return k < 0.5 ? mixRgb(stops[0], stops[1], k * 2) : mixRgb(stops[1], stops[2], (k - 0.5) * 2);
}

function heartbeatPulse(timeSec: number, bpm = 72): number {
  const period = 60 / bpm;
  const phase = (timeSec % period) / period;
  const beat1 = Math.exp(-Math.pow((phase - 0.12) / 0.055, 2));
  const beat2 = 0.65 * Math.exp(-Math.pow((phase - 0.3) / 0.06, 2));
  return clamp01(beat1 + beat2);
}

function rasterizeTextMask(lines: string[], cols: number, rows: number, scale = 0.86): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d');
  const out = new Float32Array(cols * rows);
  if (!ctx) return out;

  ctx.clearRect(0, 0, cols, rows);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineCount = lines.length;
  const maxLineLen = Math.max(...lines.map((l) => l.length), 1);
  const fontByWidth = (cols * scale) / (maxLineLen * 0.62);
  const fontByHeight = (rows * 0.68) / Math.max(lineCount, 1);
  const fontSize = Math.max(4, Math.min(fontByWidth, fontByHeight));
  ctx.font = `900 ${fontSize}px "Inter", "Arial Black", system-ui, sans-serif`;

  ctx.save();
  ctx.translate(cols / 2, rows / 2);
  ctx.scale(1, 1 / (CELL_ASPECT_ART * 0.68));
  const gap = fontSize * 1.18;
  lines.forEach((line, idx) => {
    const y = (idx - (lineCount - 1) / 2) * gap;
    ctx.fillText(line, 0, y);
  });
  ctx.restore();

  const img = ctx.getImageData(0, 0, cols, rows).data;
  for (let i = 0; i < cols * rows; i++) {
    out[i] = img[i * 4 + 3] / 255;
  }
  return out;
}

interface HeartCell {
  r: number;
  c: number;
  lum: number;
  normDist: number;
}

interface ParticlePair {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
  swirl: number;
  delay: number;
  extra: boolean;
}

interface Shockwave {
  x: number;
  y: number;
  born: number;
}

interface PortraitGrid {
  cols: number;
  rows: number;
  lum: Float32Array;
  edge: Float32Array;
  rgb: Uint8Array;
}

function buildProceduralEyesGrid(cols: number, rows: number): PortraitGrid {
  const lum = new Float32Array(cols * rows);
  const edge = new Float32Array(cols * rows);
  const rgb = new Uint8Array(cols * rows * 3);

  for (let r = 0; r < rows; r++) {
    const ny = (r / Math.max(1, rows - 1)) * 2 - 1;
    for (let c = 0; c < cols; c++) {
      const nx = (c / Math.max(1, cols - 1)) * 2 - 1;
      const idx = r * cols + c;

      let v = 0.08 * Math.exp(-(ny * ny * 3.0 + nx * nx * 0.85));
      for (const side of [-1, 1]) {
        const ex = (nx - side * 0.42) / 0.30;
        const ey = (ny - 0.04) / 0.24;

        // Brow arch
        const browY = -0.34 + 0.14 * ex * ex + side * 0.04 * ex;
        const brow =
          Math.exp(-Math.pow((ey + 0.45 - browY * 1.4) / 0.18, 2)) *
          Math.exp(-Math.pow(ex / 1.15, 2));
        v += brow * 0.28;

        // Almond eyelids
        const upperLid = 0.56 * (1 - ex * ex);
        const lowerLid = -0.44 * (1 - ex * ex);
        if (Math.abs(ex) < 1.0 && ey < upperLid && ey > lowerLid) {
          const irisDist = Math.hypot(ex * 1.06, (ey - 0.02) * 1.25);
          if (irisDist < 0.42) {
            const ring = Math.exp(-Math.pow((irisDist - 0.34) / 0.08, 2));
            const catchlight = Math.exp(-Math.pow(Math.hypot(ex + 0.12, ey - 0.13) / 0.075, 2));
            v = Math.max(v, 0.25 + ring * 0.48 + catchlight * 0.95);
            if (irisDist < 0.17) v = Math.max(0.06, catchlight * 0.96);
          } else {
            const edgeFade = smoothstep(0, 0.25, Math.min(upperLid - ey, ey - lowerLid));
            v = Math.max(v, 0.42 + edgeFade * 0.28);
          }
        }

        if (Math.abs(ex) < 1.06) {
          const lashUpper = Math.exp(-Math.pow((ey - upperLid) / 0.11, 2));
          const lashLower = Math.exp(-Math.pow((ey - lowerLid) / 0.11, 2));
          v = Math.max(v, lashUpper * 0.9 + lashLower * 0.38);
          edge[idx] = Math.max(edge[idx], lashUpper * 0.8 + lashLower * 0.4);
        }

        v +=
          0.16 *
          Math.exp(-(Math.pow((nx - side * 0.44) / 0.38, 2) + Math.pow((ny - 0.58) / 0.28, 2)));
      }

      v += 0.28 * Math.exp(-Math.pow(nx / 0.085, 2)) * Math.exp(-Math.pow((ny - 0.28) / 0.52, 2));

      lum[idx] = clamp01(v);
      rgb[idx * 3] = 244;
      rgb[idx * 3 + 1] = 240;
      rgb[idx * 3 + 2] = 248;
    }
  }

  return { cols, rows, lum, edge, rgb };
}

function sampleImageToHighDensityAscii(
  url: string,
  cols: number,
  rows: number
): Promise<PortraitGrid | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = cols;
      canvas.height = rows;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }

      const targetAspect = (cols * 1.0) / (rows * CELL_ASPECT_PORTRAIT);
      const srcAspect = img.width / Math.max(1, img.height);
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;

      if (srcAspect > targetAspect) {
        sw = img.height * targetAspect;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / targetAspect;
        sy = (img.height - sh) / 2;
      }

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, cols, rows);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
      const data = ctx.getImageData(0, 0, cols, rows).data;

      const rawLum = new Float32Array(cols * rows);
      const rgb = new Uint8Array(cols * rows * 3);
      const sample: number[] = [];

      for (let i = 0; i < cols * rows; i++) {
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        const b = data[i * 4 + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        rawLum[i] = l;
        rgb[i * 3] = r;
        rgb[i * 3 + 1] = g;
        rgb[i * 3 + 2] = b;
        if (l > 10) sample.push(l);
      }

      // Percentile contrast stretch (p5–p98) + gamma 0.85
      sample.sort((a, b) => a - b);
      const lo = sample.length > 20 ? sample[Math.floor(sample.length * 0.05)] : 0;
      const hi = sample.length > 20 ? sample[Math.floor(sample.length * 0.98)] : 255;
      const span = Math.max(22, hi - lo);

      const baseLum = new Float32Array(cols * rows);
      for (let i = 0; i < cols * rows; i++) {
        baseLum[i] = Math.pow(clamp01((rawLum[i] - lo) / span), 0.85);
      }

      // Light Sobel edge / sharpening weighting so eyes, lashes, brows & lips stay connected
      const lum = new Float32Array(cols * rows);
      const edge = new Float32Array(cols * rows);
      for (let r = 1; r < rows - 1; r++) {
        for (let c = 1; c < cols - 1; c++) {
          const i = r * cols + c;
          const gx =
            -baseLum[(r - 1) * cols + (c - 1)] +
            baseLum[(r - 1) * cols + (c + 1)] -
            2 * baseLum[r * cols + (c - 1)] +
            2 * baseLum[r * cols + (c + 1)] -
            baseLum[(r + 1) * cols + (c - 1)] +
            baseLum[(r + 1) * cols + (c + 1)];
          const gy =
            -baseLum[(r - 1) * cols + (c - 1)] -
            2 * baseLum[(r - 1) * cols + c] -
            baseLum[(r - 1) * cols + (c + 1)] +
            baseLum[(r + 1) * cols + (c - 1)] +
            2 * baseLum[(r + 1) * cols + c] +
            baseLum[(r + 1) * cols + (c + 1)];
          const mag = clamp01(Math.hypot(gx, gy) * 0.45);
          edge[i] = mag;
          lum[i] = clamp01(baseLum[i] + mag * 0.22);
        }
      }

      resolve({ cols, rows, lum, edge, rgb });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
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

export default function AsciiBloomCanvas({
  mode,
  messageType,
  theme = 'default',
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
  className = '',
}: AsciiBloomCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const isPlayingRef = useRef(isPlaying);
  const getAudioEnergyRef = useRef(getAudioEnergy);
  const lastPhaseRef = useRef<BloomPhase | null>(null);
  const lastFoleyRef = useRef<string>('');
  const portraitCacheRef = useRef<PortraitGrid | null>(null);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    getAudioEnergyRef.current = getAudioEnergy;
  }, [getAudioEnergy]);

  const currentPhase = useMemo(() => getPhaseFromProgress(progress), [progress]);
  const themeMeta = BLOOM_THEMES[theme];
  const coreWords = ASCII_CORE_WORDS[messageType];
  const tapestry = ASCII_TAPESTRY_PHRASES[messageType];

  useEffect(() => {
    onPhaseChange?.(currentPhase);
    if (
      lastPhaseRef.current &&
      lastPhaseRef.current !== currentPhase &&
      (currentPhase === 'bloom' || currentPhase === 'finale') &&
      typeof navigator !== 'undefined' &&
      'vibrate' in navigator
    ) {
      try {
        navigator.vibrate(currentPhase === 'finale' ? [20, 80, 28] : [14, 55, 14]);
      } catch {
        // Ignore blocked vibrate
      }
    }
    lastPhaseRef.current = currentPhase;
  }, [currentPhase, onPhaseChange]);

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

    const isPortraitMode = mode === 'ascii_portrait';
    const cellAspect = isPortraitMode ? CELL_ASPECT_PORTRAIT : CELL_ASPECT_ART;

    let cols = 88;
    let rows = 44;
    let cellW = 10;
    let cellH = 16;
    let originX = 0;
    let originY = 0;
    let fontSize = 13;

    let introMask: Float32Array = new Float32Array(0);
    let coreMask: Float32Array = new Float32Array(0);
    let heartCells: HeartCell[] = [];
    let heartMap: Float32Array = new Float32Array(0);
    let particlePairs: ParticlePair[] = [];
    let tapestryRows: { r: number; cStart: number; text: string; delay: number }[] = [];
    let stars: { x: number; y: number; phase: number; size: number }[] = [];
    let sealEmbers: { angle: number; speed: number; size: number; phase: number }[] = [];

    const pointer = { x: -9999, y: -9999, nx: 0, ny: 0 };
    const gyro = { x: 0, y: 0 };
    const shockwaves: Shockwave[] = [];

    const bgHex =
      mode === 'ascii_heart' ? (theme === 'default' ? '#050305' : themeMeta.bgHex) : themeMeta.bgHex;

    const paletteStops: [[number, number, number], [number, number, number], [number, number, number]] =
      themeMeta.tint
        ? [hexToRgb(themeMeta.tint[0]), hexToRgb(themeMeta.tint[1]), hexToRgb(themeMeta.tint[2])]
        : mode === 'ascii_heart'
          ? [hexToRgb('#fda4af'), hexToRgb('#f43f5e'), hexToRgb('#db2777')]
          : mode === 'ascii_letter'
            ? [hexToRgb('#fef3c7'), hexToRgb('#f59e0b'), hexToRgb('#b45309')]
            : [hexToRgb('#cbd5e1'), hexToRgb('#f1f5f9'), hexToRgb('#ffffff')];

    const roseStops: [[number, number, number], [number, number, number], [number, number, number]] =
      themeMeta.tint
        ? [hexToRgb(themeMeta.tint[0]), hexToRgb(themeMeta.tint[1]), hexToRgb(themeMeta.tint[2])]
        : [hexToRgb('#881337'), hexToRgb('#e11d48'), hexToRgb('#fda4af')];

    const stemRgb: [number, number, number] = themeMeta.stemTint
      ? hexToRgb(themeMeta.stemTint)
      : [74, 222, 128];

    const rebuildGrid = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      isMobile = width < 768;
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      if (isPortraitMode) {
        // High-density tight-packed grid (180–220 cols desktop, ~120 cols mobile)
        const targetCols = isMobile ? 120 : Math.min(220, Math.max(180, Math.floor(width / 5.5)));
        const availW = width * (isMobile ? 0.96 : 0.86);
        const availH = height * (isMobile ? 0.72 : 0.82);
        cellW = Math.max(3.2, availW / targetCols);
        cellH = cellW * cellAspect;
        cols = Math.max(80, Math.floor(availW / cellW));
        rows = Math.max(50, Math.min(120, Math.floor(availH / cellH)));
        fontSize = Math.max(5.5, cellH * 1.14);
      } else {
        const targetCols = isMobile ? 60 : 92;
        const availW = width * (isMobile ? 0.96 : 0.88);
        const availH = height * (isMobile ? 0.68 : 0.78);
        cellW = Math.max(5.5, Math.min(14, availW / targetCols));
        cellH = cellW * cellAspect;
        cols = Math.max(40, Math.floor(availW / cellW));
        rows = Math.max(24, Math.min(54, Math.floor(availH / cellH)));
        fontSize = Math.max(8.5, cellH * 0.92);
      }

      originX = (width - cols * cellW) / 2;
      originY = (height - rows * cellH) / 2 - (isMobile ? height * 0.02 : 0);

      stars = Array.from({ length: isMobile ? 60 : 110 }, (_, i) => ({
        x: hash2(i, 1.3) * width,
        y: hash2(i, 7.9) * height,
        phase: hash2(i, 3.1) * Math.PI * 2,
        size: hash2(i, 5.7) > 0.78 ? 1.8 : 1.1,
      }));

      sealEmbers = Array.from({ length: 44 }, (_, i) => ({
        angle: (i / 44) * Math.PI * 2 + hash2(i, 2.2) * 0.4,
        speed: 35 + hash2(i, 5.1) * 140,
        size: 8 + (i % 3) * 3,
        phase: hash2(i, 9.7),
      }));

      if (mode === 'ascii_heart') {
        introMask = rasterizeTextMask(coreWords.intro, cols, rows, 0.88);
        coreMask = rasterizeTextMask([coreWords.core], cols, rows, 0.8);

        heartCells = [];
        heartMap = new Float32Array(cols * rows);
        for (let r = 0; r < rows; r++) {
          const y = 1.28 - (r / Math.max(1, rows - 1)) * 2.65;
          for (let c = 0; c < cols; c++) {
            const x = ((c / Math.max(1, cols - 1)) * 2 - 1) * 1.42;
            const eq = Math.pow(x * x + y * y - 1, 3) - x * x * y * y * y;
            if (eq <= 0) {
              const depth = clamp01(-eq * 1.35);
              const light = clamp01(0.32 + (-x * 0.35 + y * 0.45) * 0.42 + Math.sqrt(depth) * 0.55);
              heartMap[r * cols + c] = light;
              heartCells.push({ r, c, lum: light, normDist: clamp01(Math.hypot(x * 0.8, y * 0.8)) });
            }
          }
        }

        const phraseLit: { r: number; c: number }[] = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (introMask[r * cols + c] > 0.32) phraseLit.push({ r, c });
          }
        }

        particlePairs = [];
        const total = Math.min(2000, Math.max(phraseLit.length, heartCells.length));
        for (let i = 0; i < total; i++) {
          const src = phraseLit.length > 0 ? phraseLit[i % phraseLit.length] : { r: rows / 2, c: cols / 2 };
          const dst = heartCells.length > 0 ? heartCells[(i * 7) % heartCells.length] : { r: rows / 2, c: cols / 2 };
          particlePairs.push({
            r0: src.r,
            c0: src.c,
            r1: dst.r,
            c1: dst.c,
            swirl: (hash2(i, 2.3) - 0.5) * 18,
            delay: hash2(i, 9.1) * 0.3,
            extra: i >= phraseLit.length,
          });
        }

        tapestryRows = [];
        let pIdx = 0;
        const centerBandTop = Math.floor(rows * 0.36);
        const centerBandBot = Math.floor(rows * 0.58);
        for (let r = 2; r < rows - 2; r += 2) {
          if (r >= centerBandTop && r <= centerBandBot) continue;
          let left = -1;
          let right = -1;
          for (let c = 0; c < cols; c++) {
            if (heartMap[r * cols + c] > 0.05) {
              if (left === -1) left = c;
              right = c;
            }
          }
          if (left === -1 || right - left < 12) continue;
          const span = right - left - 2;
          const phrase = tapestry[pIdx % tapestry.length];
          if (phrase.length <= span) {
            const cStart = left + 1 + Math.floor((span - phrase.length) / 2);
            tapestryRows.push({ r, cStart, text: phrase, delay: pIdx * 0.03 });
            pIdx++;
          } else {
            const shortP = tapestry[(pIdx + 1) % tapestry.length].slice(0, span);
            if (shortP.length >= 6) {
              tapestryRows.push({ r, cStart: left + 1, text: shortP, delay: pIdx * 0.03 });
              pIdx++;
            }
          }
        }
      }

      if (isPortraitMode) {
        if (photoUrl) {
          void sampleImageToHighDensityAscii(photoUrl, cols, rows).then((grid) => {
            if (grid) {
              portraitCacheRef.current = grid;
              onLog?.(`ascii-portrait: ${grid.cols}×${grid.rows} tight grid (p5-p98 + Sobel)`);
            }
          });
        } else {
          portraitCacheRef.current = buildProceduralEyesGrid(cols, rows);
        }
      }
    };

    rebuildGrid();
    onLog?.(`ascii: booted ${mode} (${cols}×${rows})`);

    const handleResize = () => rebuildGrid();
    window.addEventListener('resize', handleResize);

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.nx = (pointer.x / Math.max(1, rect.width)) * 2 - 1;
      pointer.ny = (pointer.y / Math.max(1, rect.height)) * 2 - 1;
    };
    const handlePointerLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };
    const handlePointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      shockwaves.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        born: performance.now() / 1000,
      });
      if (shockwaves.length > 4) shockwaves.shift();

      const doe = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof doe?.requestPermission === 'function') {
        void doe.requestPermission().catch(() => {});
      }
    };
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      gyro.x = Math.max(-1, Math.min(1, e.gamma / 28));
      gyro.y = Math.max(-1, Math.min(1, (e.beta - 45) / 28));
    };

    canvas.addEventListener('pointermove', handlePointerMove, { passive: true });
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });

    const drawCharWithPhysics = (
      ch: string,
      r: number,
      c: number,
      color: string,
      alpha: number,
      nowSec: number,
      extraX = 0,
      extraY = 0
    ) => {
      if (alpha <= 0.03 || ch === ' ') return;
      let px = originX + (c + 0.5) * cellW + extraX;
      let py = originY + (r + 0.5) * cellH + extraY;

      // Magnetic cursor parting (spring-damper feel)
      if (pointer.x > -1000 && !isPortraitMode) {
        const dx = px - pointer.x;
        const dy = py - pointer.y;
        const d2 = dx * dx + dy * dy;
        const rad = 95;
        if (d2 < rad * rad && d2 > 1) {
          const d = Math.sqrt(d2);
          const push = (1 - d / rad) * 18;
          px += (dx / d) * push;
          py += (dy / d) * push;
        }
      }

      // Tap shockwave ripple
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        const age = nowSec - sw.born;
        if (age < 0 || age > 1.2) continue;
        const dx = px - sw.x;
        const dy = py - sw.y;
        const d = Math.hypot(dx, dy) + 0.001;
        const waveR = age * 360;
        const ring = Math.exp(-Math.pow((d - waveR) / 38, 2)) * (1 - age / 1.2);
        if (ring > 0.05) {
          px += (dx / d) * ring * 16;
          py += (dy / d) * ring * 16;
        }
      }

      ctx.globalAlpha = clamp01(alpha);
      ctx.fillStyle = color;
      ctx.fillText(ch, px, py);
    };

    const drawFrame = (timeSec: number, p: number) => {
      const energy = getAudioEnergyRef.current?.() ?? 0;
      const beat = heartbeatPulse(timeSec, 72) + energy * 0.5;

      // Trigger subtle procedural micro-foley on story beats
      if (mode === 'ascii_letter') {
        if (p >= 0.24 && p < 0.28 && lastFoleyRef.current !== 'letter_open') {
          lastFoleyRef.current = 'letter_open';
          onFoley?.('paper_rustle');
          onFoley?.('seal_shatter');
        } else if (p >= 0.58 && p < 0.62 && lastFoleyRef.current !== 'letter_bloom') {
          lastFoleyRef.current = 'letter_bloom';
          onFoley?.('bloom_shimmer');
        } else if (p < 0.1) {
          lastFoleyRef.current = '';
        }
      } else if (mode === 'ascii_heart') {
        if (p >= 0.36 && p < 0.40 && lastFoleyRef.current !== 'heart_bloom') {
          lastFoleyRef.current = 'heart_bloom';
          onFoley?.('bloom_shimmer');
        } else if (p < 0.1) {
          lastFoleyRef.current = '';
        }
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, width, height);

      // Radial ambient halo behind centerpiece
      const halo = ctx.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, Math.max(width, height) * 0.55);
      halo.addColorStop(0, `${themeMeta.accentHex}${energy > 0.1 ? '22' : '14'}`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      if (mode !== 'ascii_heart') {
        for (const s of stars) {
          ctx.globalAlpha = 0.16 + 0.45 * (0.5 + 0.5 * Math.sin(timeSec * 1.4 + s.phase));
          ctx.fillStyle = '#fff';
          ctx.fillRect(s.x, s.y, s.size, s.size);
        }
        ctx.globalAlpha = 1;
      }

      ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // ================================================================
      // MODE 1: ASCII HEART MORPH (Single-take with comet trails + dual-pass glow)
      // ================================================================
      if (mode === 'ascii_heart') {
        if (p >= 0.18) {
          const haloAlpha = smoothstep(0.18, 0.36, p) * 0.22;
          for (let i = 0; i < (isMobile ? 48 : 88); i++) {
            const c = Math.floor(hash2(i, 4.1) * cols);
            const r = Math.floor((hash2(i, 8.7) * rows + timeSec * (1.2 + hash2(i, 2.2) * 2.2)) % rows);
            if (heartMap[r * cols + c] <= 0.05) {
              const rgb = paletteStops[1];
              drawCharWithPhysics(RAMP_SOFT[1 + (i % 7)], r, c, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, haloAlpha * 0.7, timeSec);
            }
          }
        }

        if (p < 0.2) {
          const u = clamp01(p / 0.18);
          const fadeOut = p > 0.16 ? 1 - smoothstep(0.16, 0.2, p) : 1;
          const sweepX = ((timeSec * 0.55) % 1.6) - 0.2;
          for (let r = 0; r < rows; r++) {
            const baseRgb = samplePalette(paletteStops, r / Math.max(1, rows - 1));
            for (let c = 0; c < cols; c++) {
              const lum = introMask[r * cols + c];
              if (lum < 0.2) continue;
              const colRatio = c / Math.max(1, cols - 1);
              const rnd = hash2(r, c);
              const decode = smoothstep(0, 1, u * 2.6 - colRatio * 0.7 - rnd * 0.35);
              if (decode < 0.05) continue;
              const sweep = Math.exp(-Math.pow((colRatio - sweepX) / 0.08, 2));
              const glow = clamp01(lum * (decode * (0.86 + 0.14 * Math.sin(timeSec * 9 + rnd * 40)) + 0.48 * sweep * decode));
              const ch = RAMP_RICH[Math.min(RAMP_RICH.length - 1, Math.floor(glow * (RAMP_RICH.length - 1)))];
              const litRgb = mixRgb(baseRgb, [255, 240, 246], sweep * 0.65);
              drawCharWithPhysics(ch, r, c, `rgb(${litRgb[0]},${litRgb[1]},${litRgb[2]})`, glow * fadeOut, timeSec);
            }
          }
        }

        if (p >= 0.16 && p < 0.4) {
          const u = clamp01((p - 0.16) / 0.2);
          const settleFade = p > 0.35 ? 1 - smoothstep(0.35, 0.4, p) : 1;
          for (let i = 0; i < particlePairs.length; i++) {
            const pt = particlePairs[i];
            for (const lag of [0.14, 0.09, 0.045, 0]) {
              const e = smoothstep(0, 1, (u - lag - pt.delay * 0.6) / 0.58);
              if (e <= 0.01 && pt.extra) continue;
              const dr = pt.r1 - pt.r0;
              const dc = pt.c1 - pt.c0;
              const norm = Math.hypot(dc, dr * 2) + 0.001;
              const side = pt.swirl * Math.sin(Math.PI * e);
              const rr = pt.r0 + dr * e + (dc / norm) * side * 0.35;
              const cc = pt.c0 + dc * e - (dr / norm) * side * 0.7;
              const fade = (1 - lag * 4.8) * settleFade * (pt.extra ? smoothstep(0, 0.4, e) : 1);
              const rgb = samplePalette(paletteStops, e * 0.75 + hash2(i, 3.3) * 0.25);
              drawCharWithPhysics(lag === 0 ? (e > 0.75 ? '@' : '*') : lag < 0.08 ? '+' : '.', rr, cc, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, fade * 0.9, timeSec);
            }
          }
        }

        if (p >= 0.34) {
          const heartIn = smoothstep(0.34, 0.42, p);
          const loveU = smoothstep(0.38, 0.78, p);
          const finaleU = smoothstep(0.78, 1.0, p);
          const scaleBeat = 1 + beat * 0.045 * (0.65 + finaleU * 0.6);
          const centerR = rows * 0.49;
          const centerC = cols * 0.5;
          const waveDist = (timeSec * 0.55) % 1.4;

          for (let i = 0; i < heartCells.length; i++) {
            const cell = heartCells[i];
            const rr = centerR + (cell.r - centerR) * scaleBeat;
            const cc = centerC + (cell.c - centerC) * scaleBeat;
            const coreVal = coreMask[cell.r * cols + cell.c];
            const wave = finaleU * Math.exp(-Math.pow((cell.normDist - waveDist) / 0.14, 2));
            const lum = clamp01(cell.lum * (0.72 + beat * 0.18 + wave * 0.55));
            const ch = RAMP_SOFT[Math.min(RAMP_SOFT.length - 1, Math.floor(lum * (RAMP_SOFT.length - 1)))];

            if (coreVal > 0.3) {
              drawCharWithPhysics('@', rr, cc, '#fff1f2', heartIn * (0.94 + beat * 0.06), timeSec);
            } else {
              const rgb = samplePalette(paletteStops, clamp01((cell.r / rows) * 0.85 + 0.1));
              const finalRgb = mixRgb(rgb, [255, 240, 248], wave * 0.6 + cell.lum * 0.18);
              drawCharWithPhysics(ch, rr, cc, `rgb(${finalRgb[0]},${finalRgb[1]},${finalRgb[2]})`, heartIn * (0.48 + lum * 0.45), timeSec);
            }
          }

          if (loveU > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.font = `700 ${Math.max(9, fontSize * 0.94)}px "Inter", system-ui, sans-serif`;
            ctx.shadowColor = themeMeta.accentHex;
            ctx.shadowBlur = 12;
            for (const line of tapestryRows) {
              const appear = smoothstep(line.delay, line.delay + 0.16, loveU);
              if (appear <= 0.02) continue;
              const rr = centerR + (line.r - centerR) * scaleBeat;
              ctx.globalAlpha = appear * 0.92;
              ctx.fillStyle = '#fff5f7';
              ctx.fillText(
                line.text,
                originX + (line.cStart + line.text.length / 2) * cellW,
                originY + (rr + 0.5) * cellH,
                line.text.length * cellW * 1.05
              );
            }
            ctx.restore();
            ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
          }

          if (finaleU > 0.05) {
            for (let i = 0; i < (isMobile ? 12 : 20); i++) {
              const hx = originX + (0.1 + hash2(i, 12.4) * 0.8) * cols * cellW + Math.sin(timeSec * 1.5 + i) * 14;
              const hy = height - ((timeSec * (45 + hash2(i, 3.8) * 35) + i * 95) % (height * 1.1));
              ctx.globalAlpha = finaleU * 0.65 * (0.5 + 0.5 * Math.sin(timeSec * 2 + i));
              ctx.fillStyle = themeMeta.accentHex;
              ctx.font = `${12 + (i % 3) * 4}px sans-serif`;
              ctx.fillText('♥', hx, hy);
            }
            ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
          }
        }
      }

      // ================================================================
      // MODE 2: SEALED ENVELOPE -> WAX SHATTER -> SCALLOPED ASCII ROSE
      // ================================================================
      else if (mode === 'ascii_letter') {
        const cx = cols / 2;
        const envHalfW = Math.min(cols * 0.36, 30);
        const envHalfH = Math.min(rows * 0.28, 12);
        const envCy = rows * 0.56;

        if (p < 0.64) {
          const openU = smoothstep(0.24, 0.5, p);
          const dissolve = p > 0.56 ? 1 - smoothstep(0.56, 0.64, p) : 1;
          const cy = envCy + Math.sin(timeSec * 1.5) * 0.4;
          const top = cy - envHalfH;
          const bot = cy + envHalfH;
          const left = cx - envHalfW;
          const right = cx + envHalfW;
          const flapAngle = openU * Math.PI * 0.92;
          const flapTipY = top + envHalfH * 0.95 * Math.cos(flapAngle);

          for (let r = Math.max(0, Math.floor(top - envHalfH * 1.05)); r < Math.min(rows, Math.ceil(bot + 1)); r++) {
            for (let c = Math.max(0, Math.floor(left)); c <= Math.min(cols - 1, Math.ceil(right)); c++) {
              const inBody = r >= top && r <= bot;
              const flapSpan =
                flapAngle < Math.PI / 2
                  ? r >= top && r <= flapTipY && Math.abs(c - cx) <= envHalfW * (1 - (r - top) / Math.max(0.5, flapTipY - top))
                  : r <= top && r >= flapTipY && Math.abs(c - cx) <= envHalfW * (1 - (top - r) / Math.max(0.5, top - flapTipY));
              if (!inBody && !flapSpan) continue;

              let lum = 0.22 + 0.14 * ((r - top) / Math.max(1, bot - top));
              const isEdge =
                inBody && (Math.abs(r - top) < 0.7 || Math.abs(r - bot) < 0.7 || Math.abs(c - left) < 0.8 || Math.abs(c - right) < 0.8);
              if (isEdge) lum = 0.92;
              const creaseY = top + Math.abs(c - cx) * (envHalfH / envHalfW) * 0.9;
              if (inBody && Math.abs(r - creaseY) < 0.75) lum = Math.max(lum, 0.78);
              if (flapSpan) lum = Math.max(lum, 0.56 + 0.2 * (1 - Math.abs(c - cx) / envHalfW));

              let isSeal = false;
              if (openU < 0.35) {
                const sx = (c - cx) / 4.2;
                const sy = (flapTipY - r) / 2.2;
                if (Math.pow(sx * sx + sy * sy - 1, 3) - sx * sx * sy * sy * sy <= 0) {
                  isSeal = true;
                  lum = 0.96 - 0.15 * Math.hypot(sx, sy);
                }
              }

              const ch = RAMP_SOFT[Math.min(RAMP_SOFT.length - 1, Math.floor(lum * (RAMP_SOFT.length - 1)))];
              if (isSeal) {
                drawCharWithPhysics(ch, r, c, '#f43f5e', dissolve * (1 - smoothstep(0.2, 0.35, openU)), timeSec);
              } else {
                const rgb = samplePalette(paletteStops, 1 - lum * 0.65);
                drawCharWithPhysics(ch, r, c, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, dissolve * (0.45 + lum * 0.5), timeSec);
              }
            }
          }

          // Wax seal ember shatter burst
          if (openU >= 0.18 && openU < 0.85) {
            const burstU = clamp01((openU - 0.18) / 0.67);
            const sx = originX + cx * cellW;
            const sy = originY + (top + envHalfH * 0.4) * cellH;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const em of sealEmbers) {
              const dist = em.speed * burstU;
              const ex = sx + Math.cos(em.angle) * dist;
              const ey = sy + Math.sin(em.angle) * dist * 0.72 + burstU * burstU * 55;
              ctx.globalAlpha = (1 - burstU) * 0.85;
              ctx.fillStyle = em.phase > 0.5 ? '#fb7185' : '#fde68a';
              ctx.font = `${em.size}px monospace`;
              ctx.fillText(em.phase > 0.6 ? '✦' : '*', ex, ey);
            }
            ctx.restore();
            ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
          }

          if (openU > 0.18) {
            const noteAlpha = smoothstep(0.18, 0.52, openU) * dissolve;
            const risePx = smoothstep(0.18, 0.8, openU) * (cellH * 4.2);
            const noteText = customNote?.trim() || coreWords.letterFallback;
            const centerPxX = originX + cx * cellW;
            const centerPxY = originY + (cy + 1.2) * cellH - risePx;

            ctx.save();
            ctx.globalAlpha = noteAlpha;
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fffbeb';
            ctx.shadowColor = 'rgba(253, 230, 138, 0.45)';
            ctx.shadowBlur = 16;

            if (recipientName) {
              ctx.font = `italic 500 ${isMobile ? 16 : 22}px "Playfair Display", Georgia, serif`;
              ctx.fillText(`My dear ${recipientName},`, centerPxX, centerPxY - (isMobile ? 48 : 64));
            }
            ctx.font = `italic 400 ${isMobile ? 17 : 25}px "Playfair Display", Georgia, serif`;
            const maxW = Math.min(width * 0.78, envHalfW * 2 * cellW * 0.88);
            const lines = wrapLines(ctx, noteText, maxW);
            const lh = isMobile ? 26 : 36;
            lines.slice(0, 4).forEach((ln, idx) => {
              ctx.fillText(ln, centerPxX, centerPxY + (idx - (lines.length - 1) / 2) * lh);
            });
            if (senderName) {
              ctx.shadowBlur = 0;
              ctx.font = `500 ${isMobile ? 10 : 12}px "JetBrains Mono", monospace`;
              ctx.fillStyle = 'rgba(254, 243, 199, 0.75)';
              ctx.fillText(`— ${senderName}`, centerPxX, centerPxY + Math.min(lines.length, 4) * lh * 0.55 + 26);
            }
            ctx.restore();
          }
        }

        if (p >= 0.56) {
          const bloomU = smoothstep(0.56, 0.86, p);
          const headR = rows * 0.36;
          const maxRad = Math.min(rows * 0.29, cols * 0.25) * (0.45 + 0.55 * bloomU);

          const stemLen = rows * 0.44 * smoothstep(0.58, 0.82, p);
          for (
            let r = Math.floor(headR + maxRad * 0.55);
            r < Math.min(rows - 1, Math.floor(headR + maxRad * 0.55 + stemLen));
            r++
          ) {
            const st = (r - (headR + maxRad * 0.55)) / Math.max(1, rows * 0.44);
            const stemC = cx + Math.sin(st * Math.PI * 1.1) * 1.6;
            drawCharWithPhysics('|', r, Math.round(stemC), `rgb(${stemRgb[0]},${stemRgb[1]},${stemRgb[2]})`, bloomU * 0.88, timeSec);
            drawCharWithPhysics(':', r, Math.round(stemC) - 1, `rgb(${stemRgb[0]},${stemRgb[1]},${stemRgb[2]})`, bloomU * 0.55, timeSec);
            if (st > 0.12 && st < 0.46) {
              const side = st < 0.29 ? -1 : 1;
              const lt = st < 0.29 ? (st - 0.12) / 0.17 : (st - 0.29) / 0.17;
              const lw = Math.round(Math.sin(lt * Math.PI) * 5.8);
              for (let k = 1; k <= lw; k++) {
                drawCharWithPhysics(
                  k === lw ? '*' : '%',
                  r,
                  Math.round(stemC) + side * (k + 1),
                  `rgb(${stemRgb[0]},${stemRgb[1]},${stemRgb[2]})`,
                  bloomU * (0.55 + (k / Math.max(1, lw)) * 0.4),
                  timeSec
                );
              }
            }
          }

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const dx = (c - cx) * 0.92;
              const dy = (r - headR) * cellAspect;
              const rho = Math.hypot(dx, dy);
              if (rho > maxRad * 1.25) continue;
              const theta = Math.atan2(dy, dx);

              let hitLayer = -1;
              let lum = 0;
              for (let k = 6; k >= 0; k--) {
                const layerR = maxRad * (0.24 + k * 0.13);
                const lobes = 5 + (k % 2);
                const edge = layerR * (1 + 0.14 * Math.cos(lobes * theta + k * 0.95 + Math.sin(timeSec * 0.6) * 0.08));
                if (rho <= edge) {
                  hitLayer = k;
                  const rim = rho / Math.max(0.01, edge);
                  lum = clamp01(0.22 + Math.pow(rim, 2.35) * 0.74 + Math.sin(theta * 3 + k) * 0.06);
                }
              }

              if (hitLayer >= 0) {
                if (rho < maxRad * 0.13) {
                  drawCharWithPhysics('@', r, c, '#fda4af', bloomU * (0.9 + beat * 0.1), timeSec);
                } else {
                  const ch = RAMP_SOFT[Math.min(RAMP_SOFT.length - 1, Math.floor(lum * (RAMP_SOFT.length - 1)))];
                  const rgb = samplePalette(roseStops, clamp01(lum * 0.95 + energy * 0.2));
                  drawCharWithPhysics(ch, r, c, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, bloomU * (0.55 + lum * 0.45), timeSec);
                }
              }
            }
          }
        }
      }

      // ================================================================
      // MODE 3: HIGH-DENSITY TIGHT-PACKED ASCII PORTRAIT (p5-p98 + Sobel)
      // ================================================================
      else if (mode === 'ascii_portrait') {
        const grid = portraitCacheRef.current;
        if (grid && grid.cols === cols && grid.rows === rows) {
          const reveal = smoothstep(0.0, 0.34, p);
          const scanRow = ((timeSec * 12) % (rows + 18)) - 9;
          const parX = (pointer.nx * 0.6 + gyro.x) * 14;
          const parY = (pointer.ny * 0.4 + gyro.y) * 10;

          for (let r = 0; r < rows; r++) {
            const scanGlow = Math.exp(-Math.pow((r - scanRow) / 4.2, 2)) * 0.16;
            for (let c = 0; c < cols; c++) {
              const idx = r * cols + c;
              const targetLum = grid.lum[idx];
              const edgeBoost = grid.edge[idx];
              const rnd = hash2(r, c);
              const lock = smoothstep(0, 1, reveal * 1.9 - rnd * 0.72);

              if (lock < 0.05) {
                const rain = ((r - timeSec * 14 + Math.floor(rnd * rows)) % rows + rows) % rows;
                if (rain < 4) {
                  drawCharWithPhysics(RAMP_SOFT[1 + Math.floor(rnd * 5)], r, c, themeMeta.accentHex, 0.22 * (1 - reveal), timeSec);
                }
                continue;
              }

              const lum = clamp01(targetLum * (0.95 + scanGlow + energy * 0.12) + edgeBoost * 0.08);
              if (lum < 0.04) continue;

              // Rich 70-character detail ramp for connected eyes, irises & lip contours
              const ch = RAMP_RICH[Math.min(RAMP_RICH.length - 1, Math.floor(lum * (RAMP_RICH.length - 1)))];

              let color: string;
              if (photoUrl) {
                // Blend natural photo color tint softly with luminance phosphor
                const sr = grid.rgb[idx * 3];
                const sg = grid.rgb[idx * 3 + 1];
                const sb = grid.rgb[idx * 3 + 2];
                const mono = Math.round(130 + lum * 125);
                const tr = theme === 'default' ? Math.round(mono * 0.58 + sr * 0.42) : Math.round(samplePalette(paletteStops, lum)[0] * 0.7 + sr * 0.3);
                const tg = theme === 'default' ? Math.round(mono * 0.58 + sg * 0.42) : Math.round(samplePalette(paletteStops, lum)[1] * 0.7 + sg * 0.3);
                const tb = theme === 'default' ? Math.round(mono * 0.58 + sb * 0.42) : Math.round(samplePalette(paletteStops, lum)[2] * 0.7 + sb * 0.3);
                color = `rgb(${tr},${tg},${tb})`;
              } else {
                const rgb = theme === 'default' ? [Math.round(145 + lum * 110), Math.round(145 + lum * 110), Math.round(150 + lum * 105)] : samplePalette(paletteStops, lum);
                color = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
              }

              // Subtle depth-extruded parallax based on pixel luminance
              const depth = (lum - 0.35) * 0.65;
              drawCharWithPhysics(ch, r, c, color, lock * (0.45 + lum * 0.55), timeSec, parX * depth, parY * depth);
            }
          }

          if (!photoUrl && p > 0.32) {
            ctx.save();
            ctx.globalAlpha = 0.62;
            ctx.font = `500 11px "JetBrains Mono", monospace`;
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText('Upload a photo for high-density ASCII eyes & portrait', width / 2, originY + rows * cellH + 18);
            ctx.restore();
          }
        }
      }

      // Filmic subtle radial vignette
      const vig = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.32, width / 2, height / 2, Math.max(width, height) * 0.75);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.48)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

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

        octx.fillStyle = bgHex;
        octx.fillRect(0, 0, out.width, out.height);
        const scale = Math.min(out.width / canvas.width, (out.height * 0.78) / canvas.height);
        const dw = canvas.width * scale;
        const dh = canvas.height * scale;
        octx.drawImage(canvas, (out.width - dw) / 2, (out.height - dh) / 2 - 80, dw, dh);

        octx.textAlign = 'center';
        if (recipientName) {
          octx.font = '500 26px "JetBrains Mono", monospace';
          octx.fillStyle = 'rgba(255,255,255,0.58)';
          octx.fillText(`FOR ${recipientName.toUpperCase()}`, 540, 1590);
        }
        const quote = customNote?.trim() || coreWords.letterFallback;
        octx.font = 'italic 400 44px "Playfair Display", Georgia, serif';
        octx.fillStyle = 'rgba(255,255,255,0.95)';
        const qLines = wrapLines(octx, `“${quote}”`, 860);
        qLines.slice(0, 3).forEach((ln, idx) => octx.fillText(ln, 540, 1665 + idx * 58));
        octx.font = '500 22px "JetBrains Mono", monospace';
        octx.fillStyle = 'rgba(255,255,255,0.38)';
        octx.fillText('THEFLOWLABS.ONLINE', 540, 1855);

        const a = document.createElement('a');
        a.download = `bloom-${mode}.png`;
        a.href = out.toDataURL('image/png');
        a.click();
      });
    }

    let rafId = 0;
    let last = performance.now();
    let lastUiSync = 0;
    let fpsFrames = 0;
    let fpsLast = last;
    const cycleSec = mode === 'ascii_heart' ? 24 : mode === 'ascii_letter' ? 20 : 14;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (isPlayingRef.current) {
        const next = Math.min(1, progressRef.current + dt / cycleSec);
        progressRef.current = next;
        // Throttle React state sync to ~15Hz so controls stay razor-responsive
        if (now - lastUiSync > 66 || next >= 1) {
          lastUiSync = now;
          onProgressChange?.(next);
        }
      }

      drawFrame(now / 1000, progressRef.current);

      fpsFrames++;
      if (now - fpsLast >= 1000) {
        onMetrics?.({
          fps: fpsFrames,
          particles: mode === 'ascii_heart' ? heartCells.length : cols * rows,
          cols,
          rows,
        });
        fpsFrames = 0;
        fpsLast = now;
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('deviceorientation', handleOrientation);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [
    mode,
    messageType,
    theme,
    photoUrl,
    recipientName,
    senderName,
    customNote,
    coreWords,
    tapestry,
    themeMeta.bgHex,
    themeMeta.accentHex,
    themeMeta.tint,
    themeMeta.stemTint,
    onCaptureReady,
    onFoley,
    onLog,
    onMetrics,
    onProgressChange,
  ]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{
        backgroundColor: mode === 'ascii_heart' && theme === 'default' ? '#050305' : themeMeta.bgHex,
        touchAction: 'none',
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
