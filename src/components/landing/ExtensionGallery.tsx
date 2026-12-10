"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { EXTENSION_PLATES } from "./ExtensionPlates";

export const GALLERY_EXTENSIONS = [
  { name: "Studio", status: "Live", line: "Record and edit audio" },
  { name: "Cinema", status: "Live", line: "Cut video on a timeline" },
  { name: "Research", status: "Live", line: "Read and save sources" },
  { name: "Optics", status: "Live", line: "Develop and grade photos" },
  { name: "Study", status: "Planned", line: "Notes and flashcards" },
  { name: "Ledger", status: "Planned", line: "Track money in and out" },
] as const;

const COUNT = GALLERY_EXTENSIONS.length;
const ADVANCE_MS = 4800;
const MOVE_MS = 720;

type Geometry = { width: number; card: number; gap: number; compact: boolean };

export function ExtensionGallery({
  autoplay,
  dockAnchorRef,
  onDockChange,
}: {
  autoplay: boolean;
  dockAnchorRef: RefObject<HTMLDivElement | null>;
  onDockChange: (docked: boolean) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [offset, setOffset] = useState(0);
  const [wrapped, setWrapped] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const compact = window.innerWidth < 1024;
      const card = compact
        ? Math.round(Math.min(260, Math.max(200, width * 0.58)))
        : Math.round(Math.min(340, Math.max(232, window.innerWidth * 0.2167), (window.innerHeight * 0.27) / 0.756));
      setGeo({ width, card, gap: 16, compact });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const io = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { threshold: 0.1 });
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const offsetRef = useRef(0);
  const step = useCallback(
    (dir: 1 | -1) => {
      onDockChange(false);
      const prev = offsetRef.current;
      const next = prev + dir;
      const minSlot = geo?.compact ? -2 : -1;
      const slotAt = (card: number, off: number) => (((card - off) % COUNT) + COUNT) % COUNT + minSlot;
      for (let c = 0; c < COUNT; c++) {
        if (Math.abs(slotAt(c, prev) - slotAt(c, next)) > 1) setWrapped(c);
      }
      offsetRef.current = next;
      setOffset(next);
    },
    [geo?.compact, onDockChange],
  );

  useEffect(() => {
    if (wrapped === null) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setWrapped(null)));
    return () => cancelAnimationFrame(id);
  }, [wrapped]);

  useEffect(() => {
    const id = window.setTimeout(() => onDockChange(true), reduced ? 0 : MOVE_MS);
    return () => window.clearTimeout(id);
  }, [offset, onDockChange, reduced]);

  const running = autoplay && !paused && !hovered && !focused && visible && !reduced;
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => step(1), ADVANCE_MS);
    return () => window.clearTimeout(id);
  }, [running, offset, step]);

  const minSlot = geo?.compact ? -2 : -1;
  const slotOf = (card: number) => (((card - offset) % COUNT) + COUNT) % COUNT + minSlot;
  const docked = GALLERY_EXTENSIONS.findIndex((_, i) => slotOf(i) === 0);

  const place = (slot: number) => {
    if (!geo) return { x: 0, opacity: 0 };
    const pitch = geo.card + geo.gap;
    if (geo.compact) {
      const center = (geo.width - geo.card) / 2;
      const opacity = slot === 0 ? 1 : Math.abs(slot) === 1 ? 0.4 : 0;
      return { x: center - slot * pitch, opacity };
    }
    if (slot < 0) return { x: geo.width - geo.card + 96, opacity: 0 };
    const opacity = slot === 0 ? 1 : slot === 1 ? 0.78 : slot === 2 ? 0.32 : 0;
    return { x: geo.width - geo.card - slot * pitch, opacity };
  };

  const cardHeight = geo ? Math.round(geo.card * 0.756) : 236;
  const anchor = geo
    ? geo.compact
      ? { left: geo.width / 2, top: 0 }
      : { left: geo.width, top: cardHeight / 2 }
    : { left: 0, top: 0 };

  return (
    <div
      ref={rootRef}
      className="ls-gallery relative w-full"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <ul
        aria-label="Extensions Nexus connects"
        className="ls-gallery-track relative"
        style={{ height: cardHeight }}
      >
        {GALLERY_EXTENSIONS.map((ext, i) => {
          const slot = slotOf(i);
          const { x, opacity } = place(slot);
          const Plate = EXTENSION_PLATES[ext.name]!;
          return (
            <li
              key={ext.name}
              aria-hidden={opacity === 0 ? true : undefined}
              className="ls-card absolute top-0 left-0"
              data-docked={slot === 0 ? "true" : undefined}
              style={{
                width: geo?.card ?? 312,
                height: cardHeight,
                transform: `translate3d(${x}px, 0, 0)`,
                opacity: geo ? opacity : 0,
                transition: wrapped === i || reduced ? "none" : undefined,
              }}
            >
              <div className="ls-card-plate">
                <svg viewBox="0 0 312 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                  <Plate />
                </svg>
              </div>
              <div className="ls-card-caption">
                <span className="ls-card-name">{ext.name}</span>
                <span className="ls-card-status">{ext.status}</span>
              </div>
              <span className="sr-only">
                {ext.name}, {ext.status === "Live" ? "available now" : "planned"}: {ext.line}
              </span>
            </li>
          );
        })}
      </ul>
      <div
        ref={dockAnchorRef}
        aria-hidden="true"
        className="pointer-events-none absolute h-px w-px"
        style={{ left: anchor.left, top: anchor.top }}
      />
      <div className="ls-gallery-controls">
        <button type="button" className="ls-icon-btn" onClick={() => step(-1)} aria-label="Previous extension">
          <ChevronLeft aria-hidden="true" />
        </button>
        <button type="button" className="ls-icon-btn" onClick={() => step(1)} aria-label="Next extension">
          <ChevronRight aria-hidden="true" />
        </button>
        {!reduced ? (
          <button
            type="button"
            className="ls-icon-btn"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play gallery" : "Pause gallery"}
            aria-pressed={paused}
          >
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
        ) : null}
        <span className="ls-gallery-index">
          {docked >= 0 ? `${GALLERY_EXTENSIONS[docked]!.name} · ${docked + 1} of ${COUNT}` : ""}
        </span>
      </div>
    </div>
  );
}
