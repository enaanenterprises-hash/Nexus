export type StagePhase = "hero" | "toNetwork" | "network" | "toHero";

export interface StageMetrics {
  /** Scroll position where the hero's bottom meets the viewport's bottom (0 when the hero fits). */
  heroRest: number;
  /** Scroll position of the dashboard section's top. */
  target: number;
  viewport: number;
}

export interface StageDirectorOptions {
  forwardMs: number;
  reverseMs: number;
  reducedMotion: boolean;
  getMetrics: () => StageMetrics;
  /** Positive values move the stage content up, like scrolling down. */
  applyCamera: (px: number) => void;
  onPhase: (phase: StagePhase) => void;
  /** Elements whose focus means the visitor wants that state without the animation. */
  heroElement: HTMLElement;
  networkElement: HTMLElement;
  wake: () => void;
}

/** A gap this long between input events ends a gesture, plus any time the page spent stalled. */
const QUIET_MS = 160;
const SCROLL_KEYS_DOWN = new Set(["ArrowDown", "PageDown", " "]);
const SCROLL_KEYS_UP = new Set(["ArrowUp", "PageUp"]);
const SCROLL_KEYS_ALL = new Set(["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"]);

function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("input, textarea, select, button, a, [role='slider'], [role='listbox']"));
}

/**
 * Event time on the performance.now() clock. Late-delivered input keeps its older stamp, which is
 * what ties a backlog to its gesture; a missing stamp or one from another clock (ahead of now)
 * falls back to now.
 */
function stampOf(e: Event): number {
  const now = performance.now();
  const t = e.timeStamp;
  return t > 0 && t <= now + 1000 ? t : now;
}

function scrollInstant(y: number) {
  window.scrollTo({ top: Math.max(0, Math.round(y)), left: 0, behavior: "instant" as ScrollBehavior });
}

/**
 * Plays the hero-to-network timeline when the visitor first scrolls, holds the page while it
 * plays, and lands with a single scroll commit.
 *
 * The page is never scrolled frame by frame. While the timeline plays, `overflow: hidden` and
 * cancelled input events keep the document still and the camera moves the stage with a
 * transform. On landing, the transform is removed and the scroll position is set once, in the
 * same frame, to the place that looks identical.
 *
 * The gesture that started the transition is absorbed until its own event stream pauses for
 * 160 ms. Gaps are measured on event timestamps and widened by the longest frame stall since the
 * previous event, because input that queues behind a slow frame is coalesced into one late event
 * that would otherwise look like a fresh gesture. Trackpad momentum, a held key, or a backlog
 * delivered after the hold lifts is therefore still cancelled. A new gesture after a real pause
 * scrolls normally.
 */
export class StageDirector {
  phase: StagePhase = "hero";
  t = 0;
  private camera = 0;
  private startAt = -1;
  private startScroll = 0;
  private locked = false;
  private settledAt = 0;
  private gestureStamp = 0;
  private absorbing = false;
  private lastTickAt = 0;
  private maxStall = 0;
  private touchDown = false;
  private touchY = 0;
  private touchX = 0;
  private fadeFrom = 0;
  private fadeTo = 0;
  private fadeStart = -1;
  private prevOverflow = "";

  constructor(private readonly o: StageDirectorOptions) {}

