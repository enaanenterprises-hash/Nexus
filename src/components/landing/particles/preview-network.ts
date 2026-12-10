import {
  computeBranchNetworkLayout,
  type BranchNetworkLayout,
} from "@/components/dashboard/network-topology";
import { TOTAL_EXTENSION_SLOTS, type ExtensionLink } from "@/lib/extensions";

export type PreviewNode = {
  slot: number;
  name: string;
  status: "Live" | "Planned";
};

/** Slots that carry a named extension in the sample workspace; every other slot is open. */
export const PREVIEW_NODES: readonly PreviewNode[] = [
  { slot: 0, name: "Studio", status: "Live" },
  { slot: 1, name: "Cinema", status: "Live" },
  { slot: 2, name: "Research", status: "Live" },
  { slot: 3, name: "Optics", status: "Live" },
  { slot: 4, name: "Study", status: "Planned" },
  { slot: 5, name: "Ledger", status: "Planned" },
];

export const PREVIEW_LINKS: ExtensionLink[] = [
  {
    fromSlotIndex: 0,
    toSlotIndex: 1,
    fromId: "dev.nexus.studio",
    toId: "dev.nexus.cinema",
    kind: "content",
    channel: "studio.recording",
  },
  {
    fromSlotIndex: 2,
    toSlotIndex: 3,
    fromId: "dev.nexus.research",
    toId: "dev.nexus.optics",
    kind: "content",
    channel: "research.source",
  },
  {
    fromSlotIndex: 2,
    toSlotIndex: 0,
    fromId: "dev.nexus.research",
    toId: "dev.nexus.studio",
    kind: "capability",
    channel: "context",
  },
];

export function previewLinkedNames(slot: number): string[] {
  const names: string[] = [];
  for (const link of PREVIEW_LINKS) {
    const other =
      link.fromSlotIndex === slot ? link.toSlotIndex : link.toSlotIndex === slot ? link.fromSlotIndex : -1;
    const node = PREVIEW_NODES.find((n) => n.slot === other);
    if (node) names.push(node.name);
  }
  return names;
}

/**
 * Space under the core reserved for the title, input and suggestions.
 * Keeps the core near the 47% optical centre on desktop.
 */
export function previewBottomClearance(width: number, height: number): number {
  if (width < 640) return Math.round(height * 0.5);
  return Math.round(height * 0.53);
}

export function computePreviewLayout(width: number, height: number): BranchNetworkLayout {
  return computeBranchNetworkLayout(width, height, TOTAL_EXTENSION_SLOTS, PREVIEW_LINKS, {
    mode: "embedded",
    bottomClearance: previewBottomClearance(width, height),
  });
}
