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
} from "./particle-field";
import { StageDirector, type StagePhase } from "./stage-director";

export const FORWARD_MS = 1800;
export const REVERSE_MS = 1100;
const SPIN_RAD_PER_SEC = 0.042;

export interface LandingElements {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  hero: HTMLElement;
  heroContent: HTMLElement;
  markAnchor: HTMLElement;
  dockAnchor: HTMLElement;
  network: HTMLElement;
  networkStage: HTMLElement;
  dashUi: HTMLElement;
}

type DocRect = { x: number; y: number; w: number; h: number };

const approach = (current: number, target: number, dt: number, tau: number) =>
  current + (target - current) * (1 - Math.exp(-dt / tau));

/**
 * Wires the shared particle field to the landing page: measures DOM anchors, runs the
 * director's timeline, fades the DOM layers in step with it, and adapts quality.
 */
export class LandingController {
  private field: ParticleRenderer | null = null;
  private governor = new QualityGovernor(QUALITY_TIERS.length - 1);
  private director: StageDirector;
  private reduced: boolean;
  private raf = 0;
  private last = 0;
  private time = 0;
  private spin = -0.18;
  private camera = 0;
  private dirty = true;
  private wasVisible = true;
  private pendingTier: number | null = null;
  private layout: BranchNetworkLayout | null = null;
  private mark: DocRect = { x: 0, y: 0, w: 0, h: 0 };
  private dock = { x: 0, y: 0 };
  private net: DocRect = { x: 0, y: 0, w: 0, h: 0 };
  private stageRect: DocRect = { x: 0, y: 0, w: 0, h: 0 };
  private heroBottom = 0;
  private networkTop = 0;
  private pointer = { x: -9999, y: -9999, strength: 0, kick: 0 };
  private docked = false;
  private linkAlpha = 0;
  private activeNode = -1;
  private activeLink: [number, number] = [-1, -1];
  private pulse = 0;
  private heroOpacity = -1;
  private dashOpacity = -1;
  private ro: ResizeObserver;
  private onPhaseChange: (p: StagePhase) => void;

