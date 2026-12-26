'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import {
  ASCII_CORE_WORDS,
  ASCII_TAPESTRY_PHRASES,
  BLOOM_THEMES,
  LANG_TO_BCP47,
  MESSAGE_PRESETS,
  getPhaseFromProgress,
  type AsciiMode,
  type BloomPhase,
  type BloomTheme,
  type MessageType,
  type PhraseEntry,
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
  showLanguagesOverlay?: boolean;
  onCloseLanguagesOverlay?: () => void;
  className?: string;
}

// Fine crisp glyph ramp for art modes (NO blocky W/M/B noise)
const RAMP_FINE = ' ·:-+*#@';
// High-density ramp for photorealistic ASCII Portrait (eyes, lashes, lips)
const RAMP_PORTRAIT = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const CELL_ASPECT_ART = 1.48;
const CELL_ASPECT_PORTRAIT = 1.02; // ultra-tight grid, zero dead black gutters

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

function heartEq(x: number, y: number): number {
  return Math.pow(x * x + y * y - 1, 3) - x * x * y * y * y;
}

function rasterizePhrasePoints(lines: string[], cols: number, rows: number): { r: number; c: number; lum: number }[] {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  ctx.clearRect(0, 0, cols, rows);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxLen = Math.max(...lines.map((l) => l.length), 1);
  const fW = (cols * 0.84) / (maxLen * 0.58);
  const fH = (rows * 0.52) / Math.max(lines.length, 1);
  const fSize = Math.max(5, Math.min(fW, fH));
  ctx.font = `800 ${fSize}px "Inter", system-ui, sans-serif`;

  ctx.save();
  ctx.translate(cols / 2, rows * 0.46);
  ctx.scale(1, 1 / (CELL_ASPECT_ART * 0.68));
  lines.forEach((line, idx) => {
    const y = (idx - (lines.length - 1) / 2) * fSize * 1.18;
    ctx.fillText(line, 0, y);
  });
  ctx.restore();

  const img = ctx.getImageData(0, 0, cols, rows).data;
  const pts: { r: number; c: number; lum: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = img[(r * cols + c) * 4 + 3] / 255;
      if (a > 0.25) pts.push({ r, c, lum: a });
    }
  }
  return pts;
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
}

interface ScatteredPhrase {
  text: string;
  xNorm: number; // normalized inside heart [-1, 1]
  yNorm: number;
  depth: number; // 0.35..1.0
  delay: number;
  tilt: number;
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
        const ex = (nx - side * 0.41) / 0.3;
        const ey = (ny - 0.04) / 0.23;

        const browY = -0.35 + 0.14 * ex * ex + side * 0.04 * ex;
        const brow =
          Math.exp(-Math.pow((ey + 0.46 - browY * 1.4) / 0.17, 2)) *
          Math.exp(-Math.pow(ex / 1.16, 2));
        v += brow * 0.32;

        const upperLid = 0.56 * (1 - ex * ex);
        const lowerLid = -0.44 * (1 - ex * ex);
        if (Math.abs(ex) < 1.0 && ey < upperLid && ey > lowerLid) {
          const irisDist = Math.hypot(ex * 1.06, (ey - 0.02) * 1.24);
          if (irisDist < 0.43) {
            const ring = Math.exp(-Math.pow((irisDist - 0.35) / 0.08, 2));
            const catchlight = Math.exp(-Math.pow(Math.hypot(ex + 0.12, ey - 0.13) / 0.075, 2));
            v = Math.max(v, 0.28 + ring * 0.5 + catchlight * 0.96);
            if (irisDist < 0.17) v = Math.max(0.06, catchlight * 0.97);
          } else {
            const edgeFade = smoothstep(0, 0.25, Math.min(upperLid - ey, ey - lowerLid));
            v = Math.max(v, 0.44 + edgeFade * 0.28);
          }
        }

        if (Math.abs(ex) < 1.07) {
          const lashUpper = Math.exp(-Math.pow((ey - upperLid) / 0.1, 2));
          const lashLower = Math.exp(-Math.pow((ey - lowerLid) / 0.1, 2));
          v = Math.max(v, lashUpper * 0.94 + lashLower * 0.4);
          edge[idx] = Math.max(edge[idx], lashUpper * 0.85 + lashLower * 0.42);
        }

        v +=
          0.16 *
          Math.exp(-(Math.pow((nx - side * 0.43) / 0.38, 2) + Math.pow((ny - 0.58) / 0.28, 2)));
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

      const targetAspect = cols / (rows * CELL_ASPECT_PORTRAIT);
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

      sample.sort((a, b) => a - b);
      const lo = sample.length > 20 ? sample[Math.floor(sample.length * 0.05)] : 0;
      const hi = sample.length > 20 ? sample[Math.floor(sample.length * 0.98)] : 255;
      const span = Math.max(22, hi - lo);

