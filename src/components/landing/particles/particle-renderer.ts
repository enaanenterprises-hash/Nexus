import type { BranchNetworkLayout } from "@/components/dashboard/network-topology";
import {
  FLOATS_PER_PARTICLE,
  buildFlakes,
  buildLogoPose,
  buildNetworkTargets,
  writeLogoPose,
  writeNetworkPose,
  type LogoPose,
} from "./poses";
import { GalleryLayer, type GalleryFrame, type GallerySpec } from "./gallery-layer";
import {
  DISP_MAP_SIZE,
  HERO_FLAKES,
  STATE_WIDTH,
  compositeFragment,
  dispMapFragment,
  dispMapVertex,
  outlineFragment,
  particleFragment,
  particleVertex,
  passVertex,
  stirFragment,
} from "./particle-shaders";

export interface FieldFrame {
  width: number;
  height: number;
  /** Anchor centre and radius of the mark, CSS px in viewport space. */
  centerX: number;
  centerY: number;
  radius: number;
  spin: number;
  turnX: number;
  turnY: number;
  lagStrength: number;
  dustTime: number;
  reveal: number;
  cascadeTime: number;
  cascadePresence: number;
  heroBottom: number;
  isMobile: boolean;
  netX: number;
  netY: number;
  t: number;
  flow: number;
  motion: number;
  activeNode: number;
  activeLinkA: number;
  activeLinkB: number;
  pulse: number;
  outlineTime: number;
  /** Reduced motion and the Canvas2D fallback: still poses crossfaded by t. */
  crossfade: boolean;
}

export interface StirInput {
  dt: number;
  brushX: number;
  brushY: number;
  brushVX: number;
  brushVY: number;
  power: number;
  kick: { x: number; y: number; strength: number } | null;
}

/** Fractions of the built particle budget, and the pixel-density cap that goes with each. */
export const QUALITY_TIERS: ReadonlyArray<{ share: number; dprCap: number }> = [
  { share: 1, dprCap: 2 },
  { share: 0.72, dprCap: 1.75 },
  { share: 0.52, dprCap: 1.5 },
  { share: 0.38, dprCap: 1.25 },
];

export interface ParticleRenderer {
  readonly maxCount: number;
  readonly activeCount: number;
  readonly tier: number;
  readonly dpr: number;
  readonly canStir: boolean;
  setNetwork(layout: BranchNetworkLayout): void;
  setTier(tier: number): void;
  resize(width: number, height: number): void;
  stir(frame: FieldFrame, input: StirInput): void;
  resetStir(): void;
  render(frame: FieldFrame, stirred: boolean, underlay?: () => void): void;
  clear(): void;
  dispose(): void;
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const mix3 = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i]! - v) * t);

function silverPalette(tint = "#c4c6ce") {
  const base = hexRgb(tint);
  const platinum = [0.985, 0.99, 1.0];
  const slate = [0.08, 0.084, 0.096];
  const tones = [mix3(base, slate, 0.36), mix3(base, slate, 0.16), base, mix3(base, platinum, 0.56), mix3(base, platinum, 0.92)];
  return {
    tones: tones.flat(),
    rim: mix3(base, [0.82, 0.83, 0.87], 0.35),
    rimHot: platinum,
    rimDeep: mix3(base, slate, 0.58),
  };
}

function goldPalette(hex = "#ffc100") {
  const base = hexRgb(hex);
  const ivory = [1.0, 0.98, 0.88];
  const umber = [0.28, 0.14, 0.01];
  return [mix3(base, umber, 0.48), mix3(base, umber, 0.22), base, mix3(base, ivory, 0.45), mix3(base, ivory, 0.86)].flat();
}

const SILVER = silverPalette();
const GOLD = goldPalette();

const SCENE_ENCODE = 1 / 3;

function densityCompensation(maxCount: number, count: number) {
  const ratio = Math.max(1, maxCount / Math.max(1, count));
  return { size: Math.pow(ratio, 0.22), alpha: Math.pow(ratio, 0.38) };
}

function tierDpr(tier: number) {
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  return Math.max(1, Math.min(device, QUALITY_TIERS[tier]!.dprCap));
}

type Program = { program: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> };
type Target = { fb: WebGLFramebuffer; tex: WebGLTexture[]; w: number; h: number };

