import type { GallerySpec, GalleryRowSpec, GalleryTraceSpec } from "./gallery-layer";
import { rasterizeElement } from "./gallery-raster";

const TRACE_PAD = 10;

/** Seconds the CSS animation has already played, including a negative delay. */
function localSeconds(el: Element): number | null {
  if (typeof el.getAnimations !== "function") return null;
  for (const anim of el.getAnimations()) {
    const local = anim.effect?.getComputedTiming?.().localTime;
    if (typeof local === "number") return local / 1000;
  }
  return null;
}
const ROW_TIMING: Record<string, { dir: "left" | "right"; duration: number }> = {
  "gallery-row-left": { dir: "left", duration: 96 },
  "gallery-row-right": { dir: "right", duration: 108 },
  "gallery-row-left-slow": { dir: "left", duration: 102 },
  "gallery-row-right-slow": { dir: "right", duration: 114 },
};

/**
 * Reads the DOM gallery's layout and CSS 3D transform, rasterises each row's card strip once, and
 * returns everything the GPU layer needs to draw an identical wall.
 */
export async function buildGallerySpec(root: HTMLElement, scale: number): Promise<GallerySpec | null> {
  const outer = root.querySelector<HTMLElement>(".ls-g-persp");
  const inner = root.querySelector<HTMLElement>(".ls-g-inner");
  if (!outer || !inner) return null;
  const width = root.clientWidth;
  const height = root.clientHeight;
  const outerCs = getComputedStyle(outer);
  const perspective = parseFloat(outerCs.perspective) || 1150;
  const [pox, poy] = outerCs.perspectiveOrigin.split(" ").map((v) => parseFloat(v));
  const innerCs = getComputedStyle(inner);
  const [ox, oy] = innerCs.transformOrigin.split(" ").map((v) => parseFloat(v));
  const rotation = new DOMMatrix(innerCs.transform === "none" ? undefined : innerCs.transform);
  const persp = new DOMMatrix();
  // CSS perspective puts -1/d in the w-row (m43), so the divide matches the DOM.
  persp.m43 = -1 / perspective;
  const matrix = new DOMMatrix()
    .translate(pox!, poy!)
    .multiply(persp)
    .translate(-pox!, -poy!)
    .translate(inner.offsetLeft + ox!, inner.offsetTop + oy!)
    .multiply(rotation)
    .translate(-ox!, -oy!);

  const traces: GalleryTraceSpec[] = [];
  const jobs: Array<Promise<GalleryRowSpec | null>> = [];
  const rowEls = Array.from(inner.querySelectorAll<HTMLElement>("[data-gallery-row]"));
  for (const rowEl of rowEls) {
    if (!rowEl.offsetParent || rowEl.offsetWidth === 0) continue;
    const set = rowEl.firstElementChild as HTMLElement | null;
    if (!set) continue;
    const timingKey = Object.keys(ROW_TIMING).find((k) => rowEl.classList.contains(k));
    if (!timingKey) continue;
    const rowIndex = jobs.length;
    const left = rowEl.offsetLeft - inner.offsetLeft;
    const top = rowEl.offsetTop - inner.offsetTop - TRACE_PAD;
    const timing = ROW_TIMING[timingKey]!;
    const delay = Math.abs(parseFloat(rowEl.style.animationDelay || "0"));
    const setW = set.offsetWidth;
    const setH = set.offsetHeight + TRACE_PAD;
    const traceSpecs: GalleryTraceSpec[] = [];
    for (const trace of Array.from(set.querySelectorAll<HTMLElement>(".ls-trace"))) {
      const card = trace.parentElement as HTMLElement;
      const traceDelay = Math.abs(parseFloat(getComputedStyle(trace).getPropertyValue("--ls-trace-delay")) || 0);
      traceSpecs.push({
        row: rowIndex,
        x: card.offsetLeft - rowEl.offsetLeft + trace.offsetLeft,
        y: card.offsetTop - rowEl.offsetTop + trace.offsetTop + TRACE_PAD,
        w: trace.offsetWidth,
        delay: traceDelay,
      });
    }
    jobs.push(
      rasterizeElement(set, { scale, padTop: TRACE_PAD, omit: ".ls-trace-pulse" }).then((canvas) => ({
        canvas,
        left,
        top,
        setW,
        setH,
        dir: timing.dir,
        duration: timing.duration,
        delay,
      })),
    );
    traces.push(...traceSpecs);
  }
  const rows = (await Promise.all(jobs)).filter((row): row is GalleryRowSpec => row !== null);
  if (!rows.length) return null;
  // Sample the live animations after rasterising, so the GPU wall continues from the same pose.
  const liveRows = Array.from(inner.querySelectorAll<HTMLElement>("[data-gallery-row]")).filter(
    (rowEl) => rowEl.offsetParent && rowEl.offsetWidth > 0,
  );
  liveRows.forEach((rowEl, i) => {
    const row = rows[i];
    if (!row) return;
    const local = localSeconds(rowEl);
    if (local != null) row.delay = local;
    const set = rowEl.firstElementChild;
    if (!set) return;
    const pulses = Array.from(set.querySelectorAll<HTMLElement>(".ls-trace-pulse"));
    const mine = traces.filter((t) => t.row === i);
    mine.forEach((trace, j) => {
      const localT = pulses[j] ? localSeconds(pulses[j]) : null;
      if (localT != null) trace.delay = localT;
    });
  });
  return {
    matrix: matrix.toFloat32Array(),
    width,
    height,
    mobile: window.innerWidth < 1024,
    rows,
    traces,
  };
}

const galleryCache = new Map<string, Promise<GallerySpec | null>>();

/** One snapshot per size, shared across React strict-mode's double mount. */
export function loadGallerySpec(root: HTMLElement, scale: number): Promise<GallerySpec | null> {
  const key = `${root.clientWidth}x${root.clientHeight}@${scale}`;
  const hit = galleryCache.get(key);
  if (hit) return hit;
  const pending = buildGallerySpec(root, scale).catch((err: unknown) => {
    galleryCache.delete(key);
    throw err;
  });
  galleryCache.set(key, pending);
  return pending;
}
