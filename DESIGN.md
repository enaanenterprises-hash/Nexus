---
name: Nexus
description: Calm, monochrome obsidian personal AI operating environment anchored by a single hairline of warm singularity gold.
colors:
  singularity-gold: "#f0b54a"
  amber-halo: "#ffd99a"
  gold-tint: "rgba(240, 181, 74, 0.16)"
  gold-ring: "rgba(240, 181, 74, 0.56)"
  coral-alert: "#f0957a"
  signal-destructive: "#f87171"
  signal-success: "#4ade80"
  pitch-black: "#000000"
  obsidian-stage: "#070709"
  matte-obsidian: "#0a0a0c"
  socket-well: "#0b0b0e"
  obsidian-canvas: "#0c0c0f"
  obsidian-surface: "#131317"
  obsidian-elevated: "#17171c"
  obsidian-selected: "#24242b"
  obsidian-active-cell: "#2e2e36"
  pure-white: "#ffffff"
  chalk-ink: "#f5f5f7"
  chrome-primary: "#f4f4f6"
  obsidian-on-light: "#09090b"
  silver-secondary: "#d1d1d6"
  ash-muted: "#9d9da6"
  pewter-meta: "#8e8e95"
  hairline-subtle: "rgba(255, 255, 255, 0.085)"
  border-default: "rgba(255, 255, 255, 0.11)"
  border-strong: "rgba(255, 255, 255, 0.15)"
  gallery-canvas: "#f7f6f2"
  gallery-surface: "#ffffff"
  gallery-ink: "#0e0f12"
  gallery-gold: "#a67412"
  gallery-paper: "#f7f6f2"
  gallery-stone: "#efede8"
  gallery-obsidian: "#0e0f12"
  gallery-secondary: "#52545e"
  gallery-meta: "#686a73"
  burnished-gold: "#9a6910"
  sculptural-gold: "#c88d18"
  gallery-success: "#15803d"
  landing-ground: "#11100f"
  landing-surface: "#161513"
  landing-raised: "#1a1917"
  landing-ink: "#edeae4"
  landing-ink-secondary: "#a9a49b"
  landing-ink-muted: "#8c877e"
  landing-hairline: "rgba(237, 234, 228, 0.1)"
  landing-gold: "#e9b04c"
typography:
  display:
    fontFamily: "'Cabinet Grotesk', -apple-system, 'SF Pro Display', sans-serif"
    fontSize: "clamp(2.75rem, 5.9vw, 5rem)"
    fontWeight: 500
    lineHeight: 1.03
    letterSpacing: "-0.04em"
  display-editorial:
    fontFamily: "'Cabinet Grotesk', -apple-system, 'SF Pro Display', sans-serif"
    fontSize: "clamp(1.9rem, 3.2vw, 2.3rem)"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "'Cabinet Grotesk', -apple-system, 'SF Pro Display', sans-serif"
    fontSize: "clamp(2.1rem, 3.8vw, 3.45rem)"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.032em"
  literary:
    fontFamily: "'Gambetta', 'New York', Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "-0.005em"
  title:
    fontFamily: "'General Sans', -apple-system, 'SF Pro Text', 'Helvetica Neue', sans-serif"
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  body:
    fontFamily: "'General Sans', -apple-system, 'SF Pro Text', 'Helvetica Neue', sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0em"
  body-compact:
    fontFamily: "'General Sans', -apple-system, 'SF Pro Text', 'Helvetica Neue', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "-0.005em"
  label:
    fontFamily: "'General Sans', -apple-system, 'SF Pro Text', 'Helvetica Neue', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0em"
    fontFeature: "\"tnum\" 1"
  landing-headline:
    fontFamily: "'Gambetta', 'New York', Georgia, serif"
    fontSize: "clamp(44px, 4.45vw, 72px)"
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.02em"
  landing-lede:
    fontFamily: "'General Sans', -apple-system, 'SF Pro Text', 'Helvetica Neue', sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.56
    letterSpacing: "0em"
  mono:
    fontFamily: "'Commit Mono', ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "14px"
  xl: "16px"
  2xl: "22px"
  pill: "999px"
spacing:
  2xs: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
  2xl: "56px"
  section: "80px"
