import type { BranchNetworkLayout } from "@/components/dashboard/network-topology";
import { mulberry32, type Vec } from "@/lib/network/geometry";
import { HERO_FLAKES, STATE_WIDTH } from "./particle-shaders";

/**
 * Particle data. The mark lives in two float textures indexed by buffer slot (home, seed),
 * read by the drift, scatter and render programs alike. The network pose lives in the
 * vertex buffer: four vec4 attributes per particle, interleaved, after one vec4 that keeps
 * a copy of the mark's home for the Canvas2D fallback.
 *
 *   aHome   (x, y, z, tone + edge)       logo space: radius units, y up, anchor centre at 0
 *   aCurveA (p0.x, p0.y, p3.x, p3.y)     network pose, px relative to the network rect
 *   aCurveB (c1.x, c1.y, c2.x, c2.y)     filament controls, or (offset.x, offset.y, -, -) for clusters
 *   aMeta   (u, kind, seed, delay)       kind: see NetKind; u: filament parameter or node depth 0..1
 *   aMeta2  (nodeA, nodeB, lane, -)
 *
 * Seed texture: (size, blade + phase, life period, travel).
 */
export const FLOATS_PER_PARTICLE = 20;

export const NetKind = {
  Filament: 0,
  Node: 1,
  Core: 2,
  Tail: 3,
  Dust: 4,
} as const;

const PIVOT_X = 0.066;
const PIVOT_Y = -0.0674;
const BLADE: ReadonlyArray<readonly [number, number]> = [
  [0.185, 0.86],
  [0.631, 0.5512],
  [0.631, -0.1198],
  [0.185, -0.1198],
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function sdBlade(x: number, y: number): number {
  let d = 1e9;
  let s = 1;
  for (let i = 0; i < 4; i++) {
    const a = BLADE[i]!;
    const b = BLADE[(i + 3) % 4]!;
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const wx = x - a[0];
    const wy = y - a[1];
    const proj = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const px = wx - ex * proj;
    const py = wy - ey * proj;
    d = Math.min(d, px * px + py * py);
    const c0 = y >= a[1];
    const c1 = y < b[1];
    const c2 = ex * wy > ey * wx;
    if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) s *= -1;
  }
  return s * Math.sqrt(d);
}

function rotateAroundPivot(x: number, y: number, a: number): [number, number] {
  const dx = x - PIVOT_X;
  const dy = y - PIVOT_Y;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [PIVOT_X + dx * c - dy * s, PIVOT_Y + dx * s + dy * c];
}

type LogoSample = { x: number; y: number; z: number; w: number; s0: number; s1: number; s2: number; s3: number; blade: number; along: number };

/** The original mark sampling: sheen-weighted density, five tones, edge-aware drift travel. */
function sampler(seed: number) {
  const random = mulberry32(seed);
  const bladeAngles = [0, (-2 * Math.PI) / 3, (2 * Math.PI) / 3];
  return (blade: number): LogoSample | null => {
    const lx = 0.185 + random() * (0.631 - 0.185);
    const ly = -0.1198 + random() * (0.86 + 0.1198);
    const d = sdBlade(lx, ly);
    if (d > -0.004) return null;
    const edgeDepth = -d;
    const sheen = 0.55 + 0.45 * Math.sin(lx * 8.8 + ly * 4.8);
    if (random() > 0.58 + 0.42 * sheen) return null;
    const [x, y] = rotateAroundPivot(lx, ly, bladeAngles[blade]!);
    const q = random();
    const tone = sheen > 0.76 ? (q < 0.38 ? 3 : q < 0.72 ? 4 : 2) : q < 0.3 ? 0 : q < 0.6 ? 1 : q < 0.86 ? 2 : 3;
    const thickness = Math.sqrt(clamp(edgeDepth / 0.16, 0.08, 1));
    const safeScale = clamp(edgeDepth / 0.09, 0.12, 1);
    return {
      x,
      y,
      z: (random() * 2 - 1) * thickness * 0.45,
      w: tone + clamp(edgeDepth / 0.16, 0, 0.92) * 0.9,
      s0: tone === 4 ? 1.8 : random() < 0.22 ? 2.0 : 1.35,
      s1: blade + random() * 0.999,
      s2: 2.6 + random() * 3.4,
      s3: (0.07 + random() * 0.12) * safeScale,
      blade,
      along: Math.hypot(lx - PIVOT_X, ly - PIVOT_Y) / 0.93,
    };
  };
}

export interface LogoPose {
  count: number;
  rows: number;
  /** Home and seed textures, indexed by buffer slot. */
  home: Float32Array;
  seed: Float32Array;
  /** Buffer slot for each particle in angle order; a fixed shuffle so any prefix is a uniform sample. */
  slot: Uint32Array;
  delay: Float32Array;
  netSeed: Float32Array;
}

