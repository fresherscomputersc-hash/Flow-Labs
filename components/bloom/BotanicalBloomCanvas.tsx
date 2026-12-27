'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BLOOM_THEMES, FLOWERS, type BloomArrangement, type BloomTheme, type FlowerType } from '@/lib/bloom-data';
import { BotanicalStill } from './botanical-still';
import { buildBouquet, buildSpecimen, clampProgress, getPerspectiveTarget } from './botanical-specimen';

export interface BotanicalBloomCanvasProps {
  flowerType: FlowerType;
  arrangement?: BloomArrangement;
  theme?: BloomTheme;
  progress: number;
  isPlaying?: boolean;
  interactive?: boolean;
  onProgressChange?: (next: number) => void;
  className?: string;
}

const CYCLE_MS = 28000;
const SNAP_AT = 0.48;

export function BotanicalBloomCanvas({
  flowerType,
  arrangement = 'single',
  theme = 'default',
  progress,
  isPlaying = false,
  interactive = true,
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
        const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
        if (!context) return;
        renderer = new THREE.WebGLRenderer({ canvas, context });
      } catch {
        return;
      }

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
      const framing = getPerspectiveTarget(flowerType, arrangement);
      camera.position.set(
        Math.sin(-0.18) * framing.distance,
        framing.target.y + Math.sin(framing.elevation) * framing.distance,
        Math.cos(-0.18) * framing.distance,
      );

      const specimen = arrangement === 'bouquet'
        ? buildBouquet(flowerType, theme)
        : buildSpecimen(flowerType, theme);
      scene.add(specimen.root);

      const controls = new OrbitControls(camera, canvas);
      controls.target.copy(framing.target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.065;
      controls.enablePan = false;
      controls.enableZoom = interactive;
      controls.enableRotate = interactive;
      controls.minDistance = framing.minDistance;
      controls.maxDistance = framing.maxDistance;
      controls.minPolarAngle = 0.22;
      controls.maxPolarAngle = Math.PI * 0.56;
      controls.autoRotate = true;
      controls.autoRotateSpeed = arrangement === 'bouquet' ? 0.58 : 0.72;
      controls.update();

      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const key = new THREE.DirectionalLight('#ffead2', 2.65);
      key.position.set(-4.2, 7.6, 5.2);
      key.target.position.set(0, 2.2, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = key.shadow.camera.bottom = -4.2;
      key.shadow.camera.right = key.shadow.camera.top = 4.2;
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 16;
      key.shadow.normalBias = 0.015;
      key.shadow.bias = -0.00025;

      const rim = new THREE.DirectionalLight('#ffd7b2', 2.15);
      rim.position.set(4.5, 5.2, -4.4);
      const fill = new THREE.DirectionalLight('#dbe5de', 0.62);
      fill.position.set(5, 1.2, 5.4);
      scene.add(key, key.target, rim, fill, new THREE.HemisphereLight('#efe2d0', '#585348', 0.94));
      host.append(canvas);

      // Pause auto-rotation while user drags; resume gently after release
      let userDragging = false;
      let resumeTimer: number | null = null;
      const onStart = () => {
        userDragging = true;
        controls.autoRotate = false;
        if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      };
      const onEnd = () => {
        userDragging = false;
        if (resumeTimer !== null) window.clearTimeout(resumeTimer);
        resumeTimer = window.setTimeout(() => { if (!userDragging) controls.autoRotate = true; }, 3500);
      };
      controls.addEventListener('start', onStart);
      controls.addEventListener('end', onEnd);

      let width = 0;
      let height = 0;
      let lost = false;
      let ready = false;
      let rafId = 0;
      let disposed = false;

      const renderScene = () => {
        if (disposed || lost || width < 2 || height < 2) return;
        controls.update();
        renderer.render(scene, camera);
        if (!ready) {
          ready = true;
          setHasFrame(true);
        }
      };

      const loop = () => {
        if (disposed || lost) return;
        rafId = requestAnimationFrame(loop);
        if (document.hidden) return;
        renderScene();
      };

      const draw = (p: number) => {
        const shot = Math.min(Math.max(p, 0), 0.78);
        specimen.pose(shot);
        renderScene();
      };

      const resize = () => {
        const nextWidth = host.clientWidth;
        const nextHeight = host.clientHeight;
        if (lost || nextWidth < 2 || nextHeight < 2) return;
        width = nextWidth;
        height = nextHeight;
        const aspect = width / height;
        camera.aspect = aspect;
        // Pull back gently on tall narrow phone screens so the full bouquet stays framed
        const portraitPad = aspect < 0.85 ? 1 + (0.85 - aspect) * 0.65 : 1;
        controls.minDistance = framing.minDistance * portraitPad * 0.85;
        controls.maxDistance = framing.maxDistance * portraitPad * 1.15;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(1800000 / (width * height))));
        renderer.setSize(width, height, false);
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
      resize();
      rafId = requestAnimationFrame(loop);

      cleanup = () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        if (resumeTimer !== null) window.clearTimeout(resumeTimer);
        paint.current = null;
        controls.removeEventListener('start', onStart);
        controls.removeEventListener('end', onEnd);
        controls.dispose();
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
    }

    initialize();
    motion.addEventListener('change', initialize);
    return () => {
      motion.removeEventListener('change', initialize);
      cleanup?.();
    };
  }, [flowerType, arrangement, theme, interactive]);

  const bg = BLOOM_THEMES[theme].bgHex;
  const label = `${FLOWERS[flowerType].name}${arrangement === 'bouquet' ? ' bouquet' : ''} in 3D`;

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className ?? ''}`}
      role="img"
      aria-label={label}
      style={{
        backgroundColor: bg,
        backgroundImage: 'radial-gradient(ellipse at 38% 32%, #8b6a5228 0%, #4b392b14 52%, transparent 78%)',
        cursor: interactive ? 'grab' : 'default',
        touchAction: interactive ? 'none' : 'pan-y',
      }}
    >
      {!hasFrame && <BotanicalStill flowerType={flowerType} isOpen={isOpen} />}
      <div ref={stage} className="absolute inset-0" style={{ visibility: hasFrame ? 'visible' : 'hidden' }} />
      {hasFrame && interactive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2.5 rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] tracking-wide text-[#f0dfd0]/85 backdrop-blur-sm"
        >
          Drag to turn 3D
        </span>
      )}
    </div>
  );
}

export default BotanicalBloomCanvas;