components:
  button-primary:
    backgroundColor: "{colors.chalk-ink}"
    textColor: "{colors.obsidian-on-light}"
    typography: "{typography.body-compact}"
    rounded: "{rounded.pill}"
    padding: "11.5px 23px"
  button-primary-hover:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.obsidian-on-light}"
  button-glass:
    backgroundColor: "rgba(255, 255, 255, 0.07)"
    textColor: "{colors.chalk-ink}"
    typography: "{typography.body-compact}"
    rounded: "{rounded.pill}"
    height: "36px"
    padding: "0 18.4px"
  button-glass-hover:
    backgroundColor: "rgba(255, 255, 255, 0.14)"
    textColor: "{colors.chalk-ink}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ash-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "28px"
    padding: "0 10px"
  input-waitlist:
    backgroundColor: "rgba(255, 255, 255, 0.04)"
    textColor: "{colors.chalk-ink}"
    typography: "{typography.body-compact}"
    rounded: "{rounded.pill}"
    padding: "12px 20px"
  socket-pill:
    backgroundColor: "{colors.socket-well}"
    textColor: "{colors.silver-secondary}"
    typography: "{typography.body-compact}"
    rounded: "{rounded.pill}"
    padding: "8px 12px"
  socket-pill-selected:
    backgroundColor: "{colors.obsidian-surface}"
    textColor: "{colors.chalk-ink}"
  stage-frame:
    backgroundColor: "{colors.obsidian-canvas}"
    textColor: "{colors.chalk-ink}"
    rounded: "{rounded.xl}"
    padding: "16px"
  widget-tile:
    backgroundColor: "{colors.obsidian-surface}"
    textColor: "{colors.chalk-ink}"
    rounded: "{rounded.md}"
    padding: "16px"
  landing-button-primary:
    backgroundColor: "{colors.landing-ink}"
    textColor: "{colors.landing-ground}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    height: "40px"
    padding: "0 16px"
  landing-input:
    backgroundColor: "{colors.landing-surface}"
    textColor: "{colors.landing-ink}"
    rounded: "12px"
    height: "52px"
    padding: "6px 6px 6px 16px"
  landing-extension-card:
    backgroundColor: "#111114"
    textColor: "{colors.landing-ink}"
    rounded: "{rounded.xl}"
    width: "304px"
  landing-chip:
    backgroundColor: "rgba(17, 16, 15, 0.6)"
    textColor: "{colors.landing-ink-secondary}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  command-tab-active:
    backgroundColor: "{colors.chrome-primary}"
    textColor: "{colors.obsidian-on-light}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "24px"
    padding: "0 12px"
---

# Design System: Nexus

## Overview

**Creative North Star: "Gallery Light Precision & The Obsidian Observatory"**

Nexus spans two complementary visual polarities built on one architectural grammar:
- **Public Landing Surface (`/`):** Opens on warm black (`#11100f`) with bone ink (`#edeae4`). The first two sections, the hero and the dashboard preview, share one WebGL2 particle field (`src/components/landing/particles/`). The hero keeps the original composition: a receding 3D wall of extension previews fills the left two thirds in five rows sliding in alternate directions, with quiet gold traces between linked extensions, and the Gambetta headline, one supporting line and the waitlist field sit over its lower fade. On the right, the three-blade mark is drawn in chrome-silver particles that drift, twinkle, trail behind the spin and scatter from the pointer, with silver flakes falling to the bottom of the hero and turning gold as the scroll cue; the multilingual welcome is a quiet caption under it. The first scroll plays a pre-made 3.2 s transition (1.95 s in reverse): the blades peel tip-first into ribbons that warm from silver to gold and braid into the dashboard network on a still frame. The network is drawn by the same particles under a quiet DOM layer: the ember menu orb, a date title, the Ask Nexus input and three suggestions. Later bands (`LandingScenes`) continue on the obsidian ramp.
- **Authenticated Operating Environment & Auxiliary Routes (`/dashboard`, `/waitlist`, `/signup`, `/about`, `/security` — Dual-Mode Atelier: Obsidian Observatory & Gallery Light):** Unified across Network, Command, Studio, and Nodes in both **Obsidian Dark** (`#070709` neural stage, `#0c0c0f` Command & Nodes canvas, `#131317` surfaces, `#f0b54a` molten 24k gold optics) and **Gallery Light** (`#ffffff` neural paper, `#f7f6f2` Command & Nodes canvas, `#ffffff` crisp cards, `#0e0f12` obsidian ink, `#c88d18` / `#a67412` radiant 24k gold optics). Floating chrome (flat 2D geometric blade menu, Spotlight `⌘K` Quick Bar, Focus Session Popover, voice bar, node panels) uses Apple Liquid Glass strictly over moving content. The Network stage runs a single analytical WebGL2 Singularity Canopy engine (`NeuralThreadsWebGL`, inspired by `<WebThreads />`'s sinusoidal braiding, nested taper, 3D depth twist, and optical pulses, recreated natively around Nexus's compact pearl-gold Singularity Core, 5 C1-smooth S-curved orbital socket arms, and whispered basal horizon cradle with filmic tone-mapping, fluid silk pointer deflection, click/transfer surges, and native Dark/Light ink rendering) synced sub-pixel to concentric SVG optical node reticles; Command elevates into a 3-tab hub (`Overview | Automations | Connections`) with Live Focus timer ring, `⌘K` Quick Bar, 1-click 4×2 Board Presets, and visual automation signal conduits; Nodes expands into a full-screen Spatial Nodes Studio with an interactive 5-socket SVG constellation, live Signal Router, plain-English capability matrix, and real-time `nexusBus` stream.

