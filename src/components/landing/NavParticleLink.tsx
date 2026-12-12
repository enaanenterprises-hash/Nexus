"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import type { LucideIcon } from "lucide-react";

type Point = { x: number; y: number };

type Swarm = {
  count: number;
  startX: Float32Array;
  startY: Float32Array;
  endX: Float32Array;
  endY: Float32Array;
  scatterX: Float32Array;
  scatterY: Float32Array;
  delay: Float32Array;
  size: Float32Array;
  phase: Float32Array;
  bright: Float32Array;
  wordWidth: number;
};

const ICON_PX = 18;
const ICON_SCALE = 4;
const WORD_SCALE = 3;
const WORD_HEIGHT = 22;
const CANVAS_HEIGHT = 44;
const CANVAS_PAD = 30;
const MAX_PARTICLES = 70;
const MORPH_SECONDS = 0.85;
const GOLD: readonly [number, number, number] = [255, 193, 0];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const samplePoints = (ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, threshold: number) => {
  const data = ctx.getImageData(0, 0, w, h).data;
  const points: Point[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! > threshold) {
        points.push({ x: (x + 0.5) / scale - w / scale / 2, y: (y + 0.5) / scale - h / scale / 2 });
      }
    }
  }
  return points;
};

const shuffle = <T,>(items: T[]) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
};

const buildSwarm = (label: string, fontFamily: string, iconPoints: Point[]): Swarm | null => {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  const font = `500 13px ${fontFamily}`;
  probe.font = font;
  const wordWidth = Math.ceil(probe.measureText(label).width) + 4;

  const wordCanvas = document.createElement("canvas");
  wordCanvas.width = wordWidth * WORD_SCALE;
  wordCanvas.height = WORD_HEIGHT * WORD_SCALE;
  const wordCtx = wordCanvas.getContext("2d", { willReadFrequently: true });
  if (!wordCtx) return null;
  wordCtx.scale(WORD_SCALE, WORD_SCALE);
  wordCtx.font = font;
  wordCtx.textBaseline = "middle";
  wordCtx.fillStyle = "#fff";
  wordCtx.fillText(label, 2, WORD_HEIGHT / 2 + 0.5);
  const wordPoints = shuffle(samplePoints(wordCtx, wordCanvas.width, wordCanvas.height, WORD_SCALE, 110));
  if (wordPoints.length === 0) return null;

  const count = Math.min(Math.ceil(wordPoints.length / 24), MAX_PARTICLES);
  const swarm: Swarm = {
    count,
    startX: new Float32Array(count),
    startY: new Float32Array(count),
    endX: new Float32Array(count),
    endY: new Float32Array(count),
    scatterX: new Float32Array(count),
    scatterY: new Float32Array(count),
    delay: new Float32Array(count),
    size: new Float32Array(count),
    phase: new Float32Array(count),
    bright: new Float32Array(count),
    wordWidth,
  };

  for (let i = 0; i < count; i++) {
    const end = wordPoints[i]!;
    const start =
      iconPoints.length > 0
        ? iconPoints[Math.floor(Math.random() * iconPoints.length)]!
        : { x: (Math.random() - 0.5) * ICON_PX, y: (Math.random() - 0.5) * ICON_PX };
    swarm.startX[i] = start.x + (Math.random() - 0.5) * 0.5;
    swarm.startY[i] = start.y + (Math.random() - 0.5) * 0.5;
    swarm.endX[i] = end.x;
    swarm.endY[i] = end.y;
    swarm.scatterX[i] = (Math.random() - 0.5) * 2;
    swarm.scatterY[i] = (Math.random() - 0.5) * 2;
    swarm.delay[i] = Math.random() * 0.32;
    swarm.size[i] = 0.5 + Math.random() * 0.35;
    swarm.phase[i] = Math.random() * Math.PI * 2;
    swarm.bright[i] = Math.random() < 0.16 ? 1 : 0;
  }
  return swarm;
};

