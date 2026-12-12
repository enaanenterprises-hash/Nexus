"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { bezier, clamp, fitCanvas, observeCanvasActivity, type Vec } from "@/lib/network/geometry";
import { ActiveExtensionTile } from "./ActiveExtensionTiles";
import {
  GALLERY_ROWS,
  WORKFLOW_NEXT,
  type GalleryNodeId,
  type WorkStage,
} from "./hero-gallery-data";

const COPIES = [0, 1, 2] as const;
const CARD_SLOT_CLASS = "w-[122px] shrink-0 sm:w-[186px] lg:w-[248px] xl:w-[288px]";

const WORK_SECONDS = 2.65;
const BRANCH_SECONDS = 1.05;

type RegisteredCard = {
  el: HTMLDivElement;
  kind: GalleryNodeId;
  row: 1 | 2;
};

type MeasuredCard = {
  key: string;
  el: HTMLDivElement;
  kind: GalleryNodeId;
  row: 1 | 2;
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
};

type UiRelayState = {
  initialized: boolean;
  activeKey: string | null;
  workStage: WorkStage;
};

type EdgePorts = {
  p0: Vec;
  cp1: Vec;
  cp2: Vec;
  p3: Vec;
  perp: Vec;
};

type BranchState = {
  fromKey: string;
  toKey: string;
  seed: number;
  activatedTarget: boolean;
};

type DirectorState = {
  initialized: boolean;
  activeKey: string | null;
  lastKey: string | null;
  queuedTargetKey: string | null;
  phase: "working" | "branching";
  phaseElapsed: number;
  totalTime: number;
  workStage: WorkStage;
  branch: BranchState | null;
  recentKinds: GalleryNodeId[];
};

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const hashUnit = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function measureCards(
  containerRect: DOMRect,
  registry: Map<string, RegisteredCard>,
): MeasuredCard[] {
  const list: MeasuredCard[] = [];
  for (const [key, entry] of registry) {
    const r = entry.el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const left = r.left - containerRect.left;
    const right = r.right - containerRect.left;
    const top = r.top - containerRect.top;
    const bottom = r.bottom - containerRect.top;
    list.push({
      key,
      el: entry.el,
      kind: entry.kind,
      row: entry.row,
      left,
      right,
      top,
      bottom,
      cx: (left + right) * 0.5,
      cy: (top + bottom) * 0.5,
    });
  }
  return list;
}

function getPrimeWindow(width: number): [number, number] {
  if (width >= 1024) return [width * 0.06, width * 0.68];
  return [width * 0.06, width * 0.9];
}