Across both the public landing experience and the authenticated operating environment, information density is disciplined rather than decorative. Editorial bands use asymmetric two-column splits, generous pitch-black breathing room, and hairline-divided ledgers; interactive workspaces compress cleanly into nested obsidian containers with tabular alignment and zero gratuitous chrome. Authenticated dashboard and onboarding flows also carry a Gallery Light counterpart built on warm stone surfaces and charcoal ink with muted bronze-gold accents, preserving identical monochrome restraint in daylight.

Confirmed visual rejections shape every surface: Nexus refuses stacked glowing feature-card showcases, uppercase tracked eyebrow kickers, decorative starbursts or radial halos behind copy, and symmetric three-column icon-heading-paragraph grids.

**Key Characteristics:**
- Neutral obsidian luminance ladder stepping cleanly from pitch black (`#000000`) through matte obsidian (`#0a0a0c`), canvas (`#0f0f12`), surface (`#16161a`), elevated (`#1c1c21`), and active selection (`#24242b`).
- Monochrome chalk-on-obsidian controls paired with strictly rationed Singularity Gold (`#f0b54a`) reserved for the vertical spine hairline, active selection ticks, live status dots, text caret, and focus rings.
- Architectural `Cabinet Grotesk` (`500`) display typography paired with `Gambetta` literary serif accents and tabular `Commit Mono` numerals across all live cockpit readouts.
- Flat-at-rest surfaces delineated by crisp `1px` neutral white hairlines (`rgba(255, 255, 255, 0.09–0.16)`), reserving shadows and backdrop blur solely for floating chrome and drag states.
- Unified Lucide `1.5px` vector stroke iconography and restrained `180ms–260ms` motion choreography honoring `prefers-reduced-motion`.

## Colors

A disciplined pitch-black and neutral obsidian palette accented by one rationed warm gold signal and minimal semantic alerts.

### Primary
- **Singularity Gold** (`#f0b54a`): Primary brand accent (`--land-gold`, `--chart-1`). Reserved strictly for the continuous vertical spine hairline, active left-rail selection indicator, live connector dots, unread message dot, audio playhead, fastest-sector telemetry highlight, text `caret-color`, custom scrollbar thumb (`rgba(240, 181, 74, 0.4)`), and `:focus-visible` outlines.
- **Amber Halo** (`#ffd99a`): Soft warm gold tint (`--land-gold-soft`, `--chart-2`). Used for the hero beta capsule label, footer navigation hover states, prose inline links, and inline code text.
- **Gold Tint** (`rgba(240, 181, 74, 0.16)`): Subtle translucent accent wash (`--accent`). Used for active extension slot rings, highlighted research reader passages (`rgba(240, 181, 74, 0.22)`), and text selection (`rgba(240, 181, 74, 0.3)`).
- **Gold Focus Ring** (`rgba(240, 181, 74, 0.56)`): Translucent focus halo (`--ring`, `--sidebar-ring`) applied to keyboard-focused buttons, waitlist capsules, and dashboard inputs.

### Secondary
- **Coral Alert** (`#f0957a`): Soft warm coral (`--cmd-alert`). Used exclusively for Command warning notices and non-fatal sync alerts.
- **Signal Destructive** (`#f87171`): High-legibility red (`--destructive`). Used for destructive actions, form validation errors, and inline waitlist alert states.
- **Signal Success** (`#4ade80`): Crisp emerald confirmation text paired with `#27c93f` icon fills inside waitlist confirmation banners.

### Neutral
- **Pitch Black** (`#000000`): Root canvas for `html`, `body`, the landing page (`.landing`), the dashboard home backdrop (`.dash`), and primary landing bands.
- **Matte Obsidian** (`#0a0a0c`): Full-bleed recessed band surface used to separate the platform roadmap band from adjacent pitch-black sections.
- **Socket Well** (`#0b0b0e`): Landing `--card` / `--popover` surface and resting fill for unselected ecosystem pills on the horizontal socket rail.
- **Obsidian Canvas** (`#0f0f12`): Primary authenticated workspace background (`:root --background`, `--sidebar`, `.cmd-screen`) and outer frame for the landing workspace stage.
- **Obsidian Surface** (`#16161a`): Standard tile and card surface (`:root --card`) for Command cockpit widgets (Calendar, Gmail, Weather, Formula 1), Studio/Research panels, and selected socket pills.
- **Obsidian Elevated** (`#1c1c21`): Raised popover, tooltip, and contextual menu surface (`:root --popover`).
- **Obsidian Selected** (`#24242b`): Active list-item selection fill (selected Gmail row, active Studio Record/Edit tab); active calendar day buttons step one stop brighter to **Obsidian Active Cell** (`#2e2e36`).
- **Pure White** (`#ffffff`): Hover fill for primary chalk CTA buttons and pressed primary states.
- **Chalk Ink** (`#f5f5f7`): Primary text ink (`--land-ink`, `--foreground`) for display headings, titles, active tab labels, and primary CTA button backgrounds.
- **Chrome Primary** (`#f4f4f6`): Monochrome primary fill (`--primary`) for authenticated Command tabs and active primary chrome controls.
- **Obsidian-on-Light** (`#09090b`): High-contrast dark ink (`--primary-foreground`) set inside `#f5f5f7` and `#f4f4f6` primary controls.
- **Silver Secondary** (`#d1d1d6`): High-legibility secondary ink for unselected socket pills, live connector directory names, and primary inline links.
- **Ash Muted** (`#a1a1a6`): Standard body copy, editorial prose, subheadings, and default footer links (`--land-muted`, `--muted-foreground`).
- **Pewter Meta** (`#8e8e95`): AA-compliant tertiary ink for timestamps, weekday column labels, planned roadmap badges, input placeholders, sample-data disclosure, and footer sign-off copy.
- **Hairline Subtle** (`rgba(255, 255, 255, 0.09)`): Resting divider rule (`--land-hair`) for widget borders (`0.08–0.09`), table column rules (`0.07`), footer dividers, and horizontal editorial separators.
- **Border Default** (`rgba(255, 255, 255, 0.12)`): Structural stroke (`--border`) for the workspace stage shell, waitlist capsule container, and connected horizontal socket track.
- **Border Strong** (`rgba(255, 255, 255, 0.16)`): Emphasized stroke (`--land-line`, `--input`) for frosted header pills, auth inputs, and desktop inactive layer rail ticks.
- **Gallery Light Mode (Authenticated Alternate):** When users select Gallery Light in onboarding or settings (`.dash[data-theme="light"]`), surfaces invert to **Gallery Canvas** (`#eceae5`) and **Gallery Surface** (`#f5f4f0`), text shifts to **Gallery Ink** (`#1a1917`), and accents shift to muted **Gallery Gold** (`#9a761c`) while preserving identical hierarchy and borders (`rgba(26, 25, 23, 0.08–0.14)`).

