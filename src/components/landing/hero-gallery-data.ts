export type GalleryNodeId =
  | "studio"
  | "cinema"
  | "command"
  | "ledger"
  | "optics"
  | "research"
  | "storage"
  | "forge";

export type TileActivityState = "dimmed" | "warming" | "active";

export interface GalleryNodeMeta {
  title: string;
  metricIdle: string;
  metricActive: string;
  caption: string;
  /** Normalized card-local interior start point [nx, ny] for the shared work particle. */
  workStart: readonly [number, number];
  /** Normalized card-local interior end point [nx, ny] for the shared work particle. */
  workEnd: readonly [number, number];
  /** Slight vertical arc offset in normalized card height during work sweep. */
  workArcY: number;
}

export const GALLERY_NODE_META: Record<GalleryNodeId, GalleryNodeMeta> = {
  studio: {
    title: "Studio",
    metricIdle: "48 kHz",
    metricActive: "00:12.8",
    caption: "Capturing Take 03 stems",
    workStart: [0.16, 0.56],
    workEnd: [0.86, 0.56],
    workArcY: -0.04,
  },
  cinema: {
    title: "Cinema",
    metricIdle: "4K · 24fps",
    metricActive: "01:14:22",
    caption: "Syncing A1 stem cut",
    workStart: [0.14, 0.78],
    workEnd: [0.86, 0.78],
    workArcY: -0.02,
  },
  command: {
    title: "Command",
    metricIdle: "3 rules",
    metricActive: "14:00",
    caption: "Routing studio → cut",
    workStart: [0.14, 0.56],
    workEnd: [0.86, 0.56],
    workArcY: -0.03,
  },
  ledger: {
    title: "Ledger",
    metricIdle: "$42,810",
    metricActive: "$43,190",
    caption: "Reconciling Q4 allocation",
    workStart: [0.12, 0.74],
    workEnd: [0.88, 0.34],
    workArcY: -0.06,
  },
  optics: {
    title: "Optics",
    metricIdle: "+0.4 EV",
    metricActive: "+0.6 EV",
    caption: "Developing RAW contrast",
    workStart: [0.14, 0.56],
    workEnd: [0.86, 0.56],
    workArcY: -0.04,
  },
  research: {
    title: "Research",
    metricIdle: "4 refs",
    metricActive: "Cue ready",
    caption: "Distilling 3 citations",
    workStart: [0.14, 0.54],
    workEnd: [0.84, 0.54],
    workArcY: -0.02,
  },
  storage: {
    title: "Vault",
    metricIdle: "2.4 GB",
    metricActive: "Sealed",
    caption: "Sealing Alpine_Cut.mp4",
    workStart: [0.14, 0.46],
    workEnd: [0.86, 0.46],
    workArcY: -0.02,
  },
  forge: {
    title: "Forge",
    metricIdle: "+14 −3",
    metricActive: "+18 −3",
    caption: "Verifying cinema:sync",
    workStart: [0.14, 0.58],
    workEnd: [0.86, 0.58],
    workArcY: -0.02,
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