  constructor(private readonly el: LandingElements, onPhase: (p: StagePhase) => void) {
    this.onPhaseChange = onPhase;
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.createField();
    this.measure();

    this.director = new StageDirector({
      forwardMs: FORWARD_MS,
      reverseMs: REVERSE_MS,
      reducedMotion: this.reduced,
      getMetrics: () => ({
        heroRest: Math.max(0, this.heroBottom - window.innerHeight),
        target: this.networkTop,
        viewport: window.innerHeight,
      }),
      applyCamera: (px) => {
        this.camera = px;
        el.stage.style.transform = px ? `translate3d(0, ${(-px).toFixed(2)}px, 0)` : "";
      },
      onPhase: (p) => {
        if (p === "hero" || p === "network") this.applyPendingTier();
        this.onPhaseChange(p);
      },
      heroElement: el.hero,
      networkElement: el.network,
      wake: () => this.wake(),
    });
    this.director.attach();

    this.ro = new ResizeObserver(() => {
      this.measure();
      this.wake();
    });
    [el.stage, el.markAnchor, el.networkStage, el.hero].forEach((n) => this.ro.observe(n));
    window.addEventListener("resize", this.onResize, { passive: true });
    window.addEventListener("scroll", this.onScroll, { passive: true });
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    window.addEventListener("pointerdown", this.onPointerDown, { passive: true });
    document.addEventListener("visibilitychange", this.onVisibility);
    el.canvas.addEventListener("webglcontextlost", this.onContextLost);
    el.canvas.addEventListener("webglcontextrestored", this.onContextRestored);
    this.wake();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.director.detach();
    this.ro.disconnect();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("scroll", this.onScroll);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onPointerDown);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.el.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.el.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.field?.dispose();
  }

  setLayout(layout: BranchNetworkLayout) {
    this.layout = layout;
    this.field?.setNetwork(layout);
    this.wake();
  }

  setDocked(docked: boolean) {
    this.docked = docked;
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
    const width = window.innerWidth;
    const max = maxParticleCount(width);
    const field =
      WebGLParticleField.create(this.el.canvas, max, initialTier(width)) ??
      StaticParticleField.create(this.el.canvas, max);
    this.field = field;
    if (field) {
      field.resize(window.innerWidth, window.innerHeight);
      if (this.layout) field.setNetwork(this.layout);
      this.el.canvas.dataset.renderer = field instanceof WebGLParticleField ? "webgl2" : "canvas2d";
      this.syncTierAttrs();
    }
  }

  private syncTierAttrs() {
    if (!this.field) return;
    this.el.canvas.dataset.tier = String(this.field.tier);
    this.el.canvas.dataset.count = String(this.field.activeCount);
    this.el.canvas.dataset.dpr = String(this.field.dpr);
  }

  private applyPendingTier() {
    if (this.pendingTier === null || !this.field) return;
    this.field.setTier(this.pendingTier);
    this.pendingTier = null;
    this.syncTierAttrs();
  }

  private toDoc(r: DOMRect): DocRect {
    return { x: r.left, y: r.top + window.scrollY + this.camera, w: r.width, h: r.height };
  }

  private measure() {
    const e = this.el;
    this.mark = this.toDoc(e.markAnchor.getBoundingClientRect());
    const d = this.toDoc(e.dockAnchor.getBoundingClientRect());
    this.dock = { x: d.x, y: d.y };
    this.net = this.toDoc(e.networkStage.getBoundingClientRect());
    this.stageRect = this.toDoc(e.stage.getBoundingClientRect());
    const hero = this.toDoc(e.hero.getBoundingClientRect());
    this.heroBottom = hero.y + hero.h;
    this.networkTop = Math.round(this.toDoc(e.network.getBoundingClientRect()).y);
    this.field?.resize(window.innerWidth, window.innerHeight);
    this.dirty = true;
  }

  private wake() {
    this.dirty = true;
    if (!this.raf && !document.hidden) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  private frame = (now: number) => {
    this.raf = 0;
    const field = this.field;
    if (!field) {
      if (this.director.tick(now)) this.raf = requestAnimationFrame(this.frame);
      this.writeDomFades(this.director.t);
      return;
    }
    const rawMs = now - this.last;
    const dt = Math.min(0.05, Math.max(0, rawMs / 1000));
    this.last = now;

    const directorBusy = this.director.tick(now);
    const phase = this.director.phase;
    const t = this.director.t;
    const animatedField = field instanceof WebGLParticleField;
    const motion = this.reduced || !animatedField ? 0 : 1;

    const scroll = window.scrollY + this.camera;
    const vh = window.innerHeight;
    const stageTop = this.stageRect.y - scroll;
    const stageBottom = stageTop + this.stageRect.h;
    const visible = stageBottom > -40 && stageTop < vh + 40;

    this.writeDomFades(t);

    if (!visible && !directorBusy) {
      if (this.wasVisible) field.clear();
      this.wasVisible = false;
      return;
    }
    this.wasVisible = true;

    if (motion) {
      this.time += dt;
      if (phase === "hero") this.spin += dt * SPIN_RAD_PER_SEC;
    }

    const markX = this.mark.x + this.mark.w / 2;
    const markY = this.mark.y + this.mark.h / 2 - scroll;
    const near = Math.hypot(this.pointer.x - markX, this.pointer.y - markY) < this.mark.w * 0.75;
    const stirTarget = phase === "hero" && motion && near ? 0.62 : 0;
    this.pointer.strength = approach(this.pointer.strength, stirTarget, dt, stirTarget > this.pointer.strength ? 0.12 : 0.5);
    this.pointer.kick = approach(this.pointer.kick, 0, dt, 0.4);

    const linkTarget = phase === "hero" && this.docked ? 1 : 0;
    this.linkAlpha = approach(this.linkAlpha, linkTarget, dt, linkTarget > this.linkAlpha ? 0.22 : 0.08);
    this.pulse = approach(this.pulse, 0, dt, 0.6);

    const ax = this.dock.x;
    const ay = this.dock.y - scroll;
    const dx = ax - markX;
    const dy = ay - markY;
    const dl = Math.hypot(dx, dy) || 1;
    const reach = this.mark.w * (window.innerWidth < 1024 ? 0.44 : 0.1);

    const frame: FieldFrame = {
      width: window.innerWidth,
      height: vh,
      markX,
      markY,
      markSize: this.mark.w,
      spin: this.spin,
      netX: this.net.x,
      netY: this.net.y - scroll,
      coreX: this.layout?.core.x ?? 0,
      coreY: this.layout?.core.y ?? 0,
      t,
      time: this.time,
      motion,
      pointerX: this.pointer.x,
      pointerY: this.pointer.y,
      pointerStrength: Math.max(this.pointer.strength, this.pointer.kick),
      pointerRadius: this.mark.w * 0.16,
      linkAX: ax + (dx / dl) * -6,
      linkAY: ay + (dy / dl) * -6,
      linkBX: markX + (dx / dl) * reach,
      linkBY: markY + (dy / dl) * reach,
      linkAlpha: this.linkAlpha,
      activeNode: this.activeNode,
      activeLinkA: this.activeLink[0],
      activeLinkB: this.activeLink[1],
      pulse: this.pulse,
      crossfade: this.reduced || !animatedField,
    };
    field.render(frame);
    this.dirty = false;

    if (animatedField && motion && rawMs > 0) {
      const next = this.governor.sample(rawMs, now, field.tier);
      if (next !== null) {
        if (phase === "toNetwork" || phase === "toHero") this.pendingTier = next;
        else {
          field.setTier(next);
          this.syncTierAttrs();
        }
      }
    }

    const settling = Math.abs(this.linkAlpha - linkTarget) > 0.002 || this.pulse > 0.002 || this.pointer.strength > 0.002;
    if (motion || directorBusy || settling || this.dirty) {
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  private writeDomFades(t: number) {
    const hero = Math.max(0, Math.min(1, 1 - t / 0.16));
    if (Math.abs(hero - this.heroOpacity) > 0.001) {
      this.heroOpacity = hero;
      const s = this.el.heroContent.style;
      s.opacity = hero >= 1 ? "" : hero.toFixed(3);
      s.transform = hero >= 1 || this.reduced ? "" : `translate3d(0, ${(-(1 - hero) * 24).toFixed(2)}px, 0)`;
    }
    const dash = Math.max(0, Math.min(1, (t - 0.8) / 0.2));
    if (Math.abs(dash - this.dashOpacity) > 0.001) {
      this.dashOpacity = dash;
      this.el.dashUi.style.opacity = dash.toFixed(3);
    }
  }

  private onResize = () => {
    this.measure();
    this.wake();
  };

  private onScroll = () => {
    if (this.reduced || !this.raf) this.wake();
  };

  private onPointerMove = (e: PointerEvent) => {
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    if (this.director.phase === "hero" && !this.raf) this.wake();
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch" || this.reduced || this.director.phase !== "hero") return;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    const markX = this.mark.x + this.mark.w / 2;
    const markY = this.mark.y + this.mark.h / 2 - window.scrollY;
    if (Math.hypot(e.clientX - markX, e.clientY - markY) < this.mark.w * 0.6) {
      this.pointer.kick = 0.9;
      this.wake();
    }
  };

  private onVisibility = () => {
    if (!document.hidden) this.wake();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  };

  private onContextRestored = () => {
    this.createField();
    this.measure();
    this.wake();
  };
}
