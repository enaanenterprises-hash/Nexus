import type { BranchNetworkLayout } from "@/components/dashboard/network-topology";
import {
  FLOATS_PER_PARTICLE,
  buildLogoPose,
  buildNetworkTargets,
  writeLogoPose,
  writeNetworkPose,
  type LogoPose,
} from "./poses";
import { particleFragment, particleVertex } from "./shaders";

export interface FieldFrame {
  width: number;
  height: number;
  markX: number;
  markY: number;
  markSize: number;
  spin: number;
  netX: number;
  netY: number;
  coreX: number;
  coreY: number;
  t: number;
  time: number;
  motion: number;
  pointerX: number;
  pointerY: number;
  pointerStrength: number;
  pointerRadius: number;
  linkAX: number;
  linkAY: number;
  linkBX: number;
  linkBY: number;
  linkAlpha: number;
  activeNode: number;
  activeLinkA: number;
  activeLinkB: number;
  pulse: number;
  /** Reduced motion: draw both poses at fixed positions and crossfade between them by t. */
  crossfade: boolean;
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
  setNetwork(layout: BranchNetworkLayout): void;
  setTier(tier: number): void;
  resize(width: number, height: number): void;
  render(frame: FieldFrame): void;
  clear(): void;
  dispose(): void;
}

const UNIFORMS = [
  "uViewport", "uDpr", "uMark", "uSpin", "uNetOrigin", "uCore", "uT", "uTime", "uMotion", "uPose",
  "uPointer", "uLinkA", "uLinkB", "uLinkAlpha", "uActiveNode", "uActiveLink", "uPulse",
  "uPointSize", "uAlphaScale", "uPoseAlpha",
] as const;
type UniformName = (typeof UNIFORMS)[number];

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Particle shader failed to compile: ${log}`);
  }
  return shader;
}

function densityCompensation(maxCount: number, count: number) {
  const ratio = Math.max(1, maxCount / Math.max(1, count));
  return { size: Math.pow(ratio, 0.22), alpha: Math.pow(ratio, 0.38) };
}

function tierDpr(tier: number) {
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  return Math.max(1, Math.min(device, QUALITY_TIERS[tier]!.dprCap));
}

export class WebGLParticleField implements ParticleRenderer {
  readonly maxCount: number;
  activeCount: number;
  tier: number;
  dpr = 1;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private data: Float32Array;
  private logo: LogoPose;
  private loc: Record<UniformName, WebGLUniformLocation | null>;
  private width = 1;
  private height = 1;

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
    if (!gl) return null;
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

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, particleVertex));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, particleFragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Particle program failed to link: ${gl.getProgramInfoLog(program)}`);
    }
    this.program = program;
    this.loc = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<
      UniformName,
      WebGLUniformLocation | null
    >;

    this.logo = buildLogoPose(maxCount);
    this.data = new Float32Array(maxCount * FLOATS_PER_PARTICLE);
    writeLogoPose(this.data, this.logo);

    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.STATIC_DRAW);
    const stride = FLOATS_PER_PARTICLE * 4;
    ["aLogo", "aCurveA", "aCurveB", "aMeta", "aMeta2"].forEach((name, i) => {
      const at = gl.getAttribLocation(program, name);
      if (at < 0) return;
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, stride, i * 16);
    });
    gl.bindVertexArray(null);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.dpr = tierDpr(tier);
  }

  setNetwork(layout: BranchNetworkLayout) {
    const targets = buildNetworkTargets(layout, this.maxCount);
    writeNetworkPose(this.data, this.logo, targets);
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data);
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
    const canvas = this.gl.canvas as HTMLCanvasElement;
    const w = Math.round(this.width * this.dpr);
    const h = Math.round(this.height * this.dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  clear() {
    const gl = this.gl;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  render(f: FieldFrame) {
    const gl = this.gl;
    const L = this.loc;
    this.clear();
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    const comp = densityCompensation(this.maxCount, this.activeCount);
    gl.uniform2f(L.uViewport, f.width, f.height);
    gl.uniform1f(L.uDpr, this.dpr);
    gl.uniform3f(L.uMark, f.markX, f.markY, f.markSize);
    gl.uniform1f(L.uSpin, f.spin);
    gl.uniform2f(L.uNetOrigin, f.netX, f.netY);
    gl.uniform2f(L.uCore, f.coreX, f.coreY);
    gl.uniform1f(L.uT, f.t);
    gl.uniform1f(L.uTime, f.time);
    gl.uniform1f(L.uMotion, f.motion);
    gl.uniform4f(L.uPointer, f.pointerX, f.pointerY, f.pointerStrength, f.pointerRadius);
    gl.uniform2f(L.uLinkA, f.linkAX, f.linkAY);
    gl.uniform2f(L.uLinkB, f.linkBX, f.linkBY);
    gl.uniform1f(L.uLinkAlpha, f.linkAlpha);
    gl.uniform1f(L.uActiveNode, f.activeNode);
    gl.uniform2f(L.uActiveLink, f.activeLinkA, f.activeLinkB);
    gl.uniform1f(L.uPulse, f.pulse);
    gl.uniform1f(L.uPointSize, Math.min(2.3, Math.max(1.35, f.markSize / 280)) * comp.size);
    gl.uniform1f(L.uAlphaScale, comp.alpha);

    if (f.crossfade) {
      if (f.t < 0.999) {
        gl.uniform1i(L.uPose, 1);
        gl.uniform1f(L.uPoseAlpha, 1 - f.t);
        gl.drawArrays(gl.POINTS, 0, this.activeCount);
      }
      if (f.t > 0.001) {
        gl.uniform1i(L.uPose, 2);
        gl.uniform1f(L.uPoseAlpha, f.t);
        gl.drawArrays(gl.POINTS, 0, this.activeCount);
      }
    } else {
      gl.uniform1i(L.uPose, 0);
      gl.uniform1f(L.uPoseAlpha, 1);
      gl.drawArrays(gl.POINTS, 0, this.activeCount);
    }
    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
    this.clear();
  }
}

/**
 * Canvas2D fallback for browsers without WebGL2: draws the same two poses as still frames,
 * crossfaded by t. It renders only when the controller asks, never on a loop.
 */
export class StaticParticleField implements ParticleRenderer {
  readonly maxCount: number;
  readonly activeCount: number;
  readonly tier = QUALITY_TIERS.length - 1;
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
    const cos = Math.cos(f.spin);
    const sin = Math.sin(f.spin);
    for (let i = 0; i < this.activeCount; i++) {
      const o = i * FLOATS_PER_PARTICLE;
      if (heroA > 0.01 && d[o + 19] === 0) {
        const lx = d[o]!;
        const ly = d[o + 1]!;
        const tone = d[o + 3]!;
        const v = Math.round(118 + tone * 130);
        ctx.fillStyle = `rgba(${v},${v},${v + 4},${(0.5 + 0.5 * tone) * heroA})`;
        ctx.fillRect(f.markX + (lx * cos - ly * sin) * f.markSize, f.markY + (lx * sin + ly * cos) * f.markSize, 1.6, 1.6);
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
  return viewportWidth < 768 ? 20000 : 34000;
}