### Named Rules
**The Singularity Gold Reserve Rule.** Reserve Singularity Gold (`#f0b54a`) strictly for the vertical spine hairline, active selection ticks, live status dots, text caret, and keyboard focus rings—never for full-bleed card fills, primary CTA buttons, or decorative gradients.

**The Monochrome Chrome Rule.** Keep primary buttons, active view tabs, and cockpit controls in crisp chalk-on-obsidian contrast (`#f5f5f7` / `#f4f4f6` with `#09090b` ink) so ambient energy stays anchored to the golden singularity and live telemetry.

**The AA Tertiary Floor Rule.** Use Pewter Meta (`#8e8e95`) as the minimum contrast floor for metadata, timestamps, and planned labels on dark obsidian surfaces; never drop legible copy down to legacy faint gray (`#6e6e73`).

## Typography

**Display Font:** `Cabinet Grotesk` (loaded via `next/font/local` as `--font-cabinet-grotesk` / `--font-display`, with `-apple-system, "SF Pro Display", "Helvetica Neue", sans-serif` fallback) across hero headlines, section titles, and ceremonial onboarding prompts.
**Literary Serif Counterpoint:** `Gambetta` (`300–700` normal & italic, loaded via `next/font/local` as `--font-gambetta` / `--font-serif`) reserved for editorial manifestos, landing subheads, Research Reader long-form articles, and Nexus Voice utterances.
**Body & UI Font:** `General Sans` (`200–700`, loaded via `next/font/local` as `--font-general-sans` / `--font-landing`) for all dense dashboard chrome, buttons, inputs, and cockpit tiles.
**Mono Font:** `Commit Mono` (loaded via `next/font/local` as `--font-commit-mono` / `--font-mono-stack`) paired with `font-variant-numeric: tabular-nums` for telemetry readouts, timecodes, inline code, and extension capability scopes.

**Character:** Bespoke foundry editorial precision. Sculpted `Cabinet Grotesk` (`500`) headlines paired with warm `Gambetta` prose accents give marketing and reading surfaces quiet editorial authority, while `General Sans` (`400–500`) and `Commit Mono` keep dense workstation readouts razor-aligned without visual bulk.

### Hierarchy
- **Display** (`Cabinet Grotesk`, `500`, `clamp(2.25rem, 4.4vw, 4.5rem)`, `1.06` line-height, `-0.035em` tracking): Statements on auxiliary pages and later landing bands (`text-wrap: balance`); the landing hero uses Landing Headline below.
- **Editorial Display** (`Cabinet Grotesk`, `500`, `clamp(1.9rem, 3.2vw, 2.3rem)`, `1.08` line-height, `-0.02em` tracking): Ceremonial onboarding prompt (`"Press to get Started"`) and sequential setup step titles inside the authenticated first-run flow.
- **Headline** (`Cabinet Grotesk`, `500`, `clamp(2rem, 3.6vw, 3rem)` to `clamp(2.25rem, 4.4vw, 3.5rem)`, `1.06–1.08` line-height, `-0.03em` to `-0.035em` tracking): Primary section headings across the landing page (`text-wrap: balance`).
- **Title** (`400–500`, `20px–22px`, `1.25` line-height, `-0.02em` tracking): Interactive desktop layer selector labels (`21px`), expandable roadmap step titles (`20px–22px`), and dashboard panel headings (`22px`).
- **Body** (`400`, `15px–16px`, `1.58–1.7` line-height): Narrative paragraphs, design principles, roadmap summaries, and open-beta framing (`Gambetta` serif for editorial voice, `General Sans` for product copy). Keep prose measure constrained to `46ch–60ch`.
- **Compact UI Body** (`General Sans`, `400–500`, `13px–14px`, `1.5–1.65` line-height): Cockpit widget headers (`14px–15px`), inbox subjects, reader excerpts, connector directory items, form controls, and footer navigation.
- **Label** (`General Sans`, `500`, `11px–12px`, `1.35` line-height, `tabular-nums`): Calendar weekday columns (`11px`), weather hour slots, Formula 1 timing headers, Command date stamp, and status counts.
- **Mono** (`Commit Mono`, `400`, `11.5px–12px`, `1.6–1.7` line-height): Timecodes, EXIF/EV telemetry, inline documentation code, and developer capability diagnostics.

