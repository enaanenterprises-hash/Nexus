"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { bezier, clamp, fitCanvas, observeCanvasActivity, radialGlow, type Vec } from "@/lib/network/geometry";
import { ActiveExtensionTile } from "./ActiveExtensionTiles";
import {
  GALLERY_ROWS,
  PREFERRED_TARGETS,
  getHandoffPayload,
  type GalleryNodeId,
  type TileActivityState,
} from "./hero-gallery-data";

const COPIES = [0, 1, 2] as const;
const CARD_SLOT_CLASS = "w-[122px] shrink-0 sm:w-[186px] lg:w-[248px] xl:w-[288px]";

const WORK_SECONDS = 1.65;
const TRANSMIT_SECONDS = 1.15;
const LINGER_SECONDS = 0.42;
const RIPPLE_SECONDS = 0.5;

type RegisteredCard = {
  el: HTMLDivElement;
  kind: GalleryNodeId;
  row: 1 | 2;
};

type MeasuredCard = {
  key: string;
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
  sourceKey: string | null;
  targetKey: string | null;
  phase: "working" | "transmitting";
  artifact: string;
};

type Ripple = {
  x: number;
  y: number;
  age: number;
};

type LingerConduit = {
  fromKey: string;
  toKey: string;
  age: number;
};

type DirectorState = {
  initialized: boolean;
  sourceKey: string | null;
  targetKey: string | null;
  queuedTargetKey: string | null;
  phase: "working" | "transmitting";
  phaseElapsed: number;
  totalTime: number;
  artifact: string;
  recentKinds: GalleryNodeId[];
  ripple: Ripple | null;
  linger: LingerConduit | null;
};

function resolveFacingPorts(
  a: MeasuredCard,
  b: MeasuredCard,
): { p0: Vec; cp1: Vec; cp2: Vec; p3: Vec } {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const dist = Math.hypot(dx, dy);

  let p0: Vec;
  let p3: Vec;
  let cp1: Vec;
  let cp2: Vec;

  if (Math.abs(dx) > Math.abs(dy) * 1.1) {
    const dir = dx >= 0 ? 1 : -1;
    const x0 = dir > 0 ? a.right - 2 : a.left + 2;
    const x3 = dir > 0 ? b.left + 2 : b.right - 2;
    const y0 = a.cy + clamp(dy * 0.18, -22, 22);
    const y3 = b.cy - clamp(dy * 0.18, -22, 22);
    const cpLen = clamp(dist * 0.42, 32, 130);
    p0 = { x: x0, y: y0 };
    p3 = { x: x3, y: y3 };
    cp1 = { x: x0 + dir * cpLen, y: y0 + clamp(dy * 0.12, -16, 16) };
    cp2 = { x: x3 - dir * cpLen, y: y3 - clamp(dy * 0.12, -16, 16) };
  } else {
    const dir = dy >= 0 ? 1 : -1;
    const y0 = dir > 0 ? a.bottom - 2 : a.top + 2;
    const y3 = dir > 0 ? b.top + 2 : b.bottom - 2;
    const x0 = a.cx + clamp(dx * 0.18, -32, 32);
    const x3 = b.cx - clamp(dx * 0.18, -32, 32);
    const cpLen = clamp(dist * 0.44, 30, 115);
    p0 = { x: x0, y: y0 };
    p3 = { x: x3, y: y3 };
    cp1 = { x: x0 + clamp(dx * 0.14, -22, 22), y: y0 + dir * cpLen };
    cp2 = { x: x3 - clamp(dx * 0.14, -22, 22), y: y3 - dir * cpLen };
  }

  return { p0, cp1, cp2, p3 };
}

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
    if (prefIdx !== -1) {
      score += 40 - prefIdx * 10;
    }
    if (dist >= 90 && dist <= 420) {
      score += 22;
    } else if (dist < 90) {
      score += 8;
    } else {
      score -= (dist - 420) * 0.1;
    }
    if (cand.row !== source.row) {
      score += 12;
    }
    const recentIdx = recentKinds.lastIndexOf(cand.kind);
    if (recentIdx !== -1) {
      score -= (recentIdx + 1) * 9;
    }
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best ?? fallbackPool[0]!;
}