export function buildLogoPose(count: number): LogoPose {
  const sample = sampler(1337);
  const rnd = mulberry32(2024);
  const samples: LogoSample[] = [];
  let guard = 0;
  while (samples.length < count && guard < count * 80) {
    guard++;
    const s = sample(samples.length % 3);
    if (s) samples.push(s);
  }
  const angle = (s: LogoSample) => Math.atan2(-(s.y - PIVOT_Y), s.x - PIVOT_X);
  samples.sort((a, b) => angle(a) - angle(b));

  const rows = Math.ceil(count / STATE_WIDTH);
  const home = new Float32Array(rows * STATE_WIDTH * 4);
  const seed = new Float32Array(rows * STATE_WIDTH * 4);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = order[i]!;
    order[i] = order[j]!;
    order[j] = t;
  }
  const slot = Uint32Array.from(order);
  const delay = new Float32Array(count);
  const netSeed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const s = samples[i]!;
    const o = slot[i]! * 4;
    home[o] = s.x;
    home[o + 1] = s.y;
    home[o + 2] = s.z;
    home[o + 3] = s.w;
    seed[o] = s.s0;
    seed[o + 1] = s.s1;
    seed[o + 2] = s.s2;
    seed[o + 3] = s.s3;
    delay[i] = Math.min(1, s.blade * 0.24 + (1 - clamp(s.along, 0, 1)) * 0.5 + rnd() * 0.1);
    netSeed[i] = rnd();
  }
  return { count, rows, home, seed, slot, delay, netSeed };
}

/**
 * Flake records in the particle buffer layout: home in aCurveA, seed in aCurveB. Each spawn point
 * is a blade sample whose lowest rotated copy marks where the flake peels off.
 */
export function buildFlakes(count = HERO_FLAKES): Float32Array {
  const sample = sampler(7331);
  const out = new Float32Array(count * FLOATS_PER_PARTICLE);
  let n = 0;
  let guard = 0;
  while (n < count && guard < count * 80) {
    guard++;
    const s = sample(n % 3);
    if (!s) continue;
    out.set([s.x, s.y, s.z, s.w, s.s0, s.s1, s.s2, s.s3], n * FLOATS_PER_PARTICLE + 4);
    n++;
  }
  return out;
}

type NetTarget = {
  kind: number;
  p0: Vec;
  c1: Vec;
  c2: Vec;
  p3: Vec;
  u: number;
  nodeA: number;
  nodeB: number;
  lane: number;
  angle: number;
};

function bezier(p0: Vec, c1: Vec, c2: Vec, p3: Vec, t: number): Vec {
  const m = 1 - t;
  return {
    x: m * m * m * p0.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p3.x,
    y: m * m * m * p0.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p3.y,
  };
}

/**
 * Samples the shared branch topology into one target per particle. Shares follow the old
 * Canvas2D network so the preview keeps its identity: trunks heavier than leaves, live
 * bridges brighter than latent ones, a dense core and small node clusters.
 */
