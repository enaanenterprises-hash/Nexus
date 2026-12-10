import type { BranchNetworkLayout } from "@/components/dashboard/network-topology";
import {
  QUALITY_TIERS,
  QualityGovernor,
  StaticParticleField,
  WebGLParticleField,
  initialTier,
  maxParticleCount,
  type FieldFrame,
  type ParticleRenderer,
} from "./particle-renderer";

/**
 * Draws only the dashboard network into the preview stage.
 * The hero mark stays on the original particle logo; this field never morphs it.
 */
export class DashboardField {
  private field: ParticleRenderer | null = null;
  private governor = new QualityGovernor(QUALITY_TIERS.length - 1);
  private reduced: boolean;
  private raf = 0;
  private last = 0;
  private flow = 0;
  private dustTime = 0;
  private visible = false;
  private layout: BranchNetworkLayout | null = null;
  private activeNode = -1;
  private activeLink: [number, number] = [-1, -1];
  private pulse = 0;
  private ro: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly stage: HTMLElement,
  ) {
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.createField();
    this.ro = new ResizeObserver(() => this.wake());
    this.ro.observe(stage);
    this.wake();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro.disconnect();
    this.field?.dispose();
    this.field = null;
  }

  setVisible(visible: boolean) {
    if (visible === this.visible) return;
    this.visible = visible;
    if (visible) this.wake();
    else {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.field?.clear();
    }
  }

  setLayout(layout: BranchNetworkLayout) {
    this.layout = layout;
    this.field?.setNetwork(layout);
    this.wake();
  }

  setActiveNode(slot: number | null) {
    this.activeNode = slot ?? -1;
    this.wake();
  }

  pulseLink(from: number, to: number) {
    this.activeLink = [from, to];
    this.pulse = 1;
    this.wake();
  }

  private createField() {
    const width = this.stage.clientWidth || window.innerWidth;
    const max = maxParticleCount(width);
    const tier = initialTier(width);
    const field =
      WebGLParticleField.create(this.canvas, max, tier) ?? StaticParticleField.create(this.canvas, max);
    this.field = field;
    if (!field) return;
    field.resize(width, Math.max(1, this.stage.clientHeight));
    if (this.layout) field.setNetwork(this.layout);
    this.canvas.dataset.renderer = field instanceof WebGLParticleField ? "webgl2" : "canvas2d";
    this.canvas.dataset.tier = String(field.tier);
    this.canvas.dataset.count = String(field.activeCount);
  }

  private wake() {
    if (!this.visible || this.raf || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    const field = this.field;
    if (!field || !this.visible || document.hidden) return;

    const rawMs = now - this.last;
    const dt = Math.min(0.04, Math.max(1 / 240, rawMs / 1000));
    this.last = now;

    const width = Math.max(1, this.stage.clientWidth);
    const height = Math.max(1, this.stage.clientHeight);
    field.resize(width, height);

    const animated = field instanceof WebGLParticleField && !this.reduced;
    if (animated) {
      this.flow += dt;
      this.dustTime += dt * 1.35;
    }
    this.pulse *= Math.exp(-dt / 0.6);

    const frame: FieldFrame = {
      width,
      height,
      centerX: width * 0.5,
      centerY: height * 0.42,
      radius: 225,
      spin: 0,
      turnX: 0,
      turnY: 0,
      lagStrength: 0,
      dustTime: this.dustTime,
      reveal: 1,
      cascadeTime: 0,
      cascadePresence: 0,
      heroBottom: 0,
      isMobile: width < 1024,
      netX: 0,
      netY: 0,
      t: 1,
      flow: this.flow,
      motion: animated ? 1 : 0,
      activeNode: this.activeNode,
      activeLinkA: this.activeLink[0],
      activeLinkB: this.activeLink[1],
      pulse: this.pulse,
      outlineTime: 0,
      crossfade: !animated,
    };
    field.render(frame, false);

    if (animated && rawMs > 0) {
      const next = this.governor.sample(rawMs, now, field.tier);
      if (next !== null) {
        field.setTier(next);
        this.canvas.dataset.tier = String(field.tier);
        this.canvas.dataset.count = String(field.activeCount);
        this.canvas.dataset.dpr = String(field.dpr);
      }
    }

    if (animated || this.pulse > 0.002) this.raf = requestAnimationFrame(this.frame);
  };
}
