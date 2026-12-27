'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Volume2, X } from 'lucide-react';
import {
  BLOOM_THEMES,
  FLOWERS,
  LANG_TO_BCP47,
  MESSAGE_PRESETS,
  getPhaseFromProgress,
  type AnimationStyle,
  type BloomPhase,
  type BloomTheme,
  type FlowerType,
  type MessageType,
  type PhraseEntry,
} from '@/lib/bloom-data';

export interface BloomCanvasProps {
  flowerType: FlowerType;
  messageType: MessageType;
  animationStyle: AnimationStyle;
  theme?: BloomTheme;
  photoUrl?: string | null;
  photoUrl2?: string | null;
  recipientName?: string | null;
  senderName?: string | null;
  customNote?: string | null;
  progress: number;
  isPlaying: boolean;
  getAudioEnergy?: () => number;
  onCaptureReady?: (captureFn: () => void) => void;
  onProgressChange?: (next: number) => void;
  onPhaseChange?: (phase: BloomPhase) => void;
  onLog?: (line: string) => void;
  showOverlays?: boolean;
  className?: string;
}

interface ParticleDatum {
  budPos: [number, number, number];
  flowerPos: [number, number, number];
  color: [number, number, number];
  role: number;
  unfurl: number;
  cellIndex: number;
  size: number;
}