      const baseLum = new Float32Array(cols * rows);
      for (let i = 0; i < cols * rows; i++) {
        baseLum[i] = Math.pow(clamp01((rawLum[i] - lo) / span), 0.85);
      }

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
          const mag = clamp01(Math.hypot(gx, gy) * 0.48);
          edge[i] = mag;
          lum[i] = clamp01(baseLum[i] + mag * 0.24);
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
  showLanguagesOverlay = false,
  onCloseLanguagesOverlay,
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
  const themeMeta = BLOOM_THEMES[theme];
  const coreWords = ASCII_CORE_WORDS[messageType];
  const tapestry = ASCII_TAPESTRY_PHRASES[messageType];
  const preset = MESSAGE_PRESETS[messageType];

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
        navigator.vibrate(currentPhase === 'finale' ? [18, 70, 24] : [12, 50, 12]);
      } catch {
        // Ignore
      }
    }
    lastPhaseRef.current = currentPhase;
  }, [currentPhase, onPhaseChange]);

  const handleSpeakPhrase = (entry: PhraseEntry) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(entry.text);
    utter.lang = LANG_TO_BCP47[entry.lang] ?? 'en-US';
    utter.rate = 0.88;
    utter.pitch = 1.02;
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

    // Offscreen half-resolution canvas for REAL additive bloom pass
    const bloomCanvas = document.createElement('canvas');
    const bctx = bloomCanvas.getContext('2d');

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let isMobile = width < 768;
    let dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    const isPortraitMode = mode === 'ascii_portrait';
    const cellAspect = isPortraitMode ? CELL_ASPECT_PORTRAIT : CELL_ASPECT_ART;

    let cols = 92;
    let rows = 46;
    let cellW = 10;
    let cellH = 15;
    let originX = 0;
    let originY = 0;
    let fontSize = 13;

    let phrasePts: { r: number; c: number; lum: number }[] = [];
    let heartCells: HeartCell[] = [];
    let particlePairs: ParticlePair[] = [];
    let scatteredPhrases: ScatteredPhrase[] = [];
    let stars: { x: number; y: number; phase: number; size: number }[] = [];
    let embers: { angle: number; speed: number; size: number; phase: number }[] = [];

    const pointer = { x: -9999, y: -9999, nx: 0, ny: 0 };
    const gyro = { x: 0, y: 0 };
    const shockwaves: Shockwave[] = [];

    const bgHex =
      mode === 'ascii_heart' ? (theme === 'default' ? '#050305' : themeMeta.bgHex) : themeMeta.bgHex;

    const heartStops: [[number, number, number], [number, number, number], [number, number, number]] =
      themeMeta.tint
        ? [hexToRgb(themeMeta.tint[0]), hexToRgb(themeMeta.tint[1]), hexToRgb(themeMeta.tint[2])]
        : [hexToRgb('#881337'), hexToRgb('#f43f5e'), hexToRgb('#fda4af')];

    const envStops: [[number, number, number], [number, number, number], [number, number, number]] =
      themeMeta.tint
        ? [hexToRgb(themeMeta.tint[0]), hexToRgb(themeMeta.tint[1]), hexToRgb(themeMeta.tint[2])]
        : [hexToRgb('#92400e'), hexToRgb('#eab308'), hexToRgb('#f5d08a')];

    const roseStops: [[number, number, number], [number, number, number], [number, number, number]] =
      themeMeta.tint
        ? [hexToRgb(themeMeta.tint[0]), hexToRgb(themeMeta.tint[1]), hexToRgb(themeMeta.tint[2])]
        : [hexToRgb('#450a1a'), hexToRgb('#e11d48'), hexToRgb('#fecdd3')];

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

      // Half-resolution bloom buffer
      bloomCanvas.width = Math.max(1, Math.floor(width * 0.5));
      bloomCanvas.height = Math.max(1, Math.floor(height * 0.5));

      if (isPortraitMode) {
        const targetCols = isMobile ? 128 : Math.min(220, Math.max(180, Math.floor(width / 5.2)));
        const availW = width * (isMobile ? 0.96 : 0.84);
        const availH = height * (isMobile ? 0.68 : 0.78);
        cellW = Math.max(3.0, availW / targetCols);
        cellH = cellW * cellAspect;
        cols = Math.max(88, Math.floor(availW / cellW));
        rows = Math.max(52, Math.min(126, Math.floor(availH / cellH)));
        fontSize = Math.max(5.5, cellH * 1.18);
      } else {
        const targetCols = isMobile ? 64 : 96;
        const availW = width * (isMobile ? 0.96 : 0.86);
        const availH = height * (isMobile ? 0.68 : 0.76);
        cellW = Math.max(5.0, Math.min(13, availW / targetCols));
        cellH = cellW * cellAspect;
        cols = Math.max(46, Math.floor(availW / cellW));
        rows = Math.max(28, Math.min(54, Math.floor(availH / cellH)));
        fontSize = Math.max(8.5, cellH * 0.92);
      }

      originX = (width - cols * cellW) / 2;
      originY = (height - rows * cellH) / 2 + (isMobile ? -height * 0.02 : height * 0.02);

      stars = Array.from({ length: isMobile ? 55 : 95 }, (_, i) => ({
        x: hash2(i, 1.3) * width,
        y: hash2(i, 7.9) * height,
        phase: hash2(i, 3.1) * Math.PI * 2,
        size: hash2(i, 5.7) > 0.78 ? 1.8 : 1.0,
      }));

      embers = Array.from({ length: 48 }, (_, i) => ({
        angle: (i / 48) * Math.PI * 2 + hash2(i, 2.2) * 0.45,
        speed: 45 + hash2(i, 5.1) * 165,
        size: 7 + (i % 3) * 3,
        phase: hash2(i, 9.7),
      }));

      if (mode === 'ascii_heart') {
        phrasePts = rasterizePhrasePoints(coreWords.intro, cols, rows);

        heartCells = [];
        for (let r = 0; r < rows; r++) {
          const y = 1.24 - (r / Math.max(1, rows - 1)) * 2.58;
          for (let c = 0; c < cols; c++) {
            const x = ((c / Math.max(1, cols - 1)) * 2 - 1) * 1.42;
            const eq = heartEq(x, y);
            if (eq <= 0) {
              const depth = clamp01(-eq * 1.35);
              // Volumetric upper-lobe specular highlight
              const spec = Math.exp(-((x + 0.36) * (x + 0.36) + (y - 0.56) * (y - 0.56)) * 3.8);
              const light = clamp01(0.26 + (-x * 0.25 + y * 0.36) * 0.38 + Math.sqrt(depth) * 0.44 + spec * 0.48);
              heartCells.push({ r, c, lum: light, normDist: clamp01(Math.hypot(x * 0.8, y * 0.8)) });
            }
          }
        }

        particlePairs = [];
        const total = Math.min(2000, Math.max(phrasePts.length, heartCells.length));
        for (let i = 0; i < total; i++) {
          const src = phrasePts.length > 0 ? phrasePts[i % phrasePts.length] : { r: rows / 2, c: cols / 2 };
          const dst = heartCells.length > 0 ? heartCells[(i * 7) % heartCells.length] : { r: rows / 2, c: cols / 2 };
          particlePairs.push({
            r0: src.r,
            c0: src.c,
            r1: dst.r,
            c1: dst.c,
            swirl: (hash2(i, 2.3) - 0.5) * 16,
            delay: hash2(i, 9.1) * 0.28,
          });
        }

        // Organically scatter all 32 multilingual phrases across the FULL interior heart volume
        // (leaving clean center pocket around (0, 0.08) for the hero phrase!)
        scatteredPhrases = [];
        let attempts = 0;
        let idx = 0;
        while (scatteredPhrases.length < tapestry.length && attempts < 1400) {
          attempts++;
          const rx = (hash2(attempts, 1.7) * 2 - 1) * 1.12;
          const ry = (hash2(attempts, 4.9) * 2 - 1) * 1.05;
          // Inside heart with comfortable padding
          if (heartEq(rx * 1.14, ry * 1.14) > -0.06) continue;
          // Keep clean breathing room around the center hero phrase
          if (Math.abs(rx) < 0.42 && ry > -0.14 && ry < 0.34) continue;
          // Avoid tight stacking onto same spot
          const tooClose = scatteredPhrases.some(
            (sp) => Math.hypot((sp.xNorm - rx) * 0.9, (sp.yNorm - ry) * 1.55) < 0.24
          );
          if (tooClose) continue;

          scatteredPhrases.push({
            text: tapestry[idx % tapestry.length],
            xNorm: rx,
            yNorm: ry,
            depth: 0.42 + hash2(attempts, 8.3) * 0.58,
            delay: (idx / tapestry.length) * 0.55,
            tilt: (hash2(attempts, 6.1) - 0.5) * 0.08,
          });
          idx++;
        }
      }

      if (isPortraitMode) {
        if (photoUrl) {
          void sampleImageToHighDensityAscii(photoUrl, cols, rows).then((grid) => {
            if (grid) {
              portraitCacheRef.current = grid;
              onLog?.(`ascii-portrait: ${grid.cols}×${grid.rows} (p5-p98 + Sobel)`);
            }
          });
        } else {
          portraitCacheRef.current = buildProceduralEyesGrid(cols, rows);
        }
      }
    };

    rebuildGrid();
    onLog?.(`studio: ${mode} (${cols}×${rows})`);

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

    const drawGlyph = (
      ch: string,
      px: number,
      py: number,
      color: string,
      alpha: number,
      nowSec: number
    ) => {
      if (alpha <= 0.03 || ch === ' ') return;
      let fx = px;
      let fy = py;

      if (pointer.x > -1000 && !isPortraitMode) {
        const dx = fx - pointer.x;
        const dy = fy - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 8500 && d2 > 1) {
          const d = Math.sqrt(d2);
          const push = (1 - d / 92) * 16;
          fx += (dx / d) * push;
          fy += (dy / d) * push;
        }
      }

      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        const age = nowSec - sw.born;
        if (age < 0 || age > 1.1) continue;
        const dx = fx - sw.x;
        const dy = fy - sw.y;
        const d = Math.hypot(dx, dy) + 0.001;
        const ring = Math.exp(-Math.pow((d - age * 340) / 36, 2)) * (1 - age / 1.1);
        if (ring > 0.05) {
          fx += (dx / d) * ring * 14;
          fy += (dy / d) * ring * 14;
        }
      }

      ctx.globalAlpha = clamp01(alpha);
      ctx.fillStyle = color;
      ctx.fillText(ch, fx, fy);
    };

    const drawFrame = (timeSec: number, p: number) => {
      const energy = getAudioEnergyRef.current?.() ?? 0;
      const beat = heartbeatPulse(timeSec, 72) + energy * 0.45;

      // Procedural micro-foley triggers
      if (mode === 'ascii_letter') {
        if (p >= 0.3 && p < 0.34 && lastFoleyRef.current !== 'letter_open') {
          lastFoleyRef.current = 'letter_open';
          onFoley?.('paper_rustle');
          onFoley?.('seal_shatter');
        } else if (p >= 0.56 && p < 0.6 && lastFoleyRef.current !== 'letter_bloom') {
          lastFoleyRef.current = 'letter_bloom';
          onFoley?.('bloom_shimmer');
        } else if (p < 0.1) {
          lastFoleyRef.current = '';
        }
      } else if (mode === 'ascii_heart') {
        if (p >= 0.42 && p < 0.46 && lastFoleyRef.current !== 'heart_bloom') {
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

      // LAYER 1: Soft radial ambient halo
      const haloColor =
        mode === 'ascii_letter' && p < 0.55
          ? '#eab308'
          : themeMeta.accentHex;
      const halo = ctx.createRadialGradient(
        width / 2,
        height / 2,
        12,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.52
      );
      halo.addColorStop(0, `${haloColor}${energy > 0.1 ? '28' : '1a'}`);
      halo.addColorStop(0.55, `${haloColor}08`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      if (mode !== 'ascii_heart') {
        for (const s of stars) {
          ctx.globalAlpha = 0.14 + 0.42 * (0.5 + 0.5 * Math.sin(timeSec * 1.4 + s.phase));
          ctx.fillStyle = '#fff';
          ctx.fillRect(s.x, s.y, s.size, s.size);
        }
        ctx.globalAlpha = 1;
      }

      // LAYER 2: Crisp monospace glyphs
      ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // ================================================================
      // MODE A: LETTER -> LAYERED BOTANICAL ROSE
      // ================================================================
      if (mode === 'ascii_letter') {
        const cx = width / 2;
        const envW = Math.min(width * (isMobile ? 0.8 : 0.48), 440);
        const envH = envW * 0.62;
        const envTop = height * 0.54 - envH * 0.5 + Math.sin(timeSec * 1.4) * 4;
        const envBot = envTop + envH;
        const envLeft = cx - envW / 2;
        const envRight = cx + envW / 2;

        // 0–55%: Fine-dot champagne-gold envelope + hinged flap + crimson heart wax seal
        if (p < 0.6) {
          const openU = smoothstep(0.3, 0.52, p);
          const fadeOut = p > 0.53 ? 1 - smoothstep(0.53, 0.6, p) : 1;
          const flapAngle = openU * Math.PI * 0.92;
          const flapTipY = envTop + envH * 0.54 * Math.cos(flapAngle);

          // Fine dotted border & diagonal crease geometry
          const dotStep = Math.max(11, envW / 32);
          const drawDottedLine = (
            x1: number,
            y1: number,
            x2: number,
            y2: number,
            col: string,
            alpha: number,
            ch = '·'
          ) => {
            const len = Math.hypot(x2 - x1, y2 - y1);
            const steps = Math.max(4, Math.floor(len / dotStep));
            for (let i = 0; i <= steps; i++) {
              const t = i / steps;
              drawGlyph(ch, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, col, alpha, timeSec);
            }
          };

          // Subtle envelope interior shimmer fill
          for (let y = envTop + 8; y < envBot - 6; y += dotStep * 1.35) {
            for (let x = envLeft + 8; x < envRight - 6; x += dotStep * 1.35) {
              const rnd = hash2(y, x);
              const l = 0.14 + 0.12 * ((y - envTop) / envH);
              if (rnd > 0.35) {
                drawGlyph('·', x, y, '#eab308', fadeOut * l * 0.9, timeSec);
              }
            }
          }

          // Envelope outer crisp borders
          drawDottedLine(envLeft, envTop, envRight, envTop, '#f5d08a', fadeOut * 0.92, '-');
          drawDottedLine(envLeft, envBot, envRight, envBot, '#eab308', fadeOut * 0.88, '-');
          drawDottedLine(envLeft, envTop, envLeft, envBot, '#f5d08a', fadeOut * 0.88, ':');
          drawDottedLine(envRight, envTop, envRight, envBot, '#f5d08a', fadeOut * 0.88, ':');

          // Interior diagonal V-pocket lines
          drawDottedLine(envLeft, envBot, cx, envTop + envH * 0.48, '#d97706', fadeOut * 0.55, '·');
          drawDottedLine(envRight, envBot, cx, envTop + envH * 0.48, '#d97706', fadeOut * 0.55, '·');

          // Hinged top flap
          drawDottedLine(envLeft, envTop, cx, flapTipY, '#fde68a', fadeOut * 0.95, '+');
          drawDottedLine(envRight, envTop, cx, flapTipY, '#fde68a', fadeOut * 0.95, '+');

          // Smooth glowing crimson wax heart seal (clean heart SDF, NO boxy blocks)
          if (openU < 0.25) {
            const sealAlpha = fadeOut * (1 - smoothstep(0.12, 0.25, openU));
            const sealR = Math.min(24, envW * 0.068) * (1 + beat * 0.08);
            const sealCy = flapTipY;
            for (let dy = -sealR; dy <= sealR; dy += 5.5) {
              for (let dx = -sealR * 1.15; dx <= sealR * 1.15; dx += 5.5) {
                const hx = dx / sealR;
                const hy = -dy / sealR;
                const eq = heartEq(hx, hy);
                if (eq <= 0) {
                  const spec = Math.exp(-((hx + 0.3) * (hx + 0.3) + (hy - 0.35) * (hy - 0.35)) * 4.5);
                  const col = spec > 0.38 ? '#fecdd3' : eq > -0.25 ? '#fb7185' : '#e11d48';
                  drawGlyph(spec > 0.4 ? '*' : '·', cx + dx, sealCy + dy, col, sealAlpha * 0.95, timeSec);
                }
              }
            }
          }

          // Wax seal ember shatter burst
          if (openU >= 0.12 && openU < 0.85) {
            const burstU = clamp01((openU - 0.12) / 0.73);
            const sy = envTop + envH * 0.45;
            for (const em of embers) {
              const dist = em.speed * burstU;
              const ex = cx + Math.cos(em.angle) * dist;
              const ey = sy + Math.sin(em.angle) * dist * 0.75 + burstU * burstU * 52;
              drawGlyph(
                em.phase > 0.6 ? '*' : '·',
                ex,
                ey,
                em.phase > 0.45 ? '#fb7185' : '#fde68a',
                (1 - burstU) * fadeOut * 0.9,
                timeSec
              );
            }
          }
        }

        // 55–100%: UNMISTAKABLE 6-WHORL BOTANICAL ROSE + S-CURVED STEM + VEINED LEAVES
        if (p >= 0.52) {
          const bloomU = smoothstep(0.52, 0.74, p);
          const headCx = width / 2;
          const headCy = height * (isMobile ? 0.39 : 0.41);
          const maxR = Math.min(width * (isMobile ? 0.32 : 0.19), height * 0.24) * (0.58 + 0.42 * bloomU);

          // Graceful S-curved green stem (multi-strand organic curve — NEVER a straight | pipe)
          const stemLen = height * (isMobile ? 0.29 : 0.34) * smoothstep(0.54, 0.72, p);
          const stemSteps = Math.max(24, Math.floor(stemLen / 6));
          for (let i = 0; i <= stemSteps; i++) {
            const t = i / Math.max(1, stemSteps);
            const sy = headCy + maxR * 0.72 + t * stemLen;
            const sway = Math.sin(t * Math.PI * 1.15) * (maxR * 0.28) + Math.sin(timeSec * 0.9 + t * 2) * 3;
            const sx = headCx + sway;
            drawGlyph('#', sx, sy, `rgb(${stemRgb[0]},${stemRgb[1]},${stemRgb[2]})`, bloomU * 0.9, timeSec);
            drawGlyph('·', sx - 4, sy, `rgb(${Math.round(stemRgb[0] * 0.6)},${Math.round(stemRgb[1] * 0.7)},${Math.round(stemRgb[2] * 0.6)})`, bloomU * 0.65, timeSec);
            drawGlyph('·', sx + 4, sy, `rgb(${Math.round(stemRgb[0] * 0.8)},${stemRgb[1]},${Math.round(stemRgb[2] * 0.8)})`, bloomU * 0.55, timeSec);
          }

          // Two pointed, curved, veined emerald leaves attached along the S-curve stem
          const drawLeaf = (attachT: number, side: number) => {
            const ly0 = headCy + maxR * 0.72 + attachT * stemLen;
            const lx0 = headCx + Math.sin(attachT * Math.PI * 1.15) * (maxR * 0.28);
            const leafLen = maxR * 0.78 * smoothstep(0.6, 0.78, p);
            if (leafLen < 8) return;
            for (let u = 0; u <= 1; u += 0.045) {
              const halfW = Math.sin(Math.pow(u, 0.78) * Math.PI) * (leafLen * 0.34);
              const curveX = lx0 + side * u * leafLen;
              const curveY = ly0 - Math.sin(u * Math.PI * 0.7) * leafLen * 0.28 + u * leafLen * 0.14;
              // Midrib vein
              drawGlyph('-', curveX, curveY, '#86efac', bloomU * 0.85, timeSec);
              // Leaf blade + bright rim edge
              const stepsV = Math.max(1, Math.floor(halfW / 6));
              for (let vi = 1; vi <= stepsV; vi++) {
                const vf = vi / stepsV;
                const isRim = vf > 0.82;
                const col = isRim ? '#86efac' : '#22c55e';
                drawGlyph(isRim ? '*' : '·', curveX, curveY - vf * halfW, col, bloomU * (isRim ? 0.85 : 0.45), timeSec);
                drawGlyph(isRim ? '*' : '·', curveX, curveY + vf * halfW, col, bloomU * (isRim ? 0.85 : 0.45), timeSec);
              }
            }
          };
          drawLeaf(0.32, -1);
          drawLeaf(0.58, 1);

          // 6 concentric overlapping polar petal whorls: edge(θ) = r[k] * (1 + 0.14 * cos(m[k] * θ + phase[k]))
          const whorls = 6;
          const lobesArr = [5, 5, 6, 6, 7, 8];
          const phaseArr = [0.2, 0.85, 1.5, 2.2, 2.8, 3.4];

          // Draw outer-to-inner with dark crimson crease shadows between whorls & bright coral-pink rim highlights!
          for (let k = whorls - 1; k >= 0; k--) {
            const layerR = maxR * (0.28 + (k / (whorls - 1)) * 0.78);
            const m = lobesArr[k];
            const ph = phaseArr[k] + Math.sin(timeSec * 0.45 + k * 0.3) * 0.05;
            const breathe = 1 + beat * 0.025;

            const thetaSteps = Math.max(72, Math.floor(layerR * 1.15));
            for (let ti = 0; ti < thetaSteps; ti++) {
              const theta = (ti / thetaSteps) * Math.PI * 2;
              const edgeR = layerR * (1 + 0.14 * Math.cos(m * theta + ph)) * breathe;
              // Spiral inner bud fold twist
              const twist = (1 - k / whorls) * 0.45;
              const pxOuter = headCx + Math.cos(theta + twist) * edgeR;
              const pyOuter = headCy + Math.sin(theta + twist) * edgeR * 0.88;

              // Fill gradient from deep crimson crease shadow -> velvety crimson -> glowing coral rim highlight
              const radialSamples = k === 0 ? 5 : 4;
              for (let ri = 0; ri < radialSamples; ri++) {
                const rf = 0.62 + (ri / (radialSamples - 1)) * 0.38;
                const px = headCx + Math.cos(theta + twist) * edgeR * rf;
                const py = headCy + Math.sin(theta + twist) * edgeR * rf * 0.88;
                const isRim = ri === radialSamples - 1;
                const isCrease = ri === 0;
                const rgb = isRim
                  ? mixRgb(roseStops[2], [255, 241, 242], 0.35 + beat * 0.2)
                  : isCrease
                    ? roseStops[0]
                    : samplePalette(roseStops, rf * 0.85);
                const ch = isRim ? '*' : isCrease ? ':' : '+';
                const alpha = bloomU * (isRim ? 0.96 : isCrease ? 0.72 : 0.78);
                drawGlyph(ch, px, py, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, alpha, timeSec);
              }

              // Extra luminous coral tip point on outer petal lip
              drawGlyph(
                '#',
                pxOuter,
                pyOuter,
                `rgb(${roseStops[2][0]},${roseStops[2][1]},${roseStops[2][2]})`,
                bloomU * (0.9 + beat * 0.1),
                timeSec
              );
            }
          }

          // Tight spiral inner bud heart dot
          drawGlyph('#', headCx, headCy, '#fff1f2', bloomU * (0.95 + beat * 0.05), timeSec);

          // Subtle drifting red embers around the rose
          for (let i = 0; i < (isMobile ? 16 : 26); i++) {
            const ex = headCx + (hash2(i, 4.4) - 0.5) * maxR * 3.4 + Math.sin(timeSec * 0.9 + i) * 14;
            const ey =
              headCy + maxR * 1.4 - ((timeSec * (26 + hash2(i, 7.1) * 28) + i * 48) % (height * 0.65));
            drawGlyph(
              i % 3 === 0 ? '*' : '·',
              ex,
              ey,
              i % 2 === 0 ? '#fda4af' : '#f43f5e',
              bloomU * 0.62 * (0.4 + 0.6 * Math.sin(timeSec * 2 + i)),
              timeSec
            );
          }
        }
      }

      // ================================================================
      // MODE B: HEART MORPH (Dynamic Hero Phrase + Comet Trails + Organic 32-Lang Fill)
      // ================================================================
      else if (mode === 'ascii_heart') {
        const cx = width / 2;
        const cy = height * 0.48;
        const heartScaleX = Math.min(width * (isMobile ? 0.42 : 0.28), 340);
        const heartScaleY = Math.min(height * 0.31, heartScaleX * 0.92);

        // Act 1 (0–22%): Dynamic selected hero phrase decoding with light sweep
        if (p < 0.26) {
          const u = clamp01(p / 0.22);
          const fadeOut = p > 0.21 ? 1 - smoothstep(0.21, 0.26, p) : 1;
          const sweepX = ((timeSec * 0.6) % 1.6) - 0.2;
          for (let i = 0; i < phrasePts.length; i++) {
            const pt = phrasePts[i];
            const colRatio = pt.c / Math.max(1, cols - 1);
            const rnd = hash2(pt.r, pt.c);
            const decode = smoothstep(0, 1, u * 2.5 - colRatio * 0.6 - rnd * 0.3);
            if (decode < 0.05) continue;
            const sweep = Math.exp(-Math.pow((colRatio - sweepX) / 0.09, 2));
            const rgb = mixRgb(samplePalette(heartStops, pt.r / rows), [255, 241, 242], sweep * 0.7);
            const px = originX + (pt.c + 0.5) * cellW;
            const py = originY + (pt.r + 0.5) * cellH;
            drawGlyph(
              sweep > 0.45 ? '#' : decode > 0.8 ? '*' : ':',
              px,
              py,
              `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
              decode * fadeOut,
              timeSec
            );
          }
        }

        // Act 2 (22–45%): 4-step fading comet trails flying into volumetric crimson heart
        if (p >= 0.2 && p < 0.48) {
          const u = clamp01((p - 0.2) / 0.25);
          const fadeOut = p > 0.43 ? 1 - smoothstep(0.43, 0.48, p) : 1;
          for (let i = 0; i < particlePairs.length; i++) {
            const pt = particlePairs[i];
            for (const lag of [0.14, 0.09, 0.045, 0]) {
              const e = smoothstep(0, 1, (u - lag - pt.delay * 0.6) / 0.62);
              const dr = pt.r1 - pt.r0;
              const dc = pt.c1 - pt.c0;
              const norm = Math.hypot(dc, dr * 2) + 0.001;
              const side = pt.swirl * Math.sin(Math.PI * e);
              const rr = pt.r0 + dr * e + (dc / norm) * side * 0.35;
              const cc = pt.c0 + dc * e - (dr / norm) * side * 0.7;
              const rgb = samplePalette(heartStops, e * 0.75 + hash2(i, 3.3) * 0.25);
              const px = originX + (cc + 0.5) * cellW;
              const py = originY + (rr + 0.5) * cellH;
              drawGlyph(
                lag === 0 ? '*' : lag < 0.08 ? '+' : '·',
                px,
                py,
                `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
                (1 - lag * 5.2) * fadeOut * 0.92,
                timeSec
              );
            }
          }
        }

        // Act 3 (45–100%): Volumetric 3D-shaded crimson heart + organic interior 32-lang tapestry
        if (p >= 0.4) {
          const heartIn = smoothstep(0.4, 0.5, p);
          const textIn = smoothstep(0.46, 0.82, p);
          const scaleBeat = 1 + beat * 0.04;
          const centerR = rows * 0.49;
          const centerC = cols * 0.5;
          const waveDist = (timeSec * 0.48) % 1.45;

          for (let i = 0; i < heartCells.length; i++) {
            const cell = heartCells[i];
            const rr = centerR + (cell.r - centerR) * scaleBeat;
            const cc = centerC + (cell.c - centerC) * scaleBeat;
            const wave = Math.exp(-Math.pow((cell.normDist - waveDist) / 0.15, 2)) * 0.25 * textIn;
            const lum = clamp01(cell.lum * (0.76 + beat * 0.14) + wave);
            const ch = RAMP_FINE[Math.min(RAMP_FINE.length - 1, Math.floor(lum * (RAMP_FINE.length - 1)))];
            const rgb = mixRgb(samplePalette(heartStops, lum), [255, 241, 242], wave * 0.6);
            drawGlyph(
              ch,
              originX + (cc + 0.5) * cellW,
              originY + (rr + 0.5) * cellH,
              `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
              heartIn * (0.3 + lum * 0.5),
              timeSec
            );
          }

          // Organically scattered 32 multilingual phrases across the FULL heart interior
          if (textIn > 0.02) {
            ctx.save();
            ctx.textAlign = 'center';
            for (const sp of scatteredPhrases) {
              const appear = smoothstep(sp.delay, sp.delay + 0.22, textIn);
              if (appear <= 0.02) continue;
              const px = cx + sp.xNorm * heartScaleX * scaleBeat;
              const py = cy - sp.yNorm * heartScaleY * scaleBeat;
              const fSz = Math.max(9, (isMobile ? 9.5 : 11.5) * (0.78 + sp.depth * 0.35));
              ctx.save();
              ctx.translate(px, py);
              ctx.rotate(sp.tilt);
              ctx.font = `${sp.depth > 0.72 ? 600 : 400} ${fSz}px "Inter", system-ui, sans-serif`;
              ctx.globalAlpha = appear * (0.4 + sp.depth * 0.55);
              ctx.fillStyle = sp.depth > 0.75 ? '#fff1f2' : '#fda4af';
              ctx.fillText(sp.text, 0, 0);
              ctx.restore();
            }
            ctx.restore();
            ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
          }
        }
      }

      // ================================================================
      // MODE C: HIGH-DENSITY TIGHT-PACKED ASCII PORTRAIT (180–220 cols + Sobel)
      // ================================================================
      else if (mode === 'ascii_portrait') {
        const grid = portraitCacheRef.current;
        if (grid && grid.cols === cols && grid.rows === rows) {
          const reveal = smoothstep(0.0, 0.32, p);
          const scanRow = ((timeSec * 13) % (rows + 18)) - 9;
          const parX = (pointer.nx * 0.5 + gyro.x) * 10;
          const parY = (pointer.ny * 0.35 + gyro.y) * 8;

          for (let r = 0; r < rows; r++) {
            const scanGlow = Math.exp(-Math.pow((r - scanRow) / 4.2, 2)) * 0.14;
            for (let c = 0; c < cols; c++) {
              const idx = r * cols + c;
              const targetLum = grid.lum[idx];
              const edgeBoost = grid.edge[idx];
              const rnd = hash2(r, c);
              const lock = smoothstep(0, 1, reveal * 1.9 - rnd * 0.7);
              if (lock < 0.05) continue;

              const lum = clamp01(targetLum * (0.95 + scanGlow + energy * 0.1) + edgeBoost * 0.09);
              if (lum < 0.04) continue;

              const ch = RAMP_PORTRAIT[Math.min(RAMP_PORTRAIT.length - 1, Math.floor(lum * (RAMP_PORTRAIT.length - 1)))];
              let color: string;
              if (photoUrl) {
                const sr = grid.rgb[idx * 3];
                const sg = grid.rgb[idx * 3 + 1];
                const sb = grid.rgb[idx * 3 + 2];
                const mono = Math.round(135 + lum * 120);
                color = `rgb(${Math.round(mono * 0.62 + sr * 0.38)},${Math.round(mono * 0.62 + sg * 0.38)},${Math.round(mono * 0.62 + sb * 0.38)})`;
              } else {
                const v = Math.round(150 + lum * 105);
                color = `rgb(${v},${v},${Math.min(255, v + 4)})`;
              }

              const depth = (lum - 0.35) * 0.55;
              drawGlyph(
                ch,
                originX + (c + 0.5) * cellW + parX * depth,
                originY + (r + 0.5) * cellH + parY * depth,
                color,
                lock * (0.48 + lum * 0.52),
                timeSec
              );
            }
          }
        }
      }

      // LAYER 3: Real additive bloom pass via half-resolution blurred offscreen canvas
      if (bctx && !isPortraitMode && bloomCanvas.width > 0 && bloomCanvas.height > 0) {
        bctx.clearRect(0, 0, bloomCanvas.width, bloomCanvas.height);
        bctx.filter = 'blur(7px)';
        bctx.drawImage(canvas, 0, 0, bloomCanvas.width, bloomCanvas.height);
        bctx.filter = 'none';

        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = mode === 'ascii_letter' ? 0.34 : 0.32;
        ctx.drawImage(bloomCanvas, 0, 0, width, height);
        ctx.globalCompositeOperation = 'source-over';
      }

      // Soft filmic vignette
      const vig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.34,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.78
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.44)');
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
          octx.fillStyle = 'rgba(255,255,255,0.6)';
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
    const cycleSec = mode === 'ascii_letter' ? 22 : mode === 'ascii_heart' ? 24 : 14;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (isPlayingRef.current) {
        const next = Math.min(1, progressRef.current + dt / cycleSec);
        progressRef.current = next;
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

  // Foreground note/name readability flags
  const showLetterCard = mode === 'ascii_letter' && progress >= 0.3 && progress < 0.57;
  const showHeartHero = mode === 'ascii_heart' && progress >= 0.45;
  const noteBody = customNote?.trim() || coreWords.letterFallback;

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

      {/* CRITICAL FIX: Front-facing foreground header — Names ALWAYS visible on frame 1! */}
      {(recipientName || senderName) && !showLetterCard && (
        <div className="pointer-events-none absolute top-[max(4rem,calc(env(safe-area-inset-top)+3.25rem))] inset-x-4 z-10 flex justify-center">
          <div className="rounded-full border border-white/10 bg-[#0c0c10]/65 backdrop-blur-md px-4 py-1 text-[11px] font-mono uppercase tracking-[0.2em] text-white/85 shadow-lg">
            {recipientName ? `For ${recipientName}` : ''}
            {recipientName && senderName ? ' · ' : ''}
            {senderName ? `From ${senderName}` : ''}
          </div>
        </div>
      )}

      {/* Mode A: Opaque Dark-Parchment Rising Note Card (ZERO envelope bleed-through!) */}
      {showLetterCard && (
        <div className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-[62%] z-20 flex justify-center transition-all duration-500">
          <div className="w-full max-w-sm rounded-2xl border border-[#f5d08a]/40 bg-[#181216]/[0.96] px-6 py-5 text-center shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
            {recipientName && (
              <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#f5d08a]/80 mb-2">
                For {recipientName}
              </p>
            )}
            <p
              className="text-lg sm:text-xl text-[#fffbeb] italic leading-relaxed"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              “{noteBody}”
            </p>
            {senderName && (
              <p className="mt-3 text-[11px] font-mono uppercase tracking-[0.18em] text-[#f5d08a]/70">
                — {senderName}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Mode B: Dynamic Heart Center Hero Phrase (generous margin, NO harsh white stripe!) */}
      {showHeartHero && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="rounded-full bg-[#090407]/75 backdrop-blur-sm border border-rose-300/20 px-6 py-2.5 shadow-[0_0_40px_rgba(244,63,94,0.35)]">
            <p
              className="text-xl sm:text-3xl italic tracking-wide text-[#fff1f2]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {coreWords.heroLine}
            </p>
          </div>
        </div>
      )}

      {/* Subtle Foreground Custom Note Footer for Portrait & Rose Finale */}
      {!showLetterCard && customNote?.trim() && (mode !== 'ascii_heart' || progress >= 0.85) && (
        <div className="pointer-events-none absolute inset-x-4 bottom-24 z-10 flex justify-center">
          <p
            className="max-w-md rounded-xl border border-white/10 bg-[#0c0c10]/72 backdrop-blur-md px-4 py-2 text-center text-sm sm:text-base italic text-white/90 shadow-lg"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            “{customNote.trim()}”
          </p>
        </div>
      )}

      {/* Closable "Tap to listen · 32 Languages" Overlay (with explicit X close button!) */}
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
                    <p className="text-[10px] font-mono text-white/45 mt-0.5 truncate">
                      {item.lang}
                    </p>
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
