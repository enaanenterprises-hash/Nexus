"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import GlassSurface from "./GlassSurface";
import { MultilingualWelcome } from "./MultilingualWelcome";
import { NetworkPreviewSection } from "./NetworkPreviewSection";
import { type NetworkParticleInteraction } from "./nexus-particle-network";
import { NexusParticleLogo } from "./NexusParticleLogo";
import { PerspectiveExtensionGallery } from "./PerspectiveExtensionGallery";

const MENU_SECTIONS = [
  { id: "workspace", label: "Network" },
  { id: "integrations", label: "Integrations" },
  { id: "platform", label: "Nodes" },
  { id: "workflows", label: "Workflows" },
  { id: "architecture", label: "Architecture" },
  { id: "security", label: "Security" },
] as const;

export function HeroStage() {
  const [heroRevealed, setHeroRevealed] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [overLight, setOverLight] = useState(false);
  const [activeNavId, setActiveNavId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const headerRef = useRef<HTMLElement | null>(null);
  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const networkStageRef = useRef<HTMLDivElement | null>(null);
  const networkWrapperRef = useRef<HTMLDivElement | null>(null);
  const networkOrbRef = useRef<HTMLButtonElement | null>(null);
  const networkInteractRef = useRef<NetworkParticleInteraction>({
    hoveredNodeIdx: -1,
    activeNodeIdx: -1,
    energy: 0.22,
    pulseSerial: 0,
    pulseFromIdx: -1,
    pulseToIdx: -1,
  });

  const handleIntroStart = useCallback(() => {
    setHeroRevealed(true);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setHeroRevealed(true), 500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const elements = MENU_SECTIONS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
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

  useEffect(() => {
    let raf = 0;
    const footerEl = document.getElementById("gallery-footer");
    const syncChrome = () => {
      raf = 0;
      const scrolledNow =
        window.scrollY > 32 || document.documentElement.dataset.stageTransitioning === "true";
      const probeY = (headerRef.current?.getBoundingClientRect().bottom ?? 68) + 2;
      const lightNow = footerEl ? footerEl.getBoundingClientRect().top <= probeY : false;
      setIsScrolled((prev) => (prev === scrolledNow ? prev : scrolledNow));
      setOverLight((prev) => (prev === lightNow ? prev : lightNow));
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(syncChrome);
    };

    syncChrome();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-stage-transitioning"],
    });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer.disconnect();
    };
  }, []);

  function handleMenuJump(e: MouseEvent<HTMLAnchorElement>, id: string) {
    e.preventDefault();
    if (id === "workspace") {
      if (window.scrollY <= 120) {
        window.dispatchEvent(new CustomEvent("nexus:trigger-network"));
      } else {
        window.dispatchEvent(new CustomEvent("nexus:bypass-stage-lock", { detail: { targetId: "workspace" } }));
      }
      return;
    }
    window.dispatchEvent(new CustomEvent("nexus:bypass-stage-lock", { detail: { targetId: id } }));
  }

  function handleBrandHome() {
    window.dispatchEvent(new CustomEvent("nexus:return-hero"));
  }

  async function handleWaitlistSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus("loading");
    setMessage(null);

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (res.ok && data.ok) {
        setStatus("success");
        setMessage(data.message || "You're on the waitlist! We'll reach out soon.");
        setEmail("");
      } else {
        setStatus("error");
        setMessage(data.error || "Unable to join waitlist. Please check your email.");
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again in a moment.");
    }
  }

  return (
    <div ref={stageWrapperRef} className="relative w-full bg-[#120A00]">
      {/* #120A00 Deep Roasted Coffee Split Welcome Stage */}
      <section
        id="hero-top"
        data-obsidian-band="true"
        aria-label="Nexus"
        className="relative flex min-h-[100svh] w-full flex-col overflow-hidden bg-[#120A00] pt-[94px] md:pt-[76px] lg:block lg:pt-0"
      >
        {/* Fixed Persistent Liquid Glass Top Menu Pill (<GlassSurface />) */}
        <header
          ref={headerRef}
          data-scrolled={isScrolled ? "true" : "false"}
          className="pointer-events-none fixed inset-x-0 top-3 z-50 px-3 sm:top-4 sm:px-6"
        >
          <GlassSurface
            width="100%"
            height="auto"
            borderRadius={26}
            borderWidth={0.3}
            brightness={54}
            opacity={0.82}
            blur={6}
            displace={2.2}
            distortionScale={-215}
            redOffset={0}
            greenOffset={14}
            blueOffset={28}
            xChannel="R"
            yChannel="G"
            backgroundOpacity={1}
            saturation={1.45}
            className={`landing-glass-nav landing-glass-nav--dark landing-glass-nav--coffee pointer-events-auto mx-auto max-w-[1160px] ${
              overLight ? "landing-glass-nav--over-light" : ""
            }`}
          >
            <div className="flex w-full flex-col">
              <div className="flex h-[44px] w-full items-center justify-between gap-2 pr-1.5 pl-4 sm:pr-2 sm:pl-5 md:grid md:h-[50px] md:grid-cols-[1fr_auto_1fr] lg:h-[52px]">
                {/* Top-left Multilingual Welcome (morphs into Nexus Atelier on scroll) */}
                <div className="min-w-0 shrink-0 justify-self-start">
                  <MultilingualWelcome
                    revealed={heroRevealed}
                    scrolled={isScrolled}
                    overLight={false}
                    onBrandClick={handleBrandHome}
                    className="landing-glass-text--dark"
                  />
                </div>

                {/* Centered Desktop Site Section Links */}
                <nav
                  aria-label="Site sections"
                  className="hidden items-center gap-0.5 justify-self-center md:flex lg:gap-1"
                >
                  {MENU_SECTIONS.map((item) => {
                    const isActive = isScrolled && activeNavId === item.id;
                    return (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={(e) => handleMenuJump(e, item.id)}
                        data-active={isActive ? "true" : "false"}
                        className={`landing-glass-text--dark inline-flex h-8 items-center rounded-full px-2 text-[12px] font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4ECDC]/75 lg:px-3 lg:text-[13.5px] ${
                          isActive
                            ? "bg-[#F4ECDC]/[0.13] text-[#F4ECDC] ring-1 ring-inset ring-[#F4ECDC]/[0.20]"
                            : "text-[#DCD0BD] hover:bg-[#F4ECDC]/[0.09] hover:text-[#F4ECDC]"
                        }`}
                      >
                        {item.label}
                      </a>
                    );
                  })}
                </nav>

                {/* Top-right Sign in action linking to /signup */}
                <div className="shrink-0 justify-self-end">
                  <Link
                    href="/signup"
                    className="landing-glass-text--dark inline-flex h-8 items-center justify-center rounded-full bg-[#F4ECDC]/[0.09] px-3.5 text-[12.5px] font-medium whitespace-nowrap text-[#F4ECDC] ring-1 ring-inset ring-[#F4ECDC]/[0.20] transition-all duration-150 hover:bg-[#F4ECDC]/[0.16] hover:ring-[#F4ECDC]/[0.34] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4ECDC]/75 sm:h-9 sm:px-4 sm:text-[13px]"
                  >
                    Sign in
                  </Link>
                </div>
              </div>

              {/* Mobile Centered Site Section Bar */}
              <nav
                aria-label="Site sections"
                className="flex w-full items-center justify-center gap-2 overflow-x-auto border-t border-[#F4ECDC]/[0.09] px-4 py-1.5 text-[10.5px] font-medium whitespace-nowrap text-[#DCD0BD] [scrollbar-width:none] sm:gap-3 sm:text-[11.5px] md:hidden [&::-webkit-scrollbar]:hidden"
              >
                {MENU_SECTIONS.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={(e) => handleMenuJump(e, item.id)}
                    className="landing-glass-text--dark transition-colors duration-150 hover:text-[#F4ECDC]"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>
          </GlassSurface>
        </header>

        {/* Middle Composite (Mobile) / Left Column (Desktop): Compact High 2-Row 5:4 Black Gallery + Generous Coffee Negative Space */}
        <div className="relative w-full lg:static">
          <div className="relative h-[212px] w-full overflow-hidden sm:h-[290px] lg:absolute lg:inset-y-0 lg:left-0 lg:h-[100svh] lg:max-h-none lg:min-h-[680px] lg:w-[64%] xl:w-[67%]">
            <PerspectiveExtensionGallery />
          </div>

          <div
            data-hero-revealed={heroRevealed ? "true" : "false"}
            className="pointer-events-auto relative z-30 px-5 pt-3 pb-2 sm:px-10 sm:pt-4 sm:pb-3 lg:absolute lg:inset-x-0 lg:bottom-0 lg:left-0 lg:right-auto lg:w-[64%] lg:px-12 lg:pt-0 lg:pb-11 xl:w-[67%] xl:px-14 xl:pb-12"
          >
            <h1 className="font-literary text-[clamp(1.625rem,6.5vw,2.25rem)] font-normal leading-[1.1] tracking-[-0.036em] text-[#F4ECDC] lg:text-[clamp(2.25rem,3.45vw,3.5rem)]">
              <span className="hero-line-mask">
                <span className="hero-line-inner hero-line-inner--1">
                  <span className="hero-silver-ink">Build</span>
                  <a
                    href="#workspace"
                    onClick={(e) => {
                      e.preventDefault();
                      window.dispatchEvent(new CustomEvent("nexus:trigger-network"));
                    }}
                    aria-label="Jump to interactive Nexus workspace"
                    className="gal-btn-tactile mx-[0.18em] inline-flex h-[0.9em] w-[0.9em] -translate-y-[0.06em] items-center justify-center rounded-full bg-gradient-to-br from-[#F8F2E4] via-[#EFE4CE] to-[#D2C09E] align-middle text-[#120A00] ring-1 ring-inset ring-[#F4ECDC]/75 shadow-[0_8px_22px_-6px_rgba(244,236,220,0.26),inset_0_1px_1px_rgba(248,242,228,0.95)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F4ECDC]/75"
                  >
                    <ArrowRight className="gal-arrow-shift h-[0.46em] w-[0.46em]" strokeWidth={2.2} aria-hidden="true" />
                  </a>
                  <span className="hero-silver-ink">Unified</span>{" "}
                </span>
              </span>

              <span className="hero-line-mask">
                <span className="hero-line-inner hero-line-inner--2">
                  <span className="hero-platinum-ink">Workflows</span>
                </span>
              </span>
            </h1>

            {/* Full Enter-Email Waitlist Pill directly below Hero Headline (<GlassSurface />) */}
            <div className="hero-waitlist-enter mt-3.5 w-full max-w-[420px] sm:mt-4 lg:mt-5 lg:max-w-[436px]">
              <GlassSurface
                width="100%"
                height="auto"
                borderRadius={28}
                borderWidth={0.28}
                brightness={54}
                opacity={0.82}
                blur={6}
                displace={2.2}
                distortionScale={-190}
                redOffset={0}
                greenOffset={12}
                blueOffset={24}
                xChannel="R"
                yChannel="G"
                backgroundOpacity={1}
                saturation={1.45}
                className={`landing-glass-pill landing-glass-nav--dark landing-glass-nav--coffee w-full ${
                  status === "success" ? "landing-glass-pill--success" : ""
                }`}
              >
                {status === "success" ? (
                  <div role="status" className="flex min-h-[48px] w-full items-center gap-3 px-4 py-2 text-left sm:min-h-[52px]">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#22c55e] text-[#050507]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                    <span className="landing-glass-text--dark truncate text-[13.5px] font-medium text-[#4ade80] sm:text-[14px]">
                      {message}
                    </span>
                  </div>
                ) : (
                  <form onSubmit={handleWaitlistSubmit} className="flex min-h-[48px] w-full items-center gap-1.5 p-1.5 pl-4 sm:min-h-[52px]">
                    <label htmlFor="hero-waitlist-email" className="sr-only">
                      Email address for waitlist
                    </label>
                    <input
                      id="hero-waitlist-email"
                      type="email"
                      required
                      autoComplete="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={status === "loading"}
                      placeholder="Enter your email"
                      className="landing-glass-text--dark min-w-0 flex-1 bg-transparent text-[13.5px] text-[#F4ECDC] outline-none placeholder:text-[#BEB2A0] sm:text-[14.5px]"
                    />
                    <button
                      type="submit"
                      disabled={status === "loading"}
                      className="gal-btn-tactile group inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-[#F8F2E4] via-[#EFE4CE] to-[#D2C09E] px-3.5 text-[13px] font-medium text-[#120A00] ring-1 ring-[#120A00]/15 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(248,242,228,1)] transition-all duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4ECDC]/75 disabled:opacity-60 sm:min-h-[42px] sm:px-5 sm:text-[14px]"
                    >
                      <span>{status === "loading" ? "Joining…" : "Join waitlist"}</span>
                      <ArrowRight className="gal-arrow-shift h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </form>
                )}
              </GlassSurface>

              {status === "error" && message ? (
                <p role="alert" className="mt-2 px-3 text-[12.5px] text-[#fca5a5]">
                  {message}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Bottom Stage (Mobile) / Right Column (Desktop): Vertically Centered Interactive WebGL2 Champagne-White Particle Nexus Logo Anchor */}
        <div className="pointer-events-none relative z-10 flex flex-1 items-center justify-center px-6 pt-1 pb-6 sm:pt-3 sm:pb-10 lg:ml-auto lg:h-[100svh] lg:w-[42%] lg:flex-none lg:py-0 lg:pr-6 lg:pl-2 xl:w-[41%] xl:pr-10">
          <div
            ref={heroAnchorRef}
            aria-hidden="true"
            className="pointer-events-auto aspect-square w-[min(44vw,186px)] -translate-y-2 cursor-pointer sm:w-[min(44vw,264px)] lg:max-h-[78svh] lg:w-[min(37vw,510px)] lg:-translate-y-5 xl:w-[min(36vw,528px)] xl:-translate-y-6"
          />
        </div>
      </section>

      {/* Pure-Particle Interactive Dashboard Network Preview directly beneath Hero */}
      <NetworkPreviewSection
        networkStageRef={networkStageRef}
        networkWrapperRef={networkWrapperRef}
        networkInteractRef={networkInteractRef}
        networkOrbRef={networkOrbRef}
      />

      {/* Viewport-Fixed WebGL2 Particle Stage: Spinning Logo -> Diagonal Lightfall (Split to Top-Left Orb & Canopy) */}
      <NexusParticleLogo
        heroAnchorRef={heroAnchorRef}
        stageWrapperRef={stageWrapperRef}
        networkStageRef={networkStageRef}
        networkWrapperRef={networkWrapperRef}
        networkInteractRef={networkInteractRef}
        networkOrbRef={networkOrbRef}
        color="#E8DEC8"
        particleCount={30000}
        particleShape="round"
        depth={0.7}
        sway={0.32}
        twinkle={0.72}
        dustSpeed={1.35}
        hoverStrength={0.68}
        onIntroStart={handleIntroStart}
      />
    </div>
  );
}
