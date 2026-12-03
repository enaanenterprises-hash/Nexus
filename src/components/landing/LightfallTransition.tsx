"use client";

import Lightfall from "./Lightfall";

/**
 * Seamless Light (#F5F5F5) -> Deep Obsidian (#0A0A0A) transition.
 *
 * Uses a single-pass WebGL2 C2-continuous Oklab perceptual lightness ramp with
 * triangular-PDF sub-pixel dithering and integrated golden <Lightfall /> streaks —
 * zero overlapping CSS layers, zero Mach-band inflection shelves, and zero 8-bit banding.
 */
export function LightfallTransition() {
  return (
    <div
      id="lightfall-transition"
      aria-hidden="true"
      className="relative h-[460px] w-full select-none overflow-hidden sm:h-[550px] lg:h-[620px]"
      style={{
        // Matching C2-continuous composed quintic Oklab fallback for SSR / non-WebGL frames
        background:
          "linear-gradient(180deg, #F5F5F5 0%, #e6e6e6 12%, #c4c4c4 24%, #949494 36%, #616161 50%, #363636 64%, #1d1d1d 76%, #111111 88%, #0A0A0A 100%)",
      }}
    >
      <div className="absolute inset-0">
        <Lightfall
          colors={["#eab308"]}
          backgroundColor="#F5F5F5"
          speed={0.3}
          streakCount={3}
          streakWidth={0.8}
          twinkle={0.3}
          backgroundGlow={0}
          headGlow={0.6}
          bloom={0.35}
          mouseInteraction={false}
          holdToWarp
          intro
          backdropTransition
          mouseRadius={0.5}
        />
      </div>
    </div>
  );
}