const PARTICLE_COUNT = 4200;
const FIREFLY_COUNT = 180;
const CYCLE_DURATION_SEC = 28;

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function lerp3(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function smoothstepVal(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function detectWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function createGlyphAtlas(phrases: PhraseEntry[]): THREE.CanvasTexture {
  const size = 2048;
  const grid = 8;
  const cellSize = size / grid;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < grid * grid; i++) {
      const phrase = phrases[i % phrases.length];
      const col = i % grid;
      const row = Math.floor(i / grid);
      const cx = col * cellSize + cellSize / 2;
      const cy = row * cellSize + cellSize / 2;

      let fontSize = 46;
      ctx.font = `600 ${fontSize}px "Inter", "Noto Sans", system-ui, sans-serif`;
      let measured = ctx.measureText(phrase.text).width;
      const maxWidth = cellSize * 0.86;
      while (measured > maxWidth && fontSize > 16) {
        fontSize -= 2;
        ctx.font = `600 ${fontSize}px "Inter", "Noto Sans", system-ui, sans-serif`;
        measured = ctx.measureText(phrase.text).width;
      }

      ctx.shadowColor = 'rgba(255,255,255,0.45)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(phrase.text, cx, cy);
      ctx.shadowBlur = 0;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  return texture;
}

function generateFlowerParticles(flowerType: FlowerType, theme: BloomTheme): ParticleDatum[] {
  const meta = FLOWERS[flowerType];
  const themeMeta = BLOOM_THEMES[theme];
  const activePalette = themeMeta.tint ?? meta.palette;
  const activeStem = themeMeta.stemTint ?? meta.stemColor;

  const c0 = hexToRgb(activePalette[0]);
  const c1 = hexToRgb(activePalette[1]);
  const c2 = hexToRgb(activePalette[2]);
  const stemRgb = hexToRgb(activeStem);
  const particles: ParticleDatum[] = [];

  const stemCount = Math.floor(PARTICLE_COUNT * 0.24);
  const headCount = PARTICLE_COUNT - stemCount;

  let seed = flowerType.charCodeAt(0) * 1337 + 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < stemCount; i++) {
    const t = i / stemCount;
    let fx = 0;
    let fy = 0;
    let fz = 0;
    let color: [number, number, number] = stemRgb;

    if (flowerType === 'sakura') {
      const bt = t;
      fx = (bt - 0.5) * 6.4;
      fy = -1.6 + Math.sin(bt * Math.PI * 0.85) * 2.1 + (bt - 0.5) * 0.6;
      fz = Math.cos(bt * 3.1) * 0.65 + (rand() - 0.5) * 0.16;
      if (i % 5 === 0) {
        const sub = (rand() - 0.5) * 1.4;
        fx += sub * 0.6;
        fy += Math.abs(sub) * 0.45;
      }
      color = lerp3(stemRgb, theme === 'default' ? [0.45, 0.28, 0.16] : c0, rand() * 0.5);
    } else if (flowerType === 'lotus' && i < stemCount * 0.35) {
      const angle = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * 2.8;
      const a = Math.abs(angle - 0.4) < 0.18 ? angle + 0.35 : angle;
      fx = Math.cos(a) * rad;
      fz = Math.sin(a) * rad;
      fy = -2.3 + Math.sin(rad * 1.5) * 0.08;
      color = lerp3(stemRgb, theme === 'default' ? [0.06, 0.45, 0.32] : c0, rad / 2.8);
    } else if (i > stemCount * 0.78) {
      if (i > stemCount * 0.9) {
        const sepalIdx = i % 5;
        const sa = (sepalIdx / 5) * Math.PI * 2;
        const st = rand();
        fx = Math.cos(sa) * (0.25 + st * 0.85);
        fz = Math.sin(sa) * (0.25 + st * 0.85);
        fy = 0.55 - st * 0.35;
        color = lerp3(stemRgb, theme === 'default' ? [0.1, 0.55, 0.25] : c1, st);
      } else {
        const side = i % 2 === 0 ? 1 : -1;
        const lt = rand();
        const lw = Math.sin(lt * Math.PI) * 0.55;
        fx = side * (0.25 + lt * 1.45);
        fy = -1.1 + side * 0.35 + lt * 0.45 + (rand() - 0.5) * 0.08;
        fz = (rand() - 0.5) * lw;
        color = lerp3(stemRgb, theme === 'default' ? [0.15, 0.65, 0.32] : c1, lt);
      }
    } else {
      const st = t;
      fy = -2.8 + st * 3.45;
      fx = Math.sin(st * Math.PI * 1.1) * 0.28 + (rand() - 0.5) * 0.1;
      fz = Math.cos(st * Math.PI * 0.9) * 0.16 + (rand() - 0.5) * 0.1;
      color = lerp3(theme === 'default' ? [0.08, 0.48, 0.24] : c0, stemRgb, st);
    }

    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = 0.35 + rand() * 0.65;

    particles.push({
      budPos: [
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) + 0.6,
        r * Math.sin(phi) * Math.sin(theta),
      ],
      flowerPos: [fx, fy, fz],
      color,
      role: 0,
      unfurl: t,
      cellIndex: i % 64,
      size: 0.16 + rand() * 0.1,
    });
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < headCount; i++) {
    const t = i / headCount;
    let fx = 0;
    let fy = 0;
    let fz = 0;
    let color: [number, number, number] = c1;
    let unfurl = 1 - t;

    if (flowerType === 'rose') {
      // Botanical Rose: tight spiral-folded inner bud transitioning into reflexed outer petals
      // with S-curve cupping, curled outer lip, asymmetry ruffle, and higher density along rims.
      const petalCount = 38;
      const pIdx = i % petalCount;
      const ringT = pIdx / petalCount; // 0 = tight inner bud, 1 = broad reflexed outer petal
      const angle = pIdx * goldenAngle + Math.sin(pIdx * 1.9) * 0.08;
      // Bias radial sample u toward petal rim (0.75-1.0) so edges read razor-sharp
      const uRaw = rand();
      const u = uRaw > 0.62 ? 0.72 + rand() * 0.28 : Math.sqrt(uRaw);
      const vRaw = (rand() - 0.5) * 2;
      const v = Math.sign(vRaw) * Math.pow(Math.abs(vRaw), 0.75); // crisp edge weighting

      const petalWidth = (0.42 + ringT * 0.34) * Math.sin(Math.pow(u, 0.72) * Math.PI);
      const spreadAngle = angle + v * petalWidth;
      const ruffle = Math.sin(v * 3.1 + pIdx * 2.1) * 0.055 * ringT * u;
      const sCurve = Math.sin(u * Math.PI * 1.15) * (0.42 + ringT * 0.24) - Math.pow(u, 3.0) * ringT * 0.52;
      const outerLipCurl = Math.pow(Math.max(0, u - 0.72) / 0.28, 1.8) * ringT * 0.34;
      const radius = 0.18 + ringT * 1.85 + u * (0.36 + ringT * 0.72) + outerLipCurl + ruffle;

      fx = Math.cos(spreadAngle) * radius;
      fz = Math.sin(spreadAngle) * radius;
      fy = 0.52 + sCurve + (1 - ringT) * 0.88 - outerLipCurl * 0.45 + Math.cos(v * 1.8) * 0.08;

      const rimHighlight = smoothstepVal(0.68, 1.0, u) * 0.42 + Math.abs(v) * 0.18;
      color = lerp3(lerp3(c0, c1, ringT), c2, Math.min(1, rimHighlight));
      unfurl = 1 - ringT;
    } else if (flowerType === 'sunflower') {
      // Botanical Sunflower: true Vogel phyllotaxis Fibonacci seed disc + staggered dual-tier twisted rays
      if (i < headCount * 0.44) {
        const n = i;
        const maxN = headCount * 0.44;
        const frac = n / maxN;
        const a = n * goldenAngle;
        const rad = Math.sqrt(frac) * 1.24;
        const dome = Math.cos(frac * Math.PI * 0.48) * 0.32;
        fx = Math.cos(a) * rad;
        fz = Math.sin(a) * rad;
        fy = 1.02 + dome;
        // Matte dark-amber center grading into golden pollen ring
        color = frac < 0.72 ? lerp3(c0, [0.58, 0.28, 0.04], frac / 0.72) : lerp3([0.65, 0.38, 0.05], c2, (frac - 0.72) / 0.28);
        unfurl = 0.88;
      } else {
        const tier = i % 2;
        const rayIdx = i % 36;
        const baseA = (rayIdx / 36) * Math.PI * 2 + tier * (Math.PI / 36);
        const u = rand();
        const taper = Math.sin(Math.pow(u, 0.75) * Math.PI);
        const v = (rand() - 0.5) * 0.24 * taper;
        const twist = Math.sin(u * Math.PI) * 0.09 * (tier === 0 ? 1 : -1);
        const rad = 1.14 + u * (1.72 + tier * 0.22);
        fx = Math.cos(baseA + v) * rad;
        fz = Math.sin(baseA + v) * rad;
        fy = 1.0 - Math.pow(u, 1.9) * (0.3 + tier * 0.16) + Math.sin(u * Math.PI) * 0.14 + twist;
        color = lerp3([0.85, 0.48, 0.06], c2, Math.min(1, u * 0.9 + Math.abs(v) * 0.6));
        unfurl = tier * 0.22 + (1 - u) * 0.42;
      }
    } else if (flowerType === 'lotus') {
      // Botanical Lotus: upright pointed boat-shaped petals in alternating concentric whorls
      const tiers = 4;
      const tier = i % tiers;
      const petalsInTier = 8 + tier * 2;
      const pIdx = Math.floor(i / tiers) % petalsInTier;
      const baseA = (pIdx / petalsInTier) * Math.PI * 2 + tier * (Math.PI / petalsInTier);
      const u = rand();
      const boatWidth = Math.sin(Math.pow(u, 0.82) * Math.PI) * (0.36 - tier * 0.025);
      const vRaw = (rand() - 0.5) * 2;
      const v = vRaw * boatWidth;
      const cupZ = (1 - Math.abs(vRaw)) * -0.14 * Math.sin(u * Math.PI);
      const openFactor = 0.26 + tier * 0.24;
      const rad = 0.18 + u * (1.2 + tier * 0.48) * openFactor + cupZ * 0.4;
      const tipPoint = Math.pow(u, 1.15) * (1.92 - tier * 0.26);

      fx = Math.cos(baseA) * rad - Math.sin(baseA) * v;
      fz = Math.sin(baseA) * rad + Math.cos(baseA) * v;
      fy = 0.58 + tipPoint + Math.sin(u * Math.PI) * 0.28;
      color = lerp3(c0, c2, Math.min(1, Math.pow(u, 0.85) * 0.85 + Math.abs(vRaw) * 0.2));
      unfurl = 1 - tier / (tiers - 1);
    } else {
      // Botanical Sakura: asymmetric woody twig clusters with distinct 5-petal notched blossoms + stamens
      const clusterCount = 7;
      const clusterIdx = i % clusterCount;
      const bt = (clusterIdx + 0.5) / clusterCount;
      const cx = (bt - 0.5) * 5.8 + (clusterIdx % 2 === 0 ? 0.28 : -0.24);
      const cy =
        -1.35 +
        Math.sin(bt * Math.PI * 0.85) * 2.15 +
        (bt - 0.5) * 0.62 +
        (clusterIdx % 2 === 0 ? 0.36 : -0.2);
      const cz = Math.cos(bt * 3.1) * 0.65 + (clusterIdx % 2 === 0 ? 0.26 : -0.22);

      if (rand() < 0.16) {
        const sa = rand() * Math.PI * 2;
        const sr = rand() * 0.22;
        fx = cx + Math.cos(sa) * sr;
        fy = cy + 0.14 + rand() * 0.16;
        fz = cz + Math.sin(sa) * sr;
        color = lerp3(c0, [0.98, 0.85, 0.45], rand() * 0.5);
        unfurl = 0.9;
      } else {
        const petal = i % 5;
        const pa = (petal / 5) * Math.PI * 2 + clusterIdx * 0.42;
        const u = Math.sqrt(rand());
        const v = (rand() - 0.5) * 2;
        const notch = 1 - Math.exp(-Math.pow(v * 3.2, 2)) * 0.24 * Math.pow(u, 2.0);
        const r = (0.12 + u * 0.78) * notch;
        const spread = v * Math.sin(u * Math.PI * 0.92) * 0.42;
        fx = cx + Math.cos(pa + spread) * r;
        fz = cz + Math.sin(pa + spread) * r;
        fy = cy + Math.sin(u * Math.PI * 0.62) * 0.24;
        color = lerp3(c1, c2, u * 0.85 + Math.abs(v) * 0.15);
        unfurl = clusterIdx / clusterCount;
      }
    }

    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const br = 0.25 + rand() * 0.68;

    particles.push({
      budPos: [
        br * Math.sin(phi) * Math.cos(theta),
        0.85 + br * Math.cos(phi) * 1.15,
        br * Math.sin(phi) * Math.sin(theta),
      ],
      flowerPos: [fx, fy, fz],
      color,
      role: 1,
      unfurl,
      cellIndex: i % 64,
      size: 0.18 + rand() * 0.12,
    });
  }

  return particles;
}

