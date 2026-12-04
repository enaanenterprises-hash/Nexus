"use client";

import { useEffect, useRef, useState } from "react";

const WELCOME_GREETINGS = [
  { text: "Welcome", lang: "en", dir: "ltr" as const, compact: false },
  { text: "欢迎", lang: "zh", dir: "ltr" as const, compact: false },
  { text: "स्वागत है", lang: "hi", dir: "ltr" as const, compact: false },
  { text: "Bienvenido", lang: "es", dir: "ltr" as const, compact: false },
  { text: "Bienvenue", lang: "fr", dir: "ltr" as const, compact: false },
  { text: "مرحباً", lang: "ar", dir: "rtl" as const, compact: false },
  { text: "স্বাগতম", lang: "bn", dir: "ltr" as const, compact: false },
  { text: "Bem-vindo", lang: "pt", dir: "ltr" as const, compact: false },
  { text: "Добро пожаловать", lang: "ru", dir: "ltr" as const, compact: true },
  { text: "خوش آمدید", lang: "ur", dir: "rtl" as const, compact: false },
] as const;

const CYCLE_INTERVAL_MS = 3400;
const EXIT_CLEANUP_MS = 700;

function shuffleIndices(excludeIdx: number): number[] {
  const pool: number[] = [];
  for (let i = 0; i < WELCOME_GREETINGS.length; i++) {
    if (i !== excludeIdx) pool.push(i);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool;
}

const BASE_TYPOGRAPHY =
  "font-literary text-[clamp(2.25rem,8.6vw,3rem)] font-normal leading-[1.08] tracking-[-0.036em] lg:text-[clamp(3.35rem,5.05vw,5.15rem)]";

export function MultilingualWelcome({
  revealed,
  className = "",
}: {
  revealed: boolean;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const bagRef = useRef<number[]>([]);
  const currentIdxRef = useRef<number>(0);
  const visibleRef = useRef<boolean>(true);
  const exitTimerRef = useRef<number | null>(null);

  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [prevIdx, setPrevIdx] = useState<number | null>(null);
  const [cycleKey, setCycleKey] = useState<number>(0);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reducedMotion) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.05 },
    );
    io.observe(el);

    bagRef.current = shuffleIndices(0);

    const intervalId = window.setInterval(() => {
      if (
        !visibleRef.current ||
        document.hidden ||
        document.documentElement.dataset.stageTransitioning === "true"
      ) {
        return;
      }

      const prev = currentIdxRef.current;
      if (bagRef.current.length === 0) {
        bagRef.current = shuffleIndices(prev);
      }
      const next = bagRef.current.pop() ?? (prev + 1) % WELCOME_GREETINGS.length;

      currentIdxRef.current = next;
      setPrevIdx(prev);
      setCurrentIdx(next);
      setCycleKey((k) => k + 1);

      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        setPrevIdx(null);
        exitTimerRef.current = null;
      }, EXIT_CLEANUP_MS);
    }, CYCLE_INTERVAL_MS);

    return () => {
      io.disconnect();
      window.clearInterval(intervalId);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const current = WELCOME_GREETINGS[currentIdx]!;
  const previous = prevIdx !== null ? WELCOME_GREETINGS[prevIdx]! : null;

  return (
    <div
      ref={rootRef}
      data-hero-revealed={revealed ? "true" : "false"}
      aria-label="Welcome"
      className={`select-none ${className}`.trim()}
    >
      <div className="hero-line-mask">
        <div
          className={`hero-line-inner hero-line-inner--1 inline-grid items-center justify-items-end text-right ${BASE_TYPOGRAPHY}`}
        >
          {previous ? (
            <span
              key={`out-${cycleKey}`}
              lang={previous.lang}
              dir={previous.dir}
              aria-hidden="true"
              className={`welcome-swap-out col-start-1 row-start-1 whitespace-nowrap ${
                previous.compact ? "text-[0.68em] sm:text-[0.76em] lg:text-[0.74em]" : ""
              }`}
            >
              <span className="hero-silver-ink">{previous.text}</span>
            </span>
          ) : null}

          <span
            key={`in-${cycleKey}`}
            lang={current.lang}
            dir={current.dir}
            className={`${cycleKey > 0 ? "welcome-swap-in " : ""}col-start-1 row-start-1 whitespace-nowrap ${
              current.compact ? "text-[0.68em] sm:text-[0.76em] lg:text-[0.74em]" : ""
            }`}
          >
            <span className="hero-silver-ink">{current.text}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
