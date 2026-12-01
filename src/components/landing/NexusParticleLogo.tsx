'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Geometry, Mesh, Program, RenderTarget, Renderer, Texture, Triangle } from 'ogl';
import { NexusMark } from './NexusLogo';
import './NexusParticleLogo.css';

export interface NexusParticleLogoProps {
  heroAnchorRef: RefObject<HTMLElement | null>;
  navSlotRef: RefObject<HTMLElement | null>;
  headerRef?: RefObject<HTMLElement | null>;
  color?: string;
  strands?: number;
  crackle?: number;
  flares?: number;
  glow?: number;
  sparks?: number;
  particleCount?: number;
  particleShape?: 'square' | 'round';
  depth?: number;
  sway?: number;
  twinkle?: number;
  haze?: number;
  speed?: number;
  dustSpeed?: number;
  interactive?: boolean;
  hoverStrength?: number;
  intro?: boolean;
  paused?: boolean;
  className?: string;
}

const MAX_STRANDS = 8;
const MAX_ARCS = 4;
const MAX_PARTICLES = 40000;
const STATE_WIDTH = 256;
const PIXEL_BUDGET = 4.5e6;
const INTRO_SECONDS = 1.65;
const SETTLE_SECONDS = 2.8;

// Measured 3-blade pinwheel geometry in normalized [-1, 1] logo space (+y UP)
const PIVOT_X = 0.066;
const PIVOT_Y = -0.0674;
const BLADE_0: ReadonlyArray<readonly [number, number]> = [
  [0.185, 0.86],
  [0.631, 0.5512],
  [0.631, -0.1198],
  [0.185, -0.1198],
];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const smooth = (edge0: number, edge1: number, value: number) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const wrapAngle = (a: number) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));

