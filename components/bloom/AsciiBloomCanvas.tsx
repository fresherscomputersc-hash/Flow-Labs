'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Volume2, X } from 'lucide-react';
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
  onRequestPhoto?: () => void;
  showLanguagesOverlay?: boolean;
  onCloseLanguagesOverlay?: () => void;
  className?: string;
}

const RAMP = ' ·:;=+*#';
const PORTRAIT_RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const PAPER = '#eed8bb';
const PETALS = ['#643346', '#985266', '#cf7c88', '#efabb1'];
const SERIF = '"Playfair Display", Georgia, serif';
const MONO = '"JetBrains Mono", ui-monospace, monospace';
const TAU = Math.PI * 2;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
function ease(a: number, b: number, n: number) {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function noise(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function heart(x: number, y: number) {
  return (x * x + y * y - 1) ** 3 - x * x * y ** 3;
}

function glyph(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, alpha = 1) {
  if (alpha <= 0.018 || text === ' ') return;
  ctx.globalAlpha = clamp(alpha);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawEnvelope(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, progress: number) {
  const alpha = 1 - ease(0.34, 0.49, progress);
  if (alpha < 0.02) return 0;
  const h = width * 0.58;
  const left = x - width / 2;
  const top = y - h / 2;
  const opened = ease(0.21, 0.39, progress);
  const tip = top + h * (0.58 - opened * 0.99);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.15;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#291a22';
  ctx.fillRect(left, top, width, h);

  const flap = () => {
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(x, tip);
    ctx.lineTo(left + width, top);
    ctx.closePath();
    ctx.fillStyle = '#37242c';
    ctx.fill();
    ctx.strokeStyle = '#d8b79b';
    ctx.stroke();
  };
  if (opened >= 0.58) flap();

  const paperIn = ease(0.29, 0.39, progress);
  if (paperIn > 0.01) {
    const sheetW = width * 0.67;
    const sheetX = x - sheetW / 2;
    const sheetY = top + h * (0.53 - paperIn * 0.80);
    ctx.fillStyle = '#d2b69d';
    ctx.fillRect(sheetX, sheetY, sheetW, h * 0.55);
    ctx.strokeStyle = '#896c65';
    ctx.beginPath();
    ctx.moveTo(sheetX + sheetW * 0.16, sheetY + h * 0.15);
    ctx.lineTo(sheetX + sheetW * 0.62, sheetY + h * 0.15);
    ctx.moveTo(sheetX + sheetW * 0.16, sheetY + h * 0.25);
    ctx.lineTo(sheetX + sheetW * 0.8, sheetY + h * 0.25);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(x, top + h * 0.72);
  ctx.lineTo(left + width, top);
  ctx.lineTo(left + width, top + h);
  ctx.lineTo(left, top + h);
  ctx.closePath();
  ctx.fillStyle = '#2c1b24';
  ctx.fill();
  ctx.strokeStyle = '#b99483';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(left + width * 0.026, top + h * 0.96);
  ctx.lineTo(x, top + h * 0.47);
  ctx.lineTo(left + width * 0.974, top + h * 0.96);
  ctx.strokeStyle = '#78555a';
  ctx.stroke();
  if (opened < 0.58) flap();
  ctx.font = `${Math.max(7, width * 0.033)}px ${MONO}`;
  for (let i = 0; i < 15; i++) {
    const markX = left + width * (0.09 + i * 0.0586);
    glyph(ctx, i === 7 ? '+' : '·', markX, top + h * 0.88, PAPER, alpha * 0.45);
  }
  ctx.globalAlpha = alpha;
  if (opened < 0.62) {
    const seal = Math.max(7, width * 0.061);
    ctx.globalAlpha = alpha * (1 - ease(0.19, 0.62, opened));
    ctx.beginPath();
    ctx.arc(x, tip + seal * 0.09, seal, 0, TAU);
    ctx.fillStyle = '#a65766';
    ctx.fill();
    ctx.strokeStyle = '#cf8791';
    ctx.stroke();
    ctx.font = `${seal * 1.1}px Georgia, serif`;
    ctx.fillStyle = '#f5d2c6';
    ctx.fillText('♥', x, tip + seal * 0.15);
  }
  ctx.restore();
  return 28;
}

function drawRose(
  ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, stemLength: number,
  progress: number, time: number, petalInk: string[], stemInk: string,
) {
  const emerge = ease(0.37, 0.48, progress);
  if (emerge < 0.02) return 0;
  const opening = ease(0.46, 0.76, progress);
  const r = radius * (0.34 + 0.66 * opening);
  const stem = stemLength * ease(0.4, 0.73, progress);
  const size = Math.max(7, Math.min(12, radius * 0.105));
  const sway = Math.sin(time * 0.7) * radius * 0.018;
  ctx.font = `${size}px ${MONO}`;
  const stalk = (t: number) => ({
    x: x + sway * (1 - t) + Math.sin(t * Math.PI * 1.32) * radius * 0.15,
    y: y + r * 0.48 + t * stem,
  });
  let count = 0;
  const stems = Math.ceil(stem / (size * 0.67));
  for (let i = 0; i <= stems; i++) {
    const point = stalk(i / Math.max(1, stems));
    glyph(ctx, i % 4 ? ':' : '|', point.x, point.y, stemInk, emerge * 0.76);
    count++;
  }
  for (const [t, side, len] of [[0.38, -1, 0.82], [0.68, 1, 0.67]]) {
    const base = stalk(t);
    const leaf = radius * len * ease(0.51, 0.74, progress);
    const steps = Math.floor(leaf / (size * 0.7));
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      const lx = base.x + u * side * leaf;
      const ly = base.y - u * leaf * 0.35 - Math.sin(u * Math.PI) * leaf * 0.14;
      const span = Math.sin(u * Math.PI) * leaf * 0.2;
      glyph(ctx, side < 0 ? '\\' : '/', lx, ly, stemInk, emerge * 0.9);
      glyph(ctx, '·', lx, ly - span, stemInk, emerge * 0.72);
      glyph(ctx, '·', lx, ly + span, stemInk, emerge * 0.62);
      count += 3;
    }
  }

  const layers = [
    { reach: 1, folds: 5, tilt: 0.7, y: 0.70 },
    { reach: 0.77, folds: 4, tilt: 1.2, y: 0.64 },
    { reach: 0.54, folds: 3, tilt: 2.5, y: 0.72 },
    { reach: 0.31, folds: 2, tilt: 0.8, y: 0.86 },
  ];
  ctx.textAlign = 'center';
  for (const [layerIndex, layer] of layers.entries()) {
    const edge = r * layer.reach;
    const n = Math.max(13, Math.ceil(TAU * edge / (size * 0.68)));
    for (let i = 0; i < n; i++) {
      const angle = i / n * TAU;
      const wave = Math.cos(angle * layer.folds + layer.tilt);
      const fold = (wave + 1) / 2;
      const a = angle + layer.tilt;
      const shape = edge * (0.9 + 0.13 * wave + 0.075 * Math.sin(angle * 2 + layerIndex));
      const px = Math.cos(a) * shape;
      const py = Math.sin(a) * shape * layer.y - radius * layerIndex * 0.056;
      const isLight = Math.sin(a + 0.85) < 0.18;
      const mark = isLight && fold > 0.52 ? '*' : fold > 0.5 ? '+' : ':';
      glyph(ctx, mark, x + sway + px, y + py, petalInk[isLight ? 3 : 2], emerge * (0.55 + fold * 0.35));
      if (i % 2 === 0 && edge > size * 1.8) {
        glyph(ctx, fold > 0.42 ? ':' : '·', x + sway + px * 0.81, y + py * 0.81 + size * 0.33, petalInk[isLight ? 2 : 1], emerge * 0.58);
        count++;
      }
      count++;
    }
  }
  glyph(ctx, '@', x + sway, y - r * 0.16, petalInk[3], emerge * 0.84);
  return count + 1;
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, progress: number, time: number, tint: string, phrases: string[]) {
  const step = Math.max(4.5, Math.min(9.5, scale / 20));
  const extent = scale * 1.16;
  const shape = ease(0.12, 0.48, progress);
  ctx.font = `${step * 1.35}px ${MONO}`;
  let count = 0;
  for (let py = -extent, row = 0; py <= extent; py += step * 1.24, row++) {
    for (let px = -extent, col = 0; px <= extent; px += step, col++) {
      const nx = px / scale;
      const ny = 0.12 - py / scale;
      const eq = heart(nx, ny);
      if (eq > 0) continue;
      const edge = eq > -0.11;
      const rnd = noise(row, col);
      if (rnd < (edge ? 0.11 : 0.35 - shape * 0.15)) continue;
      const lit = clamp(0.45 + (ny - nx) * 0.22 + rnd * 0.24);
      const character = RAMP[Math.floor(lit * (RAMP.length - 1))];
      const shimmer = 1 + Math.sin(time * 0.88 + nx * 3) * 0.04;
      const alpha = edge ? 0.54 + shape * 0.22 : 0.08 + shape * (0.13 + lit * 0.57);
      glyph(ctx, character, x + px * shimmer, y + py * shimmer, lit > 0.65 ? tint : PETALS[2], alpha);
      count++;
    }
  }
  const wordsIn = ease(0.58, 0.84, progress);
  if (wordsIn > 0.02 && scale > 72) {
    const fragments = [[-0.53, -0.3], [0.54, -0.23], [0, 0.23]];
    ctx.font = `${Math.max(9, Math.min(14, scale * 0.087))}px ${SERIF}`;
    ctx.fillStyle = PAPER;
    ctx.globalAlpha = wordsIn * 0.67;
    fragments.forEach(([dx, dy], i) => {
      const entry = phrases[i + 1];
      if (entry) ctx.fillText(entry, x + dx * scale, y + dy * scale, scale * 0.66);
    });
  }
  return { cols: Math.round(extent * 2 / step), rows: Math.round(extent * 2 / (step * 1.24)), particles: count };
}

function preparePortrait(img: HTMLImageElement, cols: number, rows: number) {
  const offscreen = document.createElement('canvas');
  offscreen.width = cols;
  offscreen.height = rows;
  const context = offscreen.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  const height = Math.min(img.naturalHeight, img.naturalWidth / 0.8);
  const width = height * 0.8;
  context.fillStyle = '#151016';
  context.fillRect(0, 0, cols, rows);
  context.drawImage(img, (img.naturalWidth - width) / 2, (img.naturalHeight - height) / 2, width, height, 0, 0, cols, rows);
  const { data } = context.getImageData(0, 0, cols, rows);
  const lum = Array.from({ length: cols * rows }, (_, i) => data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722);
  const sorted = [...lum].sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.04)];
  const spread = Math.max(64, sorted[Math.floor(sorted.length * 0.97)] - lo);
  return lum.map((value, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const contrast = (value - lo * 0.66) / (spread + lo * 0.18);
    const up = lum[Math.max(0, row - 1) * cols + col];
    const left = lum[row * cols + Math.max(0, col - 1)];
    const edge = Math.hypot(value - up, value - left) / 255;
    const v = clamp(clamp(contrast) ** 0.82 + edge * 0.18);
    const gray = 132 + v * 121;
    const color = `rgb(${Math.round(gray * 0.77 + data[i * 4] * 0.23)},${Math.round(gray * 0.77 + data[i * 4 + 1] * 0.23)},${Math.round(gray * 0.77 + data[i * 4 + 2] * 0.23)})`;
    return { row, col, v, color, char: PORTRAIT_RAMP[Math.floor(v * (PORTRAIT_RAMP.length - 1))] };
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export default function AsciiBloomCanvas(props: AsciiBloomCanvasProps) {
  const {
    mode, messageType, theme = 'default', photoUrl, recipientName, senderName, customNote, progress,
    onPhaseChange, onRequestPhoto, showLanguagesOverlay, onCloseLanguagesOverlay, className = '',
  } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const progressRef = useRef(progress);
  const foleyRef = useRef(0);
  const captureRef = useRef<(() => void) | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const [portraitIssue, setPortraitIssue] = useState<string | null>(null);
  const [portraitLoaded, setPortraitLoaded] = useState<string | null>(null);
  const [speakingLang, setSpeakingLang] = useState<string | null>(null);
  const themeMeta = BLOOM_THEMES[theme];
  const core = ASCII_CORE_WORDS[messageType];
  const phrases = ASCII_TAPESTRY_PHRASES[messageType];
  const preset = MESSAGE_PRESETS[messageType];
  const phase = getPhaseFromProgress(progress);

  useEffect(() => { latest.current = props; });
  useEffect(() => { progressRef.current = progress; }, [progress]);
  useEffect(() => { onPhaseChange?.(phase); }, [onPhaseChange, phase]);
  useEffect(() => {
    if (!showLanguagesOverlay) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseLanguagesOverlay?.();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onCloseLanguagesOverlay, showLanguagesOverlay]);

  useEffect(() => {
    if (!showLanguagesOverlay) setSpeakingLang(null);
    return () => {
      if (!utteranceRef.current) return;
      utteranceRef.current = null;
      window.speechSynthesis.cancel();
    };
  }, [showLanguagesOverlay]);

  const speak = (entry: PhraseEntry) => {
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(entry.text);
    utteranceRef.current = utterance;
    window.speechSynthesis.cancel();
    utterance.lang = LANG_TO_BCP47[entry.lang] ?? 'en-US';
    utterance.rate = 0.88;
    const finish = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      setSpeakingLang(null);
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    setSpeakingLang(entry.lang);
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !container) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 1;
    let height = 1;
    let dpr = 1;
    let dirty = true;
    let lastProgress = -1;
    let portrait: ReturnType<typeof preparePortrait> | null = null;
    let portraitWidth = 0;
    let portraitHeight = 0;
    let cols = 0;
    let rows = 0;
    let particles = 0;
    let img: HTMLImageElement | undefined;
    const bg = theme === 'default' ? '#110c11' : themeMeta.bgHex;
    const petalInk = themeMeta.tint ? [themeMeta.tint[0], themeMeta.tint[0], themeMeta.tint[1], themeMeta.tint[2]] : PETALS;

    const resize = () => {
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (mode === 'ascii_portrait') {
        portraitWidth = Math.min(width * 0.77, height * 0.52, 542);
        portraitHeight = portraitWidth / 0.8;
        cols = Math.max(12, Math.floor(portraitWidth / 3.45));
        rows = Math.max(15, Math.floor(portraitHeight / 4.15));
        if (img?.complete && img.naturalWidth > 0) {
          try {
            portrait = preparePortrait(img, cols, rows);
            setPortraitLoaded(photoUrl ?? null);
            setPortraitIssue(null);
          } catch {
            portrait = null;
            setPortraitIssue(photoUrl ?? null);
          }
        }
      }
      dirty = true;
    };

    resize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(container);
    if (!observer) window.addEventListener('resize', resize);
    if (mode === 'ascii_portrait' && photoUrl) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        resize();
        latest.current.onLog?.(`portrait: ${cols}×${rows}`);
      };
      img.onerror = () => setPortraitIssue(photoUrl);
      img.src = photoUrl;
    }
    latest.current.onLog?.(`studio: ${mode}`);
    foleyRef.current = 0;
    const onMotionChange = () => { dirty = true; };
    motion.addEventListener('change', onMotionChange);

    const draw = (now: number, p: number) => {
      const reduced = motion.matches;
      const time = reduced ? 0 : now / 1000;
      const center = width / 2;
      const short = height < 470;
      const visualP = reduced
        ? p < 0.3 ? 0 : p < 0.45 ? 0.41 : p < 0.66 ? 0.54 : 1
        : p;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `10px ${MONO}`;
      if (mode !== 'ascii_portrait') {
        const energy = reduced ? 0 : clamp(latest.current.getAudioEnergy?.() ?? 0);
        for (let i = 0; i < (width < 640 ? 18 : 32); i++) {
          const x = width * (0.06 + noise(i, 4) * 0.88);
          const y = height * (0.12 + noise(i, 7) * 0.74);
          if (Math.abs(x - center) < Math.min(width * 0.25, 180) && Math.abs(y - height / 2) < height * 0.31) continue;
          glyph(ctx, i % 8 ? '·' : '+', x, y, PAPER, 0.14 + noise(i, 3) * 0.17 + energy * 0.07);
        }
      }
      if (mode === 'ascii_letter') {
        const envelopeW = Math.min(width * 0.69, height * (short ? 0.87 : 0.70), 386);
        particles = drawEnvelope(ctx, center, height * 0.48, envelopeW, visualP);
        const radius = Math.min(width * 0.295, height * (short ? 0.18 : 0.185), 153);
        particles += drawRose(ctx, center, height * (short ? 0.40 : 0.39), radius, height * (short ? 0.31 : 0.34), visualP, time, petalInk, themeMeta.stemTint ?? '#92a78b');
        cols = rows = 0;
      } else if (mode === 'ascii_heart') {
        const scale = Math.min(width * 0.32, height * (short ? 0.229 : 0.254), 229);
        ({ cols, rows, particles } = drawHeart(ctx, center, height * 0.47, scale, visualP, time, petalInk[3], phrases));
      } else if (portrait) {
        const left = (width - portraitWidth) / 2;
        const top = height * (short ? 0.49 : 0.48) - portraitHeight / 2;
        const cw = portraitWidth / cols;
        const ch = portraitHeight / rows;
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = '#c5a593';
        ctx.lineWidth = 1;
        ctx.strokeRect(left - 6, top - 6, portraitWidth + 12, portraitHeight + 12);
        ctx.font = `${Math.max(4, ch * 1.12)}px ${MONO}`;
        const reveal = 0.76 + ease(0, 0.42, p) * 0.24;
        for (const cell of portrait) {
          glyph(ctx, cell.char, left + (cell.col + 0.5) * cw, top + (cell.row + 0.5) * ch, cell.color, reveal * (0.43 + cell.v * 0.57));
        }
        particles = portrait.length;
      } else particles = 0;
      ctx.globalAlpha = 1;
    };

    captureRef.current = () => {
      draw(performance.now(), progressRef.current);
      const out = document.createElement('canvas');
      out.width = 1080;
      out.height = 1920;
      const output = out.getContext('2d');
      if (!output) return;
      const { recipientName: to, customNote: note, senderName: from } = latest.current;
      output.fillStyle = bg;
      output.fillRect(0, 0, out.width, out.height);
      const scale = Math.min(1040 / canvas.width, 1260 / canvas.height);
      const dw = canvas.width * scale;
      const dh = canvas.height * scale;
      output.drawImage(canvas, (1080 - dw) / 2, 825 - dh / 2, dw, dh);
      output.textAlign = 'center';
      output.fillStyle = PAPER;
      output.font = `32px ${SERIF}`;
      if (to) output.fillText(`For ${to}`, 540, 175, 890);
      output.font = `italic 43px ${SERIF}`;
      const text = note?.trim() || core.letterFallback;
      const lines = wrap(output, `“${text}”`, 850);
      lines.slice(0, 3).forEach((line, i) => output.fillText(`${line}${i === 2 && lines.length > 3 ? '…' : ''}`, 540, 1550 + i * 58, 890));
      output.font = `26px ${SERIF}`;
      output.fillText(from ? `From ${from}` : 'The Flow Labs', 540, 1795, 850);
      const link = document.createElement('a');
      link.download = `bloom-${mode}.png`;
      link.href = out.toDataURL('image/png');
      link.click();
    };

    let frame = 0;
    let last = performance.now();
    let lastUi = 0;
    let lastMetric = last;
    let draws = 0;
    const cycle = mode === 'ascii_letter' ? 22 : mode === 'ascii_heart' ? 20 : 14;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      const prior = progressRef.current;
      if (latest.current.isPlaying && prior < 1) {
        const next = Math.min(1, prior + delta / (motion.matches ? Math.min(5, cycle) : cycle));
        progressRef.current = next;
        if (now - lastUi > 66 || next === 1) {
          lastUi = now;
          latest.current.onProgressChange?.(next);
        }
      }
      const p = progressRef.current;
      if (p < 0.18) foleyRef.current = 0;
      if (mode === 'ascii_letter') {
        if (prior < 0.29 && p >= 0.29 && foleyRef.current === 0) {
          foleyRef.current = 1;
          latest.current.onFoley?.('paper_rustle');
          latest.current.onFoley?.('seal_shatter');
        }
      }
      if (mode !== 'ascii_portrait' && prior < 0.51 && p >= 0.51 && foleyRef.current !== 2) {
        foleyRef.current = 2;
        latest.current.onFoley?.('bloom_shimmer');
      }
      if (dirty || p !== lastProgress || (!motion.matches && latest.current.isPlaying && mode !== 'ascii_portrait')) {
        dirty = false;
        lastProgress = p;
        draw(now, p);
        draws++;
      }
      if (draws && now - lastMetric >= 1000) {
        latest.current.onMetrics?.({ fps: Math.round(draws * 1000 / (now - lastMetric)), particles, cols, rows });
        draws = 0;
        lastMetric = now;
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', resize);
      motion.removeEventListener('change', onMotionChange);
      if (img) img.onload = img.onerror = null;
      captureRef.current = null;
    };
  }, [core.letterFallback, mode, photoUrl, phrases, theme, themeMeta]);

  const { onCaptureReady } = props;
  useEffect(() => { onCaptureReady?.(() => captureRef.current?.()); }, [onCaptureReady]);

  const empty = mode === 'ascii_portrait' && (!photoUrl || portraitIssue === photoUrl);
  const loading = mode === 'ascii_portrait' && Boolean(photoUrl) && !empty && portraitLoaded !== photoUrl;
  const note = customNote?.trim();
  const caption = !empty && (mode === 'ascii_heart'
    ? progress >= 0.84 && note ? `“${note}”` : core.heroLine
    : mode === 'ascii_letter' && progress >= 0.66 ? `“${note || core.letterFallback}”`
      : mode === 'ascii_portrait' && progress >= 0.76 && note ? `“${note}”` : '');

  return (
    <div ref={containerRef} className={`relative h-full w-full overflow-hidden ${className}`} style={{ backgroundColor: theme === 'default' ? '#110c11' : themeMeta.bgHex }}>
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        role="img"
        aria-label={mode === 'ascii_letter' ? 'A sealed envelope unfolds into a rose drawn in text' : mode === 'ascii_heart' ? 'A heart drawn in text' : 'Photo rendered in text'}
        aria-hidden={empty || undefined}
      />
      {(recipientName || senderName) && !empty && (
        <p className="pointer-events-none absolute inset-x-8 top-[max(3.25rem,15%)] truncate text-center text-xs text-[#eed8bb]/90 sm:text-sm">
          {recipientName ? `For ${recipientName}` : ''}{recipientName && senderName ? ' / ' : ''}{senderName ? `From ${senderName}` : ''}
        </p>
      )}
      {caption && (
        <p className="pointer-events-none absolute inset-x-8 top-[79%] mx-auto max-w-[33rem] text-pretty text-center font-serif text-sm italic leading-snug text-[#fae8dd] [text-shadow:0_1px_7px_#110c11] sm:text-lg">
          <span className="line-clamp-2 [@media(max-height:680px)]:line-clamp-1">{caption}</span>
        </p>
      )}
      {loading && <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-[#e0cbbb]">Preparing your portrait…</p>}
      {empty && (
        <div className="absolute inset-0 grid place-items-center px-6 text-center">
          <div className="max-w-[15rem] text-[#eed8bb]">
            <ImagePlus aria-hidden="true" className="mx-auto mb-2 size-6 text-[#d5a293]" strokeWidth={1.4} />
            <p className="font-serif text-xl text-[#f7e4d6]">{photoUrl ? 'Photo unavailable' : 'Start with a photo'}</p>
            <p className="mt-1 text-sm leading-snug text-[#dec7b8]">{photoUrl ? 'This image could not be rendered in the portrait.' : 'A well-lit face or a simple subject gives the clearest portrait.'}</p>
            {onRequestPhoto && <button type="button" onClick={onRequestPhoto} className="mt-3 min-h-10 rounded-lg border border-[#eed8bb]/35 px-4 text-sm text-[#f7e4d6] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#eed8bb]">Choose a photo</button>}
          </div>
        </div>
      )}
      {showLanguagesOverlay && (
        <section className="absolute inset-x-3 bottom-12 z-30 mx-auto max-w-xl rounded-xl border border-[#eed8bb]/25 bg-[#1b131b] p-3 shadow-xl sm:bottom-20" aria-label="Translations">
          <header className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm text-[#eed8bb]">Listen in {preset.phrases.length} languages</p>
            <button type="button" onClick={onCloseLanguagesOverlay} aria-label="Close languages panel" className="inline-flex size-9 items-center justify-center rounded-lg text-[#eed8bb] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#eed8bb]"><X className="size-4" /></button>
          </header>
          <div className="grid max-h-[min(14rem,30dvh)] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
            {preset.phrases.map((entry) => (
              <button key={entry.lang} type="button" onClick={() => speak(entry)} className="rounded-lg border border-white/10 px-2.5 py-2 text-left text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#eed8bb]">
                <span className="flex items-center justify-between gap-1"><span className="truncate text-sm">{entry.text}</span><Volume2 className={`size-3 shrink-0 ${speakingLang === entry.lang ? 'text-rose-200' : 'text-white/40'}`} /></span>
                <span className="block truncate text-[11px] text-white/65">{entry.lang}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
