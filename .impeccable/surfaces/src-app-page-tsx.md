---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/components/landing/LandingStage.tsx","src/components/landing/HeroSection.tsx","src/components/landing/NetworkPreview.tsx"]
---

# Landing Page (`/`) Surface Brief

- **Scope & visitor mode**: Persuade. The first two sections of the public landing page, the hero and the dashboard preview, rendered by `src/components/landing/LandingStage.tsx` over one shared particle field (`src/components/landing/particles/`). Later bands (`LandingScenes`) are out of scope for this brief.
- **Audience & job**: Solo power users and builders deciding whether Nexus, one workspace whose central network connects their extensions, is worth joining in beta.
- **Primary action**: Join the waitlist through the hero's working email field. Quiet secondary: `Sign in` (`/signup`) in the header, `Open dashboard` in the preview.
- **Proof & content**: The six extensions in the gallery (Studio, Cinema, Research, Optics live; Study, Ledger planned) on clean placeholder plates until real screenshots exist, and an interactive dashboard preview on sample data, labelled `sample data`.
- **Hard constraints**: Keep the multilingual welcome, restyled as a quiet caption under the mark. Black, gold and chrome; gallery left, mark right. The transition is a triggered, pre-made animation (1.8 s forward, 1.1 s back) with a scroll hold that never overshoots. Smooth on a mid-range laptop and a mid-range Android phone through adaptive particle count and pixel density only. `/dashboard` keeps its own renderer until a follow-up PR adopts the particle engine.
- **Headline**: "Your tools, connected by one network". Alternates offered to the owner: "One workspace where every tool works with the others" and "Every extension, wired into one core".

## Direction contract

- **THESIS**: Extensions flow into one core. The hero shows extension cards docking to the particle mark through a gold link; the transition opens that core into the network the extensions live on. Refuses the marquee wall of mini UIs, the greeting-as-headline, gradient text and glossy pills.
- **OWN-WORLD**: Warm black `#11100f`, bone ink `#edeae4`, secondary `#a9a49b`, muted `#8c877e`, hairlines at 10% bone. Chrome-silver particle mark; gold `#e9b04c` only where something connects (particle link, network, active links, focus). Gambetta 400 headlines and titles, General Sans 400–500 UI, Commit Mono for status meta only. Bone buttons radius 8 inside radius-12 fields; cards radius 16; 4px spacing scale.
- **STORY**: The visitor reads what Nexus does, sees the extensions it connects dock into the mark, joins the waitlist or scrolls; the mark's particles become the network, and the dashboard preview shows the product answering a prompt across linked extensions.
- **FIRST VIEWPORT**: Static 72px header (wordmark left, Sign in right). Left `53vw` column: headline 64–72px at top with lede and the 440×52 email field; one-row gallery of 312×236 cards at the bottom bleeding off the left edge, docked card linked to the mark. Right column: the particle mark, about 36vw (max 600px), centred against the viewport, welcome caption under it. Primary action: the email field.
- **FORM**: seed: none (pinned) — "On the left, a sliding gallery of the extension types Nexus will build (placeholder images for now). On the right, the Nexus logo made of particles." and "As you scroll, the logo's particles flow into the dashboard's neural network." (brief, Dec 10 2026), with the palette pinned in preferences: "Pitch black and gold, with visuals instead of paragraphs."
- **FINISH**: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
