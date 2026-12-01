export interface HudParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  pulseSpeed: number;
  tone: 'cyan' | 'sky' | 'emerald';
}

export interface HudLink {
  fromIndex: number;
  toIndex: number;
  distance: number;
  alpha: number;
}

export interface HudSweepPulse {
  angleRad: number;
  waveOffset: number;
}

export function computeTargetParticleCount(width: number, height: number): number {
  const area = Math.max(1, width * height);
  // Scales smoothly between 28 (mobile) and 68 (wide desktop) without overloading CPU rendering
  const raw = Math.round(area / 22000);
  return Math.max(28, Math.min(68, raw));
}

export function createHudParticles(
  count: number,
  width: number,
  height: number,
  randomFn: () => number = Math.random,
): HudParticle[] {
  const safeCount = Math.max(0, Math.floor(count));
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const tones: HudParticle['tone'][] = ['cyan', 'cyan', 'sky', 'emerald'];
  const particles: HudParticle[] = [];

  for (let i = 0; i < safeCount; i++) {
    const speed = 12 + randomFn() * 22; // px per second
    const angle = randomFn() * Math.PI * 2;
    particles.push({
      x: randomFn() * safeW,
      y: randomFn() * safeH,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 1.1 + randomFn() * 1.7,
      phase: randomFn() * Math.PI * 2,
      pulseSpeed: 1.2 + randomFn() * 1.8,
      tone: tones[i % tones.length],
    });
  }

  return particles;
}

export function stepHudParticles(
  particles: HudParticle[],
  dtSeconds: number,
  width: number,
  height: number,
  pointer?: { x: number; y: number; active: boolean },
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds));
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const margin = 16;

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.phase += p.pulseSpeed * dt;

    if (pointer?.active) {
      const dx = pointer.x - p.x;
      const dy = pointer.y - p.y;
      const distSq = dx * dx + dy * dy;
      const influenceRadius = 190;
      if (distSq > 25 && distSq < influenceRadius * influenceRadius) {
        const dist = Math.sqrt(distSq);
        const pull = (1 - dist / influenceRadius) * 16 * dt;
        p.x += (dx / dist) * pull;
        p.y += (dy / dist) * pull;
      }
    }

    if (p.x < -margin) p.x = safeW + margin;
    else if (p.x > safeW + margin) p.x = -margin;

    if (p.y < -margin) p.y = safeH + margin;
    else if (p.y > safeH + margin) p.y = -margin;
  }
}

export function findHudLinks(
  particles: readonly HudParticle[],
  maxDistance = 155,
): HudLink[] {
  const links: HudLink[] = [];
  const maxDistSq = maxDistance * maxDistance;

  for (let i = 0; i < particles.length; i++) {
    const a = particles[i];
    for (let j = i + 1; j < particles.length; j++) {
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= maxDistSq) {
        const distance = Math.sqrt(distSq);
        const alpha = (1 - distance / maxDistance) * 0.24;
        links.push({
          fromIndex: i,
          toIndex: j,
          distance,
          alpha,
        });
      }
    }
  }

  return links;
}

export function advanceHudSweep(
  current: HudSweepPulse,
  dtSeconds: number,
): HudSweepPulse {
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds));
  const twoPi = Math.PI * 2;
  return {
    angleRad: (current.angleRad + dt * 0.42) % twoPi,
    waveOffset: (current.waveOffset + dt * 52) % 10000,
  };
}
