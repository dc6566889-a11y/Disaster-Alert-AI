import React, { useEffect, useRef } from 'react';
import {
  advanceHudSweep,
  computeTargetParticleCount,
  createHudParticles,
  findHudLinks,
  stepHudParticles,
  type HudParticle,
  type HudSweepPulse,
} from '../utils/backgroundAnimation';

export function JarvisBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth || 1280;
    let height = window.innerHeight || 800;
    let dpr = 1;

    let particles: HudParticle[] = createHudParticles(
      computeTargetParticleCount(width, height),
      width,
      height,
    );
    let sweep: HudSweepPulse = { angleRad: 0.4, waveOffset: 0 };
    const pointer = { x: width * 0.5, y: height * 0.35, active: false };
    let rafId: number | null = null;
    let lastTs = performance.now();

    let hubX = 0;
    let hubY = 0;
    let outerR = 180;
    let cachedSectorGrad: CanvasGradient | null = null;
    let cachedScanGrad: CanvasGradient | null = null;

    const rebuildCachedGeometry = () => {
      hubX = width > 900 ? width * 0.84 : width * 0.78;
      hubY = Math.min(250, height * 0.28);
      outerR = Math.min(width, height) * 0.24;

      const sectorGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, outerR);
      sectorGrad.addColorStop(0, 'rgba(34, 211, 238, 0.16)');
      sectorGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      cachedSectorGrad = sectorGrad;

      const scanGrad = ctx.createLinearGradient(0, -70, 0, 70);
      scanGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
      scanGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.065)');
      scanGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      cachedScanGrad = scanGrad;
    };

    const resize = () => {
      width = window.innerWidth || 1280;
      height = window.innerHeight || 800;
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      rebuildCachedGeometry();

      const targetCount = computeTargetParticleCount(width, height);
      if (Math.abs(particles.length - targetCount) > 6) {
        particles = createHudParticles(targetCount, width, height);
      }
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // 1. Holographic orbital radar core in upper-right cockpit zone
      ctx.save();
      ctx.translate(hubX, hubY);

      const ringRadii = [outerR, outerR * 0.74, outerR * 0.48];
      for (let idx = 0; idx < ringRadii.length; idx++) {
        ctx.beginPath();
        ctx.setLineDash(idx === 1 ? [10, 8] : idx === 2 ? [4, 6] : [18, 10]);
        ctx.lineDashOffset = idx % 2 === 0 ? -sweep.waveOffset * 0.35 : sweep.waveOffset * 0.28;
        ctx.arc(0, 0, ringRadii[idx], 0, Math.PI * 2);
        ctx.strokeStyle = idx === 0 ? 'rgba(34, 211, 238, 0.16)' : 'rgba(56, 189, 248, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.rotate(sweep.angleRad);
      if (cachedSectorGrad) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, outerR, -0.34, 0);
        ctx.closePath();
        ctx.fillStyle = cachedSectorGrad;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(outerR, 0);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // 2. Smooth horizontal holographic scan wave drifting down the cockpit
      if (cachedScanGrad) {
        const scanY = ((sweep.waveOffset * 1.4) % (height + 220)) - 110;
        ctx.save();
        ctx.translate(0, scanY);
        ctx.fillStyle = cachedScanGrad;
        ctx.fillRect(0, -70, width, 140);
        ctx.restore();
      }

      // 3. Batched telemetry constellation links (2 stroke calls instead of 100+)
      const linkDist = width < 640 ? 120 : 155;
      const links = findHudLinks(particles, linkDist);

      ctx.beginPath();
      for (let idx = 0; idx < links.length; idx++) {
        const link = links[idx];
        if (link.alpha < 0.12) {
          const a = particles[link.fromIndex];
          const b = particles[link.toIndex];
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      ctx.beginPath();
      for (let idx = 0; idx < links.length; idx++) {
        const link = links[idx];
        if (link.alpha >= 0.12) {
          const a = particles[link.fromIndex];
          const b = particles[link.toIndex];
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.2)';
      ctx.lineWidth = 0.95;
      ctx.stroke();

      // Batched traveling signal sparks along active links
      ctx.beginPath();
      for (let idx = 0; idx < links.length; idx += 4) {
        const link = links[idx];
        const a = particles[link.fromIndex];
        const b = particles[link.toIndex];
        const t = ((sweep.waveOffset * 0.008 + idx * 0.17) % 1 + 1) % 1;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        ctx.moveTo(px + 1.4, py);
        ctx.arc(px, py, 1.4, 0, Math.PI * 2);
      }
      ctx.fillStyle = 'rgba(165, 243, 252, 0.58)';
      ctx.fill();

      // 4. Cursor-proximity reticle links (single batched stroke)
      if (pointer.active) {
        const pointerRadius = 185;
        ctx.beginPath();
        for (const p of particles) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          if (dx * dx + dy * dy < pointerRadius * pointerRadius) {
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
          }
        }
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
        ctx.lineWidth = 0.95;
        ctx.stroke();
      }

      // 5. Batched glowing telemetry nodes (halo + core)
      ctx.beginPath();
      for (const p of particles) {
        ctx.moveTo(p.x + p.radius * 2.5, p.y);
        ctx.arc(p.x, p.y, p.radius * 2.5, 0, Math.PI * 2);
      }
      ctx.fillStyle = 'rgba(34, 211, 238, 0.11)';
      ctx.fill();

      ctx.beginPath();
      for (const p of particles) {
        ctx.moveTo(p.x + p.radius, p.y);
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      }
      ctx.fillStyle = 'rgba(103, 232, 249, 0.72)';
      ctx.fill();
    };

    const tick = (now: number) => {
      if (!document.hidden && now - lastTs >= 32) {
        const dt = (now - lastTs) / 1000;
        lastTs = now;
        stepHudParticles(particles, dt, width, height, pointer);
        sweep = advanceHudSweep(sweep, dt);
        drawFrame();
      } else if (document.hidden) {
        lastTs = now;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const handleMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handleMouseLeave = () => {
      pointer.active = false;
    };

    resize();
    drawFrame();

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    if (!prefersReducedMotion) {
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="jarvis-aurora-blob jarvis-aurora-left" />
      <div className="jarvis-aurora-blob jarvis-aurora-right" />
      <canvas
        ref={canvasRef}
        data-testid="jarvis-bg-canvas"
        className="block h-full w-full"
      />
    </div>
  );
}