export class WebGLParticleField implements ParticleRenderer {
  readonly maxCount: number;
  activeCount: number;
  tier: number;
  dpr = 1;
  readonly canStir: boolean;
  private gl: WebGL2RenderingContext;
  private logo: LogoPose;
  private data: Float32Array;
  private particleVao: WebGLVertexArrayObject;
  private particleVbo: WebGLBuffer;
  private quadVao: WebGLVertexArrayObject;
  private buffers: WebGLBuffer[] = [];
  private homeTex: WebGLTexture;
  private seedTex: WebGLTexture;
  private blank: WebGLTexture;
  private particleProg: Program;
  private compositeProg: Program;
  private stirProg: Program | null = null;
  private dispProg: Program | null = null;
  private outlineProg: Program | null = null;
  private scene: Target | null = null;
  private stateRead: Target | null = null;
  private stateWrite: Target | null = null;
  private dispTarget: Target | null = null;
  private floatTargets: boolean;
  private encode: number;
  private width = 1;
  private height = 1;
  private gallery: GalleryLayer | null = null;

  static create(canvas: HTMLCanvasElement, maxCount: number, tier: number): WebGLParticleField | null {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl || gl.isContextLost()) return null;
    try {
      return new WebGLParticleField(gl, maxCount, tier);
    } catch {
      return null;
    }
  }

  private constructor(gl: WebGL2RenderingContext, maxCount: number, tier: number) {
    this.gl = gl;
    this.maxCount = maxCount;
    this.tier = tier;
    this.activeCount = Math.round(maxCount * QUALITY_TIERS[tier]!.share);
    this.floatTargets = Boolean(gl.getExtension("EXT_color_buffer_float"));
    this.encode = SCENE_ENCODE;
    this.canStir = this.floatTargets;

    this.particleProg = this.program(particleVertex, particleFragment);
    this.compositeProg = this.program(passVertex, compositeFragment);
    if (this.canStir) {
      this.stirProg = this.program(passVertex, stirFragment);
      this.dispProg = this.program(dispMapVertex, dispMapFragment);
      this.outlineProg = this.program(passVertex, outlineFragment);
    }

    this.logo = buildLogoPose(maxCount);
    this.data = new Float32Array(maxCount * FLOATS_PER_PARTICLE);
    writeLogoPose(this.data, this.logo);

    this.homeTex = this.dataTexture(this.logo.home, this.logo.rows);
    this.seedTex = this.dataTexture(this.logo.seed, this.logo.rows);
    this.blank = this.dataTexture(new Float32Array(4), 1, 1);

    this.particleVbo = gl.createBuffer()!;
    this.particleVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    const stride = FLOATS_PER_PARTICLE * 4;
    gl.bufferData(gl.ARRAY_BUFFER, (HERO_FLAKES + maxCount) * stride, gl.STATIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buildFlakes());
    gl.bufferSubData(gl.ARRAY_BUFFER, HERO_FLAKES * stride, this.data);
    ["aCurveA", "aCurveB", "aMeta", "aMeta2"].forEach((name, i) => {
      const at = gl.getAttribLocation(this.particleProg.program, name);
      if (at < 0) return;
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, stride, (i + 1) * 16);
    });

    const quadVbo = gl.createBuffer()!;
    this.buffers.push(quadVbo);
    this.quadVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    for (const p of [this.compositeProg, this.stirProg, this.outlineProg]) {
      if (!p) continue;
      const at = gl.getAttribLocation(p.program, "position");
      if (at >= 0) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      }
    }
    gl.bindVertexArray(null);

    if (this.canStir) {
      this.stateRead = this.target(STATE_WIDTH, this.logo.rows, 2, gl.RGBA16F, gl.HALF_FLOAT, gl.NEAREST);
      this.stateWrite = this.target(STATE_WIDTH, this.logo.rows, 2, gl.RGBA16F, gl.HALF_FLOAT, gl.NEAREST);
      this.dispTarget = this.target(DISP_MAP_SIZE, DISP_MAP_SIZE, 1, gl.RGBA16F, gl.HALF_FLOAT, gl.LINEAR);
      this.resetStir();
    }

    gl.disable(gl.DEPTH_TEST);
    this.dpr = tierDpr(tier);
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
      return sh;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
    return { program, loc: new Map() };
  }

  private u(p: Program, name: string) {
    if (!p.loc.has(name)) p.loc.set(name, this.gl.getUniformLocation(p.program, name));
    return p.loc.get(name) ?? null;
  }

  private dataTexture(data: Float32Array, rows: number, width = STATE_WIDTH) {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, rows, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private target(w: number, h: number, count: number, internal: number, type: number, filter: number): Target {
    const gl = this.gl;
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const tex: WebGLTexture[] = [];
    for (let i = 0; i < count; i++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      tex.push(t);
    }
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, w, h };
  }

  /**
   * Light accumulates in RGB10_A2 scaled by SCENE_ENCODE: 10-bit steps of 0.0029 are finer than
   * the 8-bit output, the range reaches 3.0 where the tone curve has already saturated, and
   * fixed-point blending stays on the fast path where half-float blending is slow. Falls back
   * to half float, then 8-bit, if the format is not renderable.
   */
  private sceneTarget(w: number, h: number): Target {
    const gl = this.gl;
    const formats: Array<[number, number, number]> = [
      [gl.RGB10_A2, gl.UNSIGNED_INT_2_10_10_10_REV, SCENE_ENCODE],
      ...(this.floatTargets ? ([[gl.RGBA16F, gl.HALF_FLOAT, 1]] as Array<[number, number, number]>) : []),
      [gl.RGBA8, gl.UNSIGNED_BYTE, 0.25],
    ];
    for (const [internal, type, encode] of formats) {
      const t = this.target(w, h, 1, internal, type, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (ok) {
        this.encode = encode;
        return t;
      }
      this.freeTarget(t);
    }
    throw new Error("No renderable scene format");
  }

  private freeTarget(t: Target | null) {
    if (!t) return;
    this.gl.deleteFramebuffer(t.fb);
    t.tex.forEach((x) => this.gl.deleteTexture(x));
  }

  private bindTarget(t: Target | null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight);
  }

  setNetwork(layout: BranchNetworkLayout) {
    writeNetworkPose(this.data, this.logo, buildNetworkTargets(layout, this.maxCount));
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, HERO_FLAKES * FLOATS_PER_PARTICLE * 4, this.data);
  }

  setTier(tier: number) {
    const next = Math.max(0, Math.min(QUALITY_TIERS.length - 1, tier));
    if (next === this.tier) return;
    this.tier = next;
    this.activeCount = Math.round(this.maxCount * QUALITY_TIERS[next]!.share);
    this.dpr = tierDpr(next);
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    const w = Math.round(this.width * this.dpr);
    const h = Math.round(this.height * this.dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (!this.scene || this.scene.w !== w || this.scene.h !== h) {
      this.freeTarget(this.scene);
      this.scene = this.sceneTarget(w, h);
    }
  }

  private setDust(p: Program, f: FieldFrame) {
    const gl = this.gl;
    gl.uniform1f(this.u(p, "uDustTime"), f.dustTime);
    gl.uniform2f(this.u(p, "uTurn"), f.turnX, f.turnY);
    gl.uniform1f(this.u(p, "uSpin"), f.spin);
    gl.uniform1f(this.u(p, "uLagStrength"), f.lagStrength);
  }

  private bindTex(p: Program, name: string, unit: number, tex: WebGLTexture) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.u(p, name), unit);
  }

  resetStir() {
    if (!this.stirProg || !this.stateRead || !this.stateWrite) return;
    const gl = this.gl;
    for (const t of [this.stateRead, this.stateWrite]) {
      this.bindTarget(t);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    this.bindTarget(null);
  }

  stir(f: FieldFrame, input: StirInput) {
    const p = this.stirProg;
    if (!p || !this.stateRead || !this.stateWrite) return;
    const gl = this.gl;
    gl.disable(gl.BLEND);
    this.bindTarget(this.stateWrite);
    gl.useProgram(p.program);
    this.setDust(p, f);
    this.bindTex(p, "tHome", 0, this.homeTex);
    this.bindTex(p, "tSeed", 1, this.seedTex);
    this.bindTex(p, "tOffset", 2, this.stateRead.tex[0]!);
    this.bindTex(p, "tVelocity", 3, this.stateRead.tex[1]!);
    gl.uniform1f(this.u(p, "uDt"), Math.min(input.dt, 1 / 30));
    gl.uniform1f(this.u(p, "uReset"), 0);
    gl.uniform1f(this.u(p, "uLogoCount"), this.activeCount);
    gl.uniform4f(this.u(p, "uBrush"), input.brushX, input.brushY, input.brushVX, input.brushVY);
    gl.uniform1f(this.u(p, "uBrushPower"), input.power);
    const k = input.kick;
    gl.uniform4f(this.u(p, "uKick"), k ? k.x : 0, k ? k.y : 0, k ? k.strength : 0, 0);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const swap = this.stateRead;
    this.stateRead = this.stateWrite;
    this.stateWrite = swap;
    this.bindTarget(null);
  }

  clear() {
    const gl = this.gl;
    this.bindTarget(null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  get galleryReady() {
    return this.gallery?.ready ?? false;
  }

  setGallery(spec: GallerySpec | null) {
    if (!this.gallery) this.gallery = new GalleryLayer(this.gl);
    this.gallery.setSpec(spec);
  }

  /** Draws the hero wall behind the particles already on the canvas. */
  drawGallery(frame: GalleryFrame) {
    this.bindTarget(null);
    this.gallery?.render(frame);
  }

  render(f: FieldFrame, stirred: boolean, underlay?: () => void) {
    const gl = this.gl;
    const P = (globalThis as unknown as { __prof?: Record<string, number> }).__prof ?? {};
    if (!this.scene) this.resize(f.width, f.height);
    const comp = densityCompensation(this.maxCount, this.activeCount);
    const pointScale = Math.max(1.38, f.radius / 225) * comp.size;
    const offsetTex = stirred && this.stateRead ? this.stateRead.tex[0]! : this.blank;

    this.bindTarget(P.direct ? null : this.scene);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    if (stirred && this.dispProg && this.outlineProg && this.dispTarget && !f.crossfade) {
      const d = this.dispProg;
      this.bindTarget(this.dispTarget);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(d.program);
      this.bindTex(d, "tHome", 0, this.homeTex);
      this.bindTex(d, "tOffset", 1, offsetTex);
      gl.bindVertexArray(this.particleVao);
      gl.drawArrays(gl.POINTS, HERO_FLAKES, this.activeCount);

      this.bindTarget(this.scene);
      const o = this.outlineProg;
      gl.useProgram(o.program);
      this.bindTex(o, "tDispMap", 0, this.dispTarget.tex[0]!);
      gl.uniform2f(this.u(o, "uCenterGl"), f.centerX, f.height - f.centerY);
      gl.uniform1f(this.u(o, "uRadius"), f.radius);
      gl.uniform1f(this.u(o, "uDpr"), this.dpr);
      gl.uniform1f(this.u(o, "uTime"), f.outlineTime);
      gl.uniform1f(this.u(o, "uT"), f.t);
      gl.uniform1f(this.u(o, "uEncode"), this.encode);
      gl.uniform1f(this.u(o, "uSpin"), f.spin);
      gl.uniform3fv(this.u(o, "uRim"), SILVER.rim);
      gl.uniform3fv(this.u(o, "uRimHot"), SILVER.rimHot);
      gl.uniform3fv(this.u(o, "uRimDeep"), SILVER.rimDeep);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    const p = this.particleProg;
    gl.useProgram(p.program);
    this.setDust(p, f);
    this.bindTex(p, "tHome", 0, this.homeTex);
    this.bindTex(p, "tSeed", 1, this.seedTex);
    this.bindTex(p, "tOffset", 2, offsetTex);
    gl.uniform1f(this.u(p, "uStirred"), stirred ? 1 : 0);
    gl.uniform2f(this.u(p, "uViewport"), f.width, f.height);
    gl.uniform1f(this.u(p, "uDpr"), this.dpr);
    gl.uniform2f(this.u(p, "uCenter"), f.centerX, f.centerY);
    gl.uniform1f(this.u(p, "uRadius"), f.radius);
    gl.uniform2f(this.u(p, "uNetOrigin"), f.netX, f.netY);
    gl.uniform1f(this.u(p, "uT"), f.t);
    gl.uniform1f(this.u(p, "uFlow"), f.flow);
    gl.uniform1f(this.u(p, "uMotion"), f.motion);
    gl.uniform1f(this.u(p, "uReveal"), f.reveal);
    gl.uniform1f(this.u(p, "uDepth"), 0.7);
    gl.uniform1f(this.u(p, "uTwinkle"), f.motion ? 0.72 : 0);
    gl.uniform1f(this.u(p, "uPointScale"), P.tiny ? 0.2 : pointScale);
    gl.uniform1f(this.u(p, "uNoDrift"), P.nodrift ?? 0);
    gl.uniform1f(this.u(p, "uEncode"), this.encode);
    gl.uniform3fv(this.u(p, "uTones"), SILVER.tones);
    gl.uniform3fv(this.u(p, "uGoldTones"), GOLD);
    gl.uniform1f(this.u(p, "uActiveNode"), f.activeNode);
    gl.uniform2f(this.u(p, "uActiveLink"), f.activeLinkA, f.activeLinkB);
    gl.uniform1f(this.u(p, "uPulse"), f.pulse);
    gl.uniform1f(this.u(p, "uAlphaScale"), comp.alpha);
    gl.uniform1f(this.u(p, "uHeroBottom"), f.heroBottom);
    gl.uniform1f(this.u(p, "uIsMobile"), f.isMobile ? 1 : 0);
    gl.uniform1f(this.u(p, "uCascadeTime"), f.cascadeTime);
    gl.uniform1f(this.u(p, "uSpinRate"), 0.042);
    gl.uniform1f(this.u(p, "uCascadePresence"), f.cascadePresence);
    gl.uniform1f(this.u(p, "uFlakeCount"), HERO_FLAKES);
    gl.bindVertexArray(this.particleVao);
    const flakesOn = !P.noflakes && !f.crossfade && f.t < 0.2 && f.cascadePresence > 0.002;
    const draw = (pose: number, alpha: number, withFlakes: boolean) => {
      gl.uniform1i(this.u(p, "uPose"), pose);
      gl.uniform1f(this.u(p, "uPoseAlpha"), alpha);
      const count = P.count ?? this.activeCount;
      if (withFlakes) gl.drawArrays(gl.POINTS, 0, HERO_FLAKES + count);
      else gl.drawArrays(gl.POINTS, HERO_FLAKES, count);
    };
    if (P.nodraw) {
      // profiling: skip particle draw
    } else if (f.crossfade) {
      if (f.t < 0.999) draw(1, 1 - f.t, false);
      if (f.t > 0.001) draw(2, f.t, false);
    } else {
      draw(0, 1, flakesOn);
    }

    gl.disable(gl.BLEND);
    if (P.direct) return;
    // Clear, paint the hero wall, then lay the particles over it. Source-over onto a
    // cleared canvas matches the old replace composite wherever the wall did not draw.
    this.bindTarget(null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    underlay?.();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const c = this.compositeProg;
    gl.useProgram(c.program);
    this.bindTex(c, "tScene", 0, this.scene!.tex[0]!);
    gl.uniform1f(this.u(c, "uDecode"), 1 / this.encode);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    this.gallery?.dispose();
    this.gallery = null;
    [this.scene, this.stateRead, this.stateWrite, this.dispTarget].forEach((t) => this.freeTarget(t));
    [this.homeTex, this.seedTex, this.blank].forEach((t) => gl.deleteTexture(t));
    [this.particleVbo, ...this.buffers].forEach((b) => gl.deleteBuffer(b));
    [this.particleVao, this.quadVao].forEach((v) => gl.deleteVertexArray(v));
    [this.particleProg, this.compositeProg, this.stirProg, this.dispProg, this.outlineProg].forEach(
      (p) => p && gl.deleteProgram(p.program),
    );
    this.clear();
  }
}

/**
 * Canvas2D fallback for browsers without WebGL2: draws the mark and the network as still
 * frames, crossfaded by t. It renders only when the controller asks, never on a loop.
 */
export class StaticParticleField implements ParticleRenderer {
  readonly maxCount: number;
  readonly activeCount: number;
  readonly tier = QUALITY_TIERS.length - 1;
  readonly canStir = false;
  dpr = 1;
  private ctx: CanvasRenderingContext2D;
  private data: Float32Array;
  private logo: LogoPose;
  private width = 1;
  private height = 1;

  static create(canvas: HTMLCanvasElement, maxCount: number): StaticParticleField | null {
    const ctx = canvas.getContext("2d");
    return ctx ? new StaticParticleField(ctx, maxCount) : null;
  }

  private constructor(ctx: CanvasRenderingContext2D, maxCount: number) {
    this.ctx = ctx;
    this.maxCount = maxCount;
    this.activeCount = Math.min(maxCount, 9000);
    this.logo = buildLogoPose(maxCount);
    this.data = new Float32Array(maxCount * FLOATS_PER_PARTICLE);
    writeLogoPose(this.data, this.logo);
    this.dpr = Math.min(2, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
  }

  setNetwork(layout: BranchNetworkLayout) {
    writeNetworkPose(this.data, this.logo, buildNetworkTargets(layout, this.maxCount));
  }

  setTier() {}
  stir() {}
  resetStir() {}

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const canvas = this.ctx.canvas;
    canvas.width = Math.round(this.width * this.dpr);
    canvas.height = Math.round(this.height * this.dpr);
  }

  clear() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
  }

  render(f: FieldFrame) {
    const ctx = this.ctx;
    this.clear();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    const d = this.data;
    const heroA = 1 - f.t;
    const netA = f.t;
    const cos = Math.cos(-f.spin);
    const sin = Math.sin(-f.spin);
    const px = 0.066;
    const py = -0.0674;
    for (let i = 0; i < this.activeCount; i++) {
      const o = i * FLOATS_PER_PARTICLE;
      if (heroA > 0.01) {
        const dx = d[o]! - px;
        const dy = d[o + 1]! - py;
        const x = px + dx * cos - dy * sin;
        const y = py + dx * sin + dy * cos;
        const tone = Math.floor(d[o + 3]!);
        const v = Math.round(110 + tone * 34);
        ctx.fillStyle = `rgba(${v},${v},${v + 6},${0.85 * heroA})`;
        ctx.fillRect(f.centerX + x * f.radius, f.centerY - y * f.radius, 1.6, 1.6);
      }
      if (netA > 0.01) {
        const kind = d[o + 13]!;
        let x: number;
        let y: number;
        if (kind === 0 || kind === 3) {
          const u = d[o + 12]!;
          const m = 1 - u;
          x = m * m * m * d[o + 4]! + 3 * m * m * u * d[o + 8]! + 3 * m * u * u * d[o + 10]! + u * u * u * d[o + 6]!;
          y = m * m * m * d[o + 5]! + 3 * m * m * u * d[o + 9]! + 3 * m * u * u * d[o + 11]! + u * u * u * d[o + 7]!;
        } else if (kind === 4) {
          x = d[o + 4]!;
          y = d[o + 5]!;
        } else {
          x = d[o + 4]! + d[o + 8]!;
          y = d[o + 5]! + d[o + 9]!;
        }
        ctx.fillStyle = `rgba(240,184,92,${(kind === 4 ? 0.25 : 0.6) * netA})`;
        ctx.fillRect(f.netX + x, f.netY + y, 1.5, 1.5);
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  dispose() {}
}

/**
 * Steps the particle budget down when frames run long, and never back up within a visit,
 * so the look stays stable. Density compensation in the renderer keeps coverage constant.
 */
export class QualityGovernor {
  private samples: number[] = [];
  private cooldownUntil = 0;

  constructor(private readonly maxTier: number) {}

  /** Returns the tier to switch to, or null. Feed only frames that were actually animating. */
  sample(frameMs: number, now: number, tier: number): number | null {
    if (now < this.cooldownUntil || frameMs > 250) return null;
    this.samples.push(frameMs);
    if (this.samples.length < 40) return null;
    const sorted = [...this.samples].sort((a, b) => a - b);
    const p75 = sorted[Math.floor(sorted.length * 0.75)]!;
    this.samples = [];
    if (p75 > 19.5 && tier < this.maxTier) {
      this.cooldownUntil = now + 900;
      return tier + 1;
    }
    return null;
  }
}

export function initialTier(viewportWidth: number): number {
  if (typeof navigator === "undefined") return 0;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (cores <= 2 || memory <= 2) return 2;
  if (viewportWidth < 768 || cores <= 4 || memory <= 4) return 1;
  return 0;
}

export function maxParticleCount(viewportWidth: number): number {
  return viewportWidth < 768 ? 18000 : 30000;
}
