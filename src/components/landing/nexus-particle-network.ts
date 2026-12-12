import type { BranchNodeMeta } from "@/components/dashboard/BranchingNetworkCanvas";
import { computeBranchNetworkLayout } from "@/components/dashboard/network-topology";
import { TOTAL_EXTENSION_SLOTS, type ExtensionLink } from "@/lib/extensions";
import { add, bezier, clamp, mulberry32, polar, type Vec } from "@/lib/network/geometry";

export const DISSOLVE_CLUSTERS = 84;
export const ORB_CLUSTERS = 6;

export interface NetworkParticleInteraction {
  hoveredNodeIdx: number; // -1 if none
  activeNodeIdx: number; // -1 if none
  energy: number; // 0.22 idle, 0.68 responding, 1.0 thinking
  pulseSerial: number;
  pulseFromIdx: number; // -1 or 0..49
  pulseToIdx: number; // -1 or 0..49
}

const CORE_NODE_META: ReadonlyArray<Pick<BranchNodeMeta, "name" | "tierLabel" | "monogram">> = [
  { name: "Studio", tierLabel: "Audio & Stems", monogram: "St" },
  { name: "Cinema", tierLabel: "Video Timeline", monogram: "Cn" },
  { name: "Daily Brief", tierLabel: "Morning Context", monogram: "DB" },
  { name: "Focus Guard", tierLabel: "Deep Work", monogram: "FG" },
];

export const NETWORK_PREVIEW_NODES: BranchNodeMeta[] = Array.from(
  { length: TOTAL_EXTENSION_SLOTS },
  (_, idx) => {
    const featured = CORE_NODE_META[idx];
    if (featured) {
      return {
        slotId: `preview-${idx}`,
        status: "occupied",
        monogram: featured.monogram,
        name: featured.name,
        tierLabel: featured.tierLabel,
      };
    }
    return {
      slotId: `preview-${idx}`,
      status: "occupied",
      monogram: "",
      name: `Branch ${idx + 1}`,
      tierLabel: "Connected branch",
    };
  },
);

export const NETWORK_PREVIEW_LINKS: ExtensionLink[] = [
  {
    fromSlotIndex: 0,
    toSlotIndex: 1,
    fromId: "dev.nexus.studio",
    toId: "dev.nexus.cinema",
    kind: "content",
    channel: "studio.recording",
  },
  {
    fromSlotIndex: 2,
    toSlotIndex: 3,
    fromId: "dev.nexus.sample.daily-brief",
    toId: "dev.nexus.sample.focus-guard",
    kind: "capability",
    channel: "context",
  },
  {
    fromSlotIndex: 0,
    toSlotIndex: 2,
    fromId: "dev.nexus.studio",
    toId: "dev.nexus.sample.daily-brief",
    kind: "capability",
    channel: "context",
  },
];

export function getNetworkBottomClearance(width: number): number {
  return width < 540 ? 278 : 238;
}

/**
 * Computes the enlarged landing canopy layout using virtual height scaling so the
 * Singularity Core sits lower (above bottom chat UI) and the 50-node dome expands
 * taller and wider across the viewport without modifying shared dashboard layout files.
 */
export function computeLandingNetworkLayout(width: number, height: number) {
  const h = Math.max(200, height);
  const targetCoreY = Math.round(
    clamp(h - getNetworkBottomClearance(width), h * 0.56, h * 0.74),
  );
  const virtualH = Math.round(targetCoreY / 0.62);
  const virtualClearance = Math.max(104, virtualH - targetCoreY);
  const layout = computeBranchNetworkLayout(
    width,
    virtualH,
    TOTAL_EXTENSION_SLOTS,
    NETWORK_PREVIEW_LINKS,
    {
      mode: "embedded",
      bottomClearance: virtualClearance,
    },
  );
  return { ...layout, height: h };
}

function bezierTangent(p0: Vec, c1: Vec, c2: Vec, p3: Vec, t: number): Vec {
  const m = 1 - t;
  return {
    x: 3 * m * m * (c1.x - p0.x) + 6 * m * t * (c2.x - c1.x) + 3 * t * t * (p3.x - c2.x),
    y: 3 * m * m * (c1.y - p0.y) + 6 * m * t * (c2.y - c1.y) + 3 * t * t * (p3.y - c2.y),
  };
}