function pickInitialCard(cards: MeasuredCard[], width: number): MeasuredCard | null {
  const [minX, maxX] = getPrimeWindow(width);
  const prime = cards.filter((c) => c.cx >= minX && c.cx <= maxX);
  const pool = prime.length > 0 ? prime : cards;
  const targetX = width * 0.22;
  const studioCards = pool.filter((c) => c.kind === "studio");
  const candidates = studioCards.length > 0 ? studioCards : pool;
  let best: MeasuredCard | null = null;
  let bestDist = Infinity;
  for (const c of candidates) {
    const d = Math.abs(c.cx - targetX);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

function pickWorkflowTarget(
  source: MeasuredCard,
  cards: MeasuredCard[],
  width: number,
  queuedTargetKey: string | null,
  recentKinds: GalleryNodeId[],
): MeasuredCard | null {
  const [minX, maxX] = getPrimeWindow(width);
  const prime = cards.filter((c) => c.key !== source.key && c.kind !== source.kind && c.cx >= minX && c.cx <= maxX);
  const pool =
    prime.length > 0
      ? prime
      : cards.filter(
          (c) => c.key !== source.key && c.kind !== source.kind && c.right > 0 && c.left < width * 0.94,
        );
  if (pool.length === 0) return null;

  if (queuedTargetKey) {
    const queued = pool.find((c) => c.key === queuedTargetKey);
    if (queued) return queued;
  }

  const prefs = WORKFLOW_NEXT[source.kind];
  let best: MeasuredCard | null = null;
  let bestScore = -Infinity;

  for (const cand of pool) {
    const dist = Math.hypot(cand.cx - source.cx, cand.cy - source.cy);
    if (dist > 520) continue;

    let score = 0;
    const prefIdx = prefs.indexOf(cand.kind);
    if (prefIdx !== -1) {
      score += 56 - prefIdx * 16;
    }
    if (dist >= 60 && dist <= 380) {
      score += 24;
    } else if (dist > 380) {
      score -= (dist - 380) * 0.14;
    }
    const recentIdx = recentKinds.lastIndexOf(cand.kind);
    if (recentIdx !== -1) {
      score -= (recentIdx + 1) * 14;
    }

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best ?? pool[0]!;
}

/**
 * Resolves perimeter border ports recessed -4px behind the opaque `#120A00` card backplates
 * so neural branches physically sprout out from underneath sender borders into receiver edges.
 */
function resolveFacingEdgePorts(a: MeasuredCard, b: MeasuredCard): EdgePorts {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const dist = Math.hypot(dx, dy) || 1;

  if (Math.abs(dx) > Math.abs(dy) * 1.15) {
    const dir = dx >= 0 ? 1 : -1;
    const x0 = dir > 0 ? a.right - 4 : a.left + 4;
    const x3 = dir > 0 ? b.left + 4 : b.right - 4;
    const y0 = a.cy + clamp(dy * 0.14, -18, 18);
    const y3 = b.cy - clamp(dy * 0.14, -18, 18);
    const cpLen = clamp(dist * 0.42, 26, 120);
    return {
      p0: { x: x0, y: y0 },
      cp1: { x: x0 + dir * cpLen, y: y0 + clamp(dy * 0.1, -14, 14) },
      cp2: { x: x3 - dir * cpLen, y: y3 - clamp(dy * 0.1, -14, 14) },
      p3: { x: x3, y: y3 },
      perp: { x: 0, y: 1 },
    };
  }

  const dir = dy >= 0 ? 1 : -1;
  const y0 = dir > 0 ? a.bottom - 4 : a.top + 4;
  const y3 = dir > 0 ? b.top + 4 : b.bottom - 4;
  const x0 = a.cx + clamp(dx * 0.18, -28, 28);
  const x3 = b.cx - clamp(dx * 0.18, -28, 28);
  const cpLen = clamp(dist * 0.44, 24, 105);
  return {
    p0: { x: x0, y: y0 },
    cp1: { x: x0 + clamp(dx * 0.14, -20, 20), y: y0 + dir * cpLen },
    cp2: { x: x3 - clamp(dx * 0.14, -20, 20), y: y3 - dir * cpLen },
    p3: { x: x3, y: y3 },
    perp: { x: 1, y: 0 },
  };
}

function renderParticleFilament(
  ctx: CanvasRenderingContext2D,
  p0: Vec,
  cp1: Vec,
  cp2: Vec,
  p3: Vec,
  count: number,
  seed: number,
  tailS: number,
  headS: number,
  time: number,
  spreadPx: number,
  minRad: number,
  maxRad: number,
  alphaScale: number,
  taperTip = false,
) {
  for (let i = 0; i < count; i++) {
    const baseS = i / Math.max(1, count - 1);
    // Particles flow smoothly along the branch inside [tailS, headS]
    const flowOffset = (time * 0.42 + hashUnit(seed + i * 3.1)) % 1;
    const s = clamp(baseS * 0.88 + flowOffset * 0.12, 0, 1);

    if (s < tailS || s > headS) continue;

    const headFade = s > headS - 0.08 ? clamp((headS - s) / 0.08, 0, 1) : 1;
    const tailFade = tailS > 0.01 && s < tailS + 0.1 ? clamp((s - tailS) / 0.1, 0, 1) : 1;
    const tipFade = taperTip ? 1 - Math.pow(s, 1.5) * 0.92 : 1;
    const env = headFade * tailFade * tipFade;
    if (env <= 0.03) continue;

    const pt = bezier(p0, cp1, cp2, p3, s);
    const nextPt = bezier(p0, cp1, cp2, p3, clamp(s + 0.02, 0, 1));
    const tx = nextPt.x - pt.x;
    const ty = nextPt.y - pt.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    const jitter = (hashUnit(seed * 7.3 + i * 11.7) - 0.5) * 2 * spreadPx * Math.sin(Math.PI * s);
    const wave = Math.sin(s * 7 - time * 3.8 + i) * (spreadPx * 0.45) * Math.sin(Math.PI * s);
    const px = pt.x + nx * (jitter + wave);
    const py = pt.y + ny * (jitter + wave);

    const toneRoll = hashUnit(seed * 13.1 + i * 5.9);
    const twinkle = 0.72 + 0.28 * Math.sin(time * 4.5 + i * 2.1);
    const alpha = clamp(alphaScale * env * twinkle, 0, 0.96);
    const rad = minRad + hashUnit(seed * 17 + i) * (maxRad - minRad);

    if (toneRoll > 0.86) {
      ctx.fillStyle = `rgba(255, 245, 214, ${alpha})`;
    } else if (toneRoll > 0.42) {
      ctx.fillStyle = `rgba(255, 217, 112, ${alpha})`;
    } else if (toneRoll > 0.12) {
      ctx.fillStyle = `rgba(255, 193, 0, ${alpha})`;
    } else {
      ctx.fillStyle = `rgba(201, 129, 16, ${alpha * 0.85})`;
    }

    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draws an organic multi-branch neural dendritic arbor made strictly of sparkling golden dust particles
 * growing from source border -> docking & splitting into receiver border -> draining smoothly.
 */
function drawNeuralBranch(
  ctx: CanvasRenderingContext2D,
  source: MeasuredCard,
  target: MeasuredCard,
  branch: BranchState,
  headS: number,
  tailS: number,
  time: number,
  mobile: boolean,
) {
  const { p0, cp1, cp2, p3, perp } = resolveFacingEdgePorts(source, target);
  const spread = mobile ? 1.8 : 2.5;

  // 1. Primary golden neural trunk (~120 particles)
  renderParticleFilament(
    ctx,
    p0,
    cp1,
    cp2,
    p3,
    120,
    branch.seed,
    tailS,
    headS,
    time,
    spread,
    mobile ? 0.72 : 0.85,
    mobile ? 1.55 : 2.0,
    0.96,
  );

  // 2. Two forking dendritic sub-branches (s = 0.24 & 0.48) docking into target edge delta
  const branchOffsets = [mobile ? 11 : 16, mobile ? -12 : -18] as const;
  const splitParams = [0.24, 0.48] as const;

  for (let b = 0; b < 2; b++) {
    const splitS = splitParams[b]!;
    if (headS <= splitS) continue;

    const forkOrigin = bezier(p0, cp1, cp2, p3, splitS);
    const bowAmp = (mobile ? 14 : 22) * (b === 0 ? 1 : -1);
    const deltaOffset = branchOffsets[b]!;
    const subEnd = {
      x: p3.x + perp.x * deltaOffset,
      y: p3.y + perp.y * deltaOffset,
    };
    const subCp1 = {
      x: forkOrigin.x + (subEnd.x - forkOrigin.x) * 0.38 + perp.x * bowAmp,
      y: forkOrigin.y + (subEnd.y - forkOrigin.y) * 0.38 + perp.y * bowAmp,
    };
    const subCp2 = {
      x: forkOrigin.x + (subEnd.x - forkOrigin.x) * 0.74 + perp.x * (bowAmp * 0.55),
      y: forkOrigin.y + (subEnd.y - forkOrigin.y) * 0.74 + perp.y * (bowAmp * 0.55),
    };

    const subHead = clamp((headS - splitS) / (1 - splitS), 0, 1);
    const subTail = clamp((tailS - splitS) / (1 - splitS), 0, 1);

    renderParticleFilament(
      ctx,
      forkOrigin,
      subCp1,
      subCp2,
      subEnd,
      24,
      branch.seed + (b + 1) * 31,
      subTail,
      subHead,
      time,
      mobile ? 1.2 : 1.7,
      0.55,
      mobile ? 1.0 : 1.2,
      0.72,
    );
  }

  // 3. Delicate open-ended tapering neural root forking outward into the corridor
  const rootSplit = 0.46;
  if (headS > rootSplit) {
    const rootOrigin = bezier(p0, cp1, cp2, p3, rootSplit);
    const rootSign = hashUnit(branch.seed + 9) > 0.5 ? 1 : -1;
    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const rootEnd = {
      x: rootOrigin.x + dx * 0.24 + perp.x * (mobile ? 16 : 24) * rootSign,
      y: rootOrigin.y + dy * 0.24 + perp.y * (mobile ? 16 : 24) * rootSign,
    };
    const rootCp1 = {
      x: rootOrigin.x + (rootEnd.x - rootOrigin.x) * 0.4 + perp.x * 8 * rootSign,
      y: rootOrigin.y + (rootEnd.y - rootOrigin.y) * 0.4 + perp.y * 8 * rootSign,
    };
    const rootCp2 = {
      x: rootOrigin.x + (rootEnd.x - rootOrigin.x) * 0.8,
      y: rootOrigin.y + (rootEnd.y - rootOrigin.y) * 0.8,
    };

    const rHead = clamp((headS - rootSplit) / 0.34, 0, 1);
    const rTail = clamp((tailS - rootSplit) / 0.38, 0, 1);
    renderParticleFilament(
      ctx,
      rootOrigin,
      rootCp1,
      rootCp2,
      rootEnd,
      14,
      branch.seed + 97,
      rTail,
      rHead,
      time,
      1.2,
      0.5,
      1.0,
      0.56,
      true,
    );
  }

  // 4. Tight shimmering wavefront cluster leading the growing branch tip (no isolated cartoon orb)
  if (headS > 0.04 && headS < 0.99) {
    const tip = bezier(p0, cp1, cp2, p3, headS);
    for (let k = 0; k < 14; k++) {
      const ang = k * 2.39996 + time * 4.2;
      const dist = (1 + (k % 5) * 1.1) * (mobile ? 0.7 : 1);
      const sx = tip.x + Math.cos(ang) * dist;
      const sy = tip.y + Math.sin(ang) * dist;
      const a = 0.92 * (1 - k / 15);
      ctx.fillStyle = k < 4 ? `rgba(255, 248, 224, ${a})` : `rgba(255, 193, 0, ${a})`;
      ctx.beginPath();
      ctx.arc(sx, sy, k < 4 ? 1.45 : 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDormantMeshParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  cards: MeasuredCard[],
  time: number,
) {
  const visible = cards.filter((c) => c.right > -48 && c.left < width * 0.96);
  const row1 = visible.filter((c) => c.row === 1).sort((a, b) => a.cx - b.cx);
  const row2 = visible.filter((c) => c.row === 2).sort((a, b) => a.cx - b.cx);

  // Subtle horizontal dormant particle threads
  for (let r = 0; r < 2; r++) {
    const rowCards = r === 0 ? row1 : row2;
    for (let i = 0; i < rowCards.length - 1; i++) {
      const a = rowCards[i]!;
      const b = rowCards[i + 1]!;
      if (b.left - a.right > 160) continue;
      const { p0, cp1, cp2, p3 } = resolveFacingEdgePorts(a, b);
      for (let k = 0; k < 8; k++) {
        const u = (k / 8 + time * 0.1 + r * 0.25 + i * 0.17) % 1;
        const pt = bezier(p0, cp1, cp2, p3, u);
        const env = Math.sin(Math.PI * u);
        const alpha = 0.24 * env * (0.7 + 0.3 * Math.sin(time * 2 + k));
        ctx.fillStyle = `rgba(255, 193, 0, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + Math.sin(u * 6 - time + k) * 1.4, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle cross-row dormant dust motes between vertical neighbors
  const maxD = width < 640 ? 185 : 310;
  for (let i = 0; i < row1.length; i++) {
    const a = row1[i]!;
    for (let j = 0; j < row2.length; j++) {
      const b = row2[j]!;
      const d = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      if (d >= maxD) continue;
      const { p0, cp1, cp2, p3 } = resolveFacingEdgePorts(a, b);
      const weight = clamp((maxD - d) / (maxD * 0.55), 0, 1);
      for (let k = 0; k < 6; k++) {
        const u = (k / 6 + time * 0.08 + i * 0.19 + j * 0.29) % 1;
        const pt = bezier(p0, cp1, cp2, p3, u);
        const env = Math.sin(Math.PI * u);
        const alpha = 0.13 * weight * env;
        ctx.fillStyle = `rgba(255, 193, 0, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pt.x + Math.sin(u * 5 + time + k) * 1.5, pt.y, 0.68, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawNeuralStageCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cards: MeasuredCard[],
  director: DirectorState,
) {
  ctx.clearRect(0, 0, width, height);
  if (cards.length === 0) return;

  const mobile = width < 640;
  const byKey = new Map<string, MeasuredCard>();
  for (const c of cards) byKey.set(c.key, c);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  drawDormantMeshParticles(ctx, width, cards, director.totalTime);

  if (director.branch) {
    const src = byKey.get(director.branch.fromKey);
    const dst = byKey.get(director.branch.toKey);
    if (src && dst) {
      const rawB = clamp(director.phaseElapsed / BRANCH_SECONDS, 0, 1);
      const headS = clamp(easeOutCubic(clamp(rawB / 0.58, 0, 1)), 0, 1);
      const tailS = clamp(easeInOut(clamp((rawB - 0.52) / 0.48, 0, 1)), 0, 1);
      drawNeuralBranch(ctx, src, dst, director.branch, headS, tailS, director.totalTime, mobile);
    }
  }

  ctx.restore();
}

/**
 * Alpine Reel Workflow Showcase:
 * Living zero-JPEG extension tiles driven through a real multi-step workflow (`Research ->
 * Script -> Studio -> Cinema -> Optics -> Vault -> Command -> Ledger`), connected beneath
 * opaque card borders by organic multi-branch golden particle arbors.
 */
export function PerspectiveExtensionGallery() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardRegistryRef = useRef<Map<string, RegisteredCard>>(new Map());
  const directorRef = useRef<DirectorState>({
    initialized: false,
    activeKey: null,
    lastKey: null,
    queuedTargetKey: null,
    phase: "working",
    phaseElapsed: 0,
    totalTime: 0,
    workStage: 1,
    branch: null,
    recentKinds: ["studio"],
  });

  const [uiRelay, setUiRelay] = useState<UiRelayState>({
    initialized: false,
    activeKey: null,
    workStage: 0,
  });

  const registerCard = useCallback(
    (key: string, el: HTMLDivElement | null, kind: GalleryNodeId, row: 1 | 2) => {
      const registry = cardRegistryRef.current;
      if (el) {
        registry.set(key, { el, kind, row });
      } else {
        registry.delete(key);
      }
    },
    [],
  );

  const handleCardSelect = useCallback((cardKey: string) => {
    const d = directorRef.current;
    if (d.phase === "branching" && d.branch?.toKey === cardKey) return;
    if (d.phase === "working" && d.activeKey === cardKey) return;
    d.queuedTargetKey = cardKey;
    if (d.phase === "working") {
      d.phaseElapsed = Math.max(d.phaseElapsed, WORK_SECONDS - 0.12);
    }
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!container || !canvas || !ctx) return undefined;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let dims = fitCanvas(canvas, ctx);
    let active = true;
    let rafId = 0;
    let lastTime = 0;

    const ro = new ResizeObserver(() => {
      dims = fitCanvas(canvas, ctx);
    });
    ro.observe(canvas);

    const stepFrame = (now: number) => {
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const d = directorRef.current;
      const containerRect = container.getBoundingClientRect();
      const cards = measureCards(containerRect, cardRegistryRef.current);

      if (reduceMotion) {
        if (!d.initialized && cards.length > 0) {
          const startCard = pickInitialCard(cards, dims.width);
          const nextCard = startCard
            ? pickWorkflowTarget(startCard, cards, dims.width, null, d.recentKinds)
            : null;
          if (startCard) {
            d.initialized = true;
            d.activeKey = startCard.key;
            d.workStage = 2;
            startCard.el.style.setProperty("--work-p", "0.72");
            if (nextCard) {
              d.branch = { fromKey: startCard.key, toKey: nextCard.key, seed: 11, activatedTarget: true };
              d.phaseElapsed = BRANCH_SECONDS * 0.55;
            }
            setUiRelay({ initialized: true, activeKey: d.activeKey, workStage: 2 });
          }
        }
        drawNeuralStageCanvas(ctx, dims.width, dims.height, cards, d);
        rafId = 0;
        return;
      }

      d.totalTime += dt;
      d.phaseElapsed += dt;

      if (!d.initialized && cards.length > 0) {
        const initial = pickInitialCard(cards, dims.width);
        if (initial) {
          d.initialized = true;
          d.activeKey = initial.key;
          d.lastKey = null;
          d.phase = "working";
          d.phaseElapsed = 0;
          d.workStage = 1;
          d.recentKinds = [initial.kind];
          initial.el.style.setProperty("--work-p", "0");
          setUiRelay({ initialized: true, activeKey: d.activeKey, workStage: 1 });
        }
      } else if (d.initialized && cards.length > 0) {
        const [, maxVisibleX] = getPrimeWindow(dims.width);

        if (d.phase === "working") {
          let source = d.activeKey ? cards.find((c) => c.key === d.activeKey) ?? null : null;

          // If current card scrolled near edge cleanly re-anchor to center of visible workflow
          if (!source || source.cx < dims.width * 0.02 || source.cx > maxVisibleX + 56) {
            const fallback = pickInitialCard(cards, dims.width);
            if (fallback) {
              if (source) source.el.style.setProperty("--work-p", "0");
              d.activeKey = fallback.key;
              d.phase = "working";
              d.phaseElapsed = 0;
              d.workStage = 1;
              d.branch = null;
              d.recentKinds = [...d.recentKinds.slice(-3), fallback.kind];
              source = fallback;
              fallback.el.style.setProperty("--work-p", "0");
              setUiRelay({ initialized: true, activeKey: d.activeKey, workStage: 1 });
            }
          }

          if (source) {
            const rawP = clamp(d.phaseElapsed / WORK_SECONDS, 0, 1);
            const nextStage: WorkStage = rawP < 0.24 ? 1 : rawP < 0.78 ? 2 : 3;

            if (nextStage === 1) {
              source.el.style.setProperty("--work-p", "0");
            } else if (nextStage === 2) {
              const innerP = easeInOut(clamp((rawP - 0.24) / 0.54, 0, 1));
              source.el.style.setProperty("--work-p", innerP.toFixed(4));
            } else {
              source.el.style.setProperty("--work-p", "1");
            }

            if (nextStage !== d.workStage) {
              d.workStage = nextStage;
              setUiRelay({ initialized: true, activeKey: d.activeKey, workStage: nextStage });
            }

            // Launch neural branch & IMMEDIATELY dim old card right as work finishes
            if (d.phaseElapsed >= WORK_SECONDS) {
              const target = pickWorkflowTarget(source, cards, dims.width, d.queuedTargetKey, d.recentKinds);
              d.queuedTargetKey = null;

              if (target) {
                d.lastKey = source.key;
                d.activeKey = null;
                d.workStage = 0;
                d.phase = "branching";
                d.phaseElapsed = 0;
                d.branch = {
                  fromKey: source.key,
                  toKey: target.key,
                  seed: Math.round(d.totalTime * 17) + 3,
                  activatedTarget: false,
                };
                // Immediately extinguish old card luminance as branch energy pours outward
                setUiRelay({ initialized: true, activeKey: null, workStage: 0 });
              } else {
                d.phaseElapsed = 0;
              }
            }
          }
        } else if (d.phase === "branching" && d.branch) {
          const dst = cards.find((c) => c.key === d.branch!.toKey) ?? null;
          if (!dst) {
            d.phase = "working";
            d.phaseElapsed = 0;
            d.branch = null;
          } else {
            const rawB = clamp(d.phaseElapsed / BRANCH_SECONDS, 0, 1);
            const headS = clamp(easeOutCubic(clamp(rawB / 0.58, 0, 1)), 0, 1);

            // Exact millisecond branch reaches receiver edge: wake receiver & progress stage 1 immediately
            if (headS >= 0.9 && !d.branch.activatedTarget) {
              d.branch.activatedTarget = true;
              if (d.lastKey) {
                const oldCard = cards.find((c) => c.key === d.lastKey);
                oldCard?.el.style.setProperty("--work-p", "0");
              }
              dst.el.style.setProperty("--work-p", "0");
              d.activeKey = dst.key;
              d.workStage = 1;
              setUiRelay({ initialized: true, activeKey: dst.key, workStage: 1 });
            }

            // Once draining finishes, transition smoothly into dst's stage 2 work
            if (d.phaseElapsed >= BRANCH_SECONDS) {
              const targetEl = dst;
              d.activeKey = targetEl.key;
              d.branch = null;
              d.lastKey = null;
              d.phase = "working";
              // Preserve the ~0.48s already spent ingesting during drain so stage 2 follows briskly
              d.phaseElapsed = WORK_SECONDS * 0.22;
              d.workStage = 1;
              d.recentKinds = [...d.recentKinds.slice(-3), targetEl.kind];
              setUiRelay({ initialized: true, activeKey: targetEl.key, workStage: 1 });
            }
          }
        }
      }

      drawNeuralStageCanvas(ctx, dims.width, dims.height, cards, d);
      if (active) {
        rafId = requestAnimationFrame(stepFrame);
      } else {
        rafId = 0;
      }
    };

    const stopActivity = observeCanvasActivity(container, (isActive) => {
      active = isActive;
      if (isActive && rafId === 0) {
        lastTime = 0;
        rafId = requestAnimationFrame(stepFrame);
      } else if (!isActive && rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        lastTime = 0;
      }
    });

    if (rafId === 0) {
      rafId = requestAnimationFrame(stepFrame);
    }

    return () => {
      stopActivity();
      ro.disconnect();
      if (rafId !== 0) cancelAnimationFrame(rafId);
    };
  }, []);

  const getCardStage = (cardKey: string, rowIndex: 1 | 2, copyIndex: number, slotIndex: number): WorkStage => {
    if (!uiRelay.initialized) {
      return rowIndex === 1 && copyIndex === 0 && slotIndex === 1 ? 1 : 0;
    }
    return cardKey === uiRelay.activeKey ? uiRelay.workStage : 0;
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#120A00] select-none [contain:layout_style_paint]"
      aria-label="Nexus interconnected extension previews gallery"
    >
      {/* Living golden particle neural branches behind opaque card borders */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />

      {/* Synchronized serpentine 3D perspective stage angled toward the right particle canvas */}
      <div
        className="relative z-20 flex h-full w-full items-start justify-start"
        style={{ perspective: "1200px", perspectiveOrigin: "84% 48%" }}
      >
        <div
          className="-mt-1 -ml-6 flex w-full shrink-0 flex-col gap-3 pt-1 sm:-ml-6 sm:gap-4 sm:pt-2 lg:mt-0 lg:-ml-8 lg:gap-6 lg:pt-[70px] xl:pt-[74px]"
          style={{
            transform: "rotateY(16deg) rotateX(1deg)",
            transformOrigin: "left center",
          }}
        >
          {([1, 2] as const).map((rowIndex) => (
            <div
              key={rowIndex}
              data-gallery-row={rowIndex}
              className={`gallery-row-left flex w-max ${rowIndex === 2 ? "ml-5 sm:ml-8 lg:ml-12" : ""}`}
              style={{ animationDuration: "132s", animationDelay: "-24s" }}
            >
              {COPIES.map((copyIndex) => (
                <div
                  key={copyIndex}
                  aria-hidden={copyIndex > 0 ? true : undefined}
                  className="flex shrink-0 gap-3 pr-3 sm:gap-4 sm:pr-4 lg:gap-6 lg:pr-6"
                >
                  {GALLERY_ROWS[rowIndex].map((kind, slotIdx) => {
                    const cardKey = `${rowIndex}-${copyIndex}-${slotIdx}`;
                    const stage = getCardStage(cardKey, rowIndex, copyIndex, slotIdx);
                    return (
                      <div
                        key={cardKey}
                        ref={(el) => registerCard(cardKey, el, kind, rowIndex)}
                        className={`${CARD_SLOT_CLASS} pointer-events-auto cursor-pointer rounded-[14px] bg-[#120A00] lg:rounded-[18px]`}
                        data-gallery-card={copyIndex === 0 ? `${rowIndex}-${kind}` : undefined}
                      >
                        <ActiveExtensionTile
                          kind={kind}
                          workStage={stage}
                          onSelect={() => handleCardSelect(cardKey)}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Right-edge #120A00 recession fade toward the spinning particle logo */}
      <div
        className="pointer-events-none absolute inset-0 z-30 hidden lg:block"
        style={{
          background:
            "linear-gradient(to right, rgba(18, 10, 0, 0) 0%, rgba(18, 10, 0, 0.04) 60%, rgba(18, 10, 0, 0.56) 80%, #120A00 94%, #120A00 100%)",
        }}
        aria-hidden="true"
      />

      {/* Mobile top edge feather so the gallery emerges smoothly below the glass menu bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-8 bg-gradient-to-b from-[#120A00] via-[#120A00]/45 to-transparent lg:hidden"
        aria-hidden="true"
      />

      {/* Mobile lower #120A00 edge blend transition */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-14 bg-gradient-to-t from-[#120A00] via-[#120A00]/55 to-transparent lg:hidden"
        aria-hidden="true"
      />

      {/* Desktop lower #120A00 negative space carving wide unobstructed room above/around headline + waitlist */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 hidden h-[46%] lg:block"
        style={{
          background:
            "linear-gradient(to top, #120A00 0%, #120A00 36%, rgba(18, 10, 0, 0.88) 58%, rgba(18, 10, 0, 0.34) 80%, rgba(18, 10, 0, 0) 100%)",
        }}
        aria-hidden="true"
      />
    </div>
  );
}