function createSkywritingGeometry(name: string): THREE.BufferGeometry | null {
  const clean = name.trim().slice(0, 22);
  if (!clean) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 500 58px "Playfair Display", Georgia, serif';
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const pts: number[] = [];
  for (let y = 0; y < canvas.height; y += 3) {
    for (let x = 0; x < canvas.width; x += 3) {
      const a = img[(y * canvas.width + x) * 4 + 3];
      if (a > 120) {
        pts.push(
          (x / canvas.width - 0.5) * 8.2,
          (0.5 - y / canvas.height) * 2.1 + 3.05,
          -3.4 + (Math.random() - 0.5) * 0.28
        );
      }
    }
  }

  if (pts.length === 0) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geom;
}

async function samplePhotoPixels(
  url: string,
  targetCount: number
): Promise<{ positions: Float32Array; colors: Float32Array } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxDim = 140;
      const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;

      const valid: { x: number; y: number; r: number; g: number; b: number }[] = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a < 32 || r + g + b < 24) continue;
          valid.push({
            x: (x / w - 0.5) * 4.4 * (w / Math.max(w, h)),
            y: (0.5 - y / h) * 4.4 * (h / Math.max(w, h)) + 0.4,
            r: r / 255,
            g: g / 255,
            b: b / 255,
          });
        }
      }

      if (valid.length === 0) {
        resolve(null);
        return;
      }

      const positions = new Float32Array(targetCount * 3);
      const colors = new Float32Array(targetCount * 3);
      for (let i = 0; i < targetCount; i++) {
        const p = valid[(i * 7) % valid.length];
        const depth = (p.r * 0.299 + p.g * 0.587 + p.b * 0.114 - 0.5) * 0.45;
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = depth;
        colors[i * 3] = p.r;
        colors[i * 3 + 1] = p.g;
        colors[i * 3 + 2] = p.b;
      }

      resolve({ positions, colors });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export default function BloomCanvas({
  flowerType,
  messageType,
  animationStyle,
  theme = 'default',
  photoUrl,
  photoUrl2,
  recipientName,
  senderName,
  customNote,
  progress,
  isPlaying,
  getAudioEnergy,
  onCaptureReady,
  onProgressChange,
  onPhaseChange,
  onLog,
  showOverlays = true,
  className = '',
}: BloomCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const isPlayingRef = useRef(isPlaying);
  const hasPhotoRef = useRef(Boolean(photoUrl));
  const getAudioEnergyRef = useRef(getAudioEnergy);
  const lastPhaseRef = useRef<BloomPhase | null>(null);
  const [hasPhotoLoaded, setHasPhotoLoaded] = useState(false);
  const [speakingLang, setSpeakingLang] = useState<string | null>(null);
  const [readDismissed, setReadDismissed] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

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
  const preset = MESSAGE_PRESETS[messageType];
  const featuredPhrases = useMemo(() => preset.phrases.slice(0, 6), [preset]);
  const themeMeta = BLOOM_THEMES[theme];

  useEffect(() => {
    onPhaseChange?.(currentPhase);
    // Gentle haptic heartbeat on bloom & finale transitions on supported mobile devices
    if (
      lastPhaseRef.current &&
      lastPhaseRef.current !== currentPhase &&
      (currentPhase === 'bloom' || currentPhase === 'finale') &&
      typeof navigator !== 'undefined' &&
      'vibrate' in navigator
    ) {
      try {
        navigator.vibrate(currentPhase === 'finale' ? [22, 90, 32] : [16, 60, 16]);
      } catch {
        // Ignore vibration permission blocks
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
    if (!container) return;

    if (!detectWebGL()) {
      setWebglError('WebGL is unavailable on this device. Switch to ASCII Studio for instant 60fps rendering.');
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isMobile = width < 768;
    const activeParticleCount = isMobile ? 2400 : PARTICLE_COUNT;
    const activeFireflyCount = isMobile ? 28 : Math.floor(FIREFLY_COUNT / 3);
    const activePixelRatio = Math.min(window.devicePixelRatio, isMobile ? 1.35 : 1.65);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(themeMeta.bgHex);
    scene.fog = new THREE.FogExp2(themeMeta.bgHex, 0.042);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    const portraitBoost = width / height < 0.85 ? 2.2 : 0;
    camera.position.set(0, 1.4, 7.6 + portraitBoost);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isMobile,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? `WebGL failed to initialize: ${err.message}`
          : 'WebGL failed to initialize. Switch to ASCII Studio.'
      );
      return;
    }
    setWebglError(null);
    renderer.setSize(width, height);
    renderer.setPixelRatio(activePixelRatio);
    renderer.domElement.style.touchAction = 'pan-y';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 14;
    controls.target.set(0, 0.5, 0);

    let userInteracting = false;
    const handleStart = () => {
      userInteracting = true;
    };
    const handleEnd = () => {
      userInteracting = false;
    };
    controls.addEventListener('start', handleStart);
    controls.addEventListener('end', handleEnd);

    // Raycast hover/touch ripple + mouse parallax
    const mouse = new THREE.Vector2(0, 0);
    const hoverPos = new THREE.Vector3(99, 99, 99);
    const raycaster = new THREE.Raycaster();
    const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const intersectPt = new THREE.Vector3();
    let rippleStrength = 0;

    // Mobile gyroscope parallax
    const gyro = { x: 0, y: 0 };
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      gyro.x = THREE.MathUtils.clamp(e.gamma / 30, -1, 1);
      gyro.y = THREE.MathUtils.clamp((e.beta - 45) / 30, -1, 1);
    };
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });

    const requestGyroPermission = () => {
      const doe = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof doe?.requestPermission === 'function') {
        void doe.requestPermission().catch(() => {});
      }
    };
    renderer.domElement.addEventListener('pointerdown', requestGyroPermission, { once: true });

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      if (raycaster.ray.intersectPlane(hitPlane, intersectPt)) {
        hoverPos.copy(intersectPt);
        rippleStrength = 1;
      }
    };
    const handlePointerLeave = () => {
      rippleStrength = 0;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    const allParticles = generateFlowerParticles(flowerType, theme);
    const particles = allParticles.slice(0, activeParticleCount);
    const atlas = createGlyphAtlas(MESSAGE_PRESETS[messageType].phrases);

    const budPositions = new Float32Array(activeParticleCount * 3);
    const flowerPositions = new Float32Array(activeParticleCount * 3);
    const photoPositions = new Float32Array(activeParticleCount * 3);
    const photoPositions2 = new Float32Array(activeParticleCount * 3);
    const baseColors = new Float32Array(activeParticleCount * 3);
    const photoColors = new Float32Array(activeParticleCount * 3);
    const photoColors2 = new Float32Array(activeParticleCount * 3);
    const roles = new Float32Array(activeParticleCount);
    const unfurls = new Float32Array(activeParticleCount);
    const cells = new Float32Array(activeParticleCount);
    const sizes = new Float32Array(activeParticleCount);

    particles.forEach((p, i) => {
      budPositions.set(p.budPos, i * 3);
      flowerPositions.set(p.flowerPos, i * 3);
      photoPositions.set(p.flowerPos, i * 3);
      photoPositions2.set(p.flowerPos, i * 3);
      baseColors.set(p.color, i * 3);
      photoColors.set(p.color, i * 3);
      photoColors2.set(p.color, i * 3);
      roles[i] = p.role;
      unfurls[i] = p.unfurl;
      cells[i] = p.cellIndex;
      sizes[i] = isMobile ? p.size * 1.18 : p.size;
    });

    const uniforms = {
      uTime: { value: 0 },
      uProgress: { value: progressRef.current },
      uHasPhoto: { value: 0 },
      uHasPhoto2: { value: 0 },
      uAtlas: { value: atlas },
      uMouse: { value: mouse },
      uAudioEnergy: { value: 0 },
      uHoverPos: { value: hoverPos },
      uRippleStrength: { value: 0 },
      uPixelRatio: { value: activePixelRatio },
    };

    let activeObject: THREE.Object3D;
    let disposeGeometry: THREE.BufferGeometry;
    let disposeMaterial: THREE.Material;

    if (animationStyle === 'typographic') {
      const baseQuad = new THREE.PlaneGeometry(1, 1);
      const instGeom = new THREE.InstancedBufferGeometry();
      instGeom.index = baseQuad.index;
      instGeom.attributes.position = baseQuad.attributes.position;
      instGeom.attributes.uv = baseQuad.attributes.uv;
      instGeom.instanceCount = activeParticleCount;

      instGeom.setAttribute('aBudPos', new THREE.InstancedBufferAttribute(budPositions, 3));
      instGeom.setAttribute('aFlowerPos', new THREE.InstancedBufferAttribute(flowerPositions, 3));
      instGeom.setAttribute('aPhotoPos', new THREE.InstancedBufferAttribute(photoPositions, 3));
      instGeom.setAttribute('aPhotoPos2', new THREE.InstancedBufferAttribute(photoPositions2, 3));
      instGeom.setAttribute('aColor', new THREE.InstancedBufferAttribute(baseColors, 3));
      instGeom.setAttribute('aPhotoColor', new THREE.InstancedBufferAttribute(photoColors, 3));
      instGeom.setAttribute('aPhotoColor2', new THREE.InstancedBufferAttribute(photoColors2, 3));
      instGeom.setAttribute('aRole', new THREE.InstancedBufferAttribute(roles, 1));
      instGeom.setAttribute('aUnfurl', new THREE.InstancedBufferAttribute(unfurls, 1));
      instGeom.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 1));
      instGeom.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 1));

      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute vec3 aBudPos;
          attribute vec3 aFlowerPos;
          attribute vec3 aPhotoPos;
          attribute vec3 aPhotoPos2;
          attribute vec3 aColor;
          attribute vec3 aPhotoColor;
          attribute vec3 aPhotoColor2;
          attribute float aRole;
          attribute float aUnfurl;
          attribute float aCell;
          attribute float aSize;

          uniform float uTime;
          uniform float uProgress;
          uniform float uHasPhoto;
          uniform float uHasPhoto2;
          uniform float uAudioEnergy;
          uniform vec3 uHoverPos;
          uniform float uRippleStrength;
          uniform vec2 uMouse;

          varying vec2 vUv;
          varying vec3 vColor;
          varying float vAlpha;

          float ease(float t) {
            return t * t * (3.0 - 2.0 * t);
          }

          void main() {
            float budT = smoothstep(0.0, 0.20, uProgress);
            float stemT = smoothstep(0.20, 0.38, uProgress);
            float bloomStart = 0.38 + aUnfurl * 0.16;
            float bloomT = smoothstep(bloomStart, min(0.66, bloomStart + 0.14), uProgress);
            float finaleT = smoothstep(0.84, 0.90, uProgress) * uHasPhoto;
            float photo2T = smoothstep(0.92, 0.97, uProgress) * uHasPhoto2;

            vec3 swirl = aBudPos * (1.8 - 0.8 * ease(budT));
            swirl.x += sin(uTime * 0.9 + aUnfurl * 6.28) * (1.0 - budT) * 1.4;
            swirl.y += cos(uTime * 0.7 + aCell) * (1.0 - budT) * 1.1;

            float morph = aRole < 0.5 ? ease(stemT) : ease(bloomT);
            vec3 pos = mix(swirl, aFlowerPos, morph);

            float audioLift = 1.0 + uAudioEnergy * 0.11 * aRole;
            pos.xz *= audioLift;
            pos.x += sin(uTime * 0.8 + pos.y * 1.5) * 0.025 * morph;
            pos.z += cos(uTime * 0.7 + pos.x * 1.5) * 0.025 * morph;

            float dist = distance(pos, uHoverPos);
            float ripple = exp(-dist * dist * 1.4) * uRippleStrength * morph * (1.0 - finaleT);
            vec3 pushDir = normalize(pos - uHoverPos + vec3(0.001));
            pos += pushDir * ripple * 0.24;

            vec3 p1 = aPhotoPos + vec3(uMouse.x * 0.18, uMouse.y * 0.14, 0.0) * (0.4 + aPhotoPos.z);
            vec3 p2 = aPhotoPos2 + vec3(uMouse.x * 0.18, uMouse.y * 0.14, 0.0) * (0.4 + aPhotoPos2.z);
            vec3 midBurst = vec3(sin(aCell * 1.7), cos(aUnfurl * 6.28), sin(aCell)) * sin(photo2T * 3.14159) * 0.65 * uHasPhoto2;
            vec3 activePhoto = mix(p1, p2, ease(photo2T)) + midBurst;
            pos = mix(pos, activePhoto, ease(finaleT));

            vec3 activePhotoCol = mix(aPhotoColor, aPhotoColor2, ease(photo2T));
            vec3 col = mix(aColor, activePhotoCol, ease(finaleT));
            col += vec3(ripple * 0.35 + uAudioEnergy * 0.16);
            vColor = col;
            vAlpha = mix(0.62, 0.94, morph);

            float colIdx = mod(aCell, 8.0);
            float rowIdx = floor(aCell / 8.0);
            vUv = vec2((colIdx + uv.x) / 8.0, 1.0 - (rowIdx + 1.0 - uv.y) / 8.0);

            float quadScale = mix(aSize * (2.1 + uAudioEnergy * 0.3), aSize * 0.55, ease(finaleT));
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            mvPosition.xy += position.xy * quadScale;
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform sampler2D uAtlas;
          varying vec2 vUv;
          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            vec4 tex = texture2D(uAtlas, vUv);
            if (tex.a < 0.05) discard;
            gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
          }
        `,
      });

      const mesh = new THREE.Mesh(instGeom, mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      activeObject = mesh;
      disposeGeometry = instGeom;
      disposeMaterial = mat;
      baseQuad.dispose();
    } else {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(flowerPositions, 3));
      geom.setAttribute('aBudPos', new THREE.BufferAttribute(budPositions, 3));
      geom.setAttribute('aFlowerPos', new THREE.BufferAttribute(flowerPositions, 3));
      geom.setAttribute('aPhotoPos', new THREE.BufferAttribute(photoPositions, 3));
      geom.setAttribute('aPhotoPos2', new THREE.BufferAttribute(photoPositions2, 3));
      geom.setAttribute('aColor', new THREE.BufferAttribute(baseColors, 3));
      geom.setAttribute('aPhotoColor', new THREE.BufferAttribute(photoColors, 3));
      geom.setAttribute('aPhotoColor2', new THREE.BufferAttribute(photoColors2, 3));
      geom.setAttribute('aRole', new THREE.BufferAttribute(roles, 1));
      geom.setAttribute('aUnfurl', new THREE.BufferAttribute(unfurls, 1));
      geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute vec3 aBudPos;
          attribute vec3 aFlowerPos;
          attribute vec3 aPhotoPos;
          attribute vec3 aPhotoPos2;
          attribute vec3 aColor;
          attribute vec3 aPhotoColor;
          attribute vec3 aPhotoColor2;
          attribute float aRole;
          attribute float aUnfurl;
          attribute float aSize;

          uniform float uTime;
          uniform float uProgress;
          uniform float uHasPhoto;
          uniform float uHasPhoto2;
          uniform float uAudioEnergy;
          uniform vec3 uHoverPos;
          uniform float uRippleStrength;
          uniform vec2 uMouse;
          uniform float uPixelRatio;

          varying vec3 vColor;
          varying float vGlow;

          float ease(float t) {
            return t * t * (3.0 - 2.0 * t);
          }

          void main() {
            float budT = smoothstep(0.0, 0.20, uProgress);
            float stemT = smoothstep(0.20, 0.38, uProgress);
            float bloomStart = 0.38 + aUnfurl * 0.16;
            float bloomT = smoothstep(bloomStart, min(0.66, bloomStart + 0.14), uProgress);
            float finaleT = smoothstep(0.84, 0.90, uProgress) * uHasPhoto;
            float photo2T = smoothstep(0.92, 0.97, uProgress) * uHasPhoto2;

            vec3 swirl = aBudPos * (1.9 - 0.9 * ease(budT));
            float angle = uTime * 0.45 * (1.0 - budT);
            swirl.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * swirl.xz;

            float morph = aRole < 0.5 ? ease(stemT) : ease(bloomT);
            vec3 pos = mix(swirl, aFlowerPos, morph);

            pos.xz *= 1.0 + uAudioEnergy * 0.12 * aRole;
            pos.x += sin(uTime * 1.1 + pos.y * 2.0) * 0.03 * morph;
            pos.z += cos(uTime * 0.9 + pos.x * 2.0) * 0.03 * morph;

            float dist = distance(pos, uHoverPos);
            float ripple = exp(-dist * dist * 1.4) * uRippleStrength * morph * (1.0 - finaleT);
            vec3 pushDir = normalize(pos - uHoverPos + vec3(0.001));
            pos += pushDir * ripple * 0.28;

            vec3 p1 = aPhotoPos + vec3(uMouse.x * 0.18, uMouse.y * 0.14, 0.0) * (0.4 + aPhotoPos.z);
            vec3 p2 = aPhotoPos2 + vec3(uMouse.x * 0.18, uMouse.y * 0.14, 0.0) * (0.4 + aPhotoPos2.z);
            vec3 midBurst = vec3(sin(aUnfurl * 9.0), cos(aUnfurl * 6.28), sin(aSize * 20.0)) * sin(photo2T * 3.14159) * 0.65 * uHasPhoto2;
            vec3 activePhoto = mix(p1, p2, ease(photo2T)) + midBurst;
            pos = mix(pos, activePhoto, ease(finaleT));

            float shimmer = 0.85 + 0.15 * sin(uTime * 2.4 + aUnfurl * 12.0);
            vec3 activePhotoCol = mix(aPhotoColor, aPhotoColor2, ease(photo2T));
            vec3 col = mix(aColor * shimmer, activePhotoCol, ease(finaleT));
            vColor = col + vec3(ripple * 0.4 + uAudioEnergy * 0.2);
            vGlow = mix(0.75, 1.0, morph);

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            float sizeBoost = 128.0 + uAudioEnergy * 20.0 + ripple * 24.0;
            gl_PointSize = clamp((aSize * sizeBoost * uPixelRatio) / max(1.0, -mvPosition.z), 1.25, 5.5);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vGlow;

          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float alpha = pow(1.0 - d * 2.0, 1.65) * vGlow;
            gl_FragColor = vec4(mix(vColor, vec3(0.92, 0.82, 0.70), 0.36), alpha);
          }
        `,
      });

      const points = new THREE.Points(geom, mat);
      points.frustumCulled = false;
      scene.add(points);
      activeObject = points;
      disposeGeometry = geom;
      disposeMaterial = mat;
    }

    // Secondary floating firefly / pollen particle layer
    const fireflyPos = new Float32Array(activeFireflyCount * 3);
    const fireflyPhase = new Float32Array(activeFireflyCount);
    for (let i = 0; i < activeFireflyCount; i++) {
      fireflyPos[i * 3] = (Math.random() - 0.5) * 10;
      fireflyPos[i * 3 + 1] = Math.random() * 8 - 3;
      fireflyPos[i * 3 + 2] = (Math.random() - 0.5) * 8;
      fireflyPhase[i] = Math.random() * Math.PI * 2;
    }
    const fireflyGeom = new THREE.BufferGeometry();
    fireflyGeom.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
    fireflyGeom.setAttribute('aPhase', new THREE.BufferAttribute(fireflyPhase, 1));
    const fireflyUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(themeMeta.accentHex) },
      uAudioEnergy: { value: 0 },
      uPixelRatio: { value: activePixelRatio },
    };
    const fireflyMat = new THREE.ShaderMaterial({
      uniforms: fireflyUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform float uAudioEnergy;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * 0.22 + 3.0, 8.0) - 3.0;
          p.x += sin(uTime * 0.5 + aPhase) * 0.35;
          p.z += cos(uTime * 0.4 + aPhase) * 0.35;
          vAlpha = 0.25 + 0.55 * (0.5 + 0.5 * sin(uTime * 1.8 + aPhase * 3.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = ((14.0 + uAudioEnergy * 10.0) * uPixelRatio) / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          gl_FragColor = vec4(uColor, pow(1.0 - d * 2.0, 2.0) * vAlpha);
        }
      `,
    });
    const fireflies = new THREE.Points(fireflyGeom, fireflyMat);
    scene.add(fireflies);

    // Optional constellation name skywriting behind flower
    let skyPoints: THREE.Points | null = null;
    let skyGeom: THREE.BufferGeometry | null = null;
    let skyMat: THREE.PointsMaterial | null = null;
    if (recipientName && recipientName.trim()) {
      skyGeom = createSkywritingGeometry(recipientName);
      if (skyGeom) {
        skyMat = new THREE.PointsMaterial({
          color: new THREE.Color('#fff7ed'),
          size: 0.085,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        skyPoints = new THREE.Points(skyGeom, skyMat);
        scene.add(skyPoints);
      }
    }

    // Optional Dual Photo-to-Pixel sampling
    let cancelled = false;
    if (photoUrl) {
      hasPhotoRef.current = true;
      void samplePhotoPixels(photoUrl, activeParticleCount).then((res) => {
        if (cancelled || !res) return;
        const posAttr = disposeGeometry.getAttribute('aPhotoPos') as THREE.BufferAttribute;
        const colAttr = disposeGeometry.getAttribute('aPhotoColor') as THREE.BufferAttribute;
        posAttr.array.set(res.positions);
        colAttr.array.set(res.colors);
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
        uniforms.uHasPhoto.value = 1;
        setHasPhotoLoaded(true);
        onLog?.(`photo-morph: sampled ${activeParticleCount} pixels (photo 1)`);
      });
    } else {
      hasPhotoRef.current = false;
      setHasPhotoLoaded(false);
    }

    if (photoUrl2) {
      void samplePhotoPixels(photoUrl2, activeParticleCount).then((res) => {
        if (cancelled || !res) return;
        const posAttr2 = disposeGeometry.getAttribute('aPhotoPos2') as THREE.BufferAttribute;
        const colAttr2 = disposeGeometry.getAttribute('aPhotoColor2') as THREE.BufferAttribute;
        posAttr2.array.set(res.positions);
        colAttr2.array.set(res.colors);
        posAttr2.needsUpdate = true;
        colAttr2.needsUpdate = true;
        uniforms.uHasPhoto2.value = 1;
        onLog?.(`photo-morph: sampled ${activeParticleCount} pixels (photo 2)`);
      });
    }

    // Expose 1080x1920 wallpaper capture helper
    if (onCaptureReady) {
      const captureWallpaper = () => {
        renderer.render(scene, camera);
        const out = document.createElement('canvas');
        out.width = 1080;
        out.height = 1920;
        const ctx = out.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = themeMeta.bgHex;
        ctx.fillRect(0, 0, out.width, out.height);

        const src = renderer.domElement;
        const scale = Math.max(out.width / src.width, out.height / src.height);
        const dw = src.width * scale;
        const dh = src.height * scale;
        ctx.drawImage(src, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);

        // Soft bottom vignette for legible quote
        const grad = ctx.createLinearGradient(0, 1200, 0, 1920);
        grad.addColorStop(0, 'rgba(5,5,7,0)');
        grad.addColorStop(1, 'rgba(5,5,7,0.88)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 1200, 1080, 720);

        ctx.textAlign = 'center';
        if (recipientName) {
          ctx.font = '500 28px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.fillText(`FOR ${recipientName.toUpperCase()}`, 540, 1520);
        }
        ctx.font = 'italic 400 50px "Playfair Display", Georgia, serif';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        const words = preset.finaleQuote.split(' ');
        let line = '';
        let y = 1605;
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width > 860) {
            ctx.fillText(line, 540, y);
            line = word;
            y += 66;
          } else {
            line = test;
          }
        }
        if (line) ctx.fillText(line, 540, y);

        ctx.font = '500 22px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillText('THEFLOWLABS.ONLINE', 540, 1845);

        const a = document.createElement('a');
        a.download = `bloom-${flowerType}.png`;
        a.href = out.toDataURL('image/png');
        a.click();
      };
      onCaptureReady(captureWallpaper);
    }

    onLog?.(`init: ${flowerType} · ${animationStyle} · ${themeMeta.name}`);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!reduceMotion.matches) {
        uniforms.uTime.value += dt;
        fireflyUniforms.uTime.value += dt;
      }

      const energy = getAudioEnergyRef.current?.() ?? 0;
      uniforms.uAudioEnergy.value = energy;
      fireflyUniforms.uAudioEnergy.value = energy;

      rippleStrength = Math.max(0, rippleStrength - dt * 1.6);
      uniforms.uRippleStrength.value = rippleStrength;

      if (isPlayingRef.current) {
        let next = progressRef.current + dt / CYCLE_DURATION_SEC;
        if (next >= 1) {
          next = 1;
        }
        progressRef.current = next;
        // Throttle React state sync to ~15Hz so controls remain razor-responsive
        if (now - lastUiSync > 66 || next >= 1) {
          lastUiSync = now;
          onProgressChange?.(next);
        }
      }

      const p = progressRef.current;
      uniforms.uProgress.value = p;

      if (skyMat) {
        const targetOpacity = p >= 0.66 ? Math.min(0.82, (p - 0.66) * 4.5) : 0;
        skyMat.opacity += (targetOpacity - skyMat.opacity) * 0.05;
      }

      if (!userInteracting) {
        const aspect = camera.aspect || 1;
        const zoomOut = Math.max(0, (1 / Math.max(.5, aspect) - .9) * 3.6);
        const angle = reduceMotion.matches ? .15 : -.30 + p * .64;
        const radius = (flowerType === 'sakura' ? 10.8 : 8.8) + zoomOut - Math.sin(p * Math.PI) * .9;
        const camY = flowerType === 'sunflower' ? 3.8 : 2.65;
        const parallaxX = reduceMotion.matches ? 0 : gyro.x * 0.22;
        const parallaxY = reduceMotion.matches ? 0 : gyro.y * 0.16;
        const targetX =
          (hasPhotoRef.current && p >= 0.84 ? 0 : Math.sin(angle) * radius) + parallaxX;
        const targetZ = hasPhotoRef.current && p >= 0.84 ? radius : Math.cos(angle) * radius;
        camera.position.x += (targetX - camera.position.x) * 0.03;
        camera.position.y += (camY + parallaxY - camera.position.y) * 0.03;
        camera.position.z += (targetZ - camera.position.z) * 0.03;
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('deviceorientation', handleOrientation);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      controls.removeEventListener('start', handleStart);
      controls.removeEventListener('end', handleEnd);
      controls.dispose();
      scene.remove(activeObject);
      scene.remove(fireflies);
      fireflyGeom.dispose();
      fireflyMat.dispose();
      if (skyPoints) scene.remove(skyPoints);
      skyGeom?.dispose();
      skyMat?.dispose();
      disposeGeometry.dispose();
      disposeMaterial.dispose();
      atlas.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [flowerType, messageType, animationStyle, theme, photoUrl, photoUrl2, recipientName, preset.finaleQuote, themeMeta.bgHex, themeMeta.accentHex, themeMeta.name, onCaptureReady, onLog, onProgressChange]);

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{ backgroundColor: themeMeta.bgHex }}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {webglError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#050507]/95 p-6 text-center">
          <div className="max-w-sm space-y-2 rounded-2xl border border-white/10 bg-[#0c0c10] p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-300">WebGL Fallback</p>
            <p className="text-xs text-white/70 leading-relaxed">{webglError}</p>
          </div>
        </div>
      )}

      {/* Read Phase: Clickable Multilingual Spotlight Card (Web Speech voiceover) */}
      {showOverlays && currentPhase === 'read' && !readDismissed && (
        <div className="absolute inset-x-3 sm:inset-x-4 bottom-24 sm:bottom-28 flex justify-center z-10 pointer-events-none">
          <div className="pointer-events-auto max-w-xl w-full rounded-2xl border border-white/10 bg-[#0c0c10]/82 backdrop-blur-md px-3.5 sm:px-5 py-3 sm:py-4 shadow-2xl">
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.18em] text-white/50 mb-2.5">
              <span>Tap to listen · {preset.phrases.length} Languages</span>
              <button
                type="button"
                onClick={() => setReadDismissed(true)}
                aria-label="Close languages card"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-white/75 hover:text-white transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {featuredPhrases.map((item) => {
                const isSpeaking = speakingLang === item.lang;
                return (
                  <button
                    key={item.lang}
                    type="button"
                    onClick={() => handleSpeakPhrase(item)}
                    className={`text-left rounded-xl border px-2.5 sm:px-3 py-2 transition ${
                      isSpeaking
                        ? 'border-white/40 bg-white/15'
                        : 'border-white/8 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs sm:text-sm font-medium text-white truncate">{item.text}</p>
                      <Volume2
                        className={`w-3 h-3 shrink-0 ${
                          isSpeaking ? 'text-rose-300 animate-pulse' : 'text-white/30'
                        }`}
                      />
                    </div>
                    <p className="text-[10px] sm:text-[11px] font-mono text-white/45 mt-0.5 truncate">
                      {item.lang} · {item.english}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Finale Phase: Poetic serif quote & custom note */}
      {showOverlays && currentPhase === 'finale' && (!hasPhotoLoaded || customNote || recipientName) && (
        <div className="pointer-events-none absolute inset-x-3 sm:inset-x-4 bottom-24 sm:bottom-28 flex justify-center z-10">
          <div className="max-w-xl w-full text-center rounded-2xl border border-white/10 bg-[#0c0c10]/75 backdrop-blur-md px-4 sm:px-6 py-4 sm:py-5 shadow-2xl">
            {(recipientName || senderName) && (
              <p className="text-[10px] sm:text-xs font-mono uppercase tracking-[0.2em] text-white/55 mb-1.5">
                {recipientName ? `For ${recipientName}` : ''}
                {recipientName && senderName ? ' · ' : ''}
                {senderName ? `From ${senderName}` : ''}
              </p>
            )}
            <p
              className="text-base sm:text-2xl text-white/95 italic leading-relaxed"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              “{preset.finaleQuote}”
            </p>
            {customNote && (
              <p className="mt-2.5 text-xs sm:text-sm text-white/75 leading-relaxed max-w-md mx-auto">
                {customNote}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
