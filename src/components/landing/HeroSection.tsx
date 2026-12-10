"use client";

import { useState, type FormEvent, type RefObject } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { ExtensionGallery } from "./ExtensionGallery";
import { MultilingualWelcome } from "./MultilingualWelcome";
import { NexusWordmark } from "./NexusLogo";

export const HERO_HEADLINE = "Your tools, connected by one network";

function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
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
        setMessage("You're on the list. We'll email you when your spot opens.");
        setEmail("");
      } else {
        setStatus("error");
        setMessage(data.error || "That email didn't go through. Check it and try again.");
      }
    } catch {
      setStatus("error");
      setMessage("Couldn't reach Nexus. Check your connection and try again.");
    }
  }

  if (status === "success") {
    return (
      <p role="status" className="ls-form-success">
        <Check aria-hidden="true" />
        <span>{message}</span>
      </p>
    );
  }

  return (
    <div>
      <form onSubmit={submit} className="ls-form" aria-describedby={message ? "hero-email-msg" : undefined}>
        <label htmlFor="hero-email" className="sr-only">
          Email address
        </label>
        <input
          id="hero-email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={status === "loading"}
          placeholder="Email address"
          aria-invalid={status === "error" ? true : undefined}
        />
        <button type="submit" className="ls-btn" disabled={status === "loading"}>
          <span>{status === "loading" ? "Joining" : "Join waitlist"}</span>
          <ArrowRight aria-hidden="true" />
        </button>
      </form>
      {status === "error" && message ? (
        <p id="hero-email-msg" role="alert" className="ls-form-error">
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function HeroSection({
  markAnchorRef,
  dockAnchorRef,
  contentRef,
  galleryAutoplay,
  onDockChange,
}: {
  markAnchorRef: RefObject<HTMLDivElement | null>;
  dockAnchorRef: RefObject<HTMLDivElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  galleryAutoplay: boolean;
  onDockChange: (docked: boolean) => void;
}) {
  return (
    <section id="hero-top" aria-labelledby="hero-title" className="ls-hero">
      <header className="ls-header">
        <Link href="/" aria-label="Nexus home" className="ls-wordmark">
          <NexusWordmark className="h-[18px] w-auto" />
        </Link>
        <Link href="/signup" className="ls-link">
          Sign in
        </Link>
      </header>

      <div ref={contentRef} className="ls-hero-content">
        <div className="ls-copy">
          <h1 id="hero-title" className="ls-headline">
            {HERO_HEADLINE}
          </h1>
          <p className="ls-lede">
            Extensions plug into one core and share what they know, so your everyday tools work together.
          </p>
          <WaitlistForm />
        </div>

        <div className="ls-mark-slot">
          <div ref={markAnchorRef} aria-hidden="true" className="ls-mark-anchor" />
          <MultilingualWelcome />
        </div>

        <div className="ls-gallery-wrap">
          <ExtensionGallery autoplay={galleryAutoplay} dockAnchorRef={dockAnchorRef} onDockChange={onDockChange} />
        </div>
      </div>
    </section>
  );
}
