import type { BranchNodeMeta } from "@/components/dashboard/BranchingNetworkCanvas";
import { computeBranchNetworkLayout } from "@/components/dashboard/network-topology";
import { TOTAL_EXTENSION_SLOTS, type ExtensionLink } from "@/lib/extensions";
import { add, bezier, clamp, mulberry32, polar, type Vec } from "@/lib/network/geometry";

export const DISSOLVE_CLUSTERS = 96;

export const NETWORK_PREVIEW_NODES: BranchNodeMeta[] = Array.from(
  { length: TOTAL_EXTENSION_SLOTS },
  (_, idx) => ({
    slotId: `preview-${idx}`,
    status: "occupied",
    monogram: "",
    name: `Node ${idx + 1}`,
    tierLabel: "Connected branch",
  }),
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
  return width < 540 ? 334 : 284;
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
  flowOrder: number;
  roleAngle: number;
}

export interface NetworkFilamentTargetParams {
  logoCount: number;
  stateWidth: number;
  rows: number;
  netOffsetX: number;
  netOffsetY: number;
  netWidth: number;
  netHeight: number;
}

/**
 * Samples exact Network canopy filaments, feathered tails, inter-node bridges,
 * node jewels, and central Singularity Core into a horizontally bucketed RGBA32F
 * lookup table in stage-document space matching the 96 shooting-star clusters.
 */
