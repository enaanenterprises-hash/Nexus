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
const FAST_EXIT_MS = 280;
const BREATH_MS = 70;
const FAST_BREATH_MS = 45;
const ENTER_MS = 780;
const FAST_ENTER_MS = 420;
const PAUSE_RETRY_MS = 600;

type SwapPhase = "idle" | "exiting" | "hidden" | "entering";
type DisplayMode = "welcome" | "brand";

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
  "font-literary text-[clamp(1.06rem,3.8vw,1.28rem)] font-normal leading-[1.15] tracking-[-0.02em] lg:text-[clamp(1.2rem,1.42vw,1.48rem)]";

export function MultilingualWelcome({
  revealed,
  scrolled = false,
  overLight = false,
  onBrandClick,
  className = "",
}: {
  revealed: boolean;
  scrolled?: boolean;
  overLight?: boolean;
  onBrandClick?: () => void;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const bagRef = useRef<number[]>([]);
  const currentIdxRef = useRef<number>(0);
  const visibleRef = useRef<boolean>(true);
  const scrolledRef = useRef<boolean>(scrolled);
  const displayModeRef = useRef<DisplayMode>(scrolled ? "brand" : "welcome");
  const timerRef = useRef<number | null>(null);

  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [displayMode, setDisplayMode] = useState<DisplayMode>(scrolled ? "brand" : "welcome");
  const [phase, setPhase] = useState<SwapPhase>("idle");
  const [fastSwap, setFastSwap] = useState<boolean>(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    scrolledRef.current = scrolled;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let cancelled = false;

    const clearPending = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const scheduleTimer = (fn: () => void, delay: number) => {
      clearPending();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (!cancelled) fn();
      }, delay);
    };

    const scheduleHold = (delay = HOLD_MS) => {
      if (scrolledRef.current || displayModeRef.current !== "welcome" || reducedMotion) return;
      scheduleTimer(() => {
        if (scrolledRef.current || displayModeRef.current !== "welcome") return;
        if (
          !visibleRef.current ||
          document.hidden ||
          document.documentElement.dataset.stageTransitioning === "true"
        ) {
          scheduleHold(PAUSE_RETRY_MS);
          return;
        }

        setFastSwap(false);
        setPhase("exiting");

        scheduleTimer(() => {
          if (scrolledRef.current || displayModeRef.current !== "welcome") return;
          const prev = currentIdxRef.current;
          if (bagRef.current.length === 0) {
            bagRef.current = shuffleIndices(prev);
          }
          const next = bagRef.current.pop() ?? (prev + 1) % WELCOME_GREETINGS.length;
          currentIdxRef.current = next;
          setCurrentIdx(next);
          setPhase("hidden");

          scheduleTimer(() => {
            if (scrolledRef.current || displayModeRef.current !== "welcome") return;
            setPhase("entering");

            scheduleTimer(() => {
              if (scrolledRef.current || displayModeRef.current !== "welcome") return;
              setPhase("idle");
              scheduleHold(HOLD_MS);
            }, ENTER_MS);
          }, BREATH_MS);
        }, EXIT_MS);
      }, delay);
    };

    clearPending();
    const targetMode: DisplayMode = scrolled ? "brand" : "welcome";

    if (displayModeRef.current === targetMode) {
      if (targetMode === "welcome" && !reducedMotion) {
        if (bagRef.current.length === 0) bagRef.current = shuffleIndices(currentIdxRef.current);
        scheduleHold(HOLD_MS);
      }
      scheduleTimer(() => {
        setFastSwap(false);
        setPhase("idle");
        if (targetMode === "welcome" && !reducedMotion) {
          scheduleHold(HOLD_MS);
        }
      }, 0);
    } else if (reducedMotion) {
      scheduleTimer(() => {
        displayModeRef.current = targetMode;
        setDisplayMode(targetMode);
        if (targetMode === "welcome") {
          currentIdxRef.current = 0;
          setCurrentIdx(0);
          bagRef.current = shuffleIndices(0);
        }
        setFastSwap(false);
        setPhase("idle");
      }, 0);
    } else {
      scheduleTimer(() => {
        setFastSwap(true);
        setPhase("exiting");

        scheduleTimer(() => {
          displayModeRef.current = targetMode;
          setDisplayMode(targetMode);
          if (targetMode === "welcome") {
            currentIdxRef.current = 0;
            setCurrentIdx(0);
            bagRef.current = shuffleIndices(0);
          }
          setPhase("hidden");

          scheduleTimer(() => {
            setPhase("entering");

            scheduleTimer(() => {
              setPhase("idle");
              setFastSwap(false);
              if (targetMode === "welcome") {
                scheduleHold(HOLD_MS);
              }
            }, FAST_ENTER_MS);
          }, FAST_BREATH_MS);
        }, FAST_EXIT_MS);
      }, 0);
    }

    return () => {
      cancelled = true;
      clearPending();
    };
  }, [scrolled]);

  const current = WELCOME_GREETINGS[currentIdx]!;
  const isBrand = displayMode === "brand";
  const phaseClass =
    phase === "exiting"
      ? fastSwap
        ? "welcome-phase-exit--fast"
        : "welcome-phase-exit"
      : phase === "hidden"
        ? "welcome-phase-hidden"
        : phase === "entering"
          ? fastSwap
            ? "welcome-phase-enter--fast"
            : "welcome-phase-enter"
          : "welcome-phase-idle";

  const inkClass = overLight
    ? "font-editorial font-medium tracking-[-0.025em] text-[#130E0C]"
    : isBrand
      ? "font-editorial font-medium tracking-[-0.025em] hero-silver-ink"
      : "hero-silver-ink";

  return (
    <div
      ref={rootRef}
      data-hero-revealed={revealed ? "true" : "false"}
      data-welcome-mode={displayMode}
      aria-label={isBrand ? "Nexus Atelier" : "Welcome"}
      className={`select-none ${className}`.trim()}
    >
      <div className={`welcome-reveal-mask ${BASE_TYPOGRAPHY}`}>
        <div className="hero-line-inner hero-line-inner--1">
          <div className="welcome-stage">
            <span
              lang={isBrand ? "en" : current.lang}
              dir={isBrand ? "ltr" : current.dir}
              data-welcome-phase={phase}
              className={`welcome-slot ${phaseClass} ${
                !isBrand && current.compact ? "text-[0.76em] lg:text-[0.80em]" : ""
              }`}
            >
              {isBrand && onBrandClick ? (
                <button
                  type="button"
                  onClick={onBrandClick}
                  aria-label="Return to top — Nexus Atelier"
                  className={`pointer-events-auto cursor-pointer whitespace-nowrap transition-opacity duration-150 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F4ECDC]/75 ${inkClass}`}
                >
                  Nexus Atelier
                </button>
              ) : (
                <span className={inkClass}>{isBrand ? "Nexus Atelier" : current.text}</span>
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
