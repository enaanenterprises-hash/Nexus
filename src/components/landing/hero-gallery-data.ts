export type GalleryNodeId =
  | "studio"
  | "cinema"
  | "command"
  | "ledger"
  | "optics"
  | "research"
  | "storage"
  | "forge";

export type TileActivityState = "dimmed" | "receiving" | "active" | "sending";

export interface GalleryNodeMeta {
  title: string;
  subtitle: string;
  monogram: string;
  statusKind: "live" | "node";
  defaultOutput: string;
}

export const GALLERY_NODE_META: Record<GalleryNodeId, GalleryNodeMeta> = {
  studio: {
    title: "Studio",
    subtitle: "Multi-Track Stems",
    monogram: "St",
    statusKind: "live",
    defaultOutput: "Take 03 · 48kHz",
  },
  cinema: {
    title: "Cinema",
    subtitle: "Timeline Video Studio",
    monogram: "Cn",
    statusKind: "live",
    defaultOutput: "Plate · 4K RAW",
  },
  command: {
    title: "Command",
    subtitle: "Rules & Daily Flow",
    monogram: "Cm",
    statusKind: "live",
    defaultOutput: "Cue · Synced",
  },
  ledger: {
    title: "Ledger",
    subtitle: "Finance & Allocation",
    monogram: "Lg",
    statusKind: "node",
    defaultOutput: "Cap · $43.2k",
  },
  optics: {
    title: "Optics",
    subtitle: "Non-Destructive Darkroom",
    monogram: "Op",
    statusKind: "live",
    defaultOutput: "Alpine · 24k LUT",
  },
  research: {
    title: "Research",
    subtitle: "Reader & Synthesis",
    monogram: "Re",
    statusKind: "live",
    defaultOutput: "3 Citations",
  },
  storage: {
    title: "Vault",
    subtitle: "Encrypted Storage",
    monogram: "Vt",
    statusKind: "live",
    defaultOutput: "Master · Sealed",
  },
  forge: {
    title: "Forge",
    subtitle: "Capability Bus",
    monogram: "Fg",
    statusKind: "node",
    defaultOutput: "Bus Patch",
  },
};

export const GALLERY_ROWS: Record<1 | 2, readonly GalleryNodeId[]> = {
  1: ["forge", "studio", "cinema", "command"],
  2: ["research", "optics", "storage", "ledger"],
};

export const PREFERRED_TARGETS: Record<GalleryNodeId, readonly GalleryNodeId[]> = {
  studio: ["cinema", "optics", "storage", "command"],
  cinema: ["optics", "storage", "command"],
  optics: ["storage", "cinema", "command"],
  storage: ["command", "research", "ledger"],
  command: ["ledger", "studio", "research"],
  ledger: ["research", "command", "storage"],
  research: ["studio", "command", "forge"],
  forge: ["studio", "cinema", "optics"],
};

const PAIR_PAYLOADS: Partial<Record<`${GalleryNodeId}->${GalleryNodeId}`, { artifact: string; verb: string }>> = {
  "studio->cinema": { artifact: "Take 03 · 48kHz", verb: "Syncing stem" },
  "studio->optics": { artifact: "Take 03 · WAV", verb: "Routing take" },
  "studio->storage": { artifact: "Take 03 · WAV", verb: "Routing take" },
  "studio->command": { artifact: "Take 03 · WAV", verb: "Routing take" },
  "cinema->optics": { artifact: "Frame · 4K RAW", verb: "Grading plate" },
  "cinema->storage": { artifact: "Alpine_Cut.mp4", verb: "Sealing cut" },
  "cinema->command": { artifact: "Review Cut v4", verb: "Posting review" },
  "optics->cinema": { artifact: "Alpine · 24k LUT", verb: "Applying grade" },
  "optics->storage": { artifact: "Valley · Graded", verb: "Archiving DNG" },
  "storage->command": { artifact: "Release Master", verb: "Scheduling" },
  "storage->cinema": { artifact: "B-Roll Stems", verb: "Mounting clips" },
  "command->ledger": { artifact: "Receipt · $380", verb: "Logging spend" },
  "command->studio": { artifact: "Session Brief", verb: "Arming stems" },
  "ledger->research": { artifact: "Q4 Forecast", verb: "Updating brief" },
  "ledger->command": { artifact: "Q4 Forecast", verb: "Updating brief" },
  "research->studio": { artifact: "Cue Script", verb: "Loading markers" },
  "research->command": { artifact: "3 Citations", verb: "Briefing day" },
  "research->forge": { artifact: "Bus Contract", verb: "Verifying scope" },
  "forge->studio": { artifact: "Node Patch", verb: "Hot-reloading" },
  "forge->cinema": { artifact: "Node Patch", verb: "Hot-reloading" },
  "forge->optics": { artifact: "Node Patch", verb: "Hot-reloading" },
};

export function getHandoffPayload(
  from: GalleryNodeId,
  to: GalleryNodeId,
): { artifact: string; verb: string } {
  return (
    PAIR_PAYLOADS[`${from}->${to}`] ?? {
      artifact: GALLERY_NODE_META[from].defaultOutput,
      verb: "Routed via bus",
    }
  );
}
