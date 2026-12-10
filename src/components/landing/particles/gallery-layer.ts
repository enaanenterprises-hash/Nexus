/**
 * The hero's 3D extension wall, drawn inside the particle canvas: each row's card strip is a
 * pre-rasterised texture on one quad, projected through the same CSS perspective and rotation as
 * the DOM version, so a frame costs five textured quads instead of a stack of composited layers.
 * The wall's fades are applied per pixel with the same gradient stops as its CSS overlays.
 */

export interface GalleryRowSpec {
  canvas: HTMLCanvasElement;
  /** Row-set rect in the rotated column's local CSS px; `top` includes the trace padding. */
  left: number;
  top: number;
  setW: number;
  setH: number;
  dir: "left" | "right";
  duration: number;
  delay: number;
}

export interface GalleryTraceSpec {
  row: number;
  /** Trace box in row-set local px (y relative to the row-set's padded top). */
  x: number;
  y: number;
  w: number;
  delay: number;
}

export interface GallerySpec {
  matrix: Float32Array;
  width: number;
  height: number;
  mobile: boolean;
  rows: GalleryRowSpec[];
  traces: GalleryTraceSpec[];
}

export interface GalleryFrame {
  x: number;
  y: number;
  viewportW: number;
  viewportH: number;
  dpr: number;
  clock: number;
  alpha: number;
  /** Reduced motion: rows hold their start pose and the gold traces stay off. */
  reduced: boolean;
}

const vertex = /* glsl */ `#version 300 es
in vec2 aCorner;
uniform mat4 uM;
uniform vec4 uRect;
uniform vec4 uUv;
uniform vec2 uWall;
uniform vec2 uViewport;
out vec2 vUv;
void main() {
  vec2 local = mix(uRect.xy, uRect.zw, aCorner);
  vUv = mix(uUv.xy, uUv.zw, aCorner);
  vec4 s = uM * vec4(local, 0.0, 1.0);
  vec2 vp = uWall + s.xy / s.w;
  vec2 ndc = vec2(vp.x / uViewport.x * 2.0 - 1.0, 1.0 - vp.y / uViewport.y * 2.0);
  gl_Position = vec4(ndc * s.w, 0.0, s.w);
}
`;

const fragment = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform int uMode;
uniform vec4 uWallRect;
uniform float uDpr;
uniform float uCanvasH;
uniform float uMobile;
uniform float uAlpha;
uniform vec3 uPulse;
out vec4 outColor;

const vec3 BG = vec3(17.0, 16.0, 15.0) / 255.0;
const vec3 GOLD = vec3(255.0, 214.0, 140.0) / 255.0;

float lin(float x, float x0, float a0, float x1, float a1) {
  return mix(a0, a1, clamp((x - x0) / (x1 - x0), 0.0, 1.0));
}

// From the bottom of a band of the given height fraction: stops for the lower fades.
float lower46(float yb) {
  if (yb >= 1.0) return 0.0;
  if (yb < 0.22) return 1.0;
  if (yb < 0.5) return lin(yb, 0.22, 1.0, 0.5, 0.86);
  if (yb < 0.76) return lin(yb, 0.5, 0.86, 0.76, 0.36);
  return lin(yb, 0.76, 0.36, 1.0, 0.0);
}

float fadeKeep(vec2 local, vec2 rel) {
  if (uMobile < 0.5) {
    float x = rel.x;
    float right = x < 0.6 ? lin(x, 0.0, 0.0, 0.6, 0.04) : x < 0.8 ? lin(x, 0.6, 0.04, 0.8, 0.5) : x < 0.94 ? lin(x, 0.8, 0.5, 0.94, 1.0) : 1.0;
    float lower = lower46((1.0 - rel.y) / 0.46);
    return (1.0 - right) * (1.0 - lower) * (1.0 - lower);
  }
  float t40 = local.y / 40.0;
  float feather = t40 < 0.5 ? lin(t40, 0.0, 1.0, 0.5, 0.45) : t40 < 1.0 ? lin(t40, 0.5, 0.45, 1.0, 0.0) : 0.0;
  float t96 = local.y / 96.0;
  float top96 = t96 < 0.4 ? 1.0 : t96 < 0.7 ? lin(t96, 0.4, 1.0, 0.7, 0.7) : t96 < 1.0 ? lin(t96, 0.7, 0.7, 1.0, 0.0) : 0.0;
  float y64 = (1.0 - rel.y) / 0.64;
  float low64 = y64 >= 1.0 ? 0.0 : y64 < 0.38 ? 1.0 : y64 < 0.58 ? lin(y64, 0.38, 1.0, 0.58, 0.92) : y64 < 0.78 ? lin(y64, 0.58, 0.92, 0.78, 0.48) : lin(y64, 0.78, 0.48, 1.0, 0.0);
  float y70 = (1.0 - rel.y) / 0.7;
  float low70 = y70 >= 1.0 ? 0.0 : y70 < 0.4 ? 1.0 : y70 < 0.6 ? lin(y70, 0.4, 1.0, 0.6, 0.9) : y70 < 0.8 ? lin(y70, 0.6, 0.9, 0.8, 0.45) : lin(y70, 0.8, 0.45, 1.0, 0.0);
  return (1.0 - feather) * (1.0 - top96) * (1.0 - low64) * (1.0 - low70);
}

