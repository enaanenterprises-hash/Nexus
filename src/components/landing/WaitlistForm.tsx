"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import GlassSurface from "./GlassSurface";

export function WaitlistForm({
  compact = false,
  theme = "dark",
}: {
  compact?: boolean;
  theme?: "dark" | "light";
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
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

  const isLight = theme === "light";

  if (status === "success") {
    return (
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
        className={`landing-glass-pill landing-glass-nav--dark landing-glass-nav--coffee landing-glass-pill--success w-full ${
          isLight ? "landing-glass-nav--over-light" : ""
        }`}
      >
        <div
          className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left sm:min-h-[54px]"
          role="status"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#22c55e] text-[#050507]">
            <Check className="size-3.5" strokeWidth={2.5} />
          </span>
          <div className="min-w-0">
            <strong className="landing-glass-text--dark block truncate text-[13.5px] font-medium text-[#4ade80]">
              You&apos;re on the list!
            </strong>
            {message ? (
              <p className="landing-glass-text--dark truncate text-[12px] text-[#DCD0BD]">{message}</p>
            ) : null}
          </div>
        </div>
      </GlassSurface>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`waitlist-form ${compact ? "waitlist-form--compact" : ""} ${isLight ? "waitlist-form--light" : ""}`}
    >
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
          isLight ? "landing-glass-nav--over-light" : ""
        }`}
      >
        <div className="flex min-h-[50px] w-full items-center gap-1.5 p-1.5 pl-4 sm:min-h-[54px]">
          <label htmlFor={`waitlist-email-${theme}`} className="sr-only">
            Email address
          </label>
          <input
            id={`waitlist-email-${theme}`}
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email to be notified"
            disabled={status === "loading"}
            className="landing-glass-text--dark min-w-0 flex-1 bg-transparent text-[13.5px] text-[#F4ECDC] outline-none placeholder:text-[#BEB2A0] sm:text-[14.5px]"
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className="gal-btn-tactile group inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-[#F8F2E4] via-[#EFE4CE] to-[#D2C09E] px-4 text-[13px] font-medium whitespace-nowrap text-[#120A00] ring-1 ring-[#120A00]/15 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(248,242,228,1)] transition-all duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4ECDC]/75 disabled:opacity-60 sm:min-h-[42px] sm:px-5 sm:text-[14px]"
          >
            <span>{status === "loading" ? "Joining…" : "Join waitlist"}</span>
            <ArrowRight className="gal-arrow-shift h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </GlassSurface>

      {status === "error" && message ? (
        <Alert
          variant="destructive"
          className={
            isLight
              ? "mt-2.5 rounded-xl border-red-600/25 bg-red-50 py-2 text-left"
              : "mt-2.5 rounded-xl border-red-500/30 bg-red-500/10 py-2"
          }
        >
          <AlertTitle className="sr-only">Waitlist error</AlertTitle>
          <AlertDescription className={isLight ? "text-xs text-[#b91c1c]" : "text-xs text-[#fca5a5]"}>
            {message}
          </AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
