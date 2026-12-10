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
  type StirInput,
} from "./particle-renderer";
import { loadGallerySpec } from "./gallery-mirror";
import { StageDirector, type StagePhase } from "./stage-director";

/** Long enough to watch the mark's particles become the network; reverse keeps the same ratio. */
export const FORWARD_MS = 3200;
export const REVERSE_MS = 1950;

const SPIN_RAD_PER_SEC = 0.042;
const INTRO_SECONDS = 2.15;
const SETTLE_SECONDS = 3.2;
const DUST_SPEED = 1.35;
const SWAY = 0.32;
const HOVER_STRENGTH = 0.68;

export interface LandingElements {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  hero: HTMLElement;
  heroContent: HTMLElement;
  markAnchor: HTMLElement;
  network: HTMLElement;
  networkStage: HTMLElement;
  dashUi: HTMLElement;
}

type DocRect = { x: number; y: number; w: number; h: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (e0: number, e1: number, v: number) => {
  const t = clamp((v - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Wires the shared particle field to the landing page: measures DOM anchors, runs the mark's
 * pointer scatter and intro, plays the director's timeline, fades the DOM layers in step,
 * and adapts quality.
 */
export class LandingController {
  private field: ParticleRenderer | null = null;
  private governor = new QualityGovernor(QUALITY_TIERS.length - 1);
  private director: StageDirector;
  private reduced: boolean;
  private raf = 0;
  private last = 0;
  private flow = 0;
  private dustTime = 0;
  private swayClock = 0;
  private spin = 0;
  private cascadeClock = 14;
  private outlineTime = 0;
  private introClock = 0;
  private surge = 0;
  private stirring = 0;
  private stirEnergy = 0;
  private kick: StirInput["kick"] = null;
  private pointer = { x: -9999, y: -9999, inside: false, fresh: true };
  private brush = { x: 0, y: 0, vx: 0, vy: 0 };
  private look = { x: 0, y: 0, vx: 0, vy: 0 };
  private camera = 0;
  private dirty = true;
  private wasVisible = true;
  private pendingTier: number | null = null;
  private layout: BranchNetworkLayout | null = null;
  private mark: DocRect = { x: 0, y: 0, w: 0, h: 0 };
  private net: DocRect = { x: 0, y: 0, w: 0, h: 0 };
  private stageRect: DocRect = { x: 0, y: 0, w: 0, h: 0 };
  private heroBottom = 0;
  private networkTop = 0;
  private activeNode = -1;
  private activeLink: [number, number] = [-1, -1];
  private pulse = 0;
  private heroOpacity = -1;
  private dashOpacity = -1;
  private galleryKey = "";
  private galleryPending = "";
  private galleryGen = 0;
  private galleryTime = 0;
  private galleryStamp = 0;
  private alive = true;
  private ro: ResizeObserver;

  constructor(private readonly el: LandingElements, private readonly onPhaseChange: (p: StagePhase) => void) {
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (this.reduced) this.introClock = 1;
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
    window.addEventListener("pointerup", this.onPointerUp, { passive: true });
    window.addEventListener("pointerout", this.onPointerOut, { passive: true });
    window.addEventListener("blur", this.onPointerLeave);
    document.addEventListener("visibilitychange", this.onVisibility);
    el.canvas.addEventListener("webglcontextlost", this.onContextLost);
    el.canvas.addEventListener("webglcontextrestored", this.onContextRestored);
    this.wake();
  }

  dispose() {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    this.director.detach();
    this.ro.disconnect();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("scroll", this.onScroll);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointerout", this.onPointerOut);
    window.removeEventListener("blur", this.onPointerLeave);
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
    this.net = this.toDoc(e.networkStage.getBoundingClientRect());
    this.stageRect = this.toDoc(e.stage.getBoundingClientRect());
    const hero = this.toDoc(e.hero.getBoundingClientRect());
    this.heroBottom = hero.y + hero.h;
    this.networkTop = Math.round(this.toDoc(e.network.getBoundingClientRect()).y);
    this.field?.resize(window.innerWidth, window.innerHeight);
    this.dirty = true;
    this.queueGallery();
  }

  /**
   * Rasterises the hero wall once and hands it to the particle canvas. Until that finishes the DOM
   * wall keeps drawing, so a failed or pending snapshot never leaves the hero blank.
   */
  private queueGallery() {
    const root = this.el.stage.querySelector<HTMLElement>(".ls-gallery-3d");
    const field = this.field;
    if (!root || !(field instanceof WebGLParticleField)) return;
    if (root.clientWidth < 8 || root.clientHeight < 8) return;
    const key = `${root.clientWidth}x${root.clientHeight}@${Math.round((window.devicePixelRatio || 1) * 100)}`;
    if (key === this.galleryKey || key === this.galleryPending) return;
    const gen = ++this.galleryGen;
    this.galleryPending = key;
    delete root.dataset.webgl;
    field.setGallery(null);
    const scale = Math.min(2, window.devicePixelRatio || 1);
    loadGallerySpec(root, scale)
      .then((spec) => {
        if (!this.alive || gen !== this.galleryGen) return;
        this.galleryPending = "";
        this.galleryKey = key;
        if (!spec) {
          console.warn("landing gallery: snapshot had no rows");
          return;
        }
        field.setGallery(spec);
        this.galleryTime = 0;
        this.galleryStamp = performance.now();
        this.wake();
      })
      .catch((err: unknown) => {
        if (!this.alive || gen !== this.galleryGen) return;
        this.galleryPending = "";
        this.galleryKey = key;
        console.warn("landing gallery: keeping the DOM wall", err);
      });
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
    const directorBusy = this.director.tick(now);
    if (!field) {
      this.writeDomFades(this.director.t);
      if (directorBusy) this.raf = requestAnimationFrame(this.frame);
      return;
    }
    const rawMs = now - this.last;
    const dt = Math.min(0.04, Math.max(1 / 240, rawMs / 1000));
    this.last = now;

    if (!this.galleryKey && !this.galleryPending) this.queueGallery();

    const phase = this.director.phase;
    const t = this.director.t;
    const animatedField = field instanceof WebGLParticleField;
    const motion = this.reduced || !animatedField ? 0 : 1;

    const scroll = window.scrollY + this.camera;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const stageTop = this.stageRect.y - scroll;
    const visible = stageTop + this.stageRect.h > -40 && stageTop < vh + 40;

    this.writeDomFades(t);

    if (!visible && !directorBusy) {
      if (this.wasVisible) field.clear();
      this.wasVisible = false;
      return;
    }
    this.wasVisible = true;

    if (motion) {
      this.introClock = Math.min(1, this.introClock + dt / INTRO_SECONDS);
      this.dustTime += dt * DUST_SPEED * (1 + this.surge * 0.4);
      this.swayClock += dt * DUST_SPEED;
      this.outlineTime += dt;
      this.cascadeClock += dt;
      this.flow += dt;
      if (phase === "hero") this.spin += dt * SPIN_RAD_PER_SEC;
    }
    this.surge *= Math.exp(-dt / 0.65);

    const radius = Math.min(this.mark.w, this.mark.h) * 0.5;
    const centerX = this.mark.x + this.mark.w / 2;
    const centerY = this.mark.y + this.mark.h / 2 - scroll;
    const presence = smooth(0, 0.4, this.introClock);

    // Pointer brush in logo space, as in the original: scatter follows velocity, eases back after.
    const strength = motion && field.canStir && t < 0.05 && phase === "hero" ? HOVER_STRENGTH : 0;
    const hitR = Math.max(radius, 30);
    const px = this.pointer.x - centerX;
    const py = centerY - this.pointer.y;
    const nearActive = Math.hypot(px / hitR, py / hitR) <= 1.65;
    const bx = px / Math.max(radius, 1);
    const by = py / Math.max(radius, 1);
    if (Math.hypot(bx - this.brush.x, by - this.brush.y) > 0.55) this.pointer.fresh = true;
    if (this.pointer.fresh) {
      this.brush = { x: bx, y: by, vx: 0, vy: 0 };
      this.pointer.fresh = false;
    }
    const follow = 1 - Math.exp(-dt / 0.06);
    this.brush.vx += ((bx - this.brush.x) / dt - this.brush.vx) * follow;
    this.brush.vy += ((by - this.brush.y) / dt - this.brush.vy) * follow;
    this.brush.x = bx;
    this.brush.y = by;
    const brushSpeed = Math.hypot(this.brush.vx, this.brush.vy);
    const cap = brushSpeed > 2.6 ? 2.6 / brushSpeed : 1;
    const inLogo = Math.exp(-Math.max(0, Math.hypot(bx, by) - 1.02) * 2.2);
    const brushPower = this.pointer.inside && nearActive ? strength * inLogo * presence : 0;
    this.stirEnergy = this.stirEnergy * Math.exp(-dt / 0.62) + brushPower * Math.min(brushSpeed, 2.6) * dt;

    const gaze = this.pointer.inside && nearActive ? strength * presence : 0;
    const lookX = clamp(bx, -1.2, 1.2) * gaze;
    const lookY = clamp(by, -1.2, 1.2) * gaze;
    this.look.vx += (40 * (lookX - this.look.x) - 11 * this.look.vx) * dt;
    this.look.vy += (40 * (lookY - this.look.y) - 11 * this.look.vy) * dt;
    this.look.x += this.look.vx * dt;
    this.look.y += this.look.vy * dt;
    const turnScale = 1 - smooth(0, 0.12, t);

    this.pulse *= Math.exp(-dt / 0.6);

    const frame: FieldFrame = {
      width: vw,
      height: vh,
      centerX,
      centerY,
      radius,
      spin: this.spin,
      turnX: (SWAY * 0.34 * Math.sin(this.swayClock * 0.23) + this.look.x * 0.135) * turnScale * motion,
      turnY: (SWAY * 0.1 * Math.sin(this.swayClock * 0.17 + 1.3) - this.look.y * 0.085) * turnScale * motion,
      lagStrength: motion ? smooth(0.55, 1, this.introClock) * (1 - smooth(0, 0.12, t)) : 0,
      dustTime: this.dustTime,
      reveal: this.introClock,
      cascadeTime: this.cascadeClock,
      cascadePresence: motion ? smooth(0.42, 0.96, this.introClock) : 0,
      heroBottom: this.heroBottom - scroll,
      isMobile: vw < 1024,
      netX: this.net.x,
      netY: this.net.y - scroll,
      t,
      flow: this.flow,
      motion,
      activeNode: this.activeNode,
      activeLinkA: this.activeLink[0],
      activeLinkB: this.activeLink[1],
      pulse: this.pulse,
      outlineTime: this.outlineTime,
      crossfade: this.reduced || !animatedField,
    };

    if (this.stirEnergy > 0.002 || this.kick) this.stirring = SETTLE_SECONDS;
    let stirred = false;
    if (field.canStir && this.stirring > 0 && t < 0.14) {
      field.stir(frame, {
        dt,
        brushX: this.brush.x,
        brushY: this.brush.y,
        brushVX: this.brush.vx * cap,
        brushVY: this.brush.vy * cap,
        power: brushPower,
        kick: this.kick,
      });
      this.stirring -= dt;
      stirred = this.stirring > 0;
      if (!stirred) {
        this.stirring = 0;
        field.resetStir();
      }
    }
    this.kick = null;

    const galleryField = field instanceof WebGLParticleField && field.galleryReady ? field : null;
    let galleryFrame: Parameters<WebGLParticleField["drawGallery"]>[0] | null = null;
    if (galleryField) {
      const now = performance.now();
      const playing = motion === 1 && phase === "hero" && !this.reduced;
      if (this.galleryStamp > 0 && playing) this.galleryTime += (now - this.galleryStamp) / 1000;
      this.galleryStamp = now;
      const wall = this.el.stage.querySelector<HTMLElement>(".ls-gallery-3d");
      const rect = wall?.getBoundingClientRect();
      const alpha = this.heroOpacity < 0 ? 1 : this.heroOpacity;
      if (wall && rect && alpha > 0.004 && rect.bottom > 0 && rect.top < vh) {
        if (!wall.dataset.webgl) wall.dataset.webgl = "1";
        galleryFrame = {
          x: rect.left,
          y: rect.top,
          viewportW: vw,
          viewportH: vh,
          dpr: galleryField.dpr,
          clock: this.galleryTime,
          alpha,
          reduced: this.reduced,
        };
      }
    }
    field.render(frame, stirred, galleryFrame && galleryField ? () => galleryField.drawGallery(galleryFrame!) : undefined);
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

    const settling = this.pulse > 0.002 || stirred;
    if (motion || directorBusy || settling || this.dirty) {
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  private writeDomFades(t: number) {
    const hero = Math.max(0, Math.min(1, 1 - t / 0.1));
    if (Math.abs(hero - this.heroOpacity) > 0.001) {
      this.heroOpacity = hero;
      const s = this.el.heroContent.style;
      s.opacity = hero >= 1 ? "" : hero.toFixed(3);
      s.transform = hero >= 1 || this.reduced ? "" : `translate3d(0, ${(-(1 - hero) * 24).toFixed(2)}px, 0)`;
    }
    const dash = Math.max(0, Math.min(1, (t - 0.86) / 0.14));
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
    this.pointer.inside = e.clientX >= 0 && e.clientY >= 0 && e.clientX <= window.innerWidth && e.clientY <= window.innerHeight;
    if (this.director.phase === "hero" && !this.raf) this.wake();
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.reduced || this.director.phase !== "hero" || this.director.t >= 0.05) return;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.pointer.inside = true;
    const radius = Math.max(Math.min(this.mark.w, this.mark.h) * 0.5, 30);
    const kx = (e.clientX - (this.mark.x + this.mark.w / 2)) / radius;
    const ky = (this.mark.y + this.mark.h / 2 - window.scrollY - e.clientY) / radius;
    if (Math.hypot(kx, ky) > 1.2) return;
    this.kick = { x: kx, y: ky, strength: HOVER_STRENGTH * 0.78 };
    this.surge = Math.max(this.surge, HOVER_STRENGTH * 0.58);
    this.wake();
  };

  private onPointerLeave = () => {
    this.pointer.inside = false;
    this.pointer.fresh = true;
    this.wake();
  };

  private onPointerOut = (e: PointerEvent) => {
    if (!e.relatedTarget) this.onPointerLeave();
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === "touch") this.onPointerLeave();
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