- **Landing Headline** (`Gambetta`, `400`, `clamp(44px, 4.45vw, 72px)`, `1.06` line-height, `-0.02em` tracking, `text-wrap: balance`): The hero statement only. Phones use `clamp(32px, 9vw, 48px)` at `1.1`.
- **Landing Lede** (`General Sans`, `400`, `18px / 28px`, `#a9a49b`, `520px` max): The one supporting sentence under the hero headline (`16px / 24px` on phones).
- **Landing Caption** (`Gambetta`, `400`, `20px / 28px`, `#8c877e`): The rotating welcome under the mark. It is deliberately the quietest type in the hero.

### Named Rules
**The Architectural Display Rule.** Set display and section headlines in `Cabinet Grotesk` Medium (`500`) with tight negative tracking (`-0.03em` to `-0.035em`) and `text-wrap: balance`; convey hierarchy through scale and negative space rather than heavy bolding.

**The Tabular Telemetry Rule.** Apply `font-variant-numeric: tabular-nums` to every timestamp, calendar grid, weather readout, audio timecode, and race timing column so live numbers never jitter horizontally.

**The Landing Voice Rule.** On the landing hero and dashboard preview, headlines and titles use `Gambetta` 400 and every control, label and paragraph uses `General Sans` 400–500. `Commit Mono` appears only for status and position meta (`Live`, `Planned`, `2 of 6`, `sample data`).

**The No-Eyebrow Rule.** Open every band directly with its balanced headline rather than an uppercase tracked eyebrow or category kicker.

## Layout

Nexus anchors its public architecture around a `1280px` centered frame (`max-w-[1280px]`) wrapped in responsive page gutters: `24px` on mobile (`px-6`), `40px` from `640px` (`sm:px-10`), and `56px` from `1024px` (`lg:px-14`). Closing conversion sections narrow to a `600px` focal column with a `460px` waitlist capsule, while long-form prose pages (`.site-document`) hold a `46rem` (`736px`) reading column.

The landing hero follows the original stage: the gallery wall spans the left `64%` (`67%` from `1280px`) at full viewport height with a `46%` lower fade, the copy sits bottom-left over that fade (`clamp(20px, 5.56vw, 80px)` side margin), and the mark (`min(38vw, 520px, 72svh)`) is centred in the right `42%` with its caption below. The particle canvas paints above the gallery and below the copy and captions. Under `1024px` the wall takes the top `50svh` with the copy over its fade and the mark below. The dashboard preview is one `100svh` stage with the core at the `47%` optical centre and a `640px` UI column below it.

