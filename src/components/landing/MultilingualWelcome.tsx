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

const HOLD_MS = 3200;
const EXIT_MS = 580;
const BREATH_MS = 70;
const ENTER_MS = 780;
const PAUSE_RETRY_MS = 600;

type SwapPhase = "idle" | "exiting" | "hidden" | "entering";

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
  "font-literary text-[clamp(2.65rem,10.5vw,3.75rem)] font-normal leading-[1.16] tracking-[-0.036em] lg:text-[clamp(4.15rem,6.4vw,6.4rem)]";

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
  const timerRef = useRef<number | null>(null);

  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [phase, setPhase] = useState<SwapPhase>("idle");

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reducedMotion) return;

    let cancelled = false;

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

    const scheduleTimer = (fn: () => void, delay: number) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (!cancelled) fn();
      }, delay);
    };

    const scheduleHold = (delay = HOLD_MS) => {
      scheduleTimer(() => {
        if (
          !visibleRef.current ||
          document.hidden ||
          document.documentElement.dataset.stageTransitioning === "true"
        ) {
          scheduleHold(PAUSE_RETRY_MS);
          return;
        }

        setPhase("exiting");

        scheduleTimer(() => {
          const prev = currentIdxRef.current;
          if (bagRef.current.length === 0) {
            bagRef.current = shuffleIndices(prev);
          }
          const next = bagRef.current.pop() ?? (prev + 1) % WELCOME_GREETINGS.length;
          currentIdxRef.current = next;
          setCurrentIdx(next);
          setPhase("hidden");

          scheduleTimer(() => {
            setPhase("entering");

            scheduleTimer(() => {
              setPhase("idle");
              scheduleHold(HOLD_MS);
            }, ENTER_MS);
          }, BREATH_MS);
        }, EXIT_MS);
      }, delay);
    };

    scheduleHold(HOLD_MS);

    return () => {
      cancelled = true;
      io.disconnect();
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const current = WELCOME_GREETINGS[currentIdx]!;
  const phaseClass =
    phase === "exiting"
      ? "welcome-phase-exit"
      : phase === "hidden"
        ? "welcome-phase-hidden"
        : phase === "entering"
          ? "welcome-phase-enter"
          : "welcome-phase-idle";

  return (
    <div
      ref={rootRef}
      data-hero-revealed={revealed ? "true" : "false"}
      aria-label="Welcome"
      className={`select-none ${className}`.trim()}
    >
      <div className={`welcome-reveal-mask ${BASE_TYPOGRAPHY}`}>
        <div className="hero-line-inner hero-line-inner--1">
          <div className="welcome-stage">
            <span
              lang={current.lang}
              dir={current.dir}
              data-welcome-phase={phase}
              className={`welcome-slot ${phaseClass} ${
                current.compact ? "text-[0.56em] sm:text-[0.62em] lg:text-[0.62em]" : ""
              }`}
            >
              <span className="hero-silver-ink">{current.text}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