export function buildNetworkFilamentTargets(params: NetworkFilamentTargetParams): {
  data: Float32Array;
  coreDoc: [number, number];
  clusterTargets: Float32Array;
} {
  const {
    logoCount,
    stateWidth,
    rows,
    netOffsetX,
    netOffsetY,
    netWidth,
    netHeight,
  } = params;

  const data = new Float32Array(stateWidth * rows * 4);
  const clusterTargets = new Float32Array(DISSOLVE_CLUSTERS * 2);
  if (logoCount <= 0 || netWidth < 20 || netHeight < 20) {
    return {
      data,
      coreDoc: [netOffsetX + netWidth * 0.5, netOffsetY + netHeight * 0.5],
      clusterTargets,
    };
  }

  const layout = computeBranchNetworkLayout(
    netWidth,
    netHeight,
    TOTAL_EXTENSION_SLOTS,
    NETWORK_PREVIEW_LINKS,
    {
      mode: "embedded",
      bottomClearance: getNetworkBottomClearance(netWidth),
    },
  );

  const rnd = mulberry32(4099);
  const tailSegments = layout.nodes
    .filter((node) => node.tailTip !== null)
    .map((node) => {
      const p0 = node.pos;
      const p3 = node.tailTip!;
      const len = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      const offset = ((node.index % 3) - 1) * 0.04;
      const c1 = add(p0, polar(len * 0.42, node.angle + offset));
      const c2 = add(p0, polar(len * 0.78, node.angle - offset));
      return { p0, c1, c2, p3 };
    });

  // Weight Tier 1 and Tier 2 edges higher so structural golden trunks stand out crisp
  const edgePool: number[] = [];
  for (let i = 0; i < layout.edges.length; i++) {
    const e = layout.edges[i]!;
    const copies = e.tier === 1 ? 5 : e.tier === 2 ? 3 : 2;
    for (let c = 0; c < copies; c++) edgePool.push(i);
  }

  // Weight live bridges higher so active cross-branch synapses glow
  const bridgePool: number[] = [];
  for (let i = 0; i < layout.bridges.length; i++) {
    const br = layout.bridges[i]!;
    const copies = br.isLive ? 4 : 1;
    for (let c = 0; c < copies; c++) bridgePool.push(i);
  }

  let minY = layout.core.y;
  for (const n of layout.nodes) {
    if (n.pos.y < minY) minY = n.pos.y;
    if (n.tailTip && n.tailTip.y < minY) minY = n.tailTip.y;
  }
  const ySpan = Math.max(40, layout.core.y - minY + 24);
  const toFlowOrder = (domY: number) => clamp((domY - minY + 12) / ySpan, 0, 0.96);

  const raw: RawFilamentTarget[] = new Array(logoCount);
  const coreDom = layout.core;
  const coreRadius = layout.compact ? 15.5 : 19;

  for (let k = 0; k < logoCount; k++) {
    const p = k / logoCount;
    let pt: Vec;
    let roleAngle: number;
    let flowOrder: number;

    if (p < 0.66 && edgePool.length > 0) {
      // Primary branching silk filaments (58%) + outer canopy feathered tails (8%)
      if (p > 0.58 && tailSegments.length > 0) {
        const seg = tailSegments[Math.floor(rnd() * tailSegments.length)]!;
        const u = Math.pow(rnd(), 0.85);
        pt = bezier(seg.p0, seg.c1, seg.c2, seg.p3, u);
        const tan = bezierTangent(seg.p0, seg.c1, seg.c2, seg.p3, u);
        roleAngle = Math.atan2(-tan.y, tan.x);
        flowOrder = toFlowOrder(pt.y);
      } else {
        const edge = layout.edges[edgePool[Math.floor(rnd() * edgePool.length)]!]!;
        const spreadCount = edge.tier === 1 ? 7 : edge.tier === 2 ? 5 : 3;
        const lane = Math.floor(rnd() * spreadCount);
        const denom = Math.max(1, (spreadCount - 1) * 0.5);
        const offsetScale =
          ((lane - (spreadCount - 1) * 0.5) / denom) * 0.12 + (rnd() - 0.5) * 0.02;
        const [c1, c2] = strandControls(edge.p0, edge.c1, edge.c2, edge.p3, offsetScale);
        const u = rnd();
        pt = bezier(edge.p0, c1, c2, edge.p3, u);
        const tan = bezierTangent(edge.p0, c1, c2, edge.p3, u);
        roleAngle = Math.atan2(-tan.y, tan.x);
        flowOrder = toFlowOrder(pt.y);
      }
    } else if (p < 0.86 && bridgePool.length > 0) {
      // Inter-node cross-canopy bridges & live synapse arches
      const br = layout.bridges[bridgePool[Math.floor(rnd() * bridgePool.length)]!]!;
      const offsetScale = (rnd() - 0.5) * 0.08;
      const [c1, c2] = strandControls(br.p0, br.c1, br.c2, br.p3, offsetScale);
      const u = rnd();
      pt = bezier(br.p0, c1, c2, br.p3, u);
      const tan = bezierTangent(br.p0, c1, c2, br.p3, u);
      roleAngle = Math.atan2(-tan.y, tan.x);
      flowOrder = toFlowOrder(pt.y);
    } else if (p < 0.95) {
      // Central molten Singularity Core (4.5%) + 50 branch node jewels (4.5%)
      if (p < 0.905 || layout.nodes.length === 0) {
        const rimBias = rnd() < 0.45 ? 0.78 + rnd() * 0.28 : Math.sqrt(rnd()) * 0.82;
        const theta = rnd() * Math.PI * 2;
        pt = {
          x: coreDom.x + Math.cos(theta) * coreRadius * rimBias,
          y: coreDom.y + Math.sin(theta) * coreRadius * rimBias,
        };
        roleAngle = 10.0 + theta;
        flowOrder = clamp(0.88 + rimBias * 0.12, 0.85, 1.0);
      } else {
        const node = layout.nodes[Math.floor(rnd() * layout.nodes.length)]!;
        const nodeR = node.tier === 1 ? 5.6 : node.tier === 2 ? 4.6 : 3.6;
        const theta = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * nodeR;
        pt = {
          x: node.pos.x + Math.cos(theta) * r,
          y: node.pos.y + Math.sin(theta) * r,
        };
        roleAngle = 10.0 + theta;
        flowOrder = toFlowOrder(node.pos.y);
      }
    } else {
      // Delicate ambient stardust motes floating near the canopy edges
      const edge = layout.edges[Math.floor(rnd() * layout.edges.length)]!;
      const basePt = bezier(edge.p0, edge.c1, edge.c2, edge.p3, rnd());
      const jitter = 6 + rnd() * 16;
      const theta = rnd() * Math.PI * 2;
      pt = {
        x: clamp(basePt.x + Math.cos(theta) * jitter, 8, netWidth - 8),
        y: clamp(basePt.y + Math.sin(theta) * jitter, 8, netHeight - 16),
      };
      roleAngle = -10.0;
      flowOrder = toFlowOrder(pt.y);
    }

    raw[k] = {
      docX: netOffsetX + pt.x,
      docY: netOffsetY + pt.y,
      flowOrder,
      roleAngle,
    };
  }

  // Sort all sampled targets left-to-right across the Network canvas so each of the 96
  // Lightfall meteor clusters flows into a coherent horizontal sector of the canopy
  raw.sort((a, b) => a.docX - b.docX || a.docY - b.docY);

  const baseCount = Math.floor(logoCount / DISSOLVE_CLUSTERS);
  const extra = logoCount % DISSOLVE_CLUSTERS;
  const bucketOffsets = new Int32Array(DISSOLVE_CLUSTERS);
  let cursor = 0;
  for (let b = 0; b < DISSOLVE_CLUSTERS; b++) {
    const size = baseCount + (b < extra ? 1 : 0);
    bucketOffsets[b] = cursor;

    // Place horizontal median at offset + 0 so rank === 0 defines the cluster's exact anchor target
    if (size > 1) {
      const medianIdx = cursor + Math.floor(size * 0.5);
      const medianItem = raw[medianIdx]!;
      raw[medianIdx] = raw[cursor]!;
      raw[cursor] = medianItem;

      // Fisher-Yates shuffle remaining members inside the horizontal bucket
      for (let i = size - 1; i > 1; i--) {
        const j = 1 + Math.floor(rnd() * i);
        const tmp = raw[cursor + i]!;
        raw[cursor + i] = raw[cursor + j]!;
        raw[cursor + j] = tmp;
      }
    }
    const anchor = raw[cursor]!;
    clusterTargets[b * 2] = anchor ? anchor.docX : netOffsetX + netWidth * 0.5;
    clusterTargets[b * 2 + 1] = anchor ? anchor.docY : netOffsetY + netHeight * 0.5;
    cursor += size;
  }

  const bucketWriteIdx = new Int32Array(DISSOLVE_CLUSTERS);
  for (let id = 0; id < logoCount; id++) {
    const cId = id % DISSOLVE_CLUSTERS;
    const offset = bucketOffsets[cId]!;
    const localIdx = bucketWriteIdx[cId]!;
    bucketWriteIdx[cId] = localIdx + 1;

    const chosen = raw[offset + localIdx]!;

    data[id * 4] = chosen.docX;
    data[id * 4 + 1] = chosen.docY;
    data[id * 4 + 2] = chosen.flowOrder;
    data[id * 4 + 3] = chosen.roleAngle;
  }

  return {
    data,
    coreDoc: [netOffsetX + coreDom.x, netOffsetY + coreDom.y],
    clusterTargets,
  };
}
