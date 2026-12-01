import { describe, expect, it } from 'vitest';
import { BOUNDS as WORLD } from '../../src/physics/collision';
import { BOUNDS, MAX_SPEED, acceptMove, sanitizeName, wrapAngle } from '../../src/net/protocol';
import { pushSample, sampleAt, type Sample } from '../../src/net/interpolate';
import { defaultEndpoint } from '../../src/net/client';

describe('MP-01 names', () => {
  it('keeps ordinary names, including Hindi', () => {
    expect(sanitizeName('Asha')).toBe('Asha');
    expect(sanitizeName('  आशा   Rao ')).toBe('आशा Rao');
  });
  it('removes control and direction-override characters and limits the length', () => {
    expect(sanitizeName('A\u202eb\u0007c')).toBe('Abc');
    expect(Array.from(sanitizeName('x'.repeat(50))).length).toBe(20);
  });
  it('falls back to Guest', () => {
    for (const v of [undefined, 42, '', '   ', '\u200b']) expect(sanitizeName(v)).toBe('Guest');
  });
});

describe('MP-02 the server checks every move', () => {
  const prev = { x: 0, z: 0, t: 1000 };
  it('accepts a normal step', () => {
    expect(acceptMove(prev, { x: 0.4, z: 0, h: 1, m: 1 }, 1083)).toEqual({ x: 0.4, z: 0, h: 1, m: 1 });
  });
  it('rejects teleports, junk and positions outside the town', () => {
    expect(acceptMove(prev, { x: 30, z: 0, h: 0, m: 1 }, 1083)).toBeNull();
    expect(acceptMove(prev, { x: NaN, z: 0, h: 0, m: 0 }, 1083)).toBeNull();
    expect(acceptMove(prev, { x: '1', z: 0, h: 0, m: 0 }, 1083)).toBeNull();
    expect(acceptMove(prev, null, 1083)).toBeNull();
    expect(acceptMove({ x: 61.9, z: 0, t: 0 }, { x: 62.5, z: 0, h: 0, m: 1 }, 100)).toBeNull();
  });
  it('allows running speed after a pause in updates', () => {
    expect(acceptMove(prev, { x: MAX_SPEED * 2, z: 0, h: 0, m: 1 }, 3000)).not.toBeNull();
  });
  it('wraps the heading', () => {
    expect(acceptMove(prev, { x: 0, z: 0, h: 7, m: 0 })?.h ?? 0).toBeCloseTo(7 - 2 * Math.PI, 6);
    expect(wrapAngle(-4)).toBeCloseTo(-4 + 2 * Math.PI, 6);
  });
  it('uses the same walkable area as the collision code', () => {
    expect(BOUNDS).toEqual({ x0: WORLD.minX, x1: WORLD.maxX, z0: WORLD.minZ, z1: WORLD.maxZ });
  });
});

describe('MP-03 smooth movement of other players', () => {
  const buf: Sample[] = [];
  pushSample(buf, { t: 0, x: 0, z: 0, h: 3, m: 1 });
  pushSample(buf, { t: 100, x: 1, z: 2, h: -3, m: 1 });
  it('interpolates between updates, turning the short way round', () => {
    const s = sampleAt(buf, 50)!;
    expect(s.x).toBeCloseTo(0.5);
    expect(s.z).toBeCloseTo(1);
    expect(Math.abs(s.h)).toBeGreaterThan(3); // through ±π, not through 0
  });
  it('holds the last position instead of guessing ahead', () => {
    expect(sampleAt(buf, 900)).toEqual({ x: 1, z: 2, h: -3, m: 1 });
  });
  it('ignores late or duplicate updates and keeps a short history', () => {
    pushSample(buf, { t: 50, x: 9, z: 9, h: 0, m: 0 });
    expect(buf).toHaveLength(2);
    for (let i = 1; i <= 40; i++) pushSample(buf, { t: 100 + i, x: 0, z: 0, h: 0, m: 0 });
    expect(buf.length).toBeLessThanOrEqual(24);
  });
  it('is empty before the first update', () => {
    expect(sampleAt([], 10)).toBeNull();
  });
});

describe('MP-04 endpoint', () => {
  it('uses the same address as the page, with secure websockets on https', () => {
    expect(defaultEndpoint({ protocol: 'http:', host: '192.168.1.5:5173' })).toBe('ws://192.168.1.5:5173/mp');
    expect(defaultEndpoint({ protocol: 'https:', host: 'abc.trycloudflare.com' })).toBe('wss://abc.trycloudflare.com/mp');
  });
});
