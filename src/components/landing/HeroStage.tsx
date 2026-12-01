"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import GlassSurface from "./GlassSurface";
import { NexusParticleLogo } from "./NexusParticleLogo";

const NAV_LINKS = [
  { id: "workspace", href: "#workspace", label: "Workspace" },
  { id: "integrations", href: "#integrations", label: "Integrations" },
  { id: "workflows", href: "#workflows", label: "Workflows" },
  { id: "security", href: "#security", label: "Security" },
] as const;

export function HeroStage() {
  const [activeNavId, setActiveNavId] = useState<string | null>(null);
  const wordmarkGradId = useId();

  const headerRef = useRef<HTMLElement | null>(null);
  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const navSlotRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const ids = NAV_LINKS.map((l) => l.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const visibleMap = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleMap.set(entry.target.id, entry.intersectionRatio);
          } else {
            visibleMap.delete(entry.target.id);
          }
        }
        let bestId: string | null = null;
        let bestRatio = 0;
        for (const [id, ratio] of visibleMap) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }
        setActiveNavId(bestId);
      },
      { threshold: [0.15, 0.35, 0.6], rootMargin: "-15% 0px -35% 0px" },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {/* Fixed Dark Liquid Glass Menu Bar (<GlassSurface />) */}
      <header ref={headerRef} className="fixed inset-x-0 top-3.5 z-40 px-4 sm:top-5 sm:px-6">
        <GlassSurface
          width="100%"
          height={56}
          borderRadius={28}
          borderWidth={0.28}
          brightness={50}
          opacity={0.86}
          blur={7}
          displace={2.6}
          distortionScale={-195}
          redOffset={0}
          greenOffset={12}
          blueOffset={26}
          xChannel="R"
          yChannel="G"
          backgroundOpacity={0.24}
          saturation={1.3}
          className="landing-glass-nav landing-glass-nav--dark landing-glass-nav--obsidian mx-auto max-w-[1080px]"
        >
          <div className="flex h-full w-full items-center justify-between gap-3 pr-2 pl-4 sm:pr-2 sm:pl-5">
            <Link
              href="/"
              aria-label="Nexus home"
              className="relative inline-flex min-h-[36px] items-center rounded-full py-1 pr-[28px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75"
            >
              <span
                ref={navSlotRef}
                className="pointer-events-none absolute top-1/2 left-0 h-[22px] w-[22px] -translate-y-1/2"
                aria-hidden="true"
              />
              <span
                className="landing-glass-text--dark font-editorial inline-block text-[16.5px] font-medium tracking-[-0.028em] text-[#f5f5f7] will-change-transform"
                style={{ transform: "translate3d(calc(var(--nav-logo-progress, 0) * 28px), 0, 0)" }}
              >
                Nexus
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
              {NAV_LINKS.map((item) => {
                const isActive = activeNavId === item.id;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    data-active={isActive ? "true" : "false"}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 ${
                      isActive
                        ? "landing-glass-text--dark bg-white/[0.13] text-[#ffffff] ring-1 ring-inset ring-white/[0.18]"
                        : "landing-glass-text--dark text-white/[0.84] hover:bg-white/[0.09] hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                    ) : null}
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/signup"
                className="landing-glass-text--dark hidden h-9 items-center justify-center rounded-full px-3.5 text-[13.5px] font-medium text-white/[0.86] transition-all duration-200 hover:bg-white/[0.1] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 sm:inline-flex"
              >
                Sign in
              </Link>
              <a
                href="#waitlist"
                className="gal-btn-tactile group inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#f5f5f7] px-4 text-[13.5px] font-medium text-[#09090b] shadow-[0_6px_18px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,1)] transition-all duration-200 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 sm:px-4.5"
              >
                <span>Join waitlist</span>
                <ArrowRight className="gal-arrow-shift h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </a>
            </div>
          </div>
        </GlassSurface>
      </header>

      {/* Pure Black Welcome Stage with Faint Edge-to-Edge "Nexus" Wordmark, Pure-Particle Logo & Subscript */}
      <section
        id="hero-top"
        data-obsidian-band="true"
        aria-label="Nexus"
        className="relative flex min-h-[100svh] w-full items-center justify-center overflow-hidden bg-[#000000] px-6 pt-8 pb-12 sm:pt-10 sm:pb-14"
      >
        <h1 className="sr-only">Nexus</h1>

        {/* Faint edge-to-edge "NEXUS" wordmark fading downward into pure black */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] flex items-start justify-center overflow-hidden pt-[18svh] select-none sm:items-center sm:pt-0"
        >
          <svg
            viewBox="0 0 1180 340"
            className="block h-auto w-[98.5vw] max-w-none select-none"
            preserveAspectRatio="xMidYMid meet"
            role="presentation"
          >
            <defs>
              <linearGradient id={wordmarkGradId} x1="0%" y1="10%" x2="0%" y2="92%">
                <stop offset="0%" stopColor="rgba(228, 232, 242, 0.22)" />
                <stop offset="36%" stopColor="rgba(222, 226, 236, 0.15)" />
                <stop offset="68%" stopColor="rgba(212, 216, 228, 0.045)" />
                <stop offset="96%" stopColor="rgba(212, 216, 228, 0)" />
              </linearGradient>
            </defs>
            <text
              x="590"
              y="294"
              textAnchor="middle"
              fill={`url(#${wordmarkGradId})`}
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "388px",
                fontWeight: 500,
                letterSpacing: "-0.04em",
              }}
            >
              NEXUS
            </text>
          </svg>
        </div>

        {/* Center anchor for the interactive WebGL2 silver particle Nexus logo */}
        <div
          ref={heroAnchorRef}
          aria-hidden="true"
          className="relative z-10 aspect-square w-[min(94vw,480px)] cursor-pointer sm:w-[min(78svh,640px)] lg:w-[min(84svh,780px)]"
        />

        {/* Subtle bottom subscript */}
        <p className="pointer-events-none absolute inset-x-0 bottom-7 z-20 px-6 text-center font-sans text-[13px] font-normal tracking-[0.015em] text-white select-none sm:bottom-9 sm:text-[14px]">
          Build Unified Workflows
        </p>
      </section>

      {/* Fixed WebGL2 Particle Stage: morphs smoothly from hero center into the top-left navbar slot on scroll */}
      <NexusParticleLogo
        heroAnchorRef={heroAnchorRef}
        navSlotRef={navSlotRef}
        headerRef={headerRef}
        color="#c4c6ce"
        particleCount={28000}
        particleShape="round"
        depth={0.7}
        sway={0.32}
        twinkle={0.72}
        dustSpeed={1.35}
        hoverStrength={0.8}
      />
    </>
  );
}