export function NavParticleLink({
  href,
  label,
  Icon,
  onClick,
}: {
  href: string;
  label: string;
  Icon: LucideIcon;
  onClick: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const linkRef = useRef<HTMLAnchorElement | null>(null);
  const iconRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizerRef = useRef<HTMLSpanElement | null>(null);
  const iconPointsRef = useRef<Point[]>([]);
  const swarmRef = useRef<Swarm | null>(null);
  const progressRef = useRef(0);
  const targetRef = useRef(0);
  const frameRef = useRef(0);
  const lastRef = useRef(0);

  useEffect(() => {
    const svg = iconRef.current;
    if (!svg) return undefined;
    let alive = true;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(ICON_PX));
    clone.setAttribute("height", String(ICON_PX));
    clone.setAttribute("stroke", "#ffffff");
    clone.removeAttribute("class");
    clone.removeAttribute("style");
    const url = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }),
    );
    const image = new Image();
    image.onload = () => {
      if (!alive) return;
      const size = ICON_PX * ICON_SCALE;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, size, size);
      iconPointsRef.current = samplePoints(ctx, size, size, ICON_SCALE, 90).filter((_, i) => i % 2 === 0);
    };
    image.src = url;
    return () => {
      alive = false;
      URL.revokeObjectURL(url);
      cancelAnimationFrame(frameRef.current);
    };
  }, []);

  const draw = (now: number) => {
    const canvas = canvasRef.current;
    const swarm = swarmRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !swarm || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const p = progressRef.current;
    const t = now / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, (canvas.width / 2), (canvas.height / 2));
    ctx.globalCompositeOperation = "lighter";
    const fadeIn = clamp(p / 0.1, 0, 1);

    for (let i = 0; i < swarm.count; i++) {
      const local = clamp((p - swarm.delay[i]!) / (1 - 0.32), 0, 1);
      const e = easeInOut(local);
      const arc = Math.sin(Math.PI * e);
      const settle = e >= 0.999 ? 0.3 : 1;
      const wobble = 0.35 * settle;
      const sx = swarm.startX[i]!;
      const sy = swarm.startY[i]!;
      const x =
        sx + (swarm.endX[i]! - sx) * e + swarm.scatterX[i]! * 9 * arc + Math.sin(t * 2.1 + swarm.phase[i]!) * wobble;
      const y =
        sy + (swarm.endY[i]! - sy) * e + swarm.scatterY[i]! * 9 * arc + Math.cos(t * 1.7 + swarm.phase[i]!) * wobble;
      const twinkle = 0.78 + 0.22 * Math.sin(t * 3.2 + swarm.phase[i]! * 2);
      const gold = e;
      const lift = swarm.bright[i]! ? 0.4 : 0;
      const r = Math.round(255 + (GOLD[0] - 255) * gold + (255 - GOLD[0]) * lift * gold);
      const g = Math.round(255 + (GOLD[1] - 255) * gold + (255 - GOLD[1]) * lift * gold);
      const b = Math.round(255 + (GOLD[2] - 255) * gold + (255 - GOLD[2]) * lift * gold);
      ctx.globalAlpha = clamp((0.45 + 0.55 * e) * twinkle, 0, 1) * fadeIn;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.arc(x, y, swarm.size[i]! * (1 + 0.5 * arc), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  };

  const tick = (now: number) => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const dt = lastRef.current ? Math.min((now - lastRef.current) / 1000, 0.05) : 0;
    lastRef.current = now;
    const target = targetRef.current;
    const step = reduced ? 1 : dt / MORPH_SECONDS;
    progressRef.current = clamp(
      progressRef.current + (target > progressRef.current ? step : -step),
      0,
      1,
    );
    const p = progressRef.current;
    const icon = iconRef.current;
    if (icon) icon.style.opacity = String(1 - clamp(p / 0.12, 0, 1));
    draw(now);

    if (target === 0 && p <= 0) {
      const canvas = canvasRef.current;
      canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      if (icon) icon.style.opacity = "1";
      frameRef.current = 0;
      lastRef.current = 0;
      return;
    }
    frameRef.current = requestAnimationFrame(tick);
  };

  const begin = () => {
    const link = linkRef.current;
    const canvas = canvasRef.current;
    const sizer = sizerRef.current;
    if (!link || !canvas || !sizer) return;
    if (!swarmRef.current) {
      swarmRef.current = buildSwarm(label, getComputedStyle(link).fontFamily, iconPointsRef.current);
    }
    const swarm = swarmRef.current;
    if (!swarm) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(swarm.wordWidth + CANVAS_PAD, 56);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(CANVAS_HEIGHT * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${CANVAS_HEIGHT}px`;
    sizer.style.maxWidth = `${swarm.wordWidth}px`;
    targetRef.current = 1;
    if (!frameRef.current) frameRef.current = requestAnimationFrame(tick);
  };

  const end = () => {
    const sizer = sizerRef.current;
    if (sizer) sizer.style.maxWidth = "0px";
    targetRef.current = 0;
    if (!frameRef.current && progressRef.current > 0) frameRef.current = requestAnimationFrame(tick);
  };

  return (
    <a
      ref={linkRef}
      href={href}
      aria-label={label}
      onClick={onClick}
      onMouseEnter={begin}
      onMouseLeave={end}
      onFocus={begin}
      onBlur={end}
      className="group relative inline-grid h-7 place-items-center rounded-full px-2.5 text-white transition-colors duration-300 hover:text-[#FFC100] focus-visible:text-[#FFC100] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC100]/80 active:scale-95"
    >
      <Icon
        ref={iconRef}
        className="h-[18px] w-[18px] [grid-area:1/1]"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span
        ref={sizerRef}
        aria-hidden="true"
        style={{ maxWidth: 0 }}
        className="invisible -mx-3.5 block overflow-hidden text-[13px] font-medium whitespace-nowrap transition-[max-width] duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)] [grid-area:1/1]"
      >
        {label}
      </span>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      />
    </a>
  );
}
