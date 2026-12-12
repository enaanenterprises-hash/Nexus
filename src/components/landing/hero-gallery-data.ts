export type GalleryNodeId =
  | "research"
  | "studio"
  | "cinema"
  | "vault"
  | "script"
  | "ledger"
  | "optics"
  | "command";

/**
 * 0 = dimmed idle
 * 1 = ingesting incoming artifact from previous node
 * 2 = executing live domain operation (--work-p sweeps 0 -> 1)
 * 3 = packaging finished output before neural branch launches
 */
export type WorkStage = 0 | 1 | 2 | 3;

export interface GalleryNodeMeta {
  title: string;
  idleMetric: string;
  incomingArtifact: string;
  workingStatus: string;
  outgoingArtifact: string;
}

export const GALLERY_ROWS: Record<1 | 2, readonly GalleryNodeId[]> = {
  1: ["research", "studio", "cinema", "vault"],
  2: ["script", "ledger", "optics", "command"],
};

export const WORKFLOW_NEXT: Record<GalleryNodeId, readonly GalleryNodeId[]> = {
  studio: ["cinema", "optics", "vault"],
  cinema: ["optics", "vault", "command"],
  optics: ["vault", "command", "cinema"],
  vault: ["command", "ledger", "research"],
  command: ["ledger", "research", "script"],
  ledger: ["research", "script", "studio"],
  research: ["script", "studio", "cinema"],
  script: ["studio", "cinema", "optics"],
};

export const GALLERY_NODE_META: Record<GalleryNodeId, GalleryNodeMeta> = {
  studio: {
    title: "Studio",
    idleMetric: "48 kHz",
    incomingArtifact: "Cue_Sheet_05",
    workingStatus: "Mixing stems · 00:08.4",
    outgoingArtifact: "Take_03_Master.wav",
  },
  cinema: {
    title: "Cinema",
    idleMetric: "4K · 24fps",
    incomingArtifact: "Take_03_Master.wav",
    workingStatus: "Beat-cutting 3 clips",
    outgoingArtifact: "Frame_0412.raw",
  },
  optics: {
    title: "Optics",
    idleMetric: "RAW",
    incomingArtifact: "Frame_0412.raw",
    workingStatus: "Exp +0.6 · S-Curve",
    outgoingArtifact: "Alpine_Grade.cube",
  },
  vault: {
    title: "Vault",
    idleMetric: "412 MB",
    incomingArtifact: "Alpine_Grade.cube",
    workingStatus: "SHA-256 · Sealing",
    outgoingArtifact: "Alpine_Drop_v4.zip",
  },
  command: {
    title: "Command",
    idleMetric: "3 rules",
    incomingArtifact: "Alpine_Drop_v4.zip",
    workingStatus: "Running 3 actions",
    outgoingArtifact: "Invoice · $180",
  },
  ledger: {
    title: "Ledger",
    idleMetric: "$4,200",
    incomingArtifact: "Invoice · $180",
    workingStatus: "Balance · $4,020",
    outgoingArtifact: "Q4_Budget_v4",
  },
  research: {
    title: "Research",
    idleMetric: "3 refs",
    incomingArtifact: "Q4_Budget_v4",
    workingStatus: "Distilling 3 sources",
    outgoingArtifact: "Ep05_Brief.md",
  },
  script: {
    title: "Script",
    idleMetric: "3 beats",
    incomingArtifact: "Ep05_Brief.md",
    workingStatus: "Arming 3 cue beats",
    outgoingArtifact: "Cue_Sheet_05",
  },
};
