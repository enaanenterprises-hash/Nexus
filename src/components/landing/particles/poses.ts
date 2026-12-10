import type { BranchNetworkLayout } from "@/components/dashboard/network-topology";
import { mulberry32, type Vec } from "@/lib/network/geometry";

/**
 * Particle buffer layout: five vec4 attributes per particle, interleaved.
 *
 *   aLogo   (x, y, z, tone)          mark-local position, units of the 100-unit mark box, pivot at 0
 *   aCurveA (p0.x, p0.y, p3.x, p3.y) network pose, px relative to the network rect
 *   aCurveB (c1.x, c1.y, c2.x, c2.y) filament controls, or (offset.x, offset.y, -, -) for clusters
 *   aMeta   (u, kind, seed, delay)   kind: see NetKind; u: filament parameter or node depth 0..1
 *   aMeta2  (nodeA, nodeB, lane, isLink)
 */
export const FLOATS_PER_PARTICLE = 20;

export const NetKind = {
  Filament: 0,
  Node: 1,
  Core: 2,
  Tail: 3,
  Dust: 4,
} as const;

/** Blade outline in the 100-unit mark box, rotated 0/120/240 degrees about the pivot. */
const BLADE: ReadonlyArray<readonly [number, number]> = [
  [59.25, 7.0],
  [81.55, 22.44],
  [81.55, 55.99],
  [59.25, 55.99],
];
const PIVOT: Vec = { x: 53.3, y: 53.37 };

function insidePolygon(x: number, y: number, poly: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function edgeDistance(x: number, y: number, poly: ReadonlyArray<readonly [number, number]>): number {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j]!;
    const [bx, by] = poly[i]!;
    const ex = bx - ax;
    const ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return d;
}

export interface LogoPose {
  count: number;
  /** x, y, z, tone per particle, sorted by angle around the pivot. */
  data: Float32Array;
  blade: Uint8Array;
  isLink: Uint8Array;
  /** Release delay 0..1: blades unspool tip-first, one after another. */
  delay: Float32Array;
  seed: Float32Array;
  /** Buffer slot for each angle-sorted particle; a fixed shuffle so any prefix is a uniform sample. */
  slot: Uint32Array;
}

export const LINK_SHARE = 0.05;

export function buildLogoPose(count: number): LogoPose {
  const rnd = mulberry32(1337);
  type Sample = { x: number; y: number; z: number; tone: number; blade: number; angle: number; along: number };
  const samples: Sample[] = [];
  const angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

  while (samples.length < count) {
    const bx = 59.25 + rnd() * 22.3;
    const by = 7 + rnd() * 48.99;
    if (!insidePolygon(bx, by, BLADE)) continue;
    const depth = edgeDistance(bx, by, BLADE);
    const blade = samples.length % 3;
    const a = angles[blade]!;
    const dx = bx - PIVOT.x;
    const dy = by - PIVOT.y;
    const x = (dx * Math.cos(a) - dy * Math.sin(a)) / 100;
    const y = (dx * Math.sin(a) + dy * Math.cos(a)) / 100;
    const thickness = Math.sqrt(Math.min(1, depth / 9));
    const rim = 1 - Math.min(1, depth / 1.6);
    const sheen = Math.pow(0.5 + 0.5 * Math.sin((bx + by) * 0.075 + blade * 2.1), 2);
    if (rim < 0.2 && rnd() > 0.55 + 0.45 * sheen) continue;
    const tone = Math.min(1, Math.max(0, 0.12 + 0.5 * sheen + 0.55 * rim + (rnd() - 0.5) * 0.22));
    samples.push({
      x,
      y,
      z: (rnd() * 2 - 1) * thickness,
      tone,
      blade,
      angle: Math.atan2(y, x),
      along: (55.99 - by) / 49,
    });
  }

  samples.sort((a, b) => a.angle - b.angle);

  const data = new Float32Array(count * 4);
  const blade = new Uint8Array(count);
  const isLink = new Uint8Array(count);
  const delay = new Float32Array(count);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const s = samples[i]!;
    data[i * 4] = s.x;
    data[i * 4 + 1] = s.y;
    data[i * 4 + 2] = s.z;
    data[i * 4 + 3] = s.tone;
    blade[i] = s.blade;
    seed[i] = rnd();
    isLink[i] = rnd() < LINK_SHARE ? 1 : 0;
    delay[i] = Math.min(1, s.blade * 0.24 + (1 - s.along) * 0.5 + rnd() * 0.1);
  }

  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  const slot = Uint32Array.from(order);

  return { count, data, blade, isLink, delay, seed, slot };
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

/** Writes the static logo half of every particle; the network half is written by writeNetworkPose. */
export function writeLogoPose(buffer: Float32Array, logo: LogoPose): void {
  for (let i = 0; i < logo.count; i++) {
    const o = logo.slot[i]! * FLOATS_PER_PARTICLE;
    buffer[o] = logo.data[i * 4]!;
    buffer[o + 1] = logo.data[i * 4 + 1]!;
    buffer[o + 2] = logo.data[i * 4 + 2]!;
    buffer[o + 3] = logo.data[i * 4 + 3]!;
    buffer[o + 14] = logo.seed[i]!;
    buffer[o + 15] = logo.delay[i]!;
    buffer[o + 19] = logo.isLink[i]!;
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
