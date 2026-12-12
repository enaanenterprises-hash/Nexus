"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { bezier, clamp, fitCanvas, observeCanvasActivity, radialGlow, type Vec } from "@/lib/network/geometry";
import { ActiveExtensionTile } from "./ActiveExtensionTiles";
import {
  GALLERY_NODE_META,
  GALLERY_ROWS,
  PREFERRED_TARGETS,
  type GalleryNodeId,
  type TileActivityState,
} from "./hero-gallery-data";

const COPIES = [0, 1, 2] as const;
const CARD_SLOT_CLASS = "w-[122px] shrink-0 sm:w-[186px] lg:w-[248px] xl:w-[288px]";

const WORK_SECONDS = 2.25;
const TRANSFER_SECONDS = 1.25;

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
  activeKey: string | null;
  warmingKey: string | null;
};

type TrailSample = {
  x: number;
  y: number;
  seed: number;
};

type DirectorState = {
  initialized: boolean;
  activeKey: string | null;
  targetKey: string | null;
  warmingKey: string | null;
  queuedTargetKey: string | null;
  phase: "working" | "transferring";
  phaseElapsed: number;
  totalTime: number;
  recentKinds: GalleryNodeId[];
  workDot: Vec | null;
  trail: TrailSample[];
};

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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
  const targetX = width * 0.24;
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