void main() {
  vec2 vp = vec2(gl_FragCoord.x, uCanvasH - gl_FragCoord.y) / uDpr;
  vec2 local = vp - uWallRect.xy;
  float keep = fadeKeep(local, local / uWallRect.zw);
  if (uMode == 0) {
    vec4 t = texture(uTex, vUv);
    vec3 c = mix(BG, t.rgb, t.a);
    c = BG + (c - BG) * keep;
    outColor = vec4(c * uAlpha, uAlpha);
  } else {
    float a = 0.95 * clamp(1.0 - abs(vUv.x - uPulse.x) / uPulse.y, 0.0, 1.0) * uPulse.z * uAlpha;
    vec3 g = BG + (GOLD - BG) * keep;
    outColor = vec4(g * a, a);
  }
}
`;

/** CSS cubic-bezier(x1, y1, x2, y2) easing, solved for x by Newton iteration. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  return (x: number) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = ((ax * t + bx) * t + cx) * t - x;
      const d = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(err) < 1e-5 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    t = Math.min(1, Math.max(0, t));
    return ((ay * t + by) * t + cy) * t;
  };
}

const traceEase = cubicBezier(0.45, 0, 0.25, 1);
const TRACE_PERIOD = 4.8;

/** Matches the `ls-trace` keyframes: travel across in the first 55%, fade in over 10%, out by 62%. */
function tracePulse(seconds: number) {
  const p = (((seconds % TRACE_PERIOD) + TRACE_PERIOD) % TRACE_PERIOD) / TRACE_PERIOD;
  const shift = p < 0.55 ? -0.58 + 1.16 * traceEase(p / 0.55) : 0.58;
  const opacity = p < 0.1 ? traceEase(p / 0.1) : p < 0.55 ? 1 : p < 0.62 ? 1 - traceEase((p - 0.55) / 0.07) : 0;
  return { center: 0.5 + shift, opacity };
}

export class GalleryLayer {
  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private textures: WebGLTexture[] = [];
  private spec: GallerySpec | null = null;
  private loc = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: WebGL2RenderingContext) {
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "gallery shader");
      return sh;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "gallery link");
    this.program = program;
    this.vbo = gl.createBuffer()!;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "aCorner");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  get ready() {
    return this.spec !== null;
  }

  private u(name: string) {
    if (!this.loc.has(name)) this.loc.set(name, this.gl.getUniformLocation(this.program, name));
    return this.loc.get(name) ?? null;
  }

  setSpec(spec: GallerySpec | null) {
    const gl = this.gl;
    this.textures.forEach((t) => gl.deleteTexture(t));
    this.textures = [];
    this.spec = spec;
    if (!spec) return;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const row of spec.rows) {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, row.canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.textures.push(tex);
    }
  }

  private offset(row: GalleryRowSpec, clock: number) {
    const p = (((clock + row.delay) / row.duration) % 1 + 1) % 1;
    return row.dir === "left" ? -p * row.setW : -(1 - p) * row.setW;
  }

  render(f: GalleryFrame) {
    const spec = this.spec;
    if (!spec || f.alpha <= 0.001) return;
    const gl = this.gl;
    const canvasH = gl.drawingBufferHeight;
    const x0 = Math.max(0, Math.floor(f.x * f.dpr));
    const x1 = Math.min(gl.drawingBufferWidth, Math.ceil((f.x + spec.width) * f.dpr));
    const yTop = f.y * f.dpr;
    const yBottom = (f.y + spec.height) * f.dpr;
    const sy0 = Math.max(0, Math.floor(canvasH - yBottom));
    const sy1 = Math.min(canvasH, Math.ceil(canvasH - yTop));
    if (x1 <= x0 || sy1 <= sy0) return;

    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x0, sy0, x1 - x0, sy1 - sy0);
    gl.enable(gl.BLEND);
    // Premultiplied source-over: row textures first, gold traces on top of them.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.uniformMatrix4fv(this.u("uM"), false, spec.matrix);
    gl.uniform2f(this.u("uWall"), f.x, f.y);
    gl.uniform2f(this.u("uViewport"), f.viewportW, f.viewportH);
    gl.uniform4f(this.u("uWallRect"), f.x, f.y, spec.width, spec.height);
    gl.uniform1f(this.u("uDpr"), f.dpr);
    gl.uniform1f(this.u("uCanvasH"), canvasH);
    gl.uniform1f(this.u("uMobile"), spec.mobile ? 1 : 0);
    gl.uniform1f(this.u("uAlpha"), f.alpha);
    gl.uniform1i(this.u("uTex"), 0);
    gl.activeTexture(gl.TEXTURE0);

    gl.uniform1i(this.u("uMode"), 0);
    spec.rows.forEach((row, i) => {
      const tx = f.reduced ? 0 : this.offset(row, f.clock);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i]!);
      gl.uniform4f(this.u("uRect"), row.left + tx, row.top, row.left + tx + row.setW * 3, row.top + row.setH);
      gl.uniform4f(this.u("uUv"), 0, 0, 3, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });

    if (!f.reduced) {
      gl.uniform1i(this.u("uMode"), 1);
      gl.uniform4f(this.u("uUv"), 0, 0, 1, 1);
      for (const trace of spec.traces) {
        const pulse = tracePulse(f.clock + trace.delay);
        if (pulse.opacity <= 0.002) continue;
        const row = spec.rows[trace.row]!;
        const tx = this.offset(row, f.clock);
        gl.uniform3f(this.u("uPulse"), pulse.center, 0.08, pulse.opacity);
        for (let copy = 0; copy < 3; copy++) {
          const px = row.left + tx + copy * row.setW + trace.x + 1;
          const py = row.top + trace.y;
          gl.uniform4f(this.u("uRect"), px, py, px + trace.w - 2, py + 1);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
    }
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
  }

  dispose() {
    const gl = this.gl;
    this.textures.forEach((t) => gl.deleteTexture(t));
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}
