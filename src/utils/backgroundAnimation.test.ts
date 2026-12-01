import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceHudSweep,
  computeTargetParticleCount,
  createHudParticles,
  findHudLinks,
  stepHudParticles,
} from './backgroundAnimation';

test('computeTargetParticleCount scales smoothly and stays bounded', () => {
  assert.equal(computeTargetParticleCount(390, 844), 28);
  const desktopCount = computeTargetParticleCount(1440, 900);
  assert.ok(desktopCount >= 50 && desktopCount <= 68);
  assert.equal(computeTargetParticleCount(4000, 3000), 68);
});

test('createHudParticles initializes requested count within bounds', () => {
  let seq = 0.1;
  const rng = () => {
    seq = (seq + 0.23) % 1;
    return seq;
  };
  const particles = createHudParticles(12, 1200, 800, rng);
  assert.equal(particles.length, 12);
  for (const p of particles) {
    assert.ok(p.x >= 0 && p.x <= 1200);
    assert.ok(p.y >= 0 && p.y <= 800);
    assert.ok(p.radius > 0);
  }
});

test('stepHudParticles advances positions and wraps around viewport edges', () => {
  const particles = [
    {
      x: 110,
      y: 50,
      vx: 200,
      vy: 0,
      radius: 1.5,
      phase: 0,
      pulseSpeed: 1,
      tone: 'cyan' as const,
    },
  ];
  stepHudParticles(particles, 0.05, 100, 100);
  // 110 + 10 = 120 > 100 + 16 margin -> wraps to -16
  assert.equal(particles[0].x, -16);
});

test('findHudLinks connects only nearby particle pairs with bounded alpha', () => {
  const particles = [
    { x: 0, y: 0, vx: 0, vy: 0, radius: 1, phase: 0, pulseSpeed: 1, tone: 'cyan' as const },
    { x: 60, y: 80, vx: 0, vy: 0, radius: 1, phase: 0, pulseSpeed: 1, tone: 'sky' as const },
    { x: 500, y: 500, vx: 0, vy: 0, radius: 1, phase: 0, pulseSpeed: 1, tone: 'emerald' as const },
  ];
  const links = findHudLinks(particles, 150);
  assert.equal(links.length, 1);
  assert.equal(links[0].fromIndex, 0);
  assert.equal(links[0].toIndex, 1);
  assert.equal(links[0].distance, 100);
  assert.ok(links[0].alpha > 0 && links[0].alpha < 0.24);
});

test('advanceHudSweep advances radar angle and wave offset continuously', () => {
  const next = advanceHudSweep({ angleRad: 0, waveOffset: 0 }, 0.05);
  assert.ok(next.angleRad > 0);
  assert.ok(next.waveOffset > 0);
});
