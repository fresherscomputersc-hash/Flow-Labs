'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BLOOM_THEMES, FLOWERS, type BloomTheme, type FlowerType } from '@/lib/bloom-data';
import { BotanicalStill } from './botanical-still';
import { buildSpecimen, clampProgress, frameSpecimen } from './botanical-specimen';

export interface BotanicalBloomCanvasProps {
  flowerType: FlowerType;
  theme?: BloomTheme;
  progress: number;
  isPlaying?: boolean;
  onProgressChange?: (next: number) => void;
  className?: string;
}

const CYCLE_MS = 28000;
const SNAP_AT = 0.48;

export function BotanicalBloomCanvas({
  flowerType,
  theme = 'default',
  progress,
  isPlaying = false,
  onProgressChange,
  className,
}: BotanicalBloomCanvasProps) {
  const stage = useRef<HTMLDivElement>(null);
  const paint = useRef<((p: number) => void) | null>(null);
  const wake = useRef<(() => void) | null>(null);
  const position = useRef(clampProgress(progress));
  const lastReported = useRef<number | null>(null);
  const report = useRef(onProgressChange);
  const opened = useRef(position.current >= SNAP_AT);
  const [isOpen, setIsOpen] = useState(opened.current);
  const [hasFrame, setHasFrame] = useState(false);

  const present = useCallback((p: number) => {
    const open = p >= SNAP_AT;
    if (open !== opened.current) {
      opened.current = open;
      setIsOpen(open);
    }
    paint.current?.(p);
  }, []);

  useLayoutEffect(() => { report.current = onProgressChange; }, [onProgressChange]);

  useLayoutEffect(() => {
    const p = clampProgress(progress);
    // Acknowledge the clock's own updates without rewinding between reports.
    if (!isPlaying || p !== lastReported.current) {
      position.current = p;
      lastReported.current = null;
      present(p);
    }
    wake.current?.();
  }, [progress, isPlaying, present]);

  useLayoutEffect(() => {
    const host = stage.current;
    if (!host || !isPlaying) return;

    let frame: number | null = null;
    let previous: number | null = null;
    let lastSync = 0;
    let visible = true;

    const pause = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      previous = null;
    };

    const tick = (now: number) => {
      frame = null;
      if (!visible || document.hidden || position.current >= 1) {
        previous = null;
        return;
      }
      if (previous !== null) {
        const next = clampProgress(position.current + Math.min(66, now - previous) / CYCLE_MS);
        position.current = next;
        present(next);
        if (now - lastSync >= 48 || next === 1) {
          lastSync = now;
          lastReported.current = next;
          report.current?.(next);
        }
      }
      previous = position.current === 1 ? null : now;
      ensureFrame();
    };

    function ensureFrame() {
      if (!visible || document.hidden) pause();
      else if (frame === null && position.current < 1) frame = requestAnimationFrame(tick);
    }

    wake.current = ensureFrame;
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((entries) => {
      visible = entries.at(-1)?.isIntersecting ?? visible;
      ensureFrame();
    }) : null;
    if (observer) observer.observe(host);
    document.addEventListener('visibilitychange', ensureFrame);
    ensureFrame();

    return () => {
      pause();
      wake.current = null;
      observer?.disconnect();
      document.removeEventListener('visibilitychange', ensureFrame);
    };
  }, [isPlaying, present]);

  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cleanup: (() => void) | undefined;

    function initialize() {
      if (!host) return;
      cleanup?.();
      cleanup = undefined;
      setHasFrame(false);
      if (motion.matches) return;

      const canvas = document.createElement('canvas');
      canvas.className = 'block h-full w-full';
      let renderer: THREE.WebGLRenderer;
      try {
        const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
        if (!context) return;
        renderer = new THREE.WebGLRenderer({ canvas, context });
      } catch {
        return;
      }

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
      const specimen = buildSpecimen(flowerType, theme);
      scene.add(specimen.root);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const key = new THREE.DirectionalLight('#ffe6ca', 2.45);
      key.position.set(-3.5, 6.5, 4.6);
      key.target.position.set(0, 2.1, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = key.shadow.camera.bottom = -3.2;
      key.shadow.camera.right = key.shadow.camera.top = 3.2;
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 13;
      key.shadow.normalBias = 0.012;
      key.shadow.bias = -0.00025;
      key.shadow.intensity = 0.64;
      const rim = new THREE.DirectionalLight('#ffd3a6', 2.12);
      rim.position.set(3.8, 4.9, -3.4);
      const fill = new THREE.DirectionalLight('#dae3dd', 0.48);
      fill.position.set(5, 0.9, 5);
      scene.add(key, key.target, rim, fill, new THREE.HemisphereLight('#e5d5c1', '#5c594d', 0.87));
      host.append(canvas);

      let width = 0;
      let height = 0;
      let lost = false;
      let ready = false;
      let lastDraw = -1;

      const draw = (p: number) => {
        const shot = Math.min(p, 0.72);
        if (lost || width < 2 || height < 2 || shot === lastDraw) return;
        lastDraw = shot;
        specimen.pose(shot);
        frameSpecimen(camera, flowerType, width / height, shot);
        renderer.render(scene, camera);
        if (!ready) {
          ready = true;
          setHasFrame(true);
        }
      };
      const resize = () => {
        const nextWidth = host.clientWidth;
        const nextHeight = host.clientHeight;
        if (lost || nextWidth < 2 || nextHeight < 2) return;
        width = nextWidth;
        height = nextHeight;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65, Math.sqrt(1800000 / (width * height))));
        renderer.setSize(width, height, false);
        lastDraw = -1;
        draw(position.current);
      };
      const onLost = (event: Event) => {
        event.preventDefault();
        ready = false;
        lost = true;
        setHasFrame(false);
      };
      const onRestored = () => {
        lost = false;
        resize();
      };
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
      observer?.observe(host);
      window.addEventListener('resize', resize);
      paint.current = draw;

      cleanup = () => {
        paint.current = null;
        observer?.disconnect();
        window.removeEventListener('resize', resize);
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        specimen.dispose();
        key.shadow.dispose();
        scene.clear();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      };
      resize();
    }

    initialize();
    motion.addEventListener('change', initialize);
    return () => {
      motion.removeEventListener('change', initialize);
      cleanup?.();
    };
  }, [flowerType, theme]);

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className ?? ''}`}
      role="img"
      aria-label={`${FLOWERS[flowerType].name} specimen`}
      style={{
        backgroundColor: BLOOM_THEMES[theme].bgHex,
        backgroundImage: 'radial-gradient(ellipse at 38% 32%, #6e4a3724 0%, #42302510 48%, transparent 76%)',
      }}
    >
      {!hasFrame && <BotanicalStill flowerType={flowerType} isOpen={isOpen} />}
      <div ref={stage} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ visibility: hasFrame ? 'visible' : 'hidden' }} />
    </div>
  );
}

export default BotanicalBloomCanvas;