function strandControls(
  p0: Vec,
  c1: Vec,
  c2: Vec,
  p3: Vec,
  offsetScale: number,
): [Vec, Vec] {
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const len = Math.max(12, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  return [
    { x: c1.x + nx * offsetScale * len, y: c1.y + ny * offsetScale * len },
    { x: c2.x + nx * offsetScale * 0.65 * len, y: c2.y + ny * offsetScale * 0.65 * len },
  ];
}

interface RawFilamentTarget {
  docX: number;
  docY: number;
  tagB: number;
  roleAngle: number;
}

export interface NetworkFilamentTargetParams {
  logoCount: number;
  totalCount: number;
  stateWidth: number;
  rows: number;
  netOffsetX: number;
  netOffsetY: number;
  netWidth: number;
  netHeight: number;
  orbDocX: number;
  orbDocY: number;
  orbRadius: number;
}

/**
 * Samples pure-particle Network canopy filaments, live bridges, 50 node orbs,
 * molten Singularity Core, AND the split top-left Orb navigation sphere into an
 * RGBA32F lookup table covering BOTH Pool 1 (logo) and Pool 2 (falling snow flakes).
 *
 * Channel W encoding:
 * - [-3.5, 3.5]: primary canopy filaments & latent bridges (tangent angle in radians); tagB = target nodeIdx + u * 0.98
 * - [4.0, 8.4]: live glowing bridges; W = 4.0 + (angle + PI) * 0.7; tagB = bridge from + to * 0.01
 * - [10.0, 16.3]: 50 branch node particle orbs; W = 10.0 + theta; tagB = node.index + (isRim ? 0.5 : 0.0)
 * - [20.0, 26.3]: Singularity Core; W = 20.0 + theta; tagB = rimFrac (0..1)
 * - [30.0, 36.3]: Top-left Orb menu sphere; W = 30.0 + theta; tagB = rimFrac (0..1)
 * - < -5.0 (-10.0): ambient canopy stardust; tagB = flowOrder
 */
export function buildNetworkFilamentTargets(params: NetworkFilamentTargetParams): {
  data: Float32Array;
  coreDoc: [number, number];
  clusterTargets: Float32Array;
} {
  const {
    logoCount,
    totalCount,
    stateWidth,
    rows,
    netOffsetX,
    netOffsetY,
    netWidth,
    netHeight,
    orbDocX,
    orbDocY,
    orbRadius,
  } = params;

  const data = new Float32Array(stateWidth * rows * 4);
  const clusterTargets = new Float32Array(DISSOLVE_CLUSTERS * 2);
  if (logoCount <= 0 || totalCount <= 0 || netWidth < 20 || netHeight < 20) {
    return {
      data,
      coreDoc: [netOffsetX + netWidth * 0.5, netOffsetY + netHeight * 0.5],
      clusterTargets,
    };
  }

  const layout = computeLandingNetworkLayout(netWidth, netHeight);

  const rnd = mulberry32(4099);
  const tailSegments = layout.nodes
    .filter((node) => node.tailTip !== null)
    .map((node) => {
      const p0 = node.pos;
      const rawTip = node.tailTip!;
      const p3 = { x: clamp(rawTip.x, 10, netWidth - 10), y: clamp(rawTip.y, 10, netHeight - 24) };
      const len = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      const offset = ((node.index % 3) - 1) * 0.04;
      const c1 = add(p0, polar(len * 0.42, node.angle + offset));
      const c2 = add(p0, polar(len * 0.78, node.angle - offset));
      return { nodeIndex: node.index, p0, c1, c2, p3 };
    });

  // Weight Tier 1 trunks heavily for bold braided primary canopy filaments
  const edgePool: number[] = [];
  for (let i = 0; i < layout.edges.length; i++) {
    const e = layout.edges[i]!;
    const copies = e.tier === 1 ? 6 : e.tier === 2 ? 3 : 2;
    for (let c = 0; c < copies; c++) edgePool.push(i);
  }

  // Weight live links heavily so active Studio<->Cinema and Brief<->Focus synapses glow brightly
  const bridgePool: number[] = [];
  for (let i = 0; i < layout.bridges.length; i++) {
    const br = layout.bridges[i]!;
    const copies = br.isLive ? 7 : 1;
    for (let c = 0; c < copies; c++) bridgePool.push(i);
  }

  let minY = layout.core.y;
  for (const n of layout.nodes) {
    if (n.pos.y < minY) minY = n.pos.y;
    if (n.tailTip && n.tailTip.y < minY) minY = n.tailTip.y;
  }
  const ySpan = Math.max(40, layout.core.y - minY + 24);
  const toFlowOrder = (domY: number) => clamp((domY - minY + 12) / ySpan, 0, 0.96);

  const coreDom = layout.core;
  const coreRadius = layout.compact ? 21 : 27;

  const sampleOrbTarget = (): RawFilamentTarget => {
    const theta = rnd() * Math.PI * 2;
    const isRim = rnd() < 0.72;
    const rimFrac = isRim ? 0.8 + rnd() * 0.28 : Math.sqrt(rnd()) * 0.78;
    return {
      docX: orbDocX + Math.cos(theta) * orbRadius * rimFrac,
      docY: orbDocY + Math.sin(theta) * orbRadius * rimFrac,
      tagB: clamp(rimFrac, 0, 1),
      roleAngle: 30.0 + theta,
    };
  };

  const sampleCanopyTarget = (p: number): RawFilamentTarget => {
    let pt: Vec;
    let roleAngle: number;
    let tagB: number;

    if (p < 0.52 && edgePool.length > 0) {
      if (p > 0.46 && tailSegments.length > 0) {
        const seg = tailSegments[Math.floor(rnd() * tailSegments.length)]!;
        const u = Math.pow(rnd(), 0.85);
        pt = bezier(seg.p0, seg.c1, seg.c2, seg.p3, u);
        const tan = bezierTangent(seg.p0, seg.c1, seg.c2, seg.p3, u);
        roleAngle = Math.atan2(-tan.y, tan.x);
        tagB = seg.nodeIndex + u * 0.98;
      } else {
        const edge = layout.edges[edgePool[Math.floor(rnd() * edgePool.length)]!]!;
        const spreadCount = edge.tier === 1 ? 8 : edge.tier === 2 ? 5 : 3;
        const lane = Math.floor(rnd() * spreadCount);
        const denom = Math.max(1, (spreadCount - 1) * 0.5);
        const offsetScale =
          ((lane - (spreadCount - 1) * 0.5) / denom) * 0.1 + (rnd() - 0.5) * 0.018;
        const [c1, c2] = strandControls(edge.p0, edge.c1, edge.c2, edge.p3, offsetScale);
        const u = rnd();
        pt = bezier(edge.p0, c1, c2, edge.p3, u);
        const tan = bezierTangent(edge.p0, c1, c2, edge.p3, u);
        roleAngle = Math.atan2(-tan.y, tan.x);
        tagB = edge.toIndex + u * 0.98;
      }
    } else if (p < 0.68 && bridgePool.length > 0) {
      const brIdx = bridgePool[Math.floor(rnd() * bridgePool.length)]!;
      const br = layout.bridges[brIdx]!;
      const offsetScale = (rnd() - 0.5) * (br.isLive ? 0.055 : 0.08);
      const [c1, c2] = strandControls(br.p0, br.c1, br.c2, br.p3, offsetScale);
      const u = rnd();
      pt = bezier(br.p0, c1, c2, br.p3, u);
      const tan = bezierTangent(br.p0, c1, c2, br.p3, u);
      const rawAng = Math.atan2(-tan.y, tan.x);
      if (br.isLive) {
        roleAngle = 4.0 + (rawAng + Math.PI) * 0.7;
        tagB = br.fromIndex + br.toIndex * 0.01;
      } else {
        roleAngle = rawAng;
        tagB = br.toIndex + u * 0.98;
      }
    } else if (p < 0.86 && layout.nodes.length > 0) {
      const rawNodeChoice = rnd();
      const node =
        rawNodeChoice < 0.16 && layout.nodes.length >= 4
          ? layout.nodes[Math.floor(rnd() * 4)]!
          : layout.nodes[Math.floor(rnd() * layout.nodes.length)]!;
      const nodeR =
        node.tier === 1
          ? layout.compact
            ? 6.5
            : 8.8
          : node.tier === 2
            ? layout.compact
              ? 4.8
              : 6.2
            : layout.compact
              ? 3.5
              : 4.6;
      const theta = rnd() * Math.PI * 2;
      const isRim = rnd() < 0.7;
      const rFrac = isRim ? 0.76 + rnd() * 0.26 : Math.sqrt(rnd()) * 0.72;
      pt = {
        x: node.pos.x + Math.cos(theta) * nodeR * rFrac,
        y: node.pos.y + Math.sin(theta) * nodeR * rFrac,
      };
      roleAngle = 10.0 + theta;
      tagB = node.index + (isRim ? 0.5 : 0.0);
    } else if (p < 0.96) {
      const isRim = rnd() < 0.68;
      const rimFrac = isRim ? 0.74 + rnd() * 0.32 : Math.sqrt(rnd()) * 0.74;
      const theta = rnd() * Math.PI * 2;
      pt = {
        x: coreDom.x + Math.cos(theta) * coreRadius * rimFrac,
        y: coreDom.y + Math.sin(theta) * coreRadius * rimFrac,
      };
      roleAngle = 20.0 + theta;
      tagB = clamp(rimFrac, 0, 1);
    } else {
      const edge = layout.edges[Math.floor(rnd() * layout.edges.length)]!;
      const basePt = bezier(edge.p0, edge.c1, edge.c2, edge.p3, rnd());
      const jitter = 6 + rnd() * 18;
      const theta = rnd() * Math.PI * 2;
      pt = {
        x: clamp(basePt.x + Math.cos(theta) * jitter, 8, netWidth - 8),
        y: clamp(basePt.y + Math.sin(theta) * jitter, 8, netHeight - 16),
      };
      roleAngle = -10.0;
      tagB = toFlowOrder(pt.y);
    }

    return {
      docX: netOffsetX + pt.x,
      docY: netOffsetY + pt.y,
      tagB,
      roleAngle,
    };
  };

  // Compute exact cluster bucket sizes matching `id % DISSOLVE_CLUSTERS`
  const baseCount = Math.floor(logoCount / DISSOLVE_CLUSTERS);
  const extra = logoCount % DISSOLVE_CLUSTERS;
  const bucketSizes = new Int32Array(DISSOLVE_CLUSTERS);
  const bucketOffsets = new Int32Array(DISSOLVE_CLUSTERS);
  let orbTotalCount = 0;
  for (let b = 0; b < DISSOLVE_CLUSTERS; b++) {
    const sz = baseCount + (b < extra ? 1 : 0);
    bucketSizes[b] = sz;
    if (b < ORB_CLUSTERS) orbTotalCount += sz;
  }

  // ── Pool 1a: Leftmost ORB_CLUSTERS (0..5) split gracefully into Top-Left Orb ──
  const orbRaw: RawFilamentTarget[] = new Array(orbTotalCount);
  let orbCursor = 0;
  for (let b = 0; b < ORB_CLUSTERS; b++) {
    const sz = bucketSizes[b]!;
    bucketOffsets[b] = orbCursor;
    for (let i = 0; i < sz; i++) {
      orbRaw[orbCursor + i] = sampleOrbTarget();
    }
    const orbAngle = ((b + 0.5) / ORB_CLUSTERS) * Math.PI * 2;
    clusterTargets[b * 2] = orbDocX + Math.cos(orbAngle) * (orbRadius * 0.85);
    clusterTargets[b * 2 + 1] = orbDocY + Math.sin(orbAngle) * (orbRadius * 0.85);
    orbCursor += sz;
  }

  // ── Pool 1b: Remaining 78 clusters (6..83) form the pure-particle Network Canopy ──
  const canopyCount = logoCount - orbTotalCount;
  const canopyRaw: RawFilamentTarget[] = new Array(canopyCount);
  for (let k = 0; k < canopyCount; k++) {
    canopyRaw[k] = sampleCanopyTarget(k / Math.max(canopyCount, 1));
  }
  canopyRaw.sort((a, b) => a.docX - b.docX || a.docY - b.docY);

  let canopyCursor = 0;
  for (let b = ORB_CLUSTERS; b < DISSOLVE_CLUSTERS; b++) {
    const sz = bucketSizes[b]!;
    bucketOffsets[b] = canopyCursor;

    if (sz > 1) {
      const medianIdx = canopyCursor + Math.floor(sz * 0.5);
      const medianItem = canopyRaw[medianIdx]!;
      canopyRaw[medianIdx] = canopyRaw[canopyCursor]!;
      canopyRaw[canopyCursor] = medianItem;

      for (let i = sz - 1; i > 1; i--) {
        const j = 1 + Math.floor(rnd() * i);
        const tmp = canopyRaw[canopyCursor + i]!;
        canopyRaw[canopyCursor + i] = canopyRaw[canopyCursor + j]!;
        canopyRaw[canopyCursor + j] = tmp;
      }
    }
    const anchor = canopyRaw[canopyCursor]!;
    clusterTargets[b * 2] = anchor ? anchor.docX : netOffsetX + netWidth * 0.5;
    clusterTargets[b * 2 + 1] = anchor ? anchor.docY : netOffsetY + netHeight * 0.5;
    canopyCursor += sz;
  }

  const bucketWriteIdx = new Int32Array(DISSOLVE_CLUSTERS);
  for (let id = 0; id < logoCount; id++) {
    const cId = id % DISSOLVE_CLUSTERS;
    const offset = bucketOffsets[cId]!;
    const localIdx = bucketWriteIdx[cId]!;
    bucketWriteIdx[cId] = localIdx + 1;

    const chosen =
      cId < ORB_CLUSTERS ? orbRaw[offset + localIdx]! : canopyRaw[offset + localIdx]!;
    data[id * 4] = chosen.docX;
    data[id * 4 + 1] = chosen.docY;
    data[id * 4 + 2] = chosen.tagB;
    data[id * 4 + 3] = chosen.roleAngle;
  }

  // ── Pool 2: Falling Snow Flakes -> Fuse into the EXACT matching 84 cluster lines ──
  const flakeCount = Math.max(0, totalCount - logoCount);
  if (flakeCount > 0) {
    const glslRandom = (vInput: number): number => {
      const v = (Math.imul(vInput >>> 0, 747796405) + 2891336453) >>> 0;
      const w = Math.imul((v >>> ((v >>> 28) + 4)) ^ v, 277803737) >>> 0;
      return (((w >>> 22) ^ w) >>> 0) / 4294967295;
    };

    for (let fid = 0; fid < flakeCount; fid++) {
      const spreadR = glslRandom(fid * 31 + 7);
      const lanePos = Math.pow(clamp(spreadR, 0, 1), 0.92);
      const cId = Math.min(DISSOLVE_CLUSTERS - 1, Math.max(0, Math.floor(lanePos * DISSOLVE_CLUSTERS)));

      let chosen: RawFilamentTarget;
      if (cId < ORB_CLUSTERS) {
        chosen = sampleOrbTarget();
      } else {
        const offset = bucketOffsets[cId] ?? 0;
        const sz = Math.max(1, bucketSizes[cId] ?? 1);
        chosen = canopyRaw[offset + ((fid * 17) % sz)] ?? canopyRaw[0]!;
      }

      const slot = logoCount + fid;
      data[slot * 4] = chosen.docX;
      data[slot * 4 + 1] = chosen.docY;
      data[slot * 4 + 2] = chosen.tagB;
      data[slot * 4 + 3] = chosen.roleAngle;
    }
  }

  return {
    data,
    coreDoc: [netOffsetX + coreDom.x, netOffsetY + coreDom.y],
    clusterTargets,
  };
}