function drawBraidedConduit(
  ctx: CanvasRenderingContext2D,
  ports: { p0: Vec; cp1: Vec; cp2: Vec; p3: Vec },
  time: number,
  alpha: number,
  width: number,
  travelU: number | null,
) {
  const { p0, cp1, cp2, p3 } = ports;
  const steps = 32;
  const points: Vec[] = [];
  const normals: Vec[] = [];

  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    points.push(bezier(p0, cp1, cp2, p3, s));
  }
  for (let i = 0; i <= steps; i++) {
    const prev = points[Math.max(0, i - 1)]!;
    const next = points[Math.min(steps, i + 1)]!;
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    normals.push({ x: -ty / len, y: tx / len });
  }

  // Soft outer amber glow halo
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, p3.x, p3.y);
  ctx.strokeStyle = `rgba(255, 193, 0, ${0.15 * alpha})`;
  ctx.lineWidth = 5.5;
  ctx.lineCap = "round";
  ctx.stroke();

  // 3-strand sinusoidal braided golden filaments
  const braidWidths = [1.7, 0.9, 0.85];
  const braidAlphas = [0.92, 0.56, 0.46];
  const braidAmp = width < 640 ? 2.4 : 3.2;

  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const pt = points[i]!;
      const n = normals[i]!;
      const envelope = Math.sin(Math.PI * s);
      const offset = Math.sin(s * Math.PI * 3 - time * 4.5 + k * 2.094) * braidAmp * envelope;
      const px = pt.x + n.x * offset;
      const py = pt.y + n.y * offset;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = k === 0 ? `rgba(255, 193, 0, ${braidAlphas[k]! * alpha})` : `rgba(255, 224, 140, ${braidAlphas[k]! * alpha})`;
    ctx.lineWidth = braidWidths[k]!;
    ctx.stroke();
  }

  // Glowing border socket pins at both endpoints
  for (const endpoint of [p0, p3]) {
    radialGlow(ctx, endpoint, 8, [
      [0, `rgba(255, 248, 224, ${0.85 * alpha})`],
      [0.45, `rgba(255, 193, 0, ${0.42 * alpha})`],
      [1, "rgba(255, 193, 0, 0)"],
    ]);
    ctx.fillStyle = `rgba(255, 248, 224, ${0.95 * alpha})`;
    ctx.beginPath();
    ctx.arc(endpoint.x, endpoint.y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Traveling Golden Singularity Dot + Logo-Style Micro-Particle Wake
  if (travelU !== null) {
    ctx.globalCompositeOperation = "lighter";
    const head = bezier(p0, cp1, cp2, p3, travelU);
    const tangentPrev = bezier(p0, cp1, cp2, p3, clamp(travelU - 0.02, 0, 1));
    const tx = head.x - tangentPrev.x;
    const ty = head.y - tangentPrev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const nx = -ty / tLen;
    const ny = tx / tLen;

    for (let k = 0; k < 10; k++) {
      const uk = travelU - (k + 1) * 0.024;
      if (uk <= 0) continue;
      const tailPt = bezier(p0, cp1, cp2, p3, uk);
      const drift = Math.sin(time * 9 + k * 1.45) * (width < 640 ? 2.6 : 3.8);
      const px = tailPt.x + nx * drift;
      const py = tailPt.y + ny * drift;
      const fade = (1 - k / 10) * 0.78 * alpha;
      const rad = clamp(1.7 - k * 0.09, 0.75, 1.75);
      ctx.fillStyle = k < 3 ? `rgba(255, 244, 210, ${fade})` : `rgba(255, 193, 0, ${fade})`;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    const glowRadius = width < 640 ? 12 : 17;
    radialGlow(ctx, head, glowRadius, [
      [0, `rgba(255, 250, 232, ${0.96 * alpha})`],
      [0.24, `rgba(255, 193, 0, ${0.76 * alpha})`],
      [0.58, `rgba(240, 181, 74, ${0.24 * alpha})`],
      [1, "rgba(240, 181, 74, 0)"],
    ]);
    ctx.fillStyle = `rgba(255, 253, 245, ${0.98 * alpha})`;
    ctx.beginPath();
    ctx.arc(head.x, head.y, width < 640 ? 1.9 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawNeuralStageFrame(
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

  const visible = cards.filter((c) => c.right > -40 && c.left < width * 0.94);
  const row1 = visible.filter((c) => c.row === 1).sort((a, b) => a.cx - b.cx);
  const row2 = visible.filter((c) => c.row === 2).sort((a, b) => a.cx - b.cx);

  // Build ambient neural mesh edges between adjacent visible tiles
  const meshEdges: Array<[MeasuredCard, MeasuredCard]> = [];
  for (const rowCards of [row1, row2]) {
    for (let i = 0; i < rowCards.length - 1; i++) {
      const a = rowCards[i]!;
      const b = rowCards[i + 1]!;
      if (Math.hypot(b.cx - a.cx, b.cy - a.cy) < 440) {
        meshEdges.push([a, b]);
      }
    }
  }
  for (const a of row1) {
    let closest: MeasuredCard | null = null;
    let bestD = 380;
    for (const b of row2) {
      const d = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      if (d < bestD) {
        bestD = d;
        closest = b;
      }
    }
    if (closest) meshEdges.push([a, closest]);
  }

  ctx.save();
  for (let i = 0; i < meshEdges.length; i++) {
    const [a, b] = meshEdges[i]!;
    const { p0, cp1, cp2, p3 } = resolveFacingPorts(a, b);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, p3.x, p3.y);
    ctx.strokeStyle = "rgba(240, 181, 74, 0.14)";
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.fillStyle = "rgba(244, 224, 176, 0.28)";
    for (const pt of [p0, p3]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle ambient pulse glinting quietly along two mesh filaments
    if (i % 3 === 0) {
      const glintU = (director.totalTime * 0.22 + i * 0.37) % 1;
      const gp = bezier(p0, cp1, cp2, p3, glintU);
      const ga = Math.sin(Math.PI * glintU) * 0.42;
      ctx.fillStyle = `rgba(255, 214, 112, ${ga})`;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Lingering post-arrival conduit fade
  if (director.linger) {
    const a = byKey.get(director.linger.fromKey);
    const b = byKey.get(director.linger.toKey);
    if (a && b) {
      const alpha = clamp(1 - director.linger.age / LINGER_SECONDS, 0, 1) * 0.65;
      if (alpha > 0.01) {
        drawBraidedConduit(ctx, resolveFacingPorts(a, b), director.totalTime, alpha, width, null);
      }
    }
  }

  // Active braided conduit + traveling golden singularity dot during handoff
  if (director.phase === "transmitting" && director.sourceKey && director.targetKey) {
    const src = byKey.get(director.sourceKey);
    const dst = byKey.get(director.targetKey);
    if (src && dst) {
      const rawU = clamp(director.phaseElapsed / TRANSMIT_SECONDS, 0, 1);
      const u = rawU * rawU * (3 - 2 * rawU);
      drawBraidedConduit(ctx, resolveFacingPorts(src, dst), director.totalTime, 1, width, u);
    }
  }

  // Arrival shockwave ring on receiving socket
  if (director.ripple) {
    const p = clamp(director.ripple.age / RIPPLE_SECONDS, 0, 1);
    const r = 4 + p * (width < 640 ? 15 : 22);
    const alpha = (1 - p) * 0.78;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 210, 96, ${alpha})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(director.ripple.x, director.ripple.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Living Neural Extension Handoff Stage:
 * zero-JPEG active extension workspaces connected by a braided golden neural canvas
 * with dimming of inactive tiles, golden illumination of the active workflow, and a
 * traveling golden singularity dot showing real cross-extension handoffs.
 */
export function PerspectiveExtensionGallery() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardRegistryRef = useRef<Map<string, RegisteredCard>>(new Map());
  const directorRef = useRef<DirectorState>({
    initialized: false,
    sourceKey: null,
    targetKey: null,
    queuedTargetKey: null,
    phase: "working",
    phaseElapsed: 0,
    totalTime: 0,
    artifact: "Take 03 · 48kHz",
    recentKinds: ["studio"],
    ripple: null,
    linger: null,
  });

  const [uiRelay, setUiRelay] = useState<UiRelayState>({
    sourceKey: null,
    targetKey: null,
    phase: "working",
    artifact: "Take 03 · 48kHz",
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
    if (d.phase === "transmitting" && d.targetKey === cardKey) return;
    if (d.phase === "working" && d.sourceKey === cardKey) return;
    d.queuedTargetKey = cardKey;
    if (d.phase === "working") {
      d.phaseElapsed = Math.max(d.phaseElapsed, WORK_SECONDS - 0.14);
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
          const secondCard = startCard
            ? pickNextTarget(startCard, cards, dims.width, null, d.recentKinds)
            : null;
          if (startCard) {
            d.initialized = true;
            d.sourceKey = startCard.key;
            d.targetKey = secondCard?.key ?? null;
            d.phase = "transmitting";
            d.phaseElapsed = TRANSMIT_SECONDS * 0.58;
            d.artifact = secondCard
              ? getHandoffPayload(startCard.kind, secondCard.kind).artifact
              : "Take 03 · 48kHz";
            setUiRelay({
              sourceKey: d.sourceKey,
              targetKey: d.targetKey,
              phase: "transmitting",
              artifact: d.artifact,
            });
          }
        }
        drawNeuralStageFrame(ctx, dims.width, dims.height, cards, d);
        rafId = 0;
        return;
      }

      d.totalTime += dt;
      d.phaseElapsed += dt;

      if (d.ripple) {
        d.ripple.age += dt;
        if (d.ripple.age >= RIPPLE_SECONDS) d.ripple = null;
      }
      if (d.linger) {
        d.linger.age += dt;
        if (d.linger.age >= LINGER_SECONDS) d.linger = null;
      }

      if (!d.initialized && cards.length > 0) {
        const initial = pickInitialCard(cards, dims.width);
        if (initial) {
          d.initialized = true;
          d.sourceKey = initial.key;
          d.phase = "working";
          d.phaseElapsed = 0;
          d.artifact = "Take 03 · 48kHz";
          d.recentKinds = [initial.kind];
          setUiRelay({
            sourceKey: d.sourceKey,
            targetKey: null,
            phase: "working",
            artifact: d.artifact,
          });
        }
      } else if (d.initialized && cards.length > 0) {
        const [, maxVisibleX] = getPrimeWindow(dims.width);
        let source = d.sourceKey ? cards.find((c) => c.key === d.sourceKey) ?? null : null;

        if (!source || source.cx < dims.width * 0.02 || source.cx > maxVisibleX + 48) {
          const fallback = pickInitialCard(cards, dims.width);
          if (fallback) {
            d.sourceKey = fallback.key;
            d.targetKey = null;
            d.phase = "working";
            d.phaseElapsed = 0;
            d.artifact = getHandoffPayload(fallback.kind, PREFERRED_TARGETS[fallback.kind][0]!).artifact;
            d.recentKinds = [...d.recentKinds.slice(-2), fallback.kind];
            source = fallback;
            setUiRelay({
              sourceKey: d.sourceKey,
              targetKey: null,
              phase: "working",
              artifact: d.artifact,
            });
          }
        }

        if (source && d.phase === "working" && d.phaseElapsed >= WORK_SECONDS) {
          const next = pickNextTarget(source, cards, dims.width, d.queuedTargetKey, d.recentKinds);
          d.queuedTargetKey = null;
          if (next) {
            const payload = getHandoffPayload(source.kind, next.kind);
            d.targetKey = next.key;
            d.phase = "transmitting";
            d.phaseElapsed = 0;
            d.artifact = payload.artifact;
            setUiRelay({
              sourceKey: d.sourceKey,
              targetKey: d.targetKey,
              phase: "transmitting",
              artifact: d.artifact,
            });
          } else {
            d.phaseElapsed = 0;
          }
        } else if (d.phase === "transmitting" && d.phaseElapsed >= TRANSMIT_SECONDS) {
          const dst = d.targetKey ? cards.find((c) => c.key === d.targetKey) ?? null : null;
          if (source && dst) {
            const ports = resolveFacingPorts(source, dst);
            d.ripple = { x: ports.p3.x, y: ports.p3.y, age: 0 };
            d.linger = { fromKey: source.key, toKey: dst.key, age: 0 };
          }
          const arrived = dst ?? source;
          if (arrived) {
            d.sourceKey = arrived.key;
            d.targetKey = null;
            d.phase = "working";
            d.phaseElapsed = 0;
            d.recentKinds = [...d.recentKinds.slice(-2), arrived.kind];
            setUiRelay({
              sourceKey: d.sourceKey,
              targetKey: null,
              phase: "working",
              artifact: d.artifact,
            });
          }
        }
      }

      drawNeuralStageFrame(ctx, dims.width, dims.height, cards, d);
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
    if (!uiRelay.sourceKey) {
      // Pre-hydration SSR default: light Studio & Cinema cleanly before first rAF mounts
      return rowIndex === 1 && copyIndex === 0 && (slotIndex === 1 || slotIndex === 2)
        ? slotIndex === 1
          ? "active"
          : "receiving"
        : "dimmed";
    }
    if (uiRelay.phase === "transmitting") {
      if (cardKey === uiRelay.sourceKey) return "sending";
      if (cardKey === uiRelay.targetKey) return "receiving";
      return "dimmed";
    }
    return cardKey === uiRelay.sourceKey ? "active" : "dimmed";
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
                    const artifact = tileState === "dimmed" ? null : uiRelay.artifact;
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
                          handoffArtifact={artifact}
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

      {/* Braided golden neural conduits & traveling singularity dot overlay */}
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