const parseHexRgb = (value: string, fallback: [number, number, number]): [number, number, number] => {
  try {
    const clean = value.trim().replace('#', '');
    if (clean.length === 6) {
      const n = parseInt(clean, 16);
      if (!Number.isNaN(n)) {
        return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
};

const mixRgb = (
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number
): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const buildSilverPalette = (tintHex: string) => {
  const base = parseHexRgb(tintHex, [0.768, 0.776, 0.808]);
  // Preserve cool-neutral metallic silver luminance steps on pitch black
  const platinum: [number, number, number] = [0.985, 0.99, 1.0];
  const slate: [number, number, number] = [0.08, 0.084, 0.096];

  return {
    rim: mixRgb(base, [0.82, 0.83, 0.87], 0.35),
    rimHot: platinum,
    rimMid: mixRgb(base, slate, 0.28),
    rimDeep: mixRgb(base, slate, 0.62),
    spark: mixRgb(base, platinum, 0.78),
    sparkGlow: mixRgb(base, slate, 0.2),
    haze: mixRgb(base, slate, 0.76),
    edge: mixRgb(base, slate, 0.56),
    tones: [
      mixRgb(base, slate, 0.36), // deep pewter
      mixRgb(base, slate, 0.16), // brushed silver shadow
      base, // signature silver (#c4c6ce)
      mixRgb(base, platinum, 0.56), // bright chrome highlight
      mixRgb(base, platinum, 0.92), // crisp specular glint
    ],
  };
};

const seeded = (start: number) => {
  let state = start >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const sdBlade0Cpu = (x: number, y: number): number => {
  let d = 1e9;
  let s = 1.0;
  for (let i = 0; i < 4; i++) {
    const a = BLADE_0[i]!;
    const b = BLADE_0[(i + 3) % 4]!;
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const wx = x - a[0];
    const wy = y - a[1];
    const proj = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const px = wx - ex * proj;
    const py = wy - ey * proj;
    d = Math.min(d, px * px + py * py);
    const c0 = y >= a[1];
    const c1 = y < b[1];
    const c2 = ex * wy > ey * wx;
    if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) s *= -1;
  }
  return s * Math.sqrt(d);
};

const rotateAroundPivot = (x: number, y: number, angleRad: number): [number, number] => {
  const dx = x - PIVOT_X;
  const dy = y - PIVOT_Y;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [PIVOT_X + dx * c - dy * s, PIVOT_Y + dx * s + dy * c];
};

const buildStrands = () => {
  const random = seeded(99);
  const bands: Array<[number, number, number, number]> = [
    [6, 12, 0.6, 1.6],
    [18, 34, 1.5, 3.5],
    [40, 70, 3, 7],
    [80, 130, 6, 12],
  ];
  const data = {
    harmonics: [] as number[],
    rates: [] as number[],
    phases: [] as number[],
    flareHarmonics: [] as number[],
    flareRates: [] as number[],
    flarePhases: [] as number[],
  };
  for (let s = 0; s < MAX_STRANDS; s++) {
    bands.forEach(([low, high, slow, fast]) => {
      data.harmonics.push(Math.round(low + random() * (high - low)));
      data.rates.push((slow + random() * (fast - slow)) * (random() < 0.5 ? -1 : 1));
      data.phases.push(random() * Math.PI * 2);
    });
    for (let j = 0; j < 3; j++) {
      data.flareHarmonics.push(4 + Math.floor(random() * 6));
      data.flareRates.push((0.4 + random() * 0.8) * (random() < 0.5 ? -1 : 1));
      data.flarePhases.push(random() * Math.PI * 2);
    }
    const lead = s === 0;
    data.flareHarmonics.push(lead ? 0.75 : 0.95 + random() * 0.3);
    data.flareRates.push(lead ? 1.15 : 0.8 + random() * 0.2);
    data.flarePhases.push(lead ? 1 : 0.7 + random() * 0.25);
  }
  return data;
};

const buildLogoDust = (count: number) => {
  const random = seeded(1337);
  const rows = Math.max(1, Math.ceil(count / STATE_WIDTH));
  const home = new Float32Array(STATE_WIDTH * rows * 4);
  const seed = new Float32Array(STATE_WIDTH * rows * 4);

  // Screen clockwise 0°, 120°, 240° equals GL +y UP angles 0, -2pi/3, +2pi/3
  const bladeAngles = [0, (-2 * Math.PI) / 3, (2 * Math.PI) / 3];
  const minX = 0.185;
  const maxX = 0.631;
  const minY = -0.1198;
  const maxY = 0.86;

  let k = 0;
  let guard = 0;
  while (k < count && guard < count * 80) {
    guard++;
    const lx = minX + random() * (maxX - minX);
    const ly = minY + random() * (maxY - minY);
    const d = sdBlade0Cpu(lx, ly);
    if (d > -0.002) continue;

    // Emphasize crisp blade bevels (22%) and diagonal brushed-silver density bands across each blade
    const edgeDepth = -d;
    const isRimParticle = random() < 0.22;
    if (isRimParticle && edgeDepth > 0.052) continue;

    const sheen = 0.55 + 0.45 * Math.sin(lx * 9.5 + ly * 5.2);
    if (!isRimParticle && random() > 0.45 + 0.55 * sheen) continue;

    const bladeIdx = k % 3;
    const [x, y] = rotateAroundPivot(lx, ly, bladeAngles[bladeIdx]!);

    let tone: number;
    if (isRimParticle) {
      const q = random();
      tone = q < 0.45 ? 3 : q < 0.82 ? 4 : 2;
    } else if (sheen > 0.78) {
      const q = random();
      tone = q < 0.42 ? 3 : q < 0.78 ? 4 : 2;
    } else {
      const q = random();
      tone = q < 0.32 ? 0 : q < 0.62 ? 1 : q < 0.88 ? 2 : 3;
    }

    const thickness = Math.sqrt(clamp(edgeDepth / 0.16, 0.08, 1.0));
    home[k * 4] = x;
    home[k * 4 + 1] = y;
    home[k * 4 + 2] = (random() * 2 - 1) * thickness * 0.45;
    home[k * 4 + 3] = tone;

    seed[k * 4] = tone === 4 ? 1.85 : isRimParticle ? 1.55 : random() < 0.22 ? 2.05 : 1.35;
    seed[k * 4 + 1] = random();
    seed[k * 4 + 2] = 2.6 + random() * 3.4;
    // Pack blade index cleanly in integer part and travel span in fractional offset, or derive bladeIdx from id % 3
    seed[k * 4 + 3] = 0.08 + random() * 0.14;
    k++;
  }

  return { home, seed, count: k, rows };
};

const passVertex = `#version 300 es
in vec2 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const hashChunk = `
uint scramble(uint v) {
  v = v * 747796405u + 2891336453u;
  uint w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}

float random(uint v) {
  return float(scramble(v)) * (1.0 / 4294967295.0);
}
`;

const logoGeometryChunk = `
const vec2 NEXUS_PIVOT = vec2(0.0660, -0.0674);
const vec2 BLADE0_V0 = vec2(0.1850, 0.8600);
const vec2 BLADE0_V1 = vec2(0.6310, 0.5512);
const vec2 BLADE0_V2 = vec2(0.6310, -0.1198);
const vec2 BLADE0_V3 = vec2(0.1850, -0.1198);
const float BLADE0_L0 = 0.542516;
const float BLADE0_L1 = 0.671000;
const float BLADE0_L2 = 0.446000;
const float BLADE0_L3 = 0.979800;
const float BLADE0_PERIM = 2.639316;

vec2 rotPivot(vec2 p, float angle) {
  vec2 d = p - NEXUS_PIVOT;
  float c = cos(angle);
  float s = sin(angle);
  return NEXUS_PIVOT + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
}

float edgeDistSq(vec2 p, vec2 a, vec2 b, out float h) {
  vec2 e = b - a;
  vec2 w = p - a;
  h = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
  vec2 q = w - e * h;
  return dot(q, q);
}

float sdBlade0(vec2 p, out float perimFrac) {
  float h0, h1, h2, h3;
  float d0 = edgeDistSq(p, BLADE0_V0, BLADE0_V1, h0);
  float d1 = edgeDistSq(p, BLADE0_V1, BLADE0_V2, h1);
  float d2 = edgeDistSq(p, BLADE0_V2, BLADE0_V3, h2);
  float d3 = edgeDistSq(p, BLADE0_V3, BLADE0_V0, h3);

  float dSq = d0;
  float perimPos = h0 * BLADE0_L0;
  if (d1 < dSq) { dSq = d1; perimPos = BLADE0_L0 + h1 * BLADE0_L1; }
  if (d2 < dSq) { dSq = d2; perimPos = BLADE0_L0 + BLADE0_L1 + h2 * BLADE0_L2; }
  if (d3 < dSq) { dSq = d3; perimPos = BLADE0_L0 + BLADE0_L1 + BLADE0_L2 + h3 * BLADE0_L3; }
  perimFrac = perimPos / BLADE0_PERIM;

  // Winding sign test (clockwise in +y UP: inside if all 4 cross products e x w <= 0)
  float s = 1.0;
  vec2 e0 = BLADE0_V0 - BLADE0_V3; vec2 w0 = p - BLADE0_V3;
  vec2 e1 = BLADE0_V1 - BLADE0_V0; vec2 w1 = p - BLADE0_V0;
  vec2 e2 = BLADE0_V2 - BLADE0_V1; vec2 w2 = p - BLADE0_V1;
  vec2 e3 = BLADE0_V3 - BLADE0_V2; vec2 w3 = p - BLADE0_V2;
  bvec3 c0 = bvec3(p.y >= BLADE0_V3.y, p.y < BLADE0_V0.y, e0.x * w0.y > e0.y * w0.x);
  if (all(c0) || all(not(c0))) s *= -1.0;
  bvec3 c1 = bvec3(p.y >= BLADE0_V0.y, p.y < BLADE0_V1.y, e1.x * w1.y > e1.y * w1.x);
  if (all(c1) || all(not(c1))) s *= -1.0;
  bvec3 c2 = bvec3(p.y >= BLADE0_V1.y, p.y < BLADE0_V2.y, e2.x * w2.y > e2.y * w2.x);
  if (all(c2) || all(not(c2))) s *= -1.0;
  bvec3 c3 = bvec3(p.y >= BLADE0_V2.y, p.y < BLADE0_V3.y, e3.x * w3.y > e3.y * w3.x);
  if (all(c3) || all(not(c3))) s *= -1.0;

  return s * sqrt(dSq);
}

float sdNexusLogo(vec2 p, out float bladePerim, out float bladeIdx) {
  float f0, f1, f2;
  float d0 = sdBlade0(p, f0);
  float d1 = sdBlade0(rotPivot(p, 2.09439510), f1);
  float d2 = sdBlade0(rotPivot(p, -2.09439510), f2);

  float d = d0;
  bladePerim = f0;
  bladeIdx = 0.0;
  if (d1 < d) { d = d1; bladePerim = f1; bladeIdx = 1.0; }
  if (d2 < d) { d = d2; bladePerim = f2; bladeIdx = 2.0; }
  return d;
}

vec2 nexusGrad(vec2 p) {
  float fp, bi;
  const float eps = 0.004;
  float dx = sdNexusLogo(p + vec2(eps, 0.0), fp, bi) - sdNexusLogo(p - vec2(eps, 0.0), fp, bi);
  float dy = sdNexusLogo(p + vec2(0.0, eps), fp, bi) - sdNexusLogo(p - vec2(0.0, eps), fp, bi);
  vec2 g = vec2(dx, dy);
  float l = length(g);
  return l > 1e-5 ? g / l : vec2(0.0, 1.0);
}
`;

const dustChunk = `
uniform float uDustTime;
uniform vec2 uTurn;

vec3 drift(vec4 home, vec4 seed, uint id, out float life) {
  vec3 p = home.xyz;
  float t = uDustTime;
  float u = fract(t / seed.z + seed.y);
  life = sin(3.14159265 * u);

  // Flow along each blade's directional axis (0°, -120°, +120° in GL +y UP)
  uint bIdx = id % 3u;
  float bladeAng = bIdx == 0u ? 0.0 : (bIdx == 1u ? -2.09439510 : 2.09439510);
  vec2 dir = vec2(-sin(bladeAng), cos(bladeAng));
  vec2 perp = vec2(dir.y, -dir.x);

  float travel = seed.w;
  p.xy += dir * (travel * (u - 0.5));
  p.xy += perp * (0.018 * sin(t * (0.85 + 1.1 * random(id * 7u + 2u)) + seed.y * 19.0));

  float wobble = 0.004 + 0.009 * random(id * 7u + 1u);
  float w1 = 0.9 + 2.1 * random(id * 7u + 3u);
  float w2 = 0.9 + 2.1 * random(id * 7u + 4u);
  p += wobble * vec3(
    sin(t * w1 + seed.y * 40.0),
    cos(t * w2 + seed.z * 30.0),
    sin(t * (w1 + w2) * 0.5 + seed.w * 20.0)
  );

  // Keep resting flow cleanly inside the 3-blade Nexus silhouette
  float fp, bi;
  float dLogo = sdNexusLogo(p.xy, fp, bi);
  if (dLogo > -0.005) {
    vec2 n = nexusGrad(p.xy);
    p.xy -= n * (dLogo + 0.008);
  }

  // Gentle 3D tilt & pointer gaze around logo pivot
  vec3 centered = vec3(p.xy - NEXUS_PIVOT, p.z);
  float cy = cos(uTurn.x);
  float sy = sin(uTurn.x);
  centered.xz = mat2(cy, -sy, sy, cy) * centered.xz;
  float cx = cos(uTurn.y);
  float sx = sin(uTurn.y);
  centered.yz = mat2(cx, -sx, sx, cx) * centered.yz;
  return vec3(centered.xy + NEXUS_PIVOT, centered.z);
}
`;

const fieldFragment = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uCenter;
uniform float uRadius;
uniform float uDpr;
uniform float uLine;
uniform float uTime;
uniform float uFrame;
uniform float uBins;
uniform float uStrands;
uniform float uCrackle;
uniform float uFlares;
uniform float uGlow;
uniform float uHaze;
uniform float uPresence;
uniform float uUnfold;
uniform float uBloom;
uniform float uInside;
uniform float uEncode;
uniform float uMorph;
uniform float uActivity;
uniform vec2 uNavCenter;
uniform float uNavRadius;
uniform vec3 uRim;
uniform vec3 uRimHot;
uniform vec3 uRimMid;
uniform vec3 uRimDeep;
uniform vec3 uSpark;
uniform vec3 uSparkGlow;
uniform vec3 uHazeColor;
uniform vec3 uEdgeColor;
uniform vec4 uHeat;
uniform vec4 uHarmonics[8];
uniform vec4 uRates[8];
uniform vec4 uPhases[8];
uniform vec4 uFlareHarmonics[8];
uniform vec4 uFlareRates[8];
uniform vec4 uFlarePhases[8];
uniform vec4 uArcs[4];

out vec4 fragColor;
${hashChunk}
${logoGeometryChunk}

const float PI = 3.14159265;
const float TAU = 6.28318531;
const vec4 AMPS = vec4(0.35, 0.3, 0.22, 0.13);

float bell(float d, float w) {
  float x = d / w;
  return exp(-x * x);
}

void evalNexusField(
  vec2 p,
  float R,
  float fadeMask,
  float restRim,
  float activeBoost,
  uint frame,
  inout vec3 col,
  inout float hot
) {
  if (fadeMask <= 0.002) return;
  vec2 q = p / R;
  float perimFrac, bladeIdx;
  float dNorm = sdNexusLogo(q, perimFrac, bladeIdx);
  float dPx = dNorm * R;

  // Inner metallic silver volumetric haze inside each blade
  if (dNorm < 0.0) {
    float depthIn = clamp(-dNorm / 0.22, 0.0, 1.0);
    float sheen = 0.58 + 0.42 * sin(q.x * 5.2 + q.y * 3.1 + uTime * 0.22);
    float innerHaze = (0.28 + 0.52 * depthIn) * sheen;
    col += uHazeColor * innerHaze * uHaze * uInside * fadeMask * 0.65;

    float innerRim = pow(smoothstep(-0.14, 0.0, dNorm), 1.6);
    col += uEdgeColor * innerRim * uInside * (0.28 + 0.45 * uHaze) * fadeMask;
  }

  // Quiet base rim definition + hover/click crackling silver strands
  float theta = perimFrac * TAU - PI;
  float angleToCursor = atan(p.y, p.x);
  float delta = mod(angleToCursor - uHeat.x + PI, TAU) - PI;
  float localHeat = uHeat.z * uHeat.y * exp(-delta * delta / 0.48);
  float energy = clamp(activeBoost + localHeat * 1.25, 0.0, 1.5);
  float rimPower = clamp(restRim + energy * 0.95, 0.0, 1.35);

  float halo = 1.0 - smoothstep(R * 0.02, R * 0.068, abs(dPx - R * 0.006));
  col += uRimDeep * (0.14 * halo * uGlow * uBloom * (0.25 + 0.85 * energy)) * fadeMask;
  col += uRim * (0.22 * bell(dPx, max(R * 0.0085, uLine)) * uPresence * uUnfold * (0.12 + 0.9 * rimPower)) * fadeMask;

  float crackle = uCrackle + energy * 0.85;
  float dispR = max(R, R * 0.55 + 32.0);
  float amp = dispR * 0.0125 * (0.25 + 1.2 * crackle) * uUnfold;
  float jitterAmp = dispR * 0.004 * (0.25 + 1.2 * uCrackle) * uUnfold * (1.0 + energy * 0.45);
  float flareAmp = dispR * 0.048 * (0.35 + 1.15 * crackle) * uFlares * 1.35 * uUnfold;

  if (abs(dPx) < amp * 2.2 + flareAmp + dispR * 0.14 && rimPower > 0.015) {
    float step = TAU / uBins;
    float binPos = (theta + PI) / step;
    float bin0 = floor(binPos);
    float binF = binPos - bin0;
    float th0 = bin0 * step - PI;
    float th1 = th0 + step;
    uint b0 = uint(mod(bin0, uBins));
    uint b1 = uint(mod(bin0 + 1.0, uBins));
    float gain = min(1.0, 2.4 / max(uStrands, 1.0));
    uint bladeSalt = uint(bladeIdx) * 3313u;

    for (int k = 0; k < 8; k++) {
      if (float(k) >= uStrands) break;
      vec4 m = uHarmonics[k];
      vec4 lead = uRates[k] * uTime + uPhases[k] + float(bladeIdx) * 1.37;
      float wave0 = dot(AMPS, sin(m * th0 + lead));
      float wave1 = dot(AMPS, sin(m * th1 + lead));
      uint salt = uint(k) * 1013u + frame * 7919u + bladeSalt;
      vec4 shape = uFlareHarmonics[k];
      vec4 look = uFlareRates[k];
      vec4 tone = uFlarePhases[k];
      float a = amp * shape.w;
      float off0 = a * wave0 + jitterAmp * (random(b0 + salt) - 0.5);
      float off1 = a * wave1 + jitterAmp * (random(b1 + salt) - 0.5);
      float dc = dPx - mix(off0, off1, binF);
      float grade = (off1 - off0) / (step * max(R * 0.45, 1.0));
      float d = abs(dc) * inversesqrt(1.0 + grade * grade);
      float swell = 0.8 + 0.4 * (0.5 + 0.5 * sin(3.0 * theta + uTime * 0.7 + tone.x * 1.7));
      float width = uLine * look.w * swell * (1.0 + energy * 0.25);
      float core = exp(-d * d / (width * width));
      float sheath = exp(-d * d / (width * width * 3.2));
      float bright = tone.w * (0.1 + 1.05 * energy) * uPresence * fadeMask;
      col += (uRimHot * core * 0.86 + uRim * sheath * 0.34) * bright;
      hot += core * bright;

      vec3 fargs = shape.xyz * theta + look.xyz * uTime + tone.xyz;
      float flare = max(0.0, (sin(fargs.x) + sin(fargs.y) + sin(fargs.z)) / 3.0);
      flare = (flare * flare + energy * 0.35) * flareAmp;
      float dw = abs(dc - flare);
      float dm = abs(dc - flare * 0.6);
      float dn = abs(dc - flare * 0.25);
      vec3 glow = uRimDeep * (0.07 * bell(dw, dispR * 0.065) + 0.15 * bell(dw, dispR * 0.036));
      glow += uRimMid * 0.26 * bell(dm, dispR * 0.02) + uRim * 0.36 * bell(dn, dispR * 0.01);
      col += glow * gain * uGlow * uBloom * energy * fadeMask;
    }
  }

  // Electric spark arcs jumping along blade boundaries on hover / click
  if (abs(dPx) < R * 0.16 && energy > 0.05) {
    for (int i = 0; i < 4; i++) {
      vec4 arc = uArcs[i];
      if (arc.w <= 0.002) continue;
      // Only draw arc on matching blade (or all if arc.z < 0)
      if (abs(mod(float(i), 3.0) - bladeIdx) > 0.5 && energy < 0.45) continue;
      float arcDelta = mod(theta - arc.x + PI, TAU) - PI;
      float halfSpan = max(abs(arc.y) * 0.5, 0.06);
      if (abs(arcDelta) > halfSpan * 1.35) continue;
      float along = clamp((arcDelta / (halfSpan * 2.0)) + 0.5, 0.0, 1.0);
      float arch = sin(PI * along) * R * 0.045;
      float dArc = abs(dPx + arch * 0.5);
      float taper = sqrt(max(sin(PI * along), 0.0));
      float arcWidth = uLine * (0.65 + 0.65 * taper);
      float arcCore = exp(-dArc * dArc / (arcWidth * arcWidth));
      float arcGlow = exp(-dArc * dArc / (arcWidth * arcWidth * 10.0));
      col += (uSpark * 0.95 * arcCore + uSparkGlow * 0.4 * arcGlow) * arc.w * taper * fadeMask;
      hot += arcCore * arc.w * taper * 0.6 * fadeMask;
    }
  }
}

void main() {
  vec2 screenPos = gl_FragCoord.xy / uDpr;
  vec3 col = vec3(0.0);
  float hot = 0.0;
  uint frame = uint(uFrame);

  float heroMask = 1.0 - smoothstep(0.0, 0.34, uMorph);
  if (heroMask > 0.002) {
    evalNexusField(
      screenPos - uCenter,
      uRadius,
      heroMask,
      0.08,
      uActivity,
      frame,
      col,
      hot
    );
  }

  float navMask = smoothstep(0.68, 1.0, uMorph);
  if (navMask > 0.002 && uNavRadius > 2.0) {
    evalNexusField(
      screenPos - uNavCenter,
      uNavRadius,
      navMask * 0.24,
      0.06,
      uActivity * 0.45,
      frame,
      col,
      hot
    );
  }

  fragColor = vec4(col, hot) * uEncode;
}
`;

const dustVertex = `#version 300 es
precision highp float;
precision highp int;

in float aIndex;

uniform sampler2D tHome;
uniform sampler2D tSeed;
uniform sampler2D tOffset;
uniform float uStirred;
uniform vec2 uCenter;
uniform vec2 uNavCenter;
uniform vec2 uViewport;
uniform float uRadius;
uniform float uNavRadius;
uniform float uDpr;
uniform float uDepth;
uniform float uTwinkle;
uniform float uPointScale;
uniform float uReveal;
uniform float uEncode;
uniform float uMorph;
uniform vec3 uTones[5];
uniform vec3 uRimTone;

out vec3 vColor;
out float vSize;
${hashChunk}
${logoGeometryChunk}
${dustChunk}

void main() {
  ivec2 cell = ivec2(int(mod(aIndex, ${STATE_WIDTH}.0)), int(floor(aIndex / ${STATE_WIDTH}.0)));
  uint id = uint(aIndex);
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 seed = texelFetch(tSeed, cell, 0);
  float life;
  vec3 p = drift(home, seed, id, life);
  if (uStirred > 0.5) p += texelFetch(tOffset, cell, 0).xyz;

  // Evaluate SDF only for rim shading without clamping scattered particles to a visible border
  float fp, bi;
  float dLogo = sdNexusLogo(p.xy, fp, bi);

  float front = p.z * 0.5 + 0.5;
  float depthSize = mix(1.0, 0.72 + 0.56 * front, uDepth);
  float depthLight = mix(1.0, 0.48 + 0.66 * front, uDepth);
  float blink = sin(uDustTime * (2.2 + 5.8 * random(id * 7u + 5u)) + random(id * 7u + 6u) * 6.2831853);
  float twinkle = mix(1.0, smoothstep(-0.85, -0.5, blink), uTwinkle);
  float fade = smoothstep(0.03, 0.14, life);
  float order = (1.0 - clamp((home.y + 1.0) * 0.5, 0.0, 1.0)) * 0.48 + random(id * 7u + 8u) * 0.28;
  float reveal = smoothstep(order, order + 0.22, uReveal);
  float alpha = random(id * 7u + 9u) < 0.55 || home.w > 3.5 ? 1.0 : 0.68;

  vec2 heroScreen = uCenter + p.xy * uRadius;
  vec2 screen = heroScreen;

  // Scroll-to-navbar flow: particles peel upward from center hero into the 22px navbar slot
  float navDensityMask = 1.0;
  float flightBoost = 0.0;
  float sizeScale = 1.0;
  float navGain = 1.0;

  if (uMorph > 0.001 && uNavRadius > 1.0) {
    float topFirst = (1.0 - clamp((home.y + 1.0) * 0.5, 0.0, 1.0)) * 0.16;
    float releaseDelay = topFirst + random(id * 19u + 5u) * 0.26;
    float localT = smoothstep(releaseDelay, min(releaseDelay + 0.58, 1.0), uMorph);
    float easedT = localT * localT * (3.0 - 2.0 * localT);
    float inFlight = sin(localT * 3.14159265);

    // Compact resting position inside the 22px navbar Nexus mark
    vec2 navLocal = mix(p.xy, home.xy + (p.xy - home.xy) * 0.45, 0.65);
    vec2 navScreen = uNavCenter + navLocal * uNavRadius;

    // Graceful Bezier silver silk ribbon curving smoothly into top-left navbar slot without clipping top edge
    vec2 spanVec = navScreen - heroScreen;
    vec2 perpVec = normalize(vec2(-spanVec.y, spanVec.x) + vec2(1e-4));
    vec2 baseCtrl = vec2(mix(heroScreen.x, navScreen.x, 0.62), mix(heroScreen.y, navScreen.y, 0.38));
    vec2 ribbonSpread = perpVec * ((random(id * 23u + 7u) - 0.5) * uRadius * 0.18);
    vec2 midCtrl = baseCtrl + ribbonSpread;
    midCtrl.y = min(midCtrl.y, uNavCenter.y - 4.0);

    float invT = 1.0 - easedT;
    vec2 bezierPos = invT * invT * heroScreen + 2.0 * invT * easedT * midCtrl + easedT * easedT * navScreen;

    float wavePhase = easedT * 6.2831853 + seed.y * 6.2831853;
    vec2 flightCurl = perpVec * (sin(wavePhase) * inFlight * (5.0 + 9.0 * random(id * 31u + 9u)));
    screen = bezierPos + flightCurl;
    screen.y = min(screen.y, uViewport.y - 4.0);

    // Thin particle count and soften additive luminance when docked at 22px in the navbar
    float navRank = float(id) / 16000.0;
    float navKeep = navRank <= 0.055 ? 1.0 : 0.0;
    navDensityMask = mix(1.0, navKeep, smoothstep(0.32, 0.90, localT));

    sizeScale = mix(1.0, 0.30, easedT) + 0.18 * inFlight;
    flightBoost = 0.25 * inFlight;
    navGain = mix(1.0, 0.58, easedT);
    fade = mix(fade, 0.94, localT * 0.65);
    reveal = mix(reveal, 1.0, localT);
  }

  float size = seed.x * uPointScale * sizeScale * (0.38 + 0.92 * life) * depthSize * mix(0.5, 1.0, reveal);
  gl_Position = vec4(screen / uViewport * 2.0 - 1.0, 0.0, 1.0);
  float px = size * uDpr;
  gl_PointSize = navDensityMask > 0.01 ? (px + 1.8) : 0.0;
  vSize = px;

  int tone = int(home.w + 0.5);
  float rimLit = smoothstep(-0.08, -0.002, dLogo);
  vec3 color = uTones[tone] + uRimTone * (rimLit * 0.16 + flightBoost * 0.26);
  vColor =
    color *
    navGain *
    navDensityMask *
    (1.0 + flightBoost * 0.32) *
    alpha *
    fade *
    twinkle *
    depthLight *
    reveal *
    uEncode;
}
`;

const dustFragment = `#version 300 es
precision highp float;

uniform float uShape;

in vec3 vColor;
in float vSize;

out vec4 fragColor;

void main() {
  vec2 q = (gl_PointCoord - 0.5) * (vSize + 2.0);
  float half_ = max(vSize * 0.5, 0.5);
  float cover;
  if (uShape < 0.5) {
    vec2 c = clamp(half_ - abs(q) + 0.5, 0.0, 1.0);
    cover = c.x * c.y;
  } else {
    cover = clamp(half_ - length(q) + 0.5, 0.0, 1.0);
  }
  if (cover <= 0.0) discard;
  fragColor = vec4(vColor * cover, 0.0);
}
`;

const stirFragment = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D tHome;
uniform sampler2D tSeed;
uniform sampler2D tOffset;
uniform sampler2D tVelocity;
uniform float uDt;
uniform float uReset;
uniform vec4 uBrush;
uniform float uBrushPower;
uniform vec4 uKick;

layout(location = 0) out vec4 outOffset;
layout(location = 1) out vec4 outVelocity;
${hashChunk}
${logoGeometryChunk}
${dustChunk}

vec3 swirl(vec3 p) {
  float t = uDustTime * 0.18;
  vec3 a = vec3(1.8, 2.0, 1.6) * p.yzx + vec3(t, 1.2, 2.1);
  vec3 b = vec3(2.4, 2.2, 2.8) * p.zxy + vec3(0.4, t * 1.3, 0.9);
  vec3 ca = cos(a) * vec3(1.8, 2.0, 1.6);
  vec3 cb = cos(b) * vec3(2.4, 2.2, 2.8);
  return vec3(ca.z - cb.x, cb.y - ca.x, ca.y - cb.z);
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  if (uReset > 0.5) {
    outOffset = vec4(0.0);
    outVelocity = vec4(0.0);
    return;
  }
  uint id = uint(cell.y * ${STATE_WIDTH} + cell.x);
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 seed = texelFetch(tSeed, cell, 0);
  vec3 o = texelFetch(tOffset, cell, 0).xyz;
  vec3 v = texelFetch(tVelocity, cell, 0).xyz;
  float life;
  vec3 base = drift(home, seed, id, life);
  vec3 p = base + o;

  // Wide brush scatter + crisp critically-damped return spring
  vec2 gap = p.xy - uBrush.xy;
  float gapSq = dot(gap, gap);
  float touch = exp(-gapSq / 0.14) * uBrushPower;
  vec2 pushDir = gap / max(sqrt(gapSq), 0.04);
  float brushSpd = length(uBrush.zw);
  vec3 scatterVel = vec3(
    uBrush.zw * 1.25 + pushDir * (0.95 * min(brushSpd, 3.5)),
    (random(id * 11u + 3u) - 0.5) * 0.9 * min(brushSpd, 3.0)
  );

  float k = mix(15.0, 32.0, random(id * 7u + 11u)) * (1.0 + 0.9 * dot(o, o));
  float kActive = k * (1.0 - 0.55 * clamp(touch, 0.0, 1.0));
  vec3 acc = -kActive * o - 2.08 * sqrt(kActive) * v;
  acc += (scatterVel - v) * touch * 22.0;

  float pace = length(v);
  if (pace > 1e-4) {
    vec3 heading = v / pace;
    vec3 curl = swirl(p * 1.7);
    acc += (curl - heading * dot(curl, heading)) * min(pace, 2.0) * 2.0;
  }

  if (uKick.z > 0.0) {
    vec3 jolt = vec3(random(id * 7u + 12u), random(id * 7u + 13u), random(id * 7u + 14u)) - 0.5;
    vec2 radial = p.xy - uKick.xy;
    float rDist = max(length(radial), 0.04);
    float near = exp(-dot(radial, radial) / 0.45);
    vec2 tangent = vec2(-radial.y, radial.x) / rDist;
    vec3 blast = vec3((radial / rDist) * 0.75 + tangent * 0.65, (random(id * 7u + 15u) - 0.5) * 0.8);
    v += (jolt * 0.85 + blast) * uKick.z * (0.45 + 0.65 * near);
  }

  v += acc * uDt;
  o += v * uDt;

  // Borderless per-particle soft radial limit so scattered particles feather smoothly into open space
  float maxReach = 1.35 + 1.15 * random(id * 13u + 17u);
  float oLen = length(o);
  if (oLen > 1e-4) {
    float softLen = maxReach * tanh(oLen / maxReach);
    o *= softLen / oLen;
  }
  outOffset = vec4(o, 1.0);
  outVelocity = vec4(v, 1.0);
}
`;

const compositeFragment = `#version 300 es
precision highp float;

uniform sampler2D tScene;
uniform float uDecode;

in vec2 vUv;
out vec4 fragColor;

vec3 soften(vec3 x) {
  vec3 over = max(x - 0.65, 0.0);
  return min(x, 0.65) + 0.35 * (1.0 - exp(-over / 0.38));
}

void main() {
  vec4 scene = texture(tScene, vUv) * uDecode;
  vec3 light = max(scene.rgb, 0.0);
  float peak = max(light.r, max(light.g, light.b));
  light += vec3(max(peak - 1.7, 0.0) * 0.22);
  vec3 shown = soften(light);
  float alpha = clamp(max(shown.r, max(shown.g, shown.b)), 0.0, 1.0);
  fragColor = vec4(shown, alpha);
}
`;

interface RuntimeSettings {
  palette: ReturnType<typeof buildSilverPalette>;
  strands: number;
  crackle: number;
  flares: number;
  glow: number;
  sparks: number;
  particleCount: number;
  particleShape: 'square' | 'round';
  depth: number;
  sway: number;
  twinkle: number;
  haze: number;
  dustSpeed: number;
  speed: number;
  interactive: boolean;
  hoverStrength: number;
  intro: boolean;
  paused: boolean;
}

export function NexusParticleLogo({
  heroAnchorRef,
  navSlotRef,
  headerRef,
  color = '#c4c6ce',
  strands = 5,
  crackle = 0.9,
  flares = 0.8,
  glow = 1.0,
  sparks = 0.85,
  particleCount = 16000,
  particleShape = 'round',
  depth = 0.7,
  sway = 0.32,
  twinkle = 0.72,
  haze = 0.72,
  speed = 1,
  dustSpeed = 1.35,
  interactive = true,
  hoverStrength = 0.8,
  intro = true,
  paused = false,
  className = '',
}: NexusParticleLogoProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<RuntimeSettings | null>(null);
  const refsRef = useRef({ heroAnchorRef, navSlotRef, headerRef });
  const wakeRef = useRef<(() => void) | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const palette = useMemo(() => buildSilverPalette(color), [color]);

  useEffect(() => {
    refsRef.current = { heroAnchorRef, navSlotRef, headerRef };
    settingsRef.current = {
      palette,
      strands,
      crackle,
      flares,
      glow,
      sparks,
      particleCount,
      particleShape,
      depth,
      sway,
      twinkle,
      haze,
      dustSpeed,
      speed,
      interactive,
      hoverStrength,
      intro,
      paused,
    };
    wakeRef.current?.();
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const renderer = new Renderer({
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
    });
    const gl = renderer.gl;
    if (!renderer.isWebgl2) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const id = requestAnimationFrame(() => setWebglUnsupported(true));
      return () => cancelAnimationFrame(id);
    }

    const gl2 = gl as unknown as WebGL2RenderingContext;
    const canvas = gl.canvas;
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const fullFloat = !!gl.getExtension('EXT_color_buffer_float');
    const halfFloat = fullFloat || !!gl.getExtension('EXT_color_buffer_half_float');
    const encode = halfFloat ? 1 : 0.25;
    const geometry = new Triangle(gl);
    const blank = new Texture(gl);
    const strandData = buildStrands();

    const sceneTarget = new RenderTarget(gl, {
      width: 1,
      height: 1,
      depth: false,
      type: halfFloat ? gl2.HALF_FLOAT : gl.UNSIGNED_BYTE,
      format: gl.RGBA,
      internalFormat: halfFloat ? gl2.RGBA16F : gl.RGBA,
      minFilter: gl.NEAREST,
      magFilter: gl.NEAREST,
    });

    const arcData = new Array<number>(MAX_ARCS * 4).fill(0);
    const fieldUniforms = {
      uCenter: { value: [0, 0] },
      uRadius: { value: 180 },
      uDpr: { value: 1 },
      uLine: { value: 0.7 },
      uTime: { value: 0 },
      uFrame: { value: 0 },
      uBins: { value: 420 },
      uStrands: { value: 5 },
      uCrackle: { value: 0.9 },
      uFlares: { value: 0.8 },
      uGlow: { value: 1.0 },
      uHaze: { value: 0.72 },
      uPresence: { value: 0 },
      uUnfold: { value: 0 },
      uBloom: { value: 0 },
      uInside: { value: 0 },
      uEncode: { value: encode },
      uMorph: { value: 0 },
      uActivity: { value: 0 },
      uNavCenter: { value: [0, 0] },
      uNavRadius: { value: 11 },
      uRim: { value: [1, 1, 1] },
      uRimHot: { value: [1, 1, 1] },
      uRimMid: { value: [1, 1, 1] },
      uRimDeep: { value: [1, 1, 1] },
      uSpark: { value: [1, 1, 1] },
      uSparkGlow: { value: [1, 1, 1] },
      uHazeColor: { value: [0, 0, 0] },
      uEdgeColor: { value: [0, 0, 0] },
      uHeat: { value: [0, 0, 0, 0] },
      uHarmonics: { value: strandData.harmonics },
      uRates: { value: strandData.rates },
      uPhases: { value: strandData.phases },
      uFlareHarmonics: { value: strandData.flareHarmonics },
      uFlareRates: { value: strandData.flareRates },
      uFlarePhases: { value: strandData.flarePhases },
      uArcs: { value: arcData },
    };

    const dustShared = {
      uDustTime: { value: 0 },
      uTurn: { value: [0, 0] },
      tHome: { value: blank },
      tSeed: { value: blank },
    };

    const dustUniforms = {
      ...dustShared,
      tOffset: { value: blank },
      uStirred: { value: 0 },
      uCenter: fieldUniforms.uCenter,
      uNavCenter: fieldUniforms.uNavCenter,
      uViewport: { value: [1, 1] },
      uRadius: fieldUniforms.uRadius,
      uNavRadius: fieldUniforms.uNavRadius,
      uDpr: fieldUniforms.uDpr,
      uDepth: { value: 0.7 },
      uTwinkle: { value: 0.72 },
      uPointScale: { value: 1 },
      uReveal: { value: 0 },
      uEncode: { value: encode },
      uMorph: fieldUniforms.uMorph,
      uTones: { value: new Array<number>(15).fill(1) },
      uRimTone: { value: [1, 1, 1] },
      uShape: { value: 1 },
    };

    const stirUniforms = {
      ...dustShared,
      tOffset: { value: blank },
      tVelocity: { value: blank },
      uDt: { value: 0.016 },
      uReset: { value: 1 },
      uBrush: { value: [0, 0, 0, 0] },
      uBrushPower: { value: 0 },
      uKick: { value: [0, 0, 0, 0] },
    };

    const compositeUniforms = {
      tScene: { value: sceneTarget.texture },
      uDecode: { value: 1 / encode },
    };

    const additive = (program: Program) => {
      program.setBlendFunc(gl.ONE, gl.ONE);
      return program;
    };

    const fieldMesh = new Mesh(gl, {
      geometry,
      program: additive(
        new Program(gl, {
          vertex: passVertex,
          fragment: fieldFragment,
          uniforms: fieldUniforms,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      ),
    });

    const dustProgram = additive(
      new Program(gl, {
        vertex: dustVertex,
        fragment: dustFragment,
        uniforms: dustUniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );

    const stirMesh = halfFloat
      ? new Mesh(gl, {
          geometry,
          program: new Program(gl, {
            vertex: passVertex,
            fragment: stirFragment,
            uniforms: stirUniforms,
            depthTest: false,
            depthWrite: false,
          }),
        })
      : null;

    const compositeMesh = new Mesh(gl, {
      geometry,
      program: new Program(gl, {
        vertex: passVertex,
        fragment: compositeFragment,
        uniforms: compositeUniforms,
        depthTest: false,
        depthWrite: false,
      }),
    });

    const disposeTarget = (target: RenderTarget | null) => {
      if (!target) return;
      if (target.buffer) gl.deleteFramebuffer(target.buffer);
      target.textures.forEach((texture) => {
        if (texture.texture) gl.deleteTexture(texture.texture);
      });
    };

    const stateTarget = (rows: number) =>
      new RenderTarget(gl, {
        width: STATE_WIDTH,
        height: rows,
        color: 2,
        depth: false,
        type: fullFloat ? gl.FLOAT : gl2.HALF_FLOAT,
        format: gl.RGBA,
        internalFormat: fullFloat ? gl2.RGBA32F : gl2.RGBA16F,
        minFilter: gl.NEAREST,
        magFilter: gl.NEAREST,
      });

    const dataTexture = (data: Float32Array, rows: number) =>
      new Texture(gl, {
        image: data,
        width: STATE_WIDTH,
        height: rows,
        type: gl.FLOAT,
        format: gl.RGBA,
        internalFormat: gl2.RGBA32F,
        minFilter: gl.NEAREST,
        magFilter: gl.NEAREST,
        generateMipmaps: false,
        flipY: false,
      });

    interface DustLayer {
      requested: number;
      rows: number;
      home: Texture;
      seed: Texture;
      mesh: Mesh;
      read: RenderTarget | null;
      write: RenderTarget | null;
    }

    let dust: DustLayer | null = null;

    const disposeDust = () => {
      if (!dust) return;
      dust.mesh.geometry.remove();
      if (dust.home.texture) gl.deleteTexture(dust.home.texture);
      if (dust.seed.texture) gl.deleteTexture(dust.seed.texture);
      disposeTarget(dust.read);
      disposeTarget(dust.write);
      dust = null;
    };

    const resetStir = () => {
      if (!stirMesh || !dust || !dust.read || !dust.write) return;
      stirUniforms.tOffset.value = blank;
      stirUniforms.tVelocity.value = blank;
      stirUniforms.uReset.value = 1;
      renderer.render({ scene: stirMesh, target: dust.read, clear: false });
      renderer.render({ scene: stirMesh, target: dust.write, clear: false });
      stirUniforms.uReset.value = 0;
    };

    const rebuildDust = (requested: number) => {
      const total = clamp(Math.round(requested / 100) * 100, 0, MAX_PARTICLES);
      if (dust && dust.requested === total) return;
      disposeDust();
      if (!total) {
        dust = null;
        return;
      }
      const data = buildLogoDust(total);
      const indices = new Float32Array(data.count);
      for (let i = 0; i < data.count; i++) indices[i] = i;
      const points = new Geometry(gl, { aIndex: { size: 1, data: indices } });
      dust = {
        requested: total,
        rows: data.rows,
        home: dataTexture(data.home, data.rows),
        seed: dataTexture(data.seed, data.rows),
        mesh: new Mesh(gl, { mode: gl.POINTS, geometry: points, program: dustProgram }),
        read: stirMesh ? stateTarget(data.rows) : null,
        write: stirMesh ? stateTarget(data.rows) : null,
      };
      dustShared.tHome.value = dust.home;
      dustShared.tSeed.value = dust.seed;
      resetStir();
      stirring = 0;
    };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const random = seeded(913);

    let width = 1;
    let height = 1;
    let raf = 0;
    let last = performance.now();
    let rimTime = 0;
    let dustTime = 0;
    let swayClock = 0;
    let introClock = 0;
    let morphClock = 0;
    let alive = true;
    let surge = 0;
    let stirring = 0;
    let stirEnergy = 0;
    let kick: { x: number; y: number; strength: number } | null = null;
    let nextArc = 0.25;

    const arcs: Array<{
      start: number;
      span: number;
      curl: number;
      life: number;
      duration: number;
      drift: number;
      strength: number;
    }> = [];

    const pointer = { x: 0, y: 0, inside: false, fresh: true };
    const heat = { angle: 0, velocity: 0, power: 0, near: 0 };
    const brush = { x: 0, y: 0, vx: 0, vy: 0 };
    const look = { x: 0, y: 0, vx: 0, vy: 0 };

    let resizePending = false;
    const applyResize = () => {
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      const desiredDpr = Math.max(1.5, window.devicePixelRatio || 1);
      renderer.dpr = Math.min(desiredDpr, 2, Math.sqrt(PIXEL_BUDGET / (width * height)));
      renderer.setSize(width, height);
      sceneTarget.setSize(gl.canvas.width, gl.canvas.height);
    };

    const resize = () => {
      resizePending = true;
      start();
    };

    const spawnArc = (angle: number, strength: number) => {
      if (arcs.length >= MAX_ARCS) return;
      arcs.push({
        start: angle,
        span: (0.28 + random() * 0.42) * (random() < 0.5 ? -1 : 1),
        curl: 0.02 + random() * 0.04,
        life: 0,
        duration: 0.22 + random() * 0.22,
        drift: (random() - 0.5) * 0.35,
        strength,
      });
    };

    const measureTargets = () => {
      const { heroAnchorRef: heroRef, navSlotRef: navRef } = refsRef.current;

      let heroCx = width * 0.5;
      let heroCyDom = height * 0.5;
      let heroR = Math.min(width, height) * 0.26;

      const heroEl = heroRef.current;
      if (heroEl) {
        const rect = heroEl.getBoundingClientRect();
        if (rect.width > 4 && rect.height > 4) {
          heroCx = rect.left + rect.width * 0.5;
          heroCyDom = rect.top + rect.height * 0.5;
          heroR = Math.min(rect.width, rect.height) * 0.5;
        }
      }

      let navCx = 44;
      let navCyDom = 44;
      let navR = 11;

      const navEl = navRef.current;
      if (navEl) {
        const rect = navEl.getBoundingClientRect();
        if (rect.width > 2 && rect.height > 2) {
          navCx = rect.left + rect.width * 0.5;
          navCyDom = rect.top + rect.height * 0.5;
          navR = Math.min(rect.width, rect.height) * 0.5;
        }
      }

      return { heroCx, heroCyDom, heroR, navCx, navCyDom, navR };
    };

    const computeScrollTarget = () => {
      const span = clamp(height * 0.58, 260, 520);
      return clamp(window.scrollY / span, 0, 1);
    };

    const frame = (now: number) => {
      raf = 0;
      if (resizePending) {
        resizePending = false;
        applyResize();
      }
      if (!alive) return;
      const s = settingsRef.current;
      const dt = Math.min(0.05, Math.max(1 / 240, (now - last) / 1000));
      last = now;
      if (!s) return;

      const moving = !s.paused && !reducedMotion;
      introClock = s.intro && !reducedMotion ? Math.min(1, introClock + dt / INTRO_SECONDS) : 1;

      const scrollTarget = computeScrollTarget();
      if (reducedMotion) {
        morphClock = scrollTarget;
      } else {
        morphClock += (scrollTarget - morphClock) * (1 - Math.exp(-dt / 0.085));
        if (Math.abs(scrollTarget - morphClock) < 0.0005) morphClock = scrollTarget;
      }
      const smoothMorph = morphClock * morphClock * (3 - 2 * morphClock);

      // Sync navbar wordmark rightward shift smoothly as particles arrive beside "Nexus"
      const headerEl = refsRef.current.headerRef?.current;
      if (headerEl) {
        const navProgress = smooth(0.18, 0.78, smoothMorph);
        headerEl.style.setProperty('--nav-logo-progress', navProgress.toFixed(4));
      }

      const presence = easeOut(smooth(0, 0.42, introClock));
      const unfold = easeOut(smooth(0, 0.32, introClock));
      const charge = Math.sin(Math.PI * smooth(0.22, 0.78, introClock)) * 0.25;

      const { heroCx, heroCyDom: rawHeroCyDom, heroR, navCx, navCyDom, navR } = measureTargets();
      const heroCyDom = Math.max(rawHeroCyDom, navCyDom + heroR * 0.42);
      const activeCx = heroCx + (navCx - heroCx) * smoothMorph;
      const activeCyDom = heroCyDom + (navCyDom - heroCyDom) * smoothMorph;
      const activeR = heroR + (navR - heroR) * smoothMorph;
      const hitR = Math.max(activeR, 30);

      const strength = s.interactive && !reducedMotion ? clamp(s.hoverStrength, 0, 1) : 0;
      const px = pointer.x - activeCx;
      const py = activeCyDom - pointer.y;
      const normX = px / Math.max(hitR, 1);
      const normY = py / Math.max(hitR, 1);
      const normReach = Math.hypot(normX, normY);
      const nearActive = normReach <= 2.35;
      const nearRim = normReach <= 1.3;
      const target = pointer.inside && nearRim ? strength : 0;

      if (heat.power < 0.02) {
        heat.angle = Math.atan2(normY, normX);
        heat.velocity = 0;
      }
      const turn = wrapAngle(Math.atan2(normY, normX) - heat.angle);
      heat.velocity += (120 * turn - 19 * heat.velocity) * dt;
      heat.angle = wrapAngle(heat.angle + heat.velocity * dt);
      heat.power += (target - heat.power) * (1 - Math.exp(-dt / (target > heat.power ? 0.22 : 0.45)));
      const nearTarget = Math.exp(-Math.pow(Math.max(normReach - 0.55, 0) / 0.55, 2));
      heat.near += (nearTarget - heat.near) * (1 - Math.exp(-dt / 0.14));
      surge *= Math.exp(-dt / 0.65);

      const bx = px / Math.max(activeR, 1);
      const by = py / Math.max(activeR, 1);
      if (Math.hypot(bx - brush.x, by - brush.y) > 0.6) pointer.fresh = true;
      if (pointer.fresh) {
        brush.x = bx;
        brush.y = by;
        brush.vx = 0;
        brush.vy = 0;
        pointer.fresh = false;
      }
      const follow = 1 - Math.exp(-dt / 0.05);
      brush.vx += ((bx - brush.x) / dt - brush.vx) * follow;
      brush.vy += ((by - brush.y) / dt - brush.vy) * follow;
      brush.x = bx;
      brush.y = by;
      const brushSpeed = Math.hypot(brush.vx, brush.vy);
      const cap = brushSpeed > 4 ? 4 / brushSpeed : 1;
      const inLogo = Math.exp(-Math.max(0, Math.hypot(bx, by) - 1.15) * 1.8);
      const brushPower = pointer.inside && nearActive && smoothMorph < 0.7 ? strength * inLogo * presence : 0;
      stirEnergy = stirEnergy * Math.exp(-dt / 0.45) + brushPower * Math.min(brushSpeed, 4) * dt;

      const interactionLevel = clamp(heat.power * 0.95 + surge * 1.15, 0, 1.35);

      if (moving) {
        const pace = 1 + surge * 0.6 + heat.power * heat.near * 0.35;
        const step = dt * Math.max(0, s.speed) * 2 * pace;
        rimTime += step;
        dustTime += dt * Math.max(0, s.dustSpeed) * (1 + surge * 0.4);
        swayClock += dt * Math.max(0, s.dustSpeed);
        const crackleNow = clamp(s.crackle + surge * 0.5, 0, 1.5);
        // Ignite electric silver arcs along blade edges when hovered or clicked
        if (s.sparks > 0.01 && interactionLevel > 0.08 && introClock > 0.4) {
          nextArc -= step * s.sparks * (0.9 + crackleNow * 0.8) * (0.5 + interactionLevel);
          if (nextArc <= 0) {
            const angle = (random() - 0.5) * Math.PI * 2;
            spawnArc(angle, (0.75 + interactionLevel * 0.65) * clamp(s.hoverStrength, 0.3, 1));
            nextArc = 0.14 + random() * 0.42;
          }
        }
        for (let i = arcs.length - 1; i >= 0; i--) {
          const arc = arcs[i]!;
          arc.life += step;
          arc.start += arc.drift * step;
          if (arc.life >= arc.duration) arcs.splice(i, 1);
        }
      } else {
        arcs.length = 0;
      }

      for (let i = 0; i < MAX_ARCS; i++) {
        const arc = arcs[i];
        arcData[i * 4] = arc ? arc.start : 0;
        arcData[i * 4 + 1] = arc ? arc.span : 0;
        arcData[i * 4 + 2] = arc ? arc.curl : 0;
        arcData[i * 4 + 3] = arc ? Math.sin((Math.PI * arc.life) / arc.duration) * arc.strength : 0;
      }

      rebuildDust(s.particleCount);
      const pColors = s.palette;

      const heroCyWebgl = height - heroCyDom;
      const navCyWebgl = height - navCyDom;

      fieldUniforms.uCenter.value = [heroCx, heroCyWebgl];
      fieldUniforms.uRadius.value = heroR;
      fieldUniforms.uNavCenter.value = [navCx, navCyWebgl];
      fieldUniforms.uNavRadius.value = navR;
      fieldUniforms.uDpr.value = renderer.dpr;
      fieldUniforms.uLine.value = Math.max(0.65, activeR * 0.0042);
      fieldUniforms.uTime.value = rimTime;
      fieldUniforms.uFrame.value = Math.floor(rimTime * 24) % 100000;
      fieldUniforms.uBins.value = clamp(Math.round((Math.PI * 2 * Math.max(heroR, 60)) / 2.4), 260, 900);
      fieldUniforms.uStrands.value = Math.round(clamp(s.strands, 1, MAX_STRANDS));
      fieldUniforms.uCrackle.value = clamp(s.crackle, 0, 1) + surge * 0.45 + charge;
      fieldUniforms.uFlares.value = clamp(s.flares, 0, 1);
      fieldUniforms.uGlow.value = clamp(s.glow, 0, 2) * (1 + surge * 0.45 + charge);
      fieldUniforms.uHaze.value = clamp(s.haze, 0, 2);
      fieldUniforms.uPresence.value = presence;
      fieldUniforms.uUnfold.value = unfold;
      fieldUniforms.uBloom.value = presence * presence;
      fieldUniforms.uInside.value = smooth(0.18, 0.92, introClock);
      fieldUniforms.uMorph.value = smoothMorph;
      fieldUniforms.uActivity.value = interactionLevel;
      fieldUniforms.uRim.value = pColors.rim;
      fieldUniforms.uRimHot.value = pColors.rimHot;
      fieldUniforms.uRimMid.value = pColors.rimMid;
      fieldUniforms.uRimDeep.value = pColors.rimDeep;
      fieldUniforms.uSpark.value = pColors.spark;
      fieldUniforms.uSparkGlow.value = pColors.sparkGlow;
      fieldUniforms.uHazeColor.value = pColors.haze;
      fieldUniforms.uEdgeColor.value = pColors.edge;
      fieldUniforms.uHeat.value = [heat.angle, heat.near, heat.power * presence, 0];

      dustShared.uDustTime.value = dustTime;
      const gaze = pointer.inside && nearActive ? strength * presence : 0;
      const lookX = clamp(bx, -1.4, 1.4) * gaze;
      const lookY = clamp(by, -1.4, 1.4) * gaze;
      look.vx += (40 * (lookX - look.x) - 11 * look.vx) * dt;
      look.vy += (40 * (lookY - look.y) - 11 * look.vy) * dt;
      look.x += look.vx * dt;
      look.y += look.vy * dt;
      const swing = clamp(s.sway, 0, 1);
      dustShared.uTurn.value = [
        swing * 0.34 * Math.sin(swayClock * 0.23) + look.x * 0.24,
        swing * 0.1 * Math.sin(swayClock * 0.17 + 1.3) - look.y * 0.14,
      ];

      dustUniforms.uViewport.value = [width, height];
      dustUniforms.uDepth.value = clamp(s.depth, 0, 1);
      dustUniforms.uTwinkle.value = clamp(s.twinkle, 0, 1);
      dustUniforms.uPointScale.value = Math.max(1.35, heroR / 155);
      dustUniforms.uReveal.value = smooth(0.12, 0.95, introClock);
      dustUniforms.uTones.value = pColors.tones.flat();
      dustUniforms.uRimTone.value = pColors.rim;
      dustUniforms.uShape.value = s.particleShape === 'square' ? 0 : 1;

      const layer = dust;
      if (layer && stirMesh && (stirEnergy > 0.002 || kick)) stirring = SETTLE_SECONDS;
      let stirred = false;
      if (layer && layer.read && layer.write && stirMesh && stirring > 0) {
        stirUniforms.uDt.value = Math.min(dt, 1 / 30);
        stirUniforms.uBrush.value = [brush.x, brush.y, brush.vx * cap, brush.vy * cap];
        stirUniforms.uBrushPower.value = brushPower;
        stirUniforms.uKick.value = kick ? [kick.x, kick.y, kick.strength, 0] : [0, 0, 0, 0];
        stirUniforms.tOffset.value = layer.read.textures[0]!;
        stirUniforms.tVelocity.value = layer.read.textures[1]!;
        renderer.render({ scene: stirMesh, target: layer.write, clear: false });
        const swap = layer.read;
        layer.read = layer.write;
        layer.write = swap;
        stirring -= dt;
        stirred = stirring > 0;
        if (!stirred) {
          stirring = 0;
          resetStir();
        }
      }
      kick = null;
      dustUniforms.uStirred.value = stirred ? 1 : 0;
      dustUniforms.tOffset.value = layer && layer.read ? layer.read.textures[0]! : blank;

      gl.clearColor(0, 0, 0, 0);
      renderer.render({ scene: fieldMesh, target: sceneTarget, clear: true });
      if (dust) renderer.render({ scene: dust.mesh, target: sceneTarget, clear: false });
      renderer.render({ scene: compositeMesh, clear: true });

      const settling =
        Math.abs(target - heat.power) > 0.002 ||
        Math.abs(scrollTarget - morphClock) > 0.001 ||
        surge > 0.002 ||
        stirring > 0 ||
        Math.abs(heat.velocity) > 0.01 ||
        Math.hypot(look.vx, look.vy, look.x - lookX, look.y - lookY) > 0.001;
      if (moving || introClock < 1 || settling) {
        raf = requestAnimationFrame(frame);
      }
    };

    const start = () => {
      if (raf || !alive) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = e.clientX >= 0 && e.clientY >= 0 && e.clientX <= width && e.clientY <= height;
      if (pointer.inside) start();
    };

    const onPointerDown = (e: PointerEvent) => {
      const s = settingsRef.current;
      if (!s || !s.interactive || reducedMotion) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = true;
      const scrollTarget = computeScrollTarget();
      const { heroCx, heroCyDom, heroR, navCx, navCyDom, navR } = measureTargets();
      const smoothM = morphClock * morphClock * (3 - 2 * morphClock);
      const activeCx = heroCx + (navCx - heroCx) * smoothM;
      const activeCyDom = heroCyDom + (navCyDom - heroCyDom) * smoothM;
      const activeR = Math.max(heroR + (navR - heroR) * smoothM, 30);
      const kx = (e.clientX - activeCx) / activeR;
      const ky = (activeCyDom - e.clientY) / activeR;
      if (Math.hypot(kx, ky) > 1.25 && scrollTarget < 0.8) return;
      if (Math.hypot(kx, ky) > 1.65) return;

      const strength = clamp(s.hoverStrength, 0, 1);
      kick = { x: kx, y: ky, strength: strength * 1.25 };
      surge = Math.max(surge, strength * 1.05);
      const angle = Math.atan2(ky, kx);
      spawnArc(angle, 1.3);
      spawnArc(angle + Math.PI * 0.66, 1.15);
      spawnArc(angle - Math.PI * 0.66, 1.15);
      start();
    };

    const onPointerLeave = () => {
      pointer.inside = false;
      start();
    };

    const onPointerOut = (e: PointerEvent) => {
      if (!e.relatedTarget) onPointerLeave();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') onPointerLeave();
    };

    const onScroll = () => {
      start();
    };

    const onVisibility = () => {
      if (!document.hidden) start();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerout', onPointerOut, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('blur', onPointerLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    if (heroAnchorRef.current) resizeObserver.observe(heroAnchorRef.current);
    if (navSlotRef.current) resizeObserver.observe(navSlotRef.current);

    wakeRef.current = start;
    resize();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerout', onPointerOut);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onPointerLeave);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      wakeRef.current = null;
      disposeDust();
      disposeTarget(sceneTarget);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, [heroAnchorRef, navSlotRef]);

  if (webglUnsupported) {
    return (
      <div className={`nexus-particle-stage flex items-center justify-center ${className}`.trim()}>
        <NexusMark className="h-56 w-56 opacity-90" variant="silver" />
      </div>
    );
  }

  return <div ref={containerRef} className={`nexus-particle-stage ${className}`.trim()} aria-hidden="true" />;
}
