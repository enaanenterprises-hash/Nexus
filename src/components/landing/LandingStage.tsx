"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BranchNetworkLayout } from "@/components/dashboard/network-topology";
import { HeroSection } from "./HeroSection";
import { NetworkPreview, type NetworkPreviewHandle } from "./NetworkPreview";
import { LandingController } from "./particles/landing-controller";
import type { StagePhase } from "./particles/stage-director";
import "./landing-stage.css";

/**
 * The hero and the dashboard preview share one particle field. Scrolling from the hero plays
 * a pre-made transition in which the mark's particles become the network.
 */
export function LandingStage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const heroContentRef = useRef<HTMLDivElement | null>(null);
  const markAnchorRef = useRef<HTMLDivElement | null>(null);
  const dockAnchorRef = useRef<HTMLDivElement | null>(null);
  const netStageRef = useRef<HTMLDivElement | null>(null);
  const dashUiRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<LandingController | null>(null);
  const layoutRef = useRef<BranchNetworkLayout | null>(null);
  const dockedRef = useRef(false);
  const [phase, setPhase] = useState<StagePhase>("hero");

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const hero = stage?.querySelector<HTMLElement>("#hero-top");
    const network = stage?.querySelector<HTMLElement>("#workspace");
    if (!stage || !canvas || !hero || !network) return;
    if (!heroContentRef.current || !markAnchorRef.current || !dockAnchorRef.current) return;
    if (!netStageRef.current || !dashUiRef.current) return;
    const controller = new LandingController(
      {
        canvas,
        stage,
        hero,
        heroContent: heroContentRef.current,
        markAnchor: markAnchorRef.current,
        dockAnchor: dockAnchorRef.current,
        network,
        networkStage: netStageRef.current,
        dashUi: dashUiRef.current,
      },
      setPhase,
    );
    controllerRef.current = controller;
    if (layoutRef.current) controller.setLayout(layoutRef.current);
    controller.setDocked(dockedRef.current);
    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const onDockChange = useCallback((docked: boolean) => {
    dockedRef.current = docked;
    controllerRef.current?.setDocked(docked);
  }, []);

  const previewHandle = useMemo<NetworkPreviewHandle>(
    () => ({
      onLayout: (layout) => {
        layoutRef.current = layout;
        controllerRef.current?.setLayout(layout);
      },
      onActiveNode: (slot) => controllerRef.current?.setActiveNode(slot),
      onPulse: (from, to) => controllerRef.current?.pulseLink(from, to),
    }),
    [],
  );

  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true" className="ls-canvas" />
      <div ref={stageRef} className="landing-stage">
        <HeroSection
          markAnchorRef={markAnchorRef}
          dockAnchorRef={dockAnchorRef}
          contentRef={heroContentRef}
          galleryAutoplay={phase === "hero"}
          onDockChange={onDockChange}
        />
        <NetworkPreview stageRef={netStageRef} uiRef={dashUiRef} handle={previewHandle} interactive={phase === "network"} />
      </div>
    </>
  );
}