Below the hero, layouts deliberately avoid symmetric 3-column card grids in favor of purposeful asymmetry and dense editorial directories:
- **Workstation Stage:** Asymmetric `232px` left layer-selector rail beside a fluid `1fr` obsidian cockpit frame (`lg:grid-cols-[232px_minmax(0,1fr)]`, `40px` column gutter); collapses on mobile (`< 1024px`) to a 3-column segmented obsidian bar above the stage.
- **Command Cockpit Preview:** `0.88fr / 1.52fr` split at `>= 1280px` placing the 30-day calendar beside stacked two-pane Gmail (`1fr / 1.02fr`) and paired Weather + Formula 1 telemetry tiles (`12px` gutters throughout). The live authenticated Command overview extends this into a customizable `4×2` draggable widget board.
- **Editorial Splits:** Asymmetric `0.82fr / 1.18fr` philosophy principles, `0.86fr / 1.14fr` interactive roadmap, and `0.72fr / 1.28fr` security specification ledger—each using crisp `1px` horizontal row dividers instead of boxed cards.
- **Connector Index:** Borderless 4-column Swiss directory (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`, `40px` gutters) anchored by a top `1px` rule per category.
- **Vertical Rhythm:** Generous section padding (`80px` default, `96px–112px` on desktop) offsets tight `12px–16px` internal cockpit density.

## Elevation & Depth

Nexus is a tonal-layering system, not a shadow-driven system. At rest, surfaces sit completely flat on pitch black (`#000000`) and establish hierarchy strictly through measured luminance steps—matte obsidian (`#0a0a0c`), obsidian canvas (`#0f0f12`), obsidian surface (`#16161a`), elevated popover (`#1c1c21`), and active selection (`#24242b`)—paired with crisp `1px` neutral white hairlines (`rgba(255, 255, 255, 0.08–0.16)`).

Shadows and frosted translucency (`backdrop-filter: blur(12px–20px)`) are reserved exclusively for floating chrome over live canvases (sticky header, frosted signup pill, dashboard voice input, floating `.node-panel` drawer), active drag-and-drop widget interactions, and keyboard focus halos.

### Shadow Vocabulary
- **Waitlist Focus Halo** (`box-shadow: 0 0 0 3px rgba(240, 181, 74, 0.14)`): Applied to `.waitlist-input-group:focus-within` alongside a `rgba(240, 181, 74, 0.55)` border shift.
- **Dashboard Input Focus Halo** (`box-shadow: 0 0 0 4px rgba(240, 181, 74, 0.08)`): Applied to the floating `.dash-input:focus-within` voice/text bar.
- **Widget Hover Lift** (`box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38)`): Applied only on `.cmd-widget--preview:hover` alongside a `-1px` vertical lift and subtle gold border (`rgba(240, 181, 74, 0.38)`).
- **Widget Drop Target** (`box-shadow: 0 0 0 2px rgba(240, 181, 74, 0.34), 0 18px 42px rgba(0, 0, 0, 0.36)`): Active reorder target ring inside the Command `4×2` board.
- **Floating Node Drawer** (`box-shadow: 0 22px 60px rgba(0, 0, 0, 0.45)`): Grounding shadow beneath translucent `.node-panel` overlays (`backdrop-filter: blur(18px)`).
- **Drag Ghost** (`box-shadow: 0 24px 64px rgba(0, 0, 0, 0.52)`): Floating preview while dragging a Command widget tile.

### Named Rules
**The Flat-At-Rest Rule.** Marketing stages, cockpit tiles, and editorial ledgers carry zero drop shadows at rest; separation comes strictly from surface luminance steps and `1px` neutral hairlines.

**The Hairline Over Glow Rule.** Mark structure and boundaries with `1px` translucent white borders (`rgba(255, 255, 255, 0.08–0.16)`) instead of colored ambient halos or outer card glows.

## Shapes

Form language follows nested concentric geometry: larger outer enclosures use gentler corners while nested interactive elements step down tightly in radius so inner and outer edges stay optically parallel.

- **Outer Enclosures (`16px` / `18px`):** Main obsidian workspace stage frame (`16px`), authenticated Command widget cards (`.cmd-widget`, `16px`), and floating dashboard `.node-panel` drawers (`18px`).
- **Standalone Auth Controls (`14px`):** Sign-up inputs (`.landing-input`), full-width auth buttons (`.landing-primary`, `.landing-google`), and waitlist confirmation boxes (`.waitlist-success-box`).
- **Inner Cockpit Tiles (`10px`):** All primary workspace tiles inside the stage (`Calendar`, `Gmail`, `Weather`, `Formula 1`, `Studio`, `Research`, `Sockets`) and the mobile 3-column layer selector bar (`--radius: 0.625rem`).
- **Compact Sub-Controls (`6px` / `7px`):** Calendar day cells (`7px`), Studio Record/Edit tab well (`7px`, inner active tab `5px`), Research search bar (`7px`), and selected inbox rows (`6px`).
- **Full Capsules (`999px`):** Waitlist input/button capsule, hero frosted signup button, beta badge, horizontal socket rail pills, Command view switcher tabs, and dashboard voice chips/inputs.
- **Iconography & Hairlines:** Every UI icon uses Lucide outlines at `1.5px` stroke width (`14px–16px` inline, `28px` hero weather glyph at `1.35px`). Status indicators are crisp geometric dots (`6px` live / unread, `4px` inline surface bullets) rather than filled badges or emoji.

## Components

Interactive surfaces feel calm, matte, and precision-machined—quiet at rest, immediate on hover, and unmistakably outlined in Singularity Gold on keyboard focus.

### Buttons
- **Shape:** Full pill capsule (`999px` radius) for landing conversion CTAs, header pills, and Command utility controls; `14px` radius for stacked authentication form buttons; `16px` (`rounded-2xl`) for base UI buttons.
- **Primary:** Chalk Ink fill (`#f5f5f7`) with Obsidian-on-Light text (`#09090b`), `14px` `General Sans` Medium (`500`), `11.5px 23px` padding (`0.72rem 1.45rem`), zero border.
- **Hover / Focus:** Transitions over `180ms–200ms ease` to Pure White (`#ffffff`). Keyboard focus renders a `2px solid #f0b54a` outline with `2px` offset (or `ring-3` `rgba(240, 181, 74, 0.56)` on Base UI controls).
- **Frosted Glass Header CTA:** Translucent white fill (`rgba(255, 255, 255, 0.07)`), `1px solid rgba(255, 255, 255, 0.16)`, `backdrop-filter: blur(16px)`, `36px` height, `0 18.4px` padding; hovers to `rgba(255, 255, 255, 0.14)` fill and `rgba(255, 255, 255, 0.3)` border.
- **Ghost / Quiet Text Action:** Transparent resting background with Ash Muted (`#a1a1a6`) or Silver Secondary (`#d1d1d6`) ink, shifting cleanly to Chalk Ink (`#f5f5f7`) or Singularity Gold (`#f0b54a`) on hover.

### Chips
- **Style (Socket Ecosystem Pill):** Pill-shaped (`999px`) interactive buttons sitting along a shared horizontal `1px` track (`rgba(255, 255, 255, 0.12)`). Resting fill is Socket Well (`#0b0b0e`) with `1px solid rgba(255, 255, 255, 0.13)`, `8px 12px` padding, `13px` Regular Silver Secondary (`#d1d1d6`) label and muted parenthetical status (`(Live)` in `#a1a1a6`, `(Planned)` in `#8e8e95`).
- **State:** Hover brightens border to `rgba(255, 255, 255, 0.26)` and ink to `#f5f5f7`. Selected state shifts fill to Obsidian Surface (`#16161a`), border to `rgba(240, 181, 74, 0.55)`, and ink to `#f5f5f7`, revealing the socket's one-line architectural summary underneath.
- **Beta Capsule (`.landing-beta`):** Compact `18.4px` (`1.15rem`) pill with `1px solid rgba(240, 181, 74, 0.5)`, transparent background, and Amber Halo (`#ffd99a`) `10px` lowercase text reserved exclusively next to the hero wordmark.

### Cards / Containers
- **Corner Style:** `16px` radius for the outer obsidian stage frame and live `.cmd-widget` dashboard cards; `10px` radius for nested cockpit tiles.
- **Background:** Outer stage uses Obsidian Canvas (`#0f0f12`); nested tiles use Obsidian Surface (`#16161a`); audio track rows step down into `#111115`.
- **Shadow Strategy:** Completely flat at rest (`box-shadow: none`); authenticated preview widgets gain `Widget Hover Lift` (`0 12px 32px rgba(0, 0, 0, 0.38)`) and a `-1px` rise only on hover.
- **Border:** `1px solid rgba(255, 255, 255, 0.12)` on the outer stage frame; `1px solid rgba(255, 255, 255, 0.08–0.09)` on nested tiles and resting Command widgets.
- **Internal Padding:** `12px–16px` on the outer stage (`p-3 sm:p-4`), `14px–16px` inside nested cockpit tiles (`p-3.5` / `p-4`), with `12px` (`gap-3`) grid gutters. Switching layers triggers a `260ms cubic-bezier(0.22, 1, 0.36, 1)` cross-fade and `4px` upward settle (`.lp-stage-panel`), disabled under `prefers-reduced-motion: reduce`.

### Inputs / Fields
- **Style (Waitlist Capsule):** Above `540px`, email field and Chalk Ink submit button dock inside one `999px` capsule (`rgba(255, 255, 255, 0.04)` fill, `1px solid rgba(255, 255, 255, 0.12)` border, `4px` inner padding). Below `540px`, the field and submit button stack vertically (`10.4px` gap) as separate pills. Input text is `14px` Chalk Ink (`#f5f5f7`), placeholder Pewter Meta (`#8e8e95`), and `caret-color` Singularity Gold (`#f0b54a`).
- **Focus:** Transitions over `200ms ease` to `rgba(240, 181, 74, 0.55)` border with `0 0 0 3px rgba(240, 181, 74, 0.14)` focus halo.
- **Error / Success / Disabled:** Error renders an inline `12px`-radius destructive alert (`rgba(239, 68, 68, 0.1)` fill, `rgba(239, 68, 68, 0.3)` border, `#fca5a5` copy). Success replaces the form with a `14px`-radius confirmation box (`rgba(39, 201, 63, 0.1)` fill, `#4ade80` title). Loading disables controls at `0.6` opacity.

### Navigation
- **Asymmetric Layer Rail:** Desktop (`>= 1024px`) displays three unboxed single-line `21px` buttons stacked vertically (`20px` gap). Each carries a `1px × 24px` vertical tick on its left edge: `rgba(255, 255, 255, 0.16)` at rest, `rgba(255, 255, 255, 0.34)` on hover, and solid Singularity Gold (`#f0b54a`) when active (`#f5f5f7` label vs `#8e8e95` inactive). Mobile collapses into a `10px`-radius Obsidian Canvas (`#0f0f12`) 3-column segmented pill bar with `#1d1d23` active cell fill.
- **Command Segmented View Switcher:** Centered `28px`-tall pill track (`border-border/65 bg-card/75 p-0.5`) holding `24px`-tall pill tabs (`12px` Medium). Active tab flips to Chrome Primary (`#f4f4f6`) with Obsidian-on-Light (`#09090b`) ink; inactive tabs stay Ash Muted (`#a1a1a6`).
- **Site Header & Footer:** Hero header floats cleanly with the Nexus wordmark, `in beta` capsule, and frosted `Join waitlist` pill (`px-6 pt-6` scaling to `lg:px-14 sm:pt-8`). Inner documentation pages use a sticky `rgba(0, 0, 0, 0.78)` header with `blur(18px)`. Footer pairs the wordmark and 7 compact links (`14px` `#a1a1a6`, hover `#ffd99a`) above a `1px` hairline (`rgba(255, 255, 255, 0.09)`) and `#8e8e95` sign-off with a Singularity Gold heart icon.

### Particle Field (landing signature)
One WebGL2 canvas, fixed behind the landing stage, draws every particle in the hero and the dashboard preview. The mark keeps the original particle model and look: samples inside the three blades weighted by a sheen field, five silver tones, crisp anti-aliased dots that drift along their blade and twinkle through a life cycle, trailing particles that lag behind the slow spin, an intro that assembles the mark from a cloud, and a pointer scatter (a spring simulation in floating-point state textures, with rim light along the disturbed edges) that eases back when the pointer stops. Light accumulates in a half-float scene target and a final pass applies a soft highlight shoulder and dithering. The network pose is sampled along the shared `computeBranchNetworkLayout` topology (trunks, bridges, tails, node clusters and the core) and evaluated statelessly from the transition time.
- **Colour:** chrome-silver at rest; particles warm to gold as they become the network, and flakes turn gold as they fall. Gold means *connected*: the network, the gallery traces, active links and keyboard focus.
- **Motion:** spin with trails, drift, twinkle and flakes in the hero; network particles drift along their filaments toward the core, and a prompt brightens the links it uses for about 1.2 s.
- **Transition:** first scroll intent plays 3.2 s forward (anticipate, release from 3%, camera from 18% to 66%, braid on a still frame, nodes ignite, UI in from 86%) and 1.95 s back. The page is held with `overflow: hidden` and cancelled input; the camera is a transform; scroll is committed once, invisibly, on landing. The triggering gesture is absorbed until its event stream pauses for `160ms` plus any frame stall, so momentum, held keys and input coalesced behind slow frames cannot overshoot.
- **Gallery:** five marquee rows of live mini-UI cards in a `rotateY(18deg)` perspective wall, transform-only, paused whenever the hero is not on screen. A linked pair carries a 1px gold trace above the row with a pulse every 4.8 s.
- **Quality:** particle budget `30k` desktop and `18k` phone, stepped down in tiers (`100/72/52/38%`, pixel density capped `2/1.75/1.5/1.25`) only when frames run long, with density compensation. Only the pose on screen is evaluated. Reduced motion crossfades still poses in `240ms`; without WebGL2 a Canvas2D fallback draws the same poses as stills.

## Do's and Don'ts

### Do:
- **Do** step surfaces cleanly along the obsidian luminance ladder (`#000000` -> `#0a0a0c` -> `#0f0f12` -> `#16161a` -> `#1c1c21`) separated by `1px` translucent white hairlines (`rgba(255, 255, 255, 0.08–0.16)`).
- **Do** follow **The Singularity Gold Reserve Rule**—restrict `#f0b54a` to the vertical spine hairline, active selection ticks, live status dots, text caret, playhead, and `:focus-visible` outlines.
- **Do** keep primary conversion buttons and active segmented tabs in monochrome chalk-on-obsidian contrast (`#f5f5f7` / `#f4f4f6` with `#09090b` ink).
- **Do** set section headlines in `Cabinet Grotesk` Medium (`500`) with `-0.03em` to `-0.035em` tracking and `text-wrap: balance`, and apply `tabular-nums` to all clocks, dates, temperatures, and timing tables.
- **Do** use asymmetric split grids (`232px / 1fr`, `0.82fr / 1.18fr`, `0.72fr / 1.28fr`) and hairline-divided rows for editorial and specification sections.
- **Do** keep landing gold to connection: the network, the gallery traces between linked extensions, active links and focus rings. The mark itself stays chrome-silver until it becomes the network.
- **Do** maintain Pewter Meta (`#8e8e95`) as the darkest readable metadata ink on black/obsidian surfaces and honor `prefers-reduced-motion: reduce` on every transition or entrance animation.

### Don't:
- **Don't** add uppercase tracked eyebrows or category kickers above headlines; open every band directly with its display or section title.
- **Don't** place ambient radial glows, colored drop shadows, or decorative starbursts behind text, cards, or cockpit frames.
- **Don't** build equal-width 3-column icon-heading-paragraph feature-card grids or invented dollar pricing tier tables.
- **Don't** fill primary buttons, badges, or full cards with solid Singularity Gold (`#f0b54a`)—its restraint is what anchors the hierarchy.
- **Don't** mix multiple icon libraries or emoji glyphs into UI chrome; stay exclusively on Lucide `1.5px` stroke vectors.
- **Don't** overuse `Gambetta` serif inside dense Command cockpit tiles—reserve it for editorial manifestos, voice utterances, and long-form reading.
