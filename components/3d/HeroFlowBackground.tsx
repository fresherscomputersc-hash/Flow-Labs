'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export function HeroFlowBackground() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let animId: number | null = null;
    let isVisible = true;

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    try {
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || 640;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
      camera.position.set(18, 32, 115);
      camera.lookAt(0, -4, 0);

      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);

      const cols = 64;
      const rows = 36;
      const numParticles = cols * rows;
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(numParticles * 3);
      const originalY = new Float32Array(numParticles);

      const spacingX = 4.6;
      const spacingZ = 4.0;
      const offsetX = (cols * spacingX) / 2;
      const offsetZ = (rows * spacingZ) / 2;

      let idx = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * spacingX - offsetX;
          const z = r * spacingZ - offsetZ;
          const y = Math.sin(c * 0.16) * Math.cos(r * 0.18) * 3.5;
          positions[idx * 3] = x;
          positions[idx * 3 + 1] = y;
          positions[idx * 3 + 2] = z;
          originalY[idx] = y;
          idx++;
        }
      }

      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const material = new THREE.PointsMaterial({
        color: 0x22d3ee,
        size: 1.5,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
      });

      const particleSystem = new THREE.Points(geometry, material);
      scene.add(particleSystem);

      const linesGroup = new THREE.Group();
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
      });

      for (let r = 0; r < rows; r += 2) {
        const linePoints: THREE.Vector3[] = [];
        for (let c = 0; c < cols; c++) {
          const pIdx = r * cols + c;
          linePoints.push(new THREE.Vector3(positions[pIdx * 3], positions[pIdx * 3 + 1], positions[pIdx * 3 + 2]));
        }
        const lineGeom = new THREE.BufferGeometry().setFromPoints(linePoints);
        linesGroup.add(new THREE.Line(lineGeom, lineMat));
      }
      scene.add(linesGroup);

      let mouseX = 0;
      let mouseY = 0;
      let targetRotX = 0;
      let targetRotY = 0;

      const handlePointer = (clientX: number, clientY: number) => {
        const rect = container.getBoundingClientRect();
        mouseX = ((clientX - rect.left) / (rect.width || 1)) * 2 - 1;
        mouseY = -(((clientY - rect.top) / (rect.height || 1)) * 2 - 1);
        targetRotY = mouseX * 0.3;
        targetRotX = -mouseY * 0.18;
      };

      const onMouseMove = (e: MouseEvent) => handlePointer(e.clientX, e.clientY);
      const onTouchMove = (e: TouchEvent) => {
        if (e.touches.length > 0) {
          handlePointer(e.touches[0].clientX, e.touches[0].clientY);
        }
      };

      window.addEventListener('mousemove', onMouseMove, { passive: true });
      window.addEventListener('touchmove', onTouchMove, { passive: true });

      const onResize = () => {
        if (!container || !renderer) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        camera.aspect = w / (h || 1);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      let clock = 0;
      const posArray = geometry.attributes.position.array as Float32Array;

      const render = () => {
        if (!prefersReducedMotion) {
          animId = requestAnimationFrame(render);
        }
        if (!isVisible) return;

        clock += 0.016;

        let p = 0;
        const pointerWorldX = mouseX * 110;
        const pointerWorldZ = -mouseY * 60;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = posArray[p * 3];
            const pz = posArray[p * 3 + 2];
            const dist = Math.hypot(px - pointerWorldX, pz - pointerWorldZ);
            const ripple = dist < 45 ? Math.cos((dist / 45) * Math.PI * 0.5) * 6.5 : 0;

            const wave1 = Math.sin(c * 0.14 + clock * 1.1) * 4.2;
            const wave2 = Math.cos(r * 0.19 + clock * 0.75) * 3.4;
            posArray[p * 3 + 1] = originalY[p] + wave1 + wave2 + ripple;
            p++;
          }
        }
        geometry.attributes.position.needsUpdate = true;

        linesGroup.children.forEach((child, lIdx) => {
          const line = child as THREE.Line;
          const r = lIdx * 2;
          const linePos = line.geometry.attributes.position.array as Float32Array;
          for (let c = 0; c < cols; c++) {
            const pIdx = r * cols + c;
            linePos[c * 3] = posArray[pIdx * 3];
            linePos[c * 3 + 1] = posArray[pIdx * 3 + 1];
            linePos[c * 3 + 2] = posArray[pIdx * 3 + 2];
          }
          line.geometry.attributes.position.needsUpdate = true;
        });

        camera.position.x += (18 + targetRotY * 28 - camera.position.x) * 0.05;
        camera.position.y += (32 + targetRotX * 18 - camera.position.y) * 0.05;
        camera.lookAt(0, -4, 0);

        renderer.render(scene, camera);
      };

      render();

      return () => {
        if (animId) cancelAnimationFrame(animId);
        observer.disconnect();
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('resize', onResize);
        renderer.dispose();
      };
    } catch (e) {
      console.warn('Hero WebGL background fallback:', e);
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 -z-10 pointer-events-none overflow-hidden select-none"
      style={{
        maskImage: 'radial-gradient(ellipse 85% 70% at 65% 45%, black 15%, transparent 90%)',
        WebkitMaskImage: 'radial-gradient(ellipse 85% 70% at 65% 45%, black 15%, transparent 90%)',
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