export function buildNetworkTargets(layout: BranchNetworkLayout, count: number): NetTarget[] {
  const rnd = mulberry32(4099);
  const { core, nodes, edges, bridges, compact } = layout;
  const targets: NetTarget[] = [];

  const edgePool: number[] = [];
  edges.forEach((e, i) => {
    const copies = e.tier === 1 ? 6 : e.tier === 2 ? 4 : 2;
    for (let c = 0; c < copies; c++) edgePool.push(i);
  });
  const bridgePool: number[] = [];
  bridges.forEach((b, i) => {
    const copies = b.isLive ? 5 : 1;
    for (let c = 0; c < copies; c++) bridgePool.push(i);
  });
  const tails = nodes.filter((n) => n.tailTip !== null);
  const coreR = compact ? 15 : 20;

  let maxDepth = 1;
  for (const n of nodes) maxDepth = Math.max(maxDepth, Math.hypot(n.pos.x - core.x, n.pos.y - core.y));

  const angleOf = (p: Vec) => Math.atan2(p.y - core.y, p.x - core.x);

  for (let k = 0; k < count; k++) {
    const r = rnd();
    let t: NetTarget;
    if (r < 0.56 && edgePool.length) {
      const e = edges[edgePool[Math.floor(rnd() * edgePool.length)]!]!;
      const spread = e.tier === 1 ? 3.2 : e.tier === 2 ? 2.4 : 1.6;
      const lane = (rnd() - 0.5) * 2 * spread + (rnd() - 0.5) * 0.8;
      const u = rnd();
      const from = e.fromIndex === "core" ? -1 : e.fromIndex;
      t = { kind: 0, p0: e.p0, c1: e.c1, c2: e.c2, p3: e.p3, u, nodeA: from, nodeB: e.toIndex, lane, angle: angleOf(bezier(e.p0, e.c1, e.c2, e.p3, u)) };
    } else if (r < 0.62 && tails.length) {
      const n = tails[Math.floor(rnd() * tails.length)]!;
      const tip = n.tailTip!;
      const len = Math.hypot(tip.x - n.pos.x, tip.y - n.pos.y);
      const c1 = { x: n.pos.x + n.tangent.x * len * 0.4, y: n.pos.y + n.tangent.y * len * 0.4 };
      const c2 = { x: n.pos.x + n.tangent.x * len * 0.75, y: n.pos.y + n.tangent.y * len * 0.75 };
      const u = Math.pow(rnd(), 0.8);
      t = { kind: 3, p0: n.pos, c1, c2, p3: tip, u, nodeA: n.index, nodeB: n.index, lane: (rnd() - 0.5) * 1.6, angle: angleOf(n.pos) };
    } else if (r < 0.8 && bridgePool.length) {
      const b = bridges[bridgePool[Math.floor(rnd() * bridgePool.length)]!]!;
      const u = rnd();
      t = { kind: 0, p0: b.p0, c1: b.c1, c2: b.c2, p3: b.p3, u, nodeA: b.fromIndex, nodeB: b.toIndex, lane: (rnd() - 0.5) * (b.isLive ? 2.4 : 1.2), angle: angleOf(bezier(b.p0, b.c1, b.c2, b.p3, u)) };
    } else if (r < 0.835) {
      const theta = rnd() * Math.PI * 2;
      const rad = (rnd() < 0.55 ? 0.78 + rnd() * 0.3 : Math.pow(rnd(), 0.7) * 0.9) * coreR;
      const off = { x: Math.cos(theta) * rad, y: Math.sin(theta) * rad };
      t = { kind: 2, p0: core, c1: off, c2: off, p3: core, u: 0, nodeA: -1, nodeB: -1, lane: 0, angle: -Math.PI / 2 + (rnd() - 0.5) * 3 };
    } else if (r < 0.95 && nodes.length) {
      const n = nodes[Math.floor(rnd() * nodes.length)]!;
      const nodeR = n.tier === 1 ? 6 : n.tier === 2 ? 4.8 : 3.8;
      const theta = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * nodeR;
      const off = { x: Math.cos(theta) * rad, y: Math.sin(theta) * rad };
      const depth = Math.hypot(n.pos.x - core.x, n.pos.y - core.y) / maxDepth;
      t = { kind: 1, p0: n.pos, c1: off, c2: off, p3: n.pos, u: depth, nodeA: n.index, nodeB: n.index, lane: 0, angle: angleOf(n.pos) };
    } else {
      const e = edges[Math.floor(rnd() * edges.length)]!;
      const base = bezier(e.p0, e.c1, e.c2, e.p3, rnd());
      const theta = rnd() * Math.PI * 2;
      const rad = 8 + rnd() * 22;
      const p = { x: base.x + Math.cos(theta) * rad, y: base.y + Math.sin(theta) * rad };
      t = { kind: 4, p0: p, c1: { x: 0, y: 0 }, c2: { x: 0, y: 0 }, p3: p, u: rnd(), nodeA: -2, nodeB: -2, lane: 0, angle: angleOf(p) };
    }
    targets.push(t);
  }

  targets.sort((a, b) => a.angle - b.angle);
  return targets;
}

/** Writes the static half of every particle: the fallback copy of home, its seed and delay. */
export function writeLogoPose(buffer: Float32Array, logo: LogoPose): void {
  for (let i = 0; i < logo.count; i++) {
    const slot = logo.slot[i]!;
    const o = slot * FLOATS_PER_PARTICLE;
    buffer[o] = logo.home[slot * 4]!;
    buffer[o + 1] = logo.home[slot * 4 + 1]!;
    buffer[o + 2] = logo.home[slot * 4 + 2]!;
    buffer[o + 3] = logo.home[slot * 4 + 3]!;
    buffer[o + 14] = logo.netSeed[i]!;
    buffer[o + 15] = logo.delay[i]!;
  }
}

export function writeNetworkPose(buffer: Float32Array, logo: LogoPose, targets: NetTarget[]): void {
  for (let i = 0; i < logo.count; i++) {
    const t = targets[i]!;
    const o = logo.slot[i]! * FLOATS_PER_PARTICLE;
    buffer[o + 4] = t.p0.x;
    buffer[o + 5] = t.p0.y;
    buffer[o + 6] = t.p3.x;
    buffer[o + 7] = t.p3.y;
    buffer[o + 8] = t.c1.x;
    buffer[o + 9] = t.c1.y;
    buffer[o + 10] = t.c2.x;
    buffer[o + 11] = t.c2.y;
    buffer[o + 12] = t.u;
    buffer[o + 13] = t.kind;
    buffer[o + 16] = t.nodeA;
    buffer[o + 17] = t.nodeB;
    buffer[o + 18] = t.lane;
  }
}