function pickNextTarget(
  source: MeasuredCard,
  cards: MeasuredCard[],
  width: number,
  queuedTargetKey: string | null,
  recentKinds: GalleryNodeId[],
): MeasuredCard | null {
  const [minX, maxX] = getPrimeWindow(width);
  const prime = cards.filter((c) => c.key !== source.key && c.kind !== source.kind && c.cx >= minX && c.cx <= maxX);
  const fallbackPool =
    prime.length > 0
      ? prime
      : cards.filter(
          (c) => c.key !== source.key && c.kind !== source.kind && c.right > 0 && c.left < width * 0.94,
        );
  if (fallbackPool.length === 0) return null;

  if (queuedTargetKey) {
    const queued = fallbackPool.find((c) => c.key === queuedTargetKey);
    if (queued) return queued;
  }

  const prefs = PREFERRED_TARGETS[source.kind];
  let best: MeasuredCard | null = null;
  let bestScore = -Infinity;

  for (const cand of fallbackPool) {
    const dist = Math.hypot(cand.cx - source.cx, cand.cy - source.cy);
    if (dist > 540) continue;

    let score = 0;
    const prefIdx = prefs.indexOf(cand.kind);
    if (prefIdx !== -1) score += 40 - prefIdx * 10;
    if (dist >= 90 && dist <= 420) score += 22;
    else if (dist < 90) score += 8;
    else score -= (dist - 420) * 0.1;
    if (cand.row !== source.row) score += 12;
    const recentIdx = recentKinds.lastIndexOf(cand.kind);
    if (recentIdx !== -1) score -= (recentIdx + 1) * 9;

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best ?? fallbackPool[0]!;
}

function getCardWorkPoint(card: MeasuredCard, wp: number): Vec {
  const meta = GALLERY_NODE_META[card.kind];
  const w = card.right - card.left;
  const h = card.bottom - card.top;
  const ew = clamp(wp, 0, 1);
  const nx = meta.workStart[0] + (meta.workEnd[0] - meta.workStart[0]) * ew;
  const ny =
    meta.workStart[1] +
    (meta.workEnd[1] - meta.workStart[1]) * ew +
    meta.workArcY * Math.sin(Math.PI * ew);
  return {
    x: card.left + nx * w,
    y: card.top + ny * h,
  };
}

function buildTransferCurve(
  p0: Vec,
  p3: Vec,
): { p0: Vec; cp1: Vec; cp2: Vec; p3: Vec } {
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const bow = clamp(dist * 0.16, 12, 42) * (dy >= 0 ? -1 : 1);
  return {
    p0,
    cp1: { x: p0.x + dx * 0.32 + nx * bow, y: p0.y + dy * 0.32 + ny * bow },
    cp2: { x: p0.x + dx * 0.68 + nx * bow, y: p0.y + dy * 0.68 + ny * bow },
    p3,
  };
}

function resolveAmbientEdge(
  a: MeasuredCard,
  b: MeasuredCard,
  horizontal: boolean,
): { p0: Vec; cp1: Vec; cp2: Vec; p3: Vec } {
  if (horizontal) {
    const p0 = { x: a.right - 2, y: a.cy };
    const p3 = { x: b.left + 2, y: b.cy };
    const dx = Math.max(24, p3.x - p0.x);
    return {
      p0,
      cp1: { x: p0.x + dx * 0.38, y: p0.y - 4 },
      cp2: { x: p3.x - dx * 0.38, y: p3.y + 4 },
      p3,
    };
  }
  const dx = b.cx - a.cx;
  const p0 = { x: a.cx + clamp(dx * 0.22, -26, 26), y: a.bottom - 2 };
  const p3 = { x: b.cx - clamp(dx * 0.22, -26, 26), y: b.top + 2 };
  const dy = Math.max(18, p3.y - p0.y);
  return {
    p0,
    cp1: { x: p0.x + clamp(dx * 0.16, -24, 24), y: p0.y + dy * 0.45 },
    cp2: { x: p3.x - clamp(dx * 0.16, -24, 24), y: p3.y - dy * 0.45 },
    p3,
  };
}

/**
 * Draws a whisper-light flowing string of individual golden dust particles along a cubic Bézier.
 * Zero solid stroke lines are used; particles shimmer, drift with silk wave, and brighten near the work dot.
 */
function drawParticleFlowString(
  ctx: CanvasRenderingContext2D,
  curve: { p0: Vec; cp1: Vec; cp2: Vec; p3: Vec },
  count: number,
  speed: number,
  baseAlpha: number,
  waveAmp: number,
  seedOffset: number,
  time: number,
  workDot: Vec | null,
) {
  const { p0, cp1, cp2, p3 } = curve;
  for (let i = 0; i < count; i++) {
    const u = (i / count + time * speed + seedOffset * 0.13) % 1;
    const pt = bezier(p0, cp1, cp2, p3, u);
    const ptNext = bezier(p0, cp1, cp2, p3, clamp(u + 0.02, 0, 1));
    const tx = ptNext.x - pt.x;
    const ty = ptNext.y - pt.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const nx = -ty / tLen;
    const ny = tx / tLen;

    const env = Math.sin(Math.PI * u);
    const sway = Math.sin(u * Math.PI * 2 - time * 1.9 + i * 0.72 + seedOffset) * waveAmp * env;
    const px = pt.x + nx * sway;
    const py = pt.y + ny * sway;

    const twinkle = 0.68 + 0.32 * Math.sin(time * 2.6 + i * 1.9 + seedOffset);
    let wakeBoost = 0;
    if (workDot) {
      const distToHead = Math.hypot(px - workDot.x, py - workDot.y);
      if (distToHead < 64) {
        wakeBoost = (1 - smoothstep(0, 64, distToHead)) * 0.34;
      }
    }

    const alpha = clamp(baseAlpha * env * twinkle + wakeBoost, 0, 0.75);
    if (alpha <= 0.015) continue;

    const radius = 0.62 + ((i * 7 + Math.round(seedOffset * 13)) % 5) * 0.12 + wakeBoost * 0.65;
    ctx.fillStyle = wakeBoost > 0.16 ? `rgba(255, 226, 138, ${alpha})` : `rgba(255, 193, 0, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNeuralParticleCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cards: MeasuredCard[],
  director: DirectorState,
) {
  ctx.clearRect(0, 0, width, height);
  if (cards.length === 0) return;

  const byKey = new Map<string, MeasuredCard>();
  for (const c of cards) byKey.set(c.key, c);

  const visible = cards.filter((c) => c.right > -48 && c.left < width * 0.96);
  const row1 = visible.filter((c) => c.row === 1).sort((a, b) => a.cx - b.cx);
  const row2 = visible.filter((c) => c.row === 2).sort((a, b) => a.cx - b.cx);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // 1. Always-present slight same-row flowing golden particle strings
  for (let r = 0; r < 2; r++) {
    const rowCards = r === 0 ? row1 : row2;
    for (let i = 0; i < rowCards.length - 1; i++) {
      const a = rowCards[i]!;
      const b = rowCards[i + 1]!;
      if (b.left - a.right > 160) continue;
      drawParticleFlowString(
        ctx,
        resolveAmbientEdge(a, b, true),
        16,
        0.16,
        0.34,
        width < 640 ? 1.8 : 2.5,
        r * 3.1 + i * 1.7,
        director.totalTime,
        director.workDot,
      );
    }
  }

  // 2. Smooth proximity cross-row flowing golden particle strings (never pop abruptly)
  const crossMaxDist = width < 640 ? 185 : 320;
  for (let i = 0; i < row1.length; i++) {
    const a = row1[i]!;
    for (let j = 0; j < row2.length; j++) {
      const b = row2[j]!;
      const dist = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      if (dist >= crossMaxDist) continue;
      const prox = 1 - smoothstep(crossMaxDist * 0.46, crossMaxDist, dist);
      if (prox <= 0.03) continue;
      drawParticleFlowString(
        ctx,
        resolveAmbientEdge(a, b, false),
        14,
        0.14,
        0.28 * prox,
        width < 640 ? 2.0 : 2.9,
        i * 2.3 + j * 1.1,
        director.totalTime,
        director.workDot,
      );
    }
  }

  // 3. Subtle heightened golden particle stream along the active handoff route during transfer
  if (director.phase === "transferring" && director.activeKey && director.targetKey) {
    const src = byKey.get(director.activeKey);
    const dst = byKey.get(director.targetKey);
    if (src && dst) {
      const p0 = getCardWorkPoint(src, 1);
      const p3 = getCardWorkPoint(dst, 0);
      const curve = buildTransferCurve(p0, p3);
      const env = Math.sin(Math.PI * clamp(director.phaseElapsed / TRANSFER_SECONDS, 0, 1));
      drawParticleFlowString(
        ctx,
        curve,
        20,
        0.38,
        0.32 + 0.22 * env,
        width < 640 ? 2.2 : 3.2,
        5.5,
        director.totalTime,
        director.workDot,
      );
    }
  }

  // 4. The ONE single shared Golden Work-Particle + organic trailing stardust comet
  if (director.workDot) {
    const trail = director.trail;
    for (let i = 0; i < trail.length - 1; i++) {
      const sample = trail[i]!;
      const progress = i / Math.max(1, trail.length - 1);
      const driftX = Math.sin(director.totalTime * 6.5 + sample.seed) * (1 - progress) * 2.4;
      const driftY = Math.cos(director.totalTime * 5.8 + sample.seed * 1.3) * (1 - progress) * 2.4;
      const alpha = progress * progress * 0.72;
      const rad = 0.55 + progress * 1.05;
      ctx.fillStyle = progress > 0.65 ? `rgba(255, 240, 198, ${alpha})` : `rgba(255, 193, 0, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sample.x + driftX, sample.y + driftY, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    const glowRadius = width < 640 ? 11 : 16;
    radialGlow(ctx, director.workDot, glowRadius, [
      [0, "rgba(255, 250, 232, 0.96)"],
      [0.24, "rgba(255, 193, 0, 0.76)"],
      [0.58, "rgba(240, 181, 74, 0.20)"],
      [1, "rgba(240, 181, 74, 0)"],
    ]);
    ctx.fillStyle = "rgba(255, 253, 245, 0.98)";
    ctx.beginPath();
    ctx.arc(director.workDot.x, director.workDot.y, width < 640 ? 2.0 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Living Neural Extension Showcase:
 * minimal monochrome workspaces lit cleanly when in use and dimmed when idle,
 * connected continuously by whisper-light flowing strings of tiny golden particles,
 * sharing ONE luminous golden work-particle that visibly completes work inside each
 * extension before gliding gracefully along the particle flow to the next.
 */
export function PerspectiveExtensionGallery() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardRegistryRef = useRef<Map<string, RegisteredCard>>(new Map());
  const directorRef = useRef<DirectorState>({
    initialized: false,
    activeKey: null,
    targetKey: null,
    warmingKey: null,
    queuedTargetKey: null,
    phase: "working",
    phaseElapsed: 0,
    totalTime: 0,
    recentKinds: ["studio"],
    workDot: null,
    trail: [],
  });

  const [uiRelay, setUiRelay] = useState<UiRelayState>({
    activeKey: null,
    warmingKey: null,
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
    if (d.phase === "transferring" && d.targetKey === cardKey) return;
    if (d.phase === "working" && d.activeKey === cardKey) return;
    d.queuedTargetKey = cardKey;
    if (d.phase === "working") {
      d.phaseElapsed = Math.max(d.phaseElapsed, WORK_SECONDS - 0.16);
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
          const initial = pickInitialCard(cards, dims.width);
          const next = initial
            ? pickNextTarget(initial, cards, dims.width, null, d.recentKinds)
            : null;
          if (initial) {
            d.initialized = true;
            d.activeKey = initial.key;
            d.warmingKey = next?.key ?? null;
            initial.el.style.setProperty("--work-p", "0.72");
            d.workDot = getCardWorkPoint(initial, 0.72);
            setUiRelay({ activeKey: d.activeKey, warmingKey: d.warmingKey });
          }
        }
        drawNeuralParticleCanvas(ctx, dims.width, dims.height, cards, d);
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
          d.warmingKey = null;
          d.phase = "working";
          d.phaseElapsed = 0;
          d.recentKinds = [initial.kind];
          initial.el.style.setProperty("--work-p", "0");
          d.workDot = getCardWorkPoint(initial, 0);
          setUiRelay({ activeKey: d.activeKey, warmingKey: null });
        }
      } else if (d.initialized && cards.length > 0) {
        const [, maxVisibleX] = getPrimeWindow(dims.width);
        let source = d.activeKey ? cards.find((c) => c.key === d.activeKey) ?? null : null;

        // Re-anchor smoothly onto a visible card only if active card scrolled off-stage
        if (!source || source.cx < dims.width * 0.02 || source.cx > maxVisibleX + 56) {
          const fallback = pickInitialCard(cards, dims.width);
          if (fallback) {
            if (source) source.el.style.setProperty("--work-p", "0");
            d.activeKey = fallback.key;
            d.targetKey = null;
            d.warmingKey = null;
            d.phase = "working";
            d.phaseElapsed = 0;
            d.trail = [];
            d.recentKinds = [...d.recentKinds.slice(-2), fallback.kind];
            source = fallback;
            setUiRelay({ activeKey: d.activeKey, warmingKey: null });
          }
        }

        if (source && d.phase === "working") {
          const rawW = clamp(d.phaseElapsed / WORK_SECONDS, 0, 1);
          const ew = rawW * rawW * (3 - 2 * rawW);
          source.el.style.setProperty("--work-p", ew.toFixed(4));
          d.workDot = getCardWorkPoint(source, ew);

          if (d.phaseElapsed >= WORK_SECONDS) {
            const next = pickNextTarget(source, cards, dims.width, d.queuedTargetKey, d.recentKinds);
            d.queuedTargetKey = null;
            if (next) {
              d.targetKey = next.key;
              d.warmingKey = null;
              d.phase = "transferring";
              d.phaseElapsed = 0;
            } else {
              d.phaseElapsed = 0;
            }
          }
        } else if (d.phase === "transferring") {
          const dst = d.targetKey ? cards.find((c) => c.key === d.targetKey) ?? null : null;
          if (!source || !dst) {
            d.phase = "working";
            d.phaseElapsed = 0;
            d.targetKey = null;
            d.warmingKey = null;
          } else {
            const rawU = clamp(d.phaseElapsed / TRANSFER_SECONDS, 0, 1);
            const u = rawU * rawU * (3 - 2 * rawU);
            const curve = buildTransferCurve(getCardWorkPoint(source, 1), getCardWorkPoint(dst, 0));
            d.workDot = bezier(curve.p0, curve.cp1, curve.cp2, curve.p3, u);

            if (rawU >= 0.65 && d.warmingKey !== dst.key) {
              d.warmingKey = dst.key;
              setUiRelay({ activeKey: d.activeKey, warmingKey: dst.key });
            }

            if (d.phaseElapsed >= TRANSFER_SECONDS) {
              source.el.style.setProperty("--work-p", "0");
              dst.el.style.setProperty("--work-p", "0");
              d.activeKey = dst.key;
              d.targetKey = null;
              d.warmingKey = null;
              d.phase = "working";
              d.phaseElapsed = 0;
              d.recentKinds = [...d.recentKinds.slice(-2), dst.kind];
              d.workDot = getCardWorkPoint(dst, 0);
              setUiRelay({ activeKey: dst.key, warmingKey: null });
            }
          }
        }
      }

      if (d.workDot) {
        d.trail.push({ x: d.workDot.x, y: d.workDot.y, seed: d.totalTime * 5.2 });
        if (d.trail.length > 18) d.trail.shift();
      }

      drawNeuralParticleCanvas(ctx, dims.width, dims.height, cards, d);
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

  const getTileVisualState = (
    cardKey: string,
    rowIndex: 1 | 2,
    copyIndex: number,
    slotIndex: number,
  ): TileActivityState => {
    if (!uiRelay.activeKey) {
      // Pre-hydration default: Studio softly lit before first frame mounts
      return rowIndex === 1 && copyIndex === 0 && slotIndex === 1 ? "active" : "dimmed";
    }
    if (cardKey === uiRelay.activeKey) return "active";
    if (cardKey === uiRelay.warmingKey) return "warming";
    return "dimmed";
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#120A00] select-none [contain:layout_style_paint]"
      aria-label="Nexus interconnected extension previews gallery"
    >
      {/* 3D perspective stage angled toward the right particle canvas */}
      <div
        className="relative z-10 flex h-full w-full items-start justify-start"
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
              className={`${rowIndex === 1 ? "gallery-row-left" : "gallery-row-right"} flex w-max`}
              style={{ animationDelay: rowIndex === 1 ? "-20s" : "-86s" }}
            >
              {COPIES.map((copyIndex) => (
                <div
                  key={copyIndex}
                  aria-hidden={copyIndex > 0 ? true : undefined}
                  className="flex shrink-0 gap-3 pr-3 sm:gap-4 sm:pr-4 lg:gap-6 lg:pr-6"
                >
                  {GALLERY_ROWS[rowIndex].map((kind, slotIdx) => {
                    const cardKey = `${rowIndex}-${copyIndex}-${slotIdx}`;
                    const tileState = getTileVisualState(cardKey, rowIndex, copyIndex, slotIdx);
                    return (
                      <div
                        key={cardKey}
                        ref={(el) => registerCard(cardKey, el, kind, rowIndex)}
                        className={`${CARD_SLOT_CLASS} pointer-events-auto cursor-pointer`}
                        data-gallery-card={copyIndex === 0 ? `${rowIndex}-${kind}` : undefined}
                      >
                        <ActiveExtensionTile
                          kind={kind}
                          tileState={tileState}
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

      {/* Whisper-light flowing golden particle strings + single shared golden work-particle */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      />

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
