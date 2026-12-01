import { useId } from "react";
import Image from "next/image";
import wordmark from "@/assets/brand/nexus-wordmark.png";

/**
 * Geometric three-blade Nexus pinwheel mark constructed in exact 120° rotational symmetry.
 * Defaults to the brushed-silver finish matching the black-and-silver Nexus identity,
 * or accepts `obsidian` / `current` / `gold` variants when needed.
 */
export function NexusMark({
  className = "",
  variant = "silver",
}: {
  className?: string;
  variant?: "silver" | "gold" | "obsidian" | "current";
}) {
  const gradientId = useId();
  const useMetallicSilver = variant === "silver" || variant === "gold";
  const fill =
    variant === "current"
      ? "currentColor"
      : variant === "obsidian"
        ? "#0e0f12"
        : `url(#${gradientId})`;

  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label="Nexus"
      className={`nexus-flat-mark block aspect-square shrink-0 select-none ${className}`}
      fill="none"
    >
      {useMetallicSilver ? (
        <defs>
          <linearGradient id={gradientId} x1="14%" y1="10%" x2="86%" y2="90%">
            <stop offset="0%" stopColor="#9698a1" />
            <stop offset="28%" stopColor="#e8eaf0" />
            <stop offset="54%" stopColor="#b0b3bc" />
            <stop offset="78%" stopColor="#f8f9fc" />
            <stop offset="100%" stopColor="#989aa3" />
          </linearGradient>
        </defs>
      ) : null}
      <g className="nexus-mark-rotor" fill={fill}>
        {/* Three identical chamfered blades rotated 0°, 120°, 240° around optical center (53.30, 53.37) */}
        <path d="M59.25 7.00 L81.55 22.44 L81.55 55.99 L59.25 55.99 Z" />
        <path
          d="M59.25 7.00 L81.55 22.44 L81.55 55.99 L59.25 55.99 Z"
          transform="rotate(120 53.30 53.37)"
        />
        <path
          d="M59.25 7.00 L81.55 22.44 L81.55 55.99 L59.25 55.99 Z"
          transform="rotate(240 53.30 53.37)"
        />
      </g>
    </svg>
  );
}

/** Chrome NEXUS wordmark for legacy dark auxiliary routes. */
export function NexusWordmark({ className = "", preload = true }: { className?: string; preload?: boolean }) {
  return (
    <Image
      src={wordmark}
      alt="Nexus"
      unoptimized
      preload={preload}
      draggable={false}
      className={`select-none ${className}`}
    />
  );
}