  attach() {
    const m = this.o.getMetrics();
    const y = window.scrollY;
    if (y >= m.target - 4) this.setSettled("network");
    else this.setSettled("hero");
    window.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("touchstart", this.onTouchStart, { passive: true });
    window.addEventListener("touchmove", this.onTouchMove, { passive: false });
    window.addEventListener("touchend", this.onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", this.onTouchEnd, { passive: true });
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("scroll", this.onScroll, { passive: true });
    document.addEventListener("focusin", this.onFocusIn);
  }

  detach() {
    window.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("touchstart", this.onTouchStart);
    window.removeEventListener("touchmove", this.onTouchMove);
    window.removeEventListener("touchend", this.onTouchEnd);
    window.removeEventListener("touchcancel", this.onTouchEnd);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("scroll", this.onScroll);
    document.removeEventListener("focusin", this.onFocusIn);
    this.unlock();
    this.o.applyCamera(0);
  }

  /** Advances the timeline. Returns true while anything is still moving or held. */
  tick(now: number): boolean {
    if (this.lastTickAt > 0 && now - this.lastTickAt > 1500 && !this.locked) {
      this.absorbing = false;
      this.maxStall = 0;
    } else if (this.lastTickAt > 0) {
      this.maxStall = Math.max(this.maxStall, now - this.lastTickAt);
    }
    this.lastTickAt = now;
    const m = this.o.getMetrics();

    if (this.o.reducedMotion) {
      if (this.fadeStart >= 0) {
        const p = clamp01((now - this.fadeStart) / 240);
        this.t = this.fadeFrom + (this.fadeTo - this.fadeFrom) * p;
        if (p >= 1) this.fadeStart = -1;
      }
      return this.fadeStart >= 0;
    }

    if (this.phase === "toNetwork" || this.phase === "toHero") {
      if (this.startAt < 0) this.startAt = now;
      if (Math.abs(window.scrollY - this.startScroll) > 1) scrollInstant(this.startScroll);
      const forward = this.phase === "toNetwork";
      const p = clamp01((now - this.startAt) / (forward ? this.o.forwardMs : this.o.reverseMs));
      if (forward) {
        this.t = p;
        this.camera = (m.target - this.startScroll) * easeInOut(clamp01((p - 0.18) / 0.48));
      } else {
        this.t = 1 - p;
        this.camera = (m.heroRest - this.startScroll) * easeInOut(clamp01((p - 0.34) / 0.48));
      }
      if (p >= 1) {
        this.camera = 0;
        this.o.applyCamera(0);
        scrollInstant(forward ? m.target : m.heroRest);
        this.setSettled(forward ? "network" : "hero");
        this.settledAt = now;
        return true;
      }
      this.o.applyCamera(this.camera);
      return true;
    }

    if (this.locked) {
      const quiet = !this.touchDown && performance.now() - this.gestureStamp >= QUIET_MS + this.maxStall;
      if ((quiet && now - this.settledAt >= QUIET_MS) || !this.absorbing) {
        this.unlock();
        return this.absorbing;
      }
      return true;
    }
    return this.absorbing;
  }

  /** Programmatic trigger, used by in-page links. */
  playForward() {
    if (this.phase === "hero") this.begin("toNetwork", window.scrollY);
  }

  private setSettled(phase: "hero" | "network") {
    this.phase = phase;
    this.t = phase === "network" ? 1 : 0;
    this.startAt = -1;
    this.o.onPhase(phase);
  }

  private begin(phase: "toNetwork" | "toHero", fromScroll: number, stamp = performance.now()) {
    if (this.o.reducedMotion) return;
    this.absorbing = true;
    this.gestureStamp = stamp;
    this.maxStall = 0;
    this.settledAt = Infinity;
    this.phase = phase;
    this.startAt = -1;
    this.startScroll = fromScroll;
    this.lock();
    this.o.onPhase(phase);
    this.o.wake();
  }

  private lock() {
    if (!this.locked) {
      const html = document.documentElement;
      this.prevOverflow = html.style.overflow;
      html.style.overflow = "hidden";
      html.dataset.stageTransitioning = "true";
      this.locked = true;
    }
  }

  private unlock() {
    if (!this.locked) return;
    const html = document.documentElement;
    html.style.overflow = this.prevOverflow;
    delete html.dataset.stageTransitioning;
    this.locked = false;
  }

  private commitSilently(phase: "hero" | "network") {
    this.o.applyCamera(0);
    this.camera = 0;
    this.setSettled(phase);
    this.o.wake();
  }

  private reducedSync() {
    const m = this.o.getMetrics();
    const want = window.scrollY >= m.target - m.viewport * 0.5 ? 1 : 0;
    const phase = want ? "network" : "hero";
    if (phase !== this.phase) {
      this.phase = phase;
      this.o.onPhase(phase);
    }
    if (this.fadeTo !== want || (this.fadeStart < 0 && this.t !== want)) {
      this.fadeFrom = this.t;
      this.fadeTo = want;
      this.fadeStart = performance.now();
      this.o.wake();
    }
  }

  /** True when the event continues the gesture being absorbed; cancels it if so. */
  private absorb(e: Event, continues = false): boolean {
    if (!this.absorbing) return false;
    const stall = Math.max(this.maxStall, this.lastTickAt > 0 ? performance.now() - this.lastTickAt : 0);
    const stamp = stampOf(e);
    const inGesture = this.locked || continues || stamp - this.gestureStamp < QUIET_MS + stall;
    if (!inGesture) {
      this.absorbing = false;
      return false;
    }
    if (e.cancelable) e.preventDefault();
    this.gestureStamp = Math.max(this.gestureStamp, stamp);
    this.maxStall = 0;
    return true;
  }

  private onWheel = (e: WheelEvent) => {
    if (this.o.reducedMotion || e.ctrlKey) return;
    if (this.absorb(e)) return;
    const m = this.o.getMetrics();
    const y = window.scrollY;
    if (this.phase === "hero" && e.deltaY > 0 && y + e.deltaY > m.heroRest + 0.5) {
      e.preventDefault();
      this.begin("toNetwork", y, stampOf(e));
    } else if (this.phase === "network" && e.deltaY < 0 && y + e.deltaY < m.target - 0.5) {
      e.preventDefault();
      this.begin("toHero", y, stampOf(e));
    }
  };

  private onTouchEnd = (e: TouchEvent) => {
    this.touchDown = e.touches.length > 0;
    if (this.absorbing) this.gestureStamp = Math.max(this.gestureStamp, stampOf(e));
  };

  private onTouchStart = (e: TouchEvent) => {
    this.touchDown = true;
    if (this.absorbing && !this.locked) this.absorbing = false;
    this.touchY = e.touches[0]?.clientY ?? 0;
    this.touchX = e.touches[0]?.clientX ?? 0;
  };

  private onTouchMove = (e: TouchEvent) => {
    if (this.o.reducedMotion) return;
    if (this.absorb(e, true)) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dy = this.touchY - touch.clientY;
    const dx = this.touchX - touch.clientX;
    if (Math.abs(dy) < 10 || Math.abs(dx) > Math.abs(dy)) return;
    const m = this.o.getMetrics();
    const y = window.scrollY;
    if (this.phase === "hero" && dy > 0 && y >= m.heroRest - 1) {
      e.preventDefault();
      this.begin("toNetwork", y);
    } else if (this.phase === "network" && dy < 0 && y <= m.target + 1) {
      e.preventDefault();
      this.begin("toHero", y);
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.o.reducedMotion || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (SCROLL_KEYS_ALL.has(e.key) && this.absorb(e, e.repeat)) return;
    if (isEditable(e.target)) return;
    const m = this.o.getMetrics();
    const y = window.scrollY;
    const down = SCROLL_KEYS_DOWN.has(e.key) && !(e.key === " " && e.shiftKey);
    const up = SCROLL_KEYS_UP.has(e.key) || (e.key === " " && e.shiftKey);
    if (this.phase === "hero" && down && y >= m.heroRest - 1) {
      e.preventDefault();
      this.begin("toNetwork", y, stampOf(e));
    } else if (this.phase === "network" && up && y <= m.target + 1) {
      e.preventDefault();
      this.begin("toHero", y, stampOf(e));
    }
  };

  private onScroll = () => {
    if (this.o.reducedMotion) return this.reducedSync();
    if (this.locked) return;
    const m = this.o.getMetrics();
    const y = window.scrollY;
    if (this.absorbing) {
      const landed = this.phase === "network" ? m.target : m.heroRest;
      if (Math.abs(y - landed) > 1) scrollInstant(landed);
      return;
    }
    if (this.phase === "hero" && y > m.heroRest + 2) {
      if (y >= m.target - 4) this.commitSilently("network");
      else this.begin("toNetwork", y);
    } else if (this.phase === "network" && y < m.target - 2) {
      if (y <= m.heroRest + 2) this.commitSilently("hero");
      else this.begin("toHero", y);
    }
  };

  private onFocusIn = (e: FocusEvent) => {
    if (this.locked || !(e.target instanceof Node)) return;
    if (this.phase === "hero" && this.o.networkElement.contains(e.target)) {
      if (this.o.reducedMotion) return;
      scrollInstant(this.o.getMetrics().target);
      this.commitSilently("network");
    } else if (this.phase === "network" && this.o.heroElement.contains(e.target)) {
      if (this.o.reducedMotion) return;
      scrollInstant(this.o.getMetrics().heroRest);
      this.commitSilently("hero");
    }
  };
}
