'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Geometry, Mesh, Program, RenderTarget, Renderer, Texture, Triangle } from 'ogl';
import { NexusMark } from './NexusLogo';
import './NexusParticleLogo.css';

export interface NexusParticleLogoProps {
  heroAnchorRef: RefObject<HTMLElement | null>;
  navSlotRef: RefObject<HTMLElement | null>;
  headerRef?: RefObject<HTMLElement | null>;
  transitionRef?: RefObject<HTMLElement | null>;
  color?: string;
  particleCount?: number;
  particleShape?: 'square' | 'round';
  depth?: number;
  sway?: number;
  twinkle?: number;
  dustSpeed?: number;
  interactive?: boolean;
  hoverStrength?: number;
  intro?: boolean;
  paused?: boolean;
  onIntroStart?: () => void;
  className?: string;
}

const MAX_PARTICLES = 40000;
const STREAM_COUNT = 80;
const PARTICLES_PER_STREAM = 145;
const CASCADE_COUNT = STREAM_COUNT * PARTICLES_PER_STREAM;
const CASCADE_SPLIT = 0.36;
const STATE_WIDTH = 256;
const DISP_MAP_SIZE = 96;
const BLOOM_LEVELS = 3;
const PIXEL_BUDGET = 4.5e6;
const INTRO_SECONDS = 2.15;
const SETTLE_SECONDS = 4.5;
const SPIN_RAD_PER_SEC = 0.042;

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
  const platinum: [number, number, number] = [0.985, 0.99, 1.0];
  const slate: [number, number, number] = [0.08, 0.084, 0.096];

  return {
    rim: mixRgb(base, [0.82, 0.83, 0.87], 0.35),
    rimHot: platinum,
    rimDeep: mixRgb(base, slate, 0.58),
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

const buildLogoDust = (requested: number) => {
  const random = seeded(1337);
  const logoBudget = clamp(requested, 0, MAX_PARTICLES - CASCADE_COUNT);
  const rows = Math.max(1, Math.ceil((logoBudget + CASCADE_COUNT) / STATE_WIDTH));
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
  while (k < logoBudget && guard < logoBudget * 80) {
    guard++;
    const lx = minX + random() * (maxX - minX);
    const ly = minY + random() * (maxY - minY);
    const d = sdBlade0Cpu(lx, ly);
    if (d > -0.004) continue;

    // Sample cleanly across blade interiors with subtle diagonal brushed-silver shading and zero edge pile-up
    const edgeDepth = -d;
    const sheen = 0.55 + 0.45 * Math.sin(lx * 8.8 + ly * 4.8);
    if (random() > 0.58 + 0.42 * sheen) continue;

    const bladeIdx = k % 3;
    const [x, y] = rotateAroundPivot(lx, ly, bladeAngles[bladeIdx]!);

    const q = random();
    const tone =
      sheen > 0.76
        ? q < 0.38
          ? 3
          : q < 0.72
            ? 4
            : 2
        : q < 0.3
          ? 0
          : q < 0.6
            ? 1
            : q < 0.86
              ? 2
              : 3;

    const thickness = Math.sqrt(clamp(edgeDepth / 0.16, 0.08, 1.0));
    const safeScale = clamp(edgeDepth / 0.09, 0.12, 1.0);
    home[k * 4] = x;
    home[k * 4 + 1] = y;
    home[k * 4 + 2] = (random() * 2 - 1) * thickness * 0.45;
    home[k * 4 + 3] = tone;

    seed[k * 4] = tone === 4 ? 1.8 : random() < 0.22 ? 2.0 : 1.35;
    seed[k * 4 + 1] = random();
    seed[k * 4 + 2] = 2.6 + random() * 3.4;
    seed[k * 4 + 3] = (0.07 + random() * 0.12) * safeScale;
    k++;
  }

  const logoCount = k;

  // Deterministic stratified horizontal lanes for particle-built Lightfall streams inside the same dust Geometry
  const cascadeRand = seeded(4242);
  const lanes = new Float32Array(STREAM_COUNT);
  for (let s = 0; s < STREAM_COUNT; s++) {
    const base = -0.96 + ((s + 0.5) / STREAM_COUNT) * 1.92;
    lanes[s] = clamp(base + (cascadeRand() - 0.5) * (1.5 / STREAM_COUNT), -0.98, 0.98);
  }
  for (let s = STREAM_COUNT - 1; s > 0; s--) {
    const j = Math.floor(cascadeRand() * (s + 1));
    const tmp = lanes[s]!;
    lanes[s] = lanes[j]!;
    lanes[j] = tmp;
  }

  for (let s = 0; s < STREAM_COUNT; s++) {
    const laneU = lanes[s]!;
    const phaseOffset = (s / STREAM_COUNT + cascadeRand() * (1 / STREAM_COUNT)) % 1;
    // Calm ~12-19s loop matching Lightfall speed=0.2 feel across Stage 2
    const cycleSpeed = 0.052 + cascadeRand() * 0.032;
    const zDepth = cascadeRand();

    // Sample a guaranteed interior BLADE_0 spawn point so every flake originates from the spinning shards
    let bladeX = 0.4;
    let bladeY = 0.12;
    for (let tries = 0; tries < 40; tries++) {
      const tx = 0.21 + cascadeRand() * 0.4;
      const ty = -0.1 + cascadeRand() * 0.92;
      if (sdBlade0Cpu(tx, ty) < -0.02) {
        bladeX = tx;
        bladeY = ty;
        break;
      }
    }

    for (let m = 0; m < PARTICLES_PER_STREAM; m++) {
      if (k >= STATE_WIDTH * rows) break;
      const memberFrac = m / (PARTICLES_PER_STREAM - 1);
      home[k * 4] = bladeX;
      home[k * 4 + 1] = bladeY;
      home[k * 4 + 2] = laneU;
      home[k * 4 + 3] = memberFrac;

      seed[k * 4] = phaseOffset;
      seed[k * 4 + 1] = cycleSpeed;
      seed[k * 4 + 2] = zDepth;
      seed[k * 4 + 3] = s;
      k++;
    }
  }

  return { home, seed, count: k, logoCount, rows };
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

float sdBlade0Perim(vec2 p, out float perimFrac) {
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

float sdNexusLogoPerim(vec2 p, out float perimFrac) {
  float f0, f1, f2;
  float d0 = sdBlade0Perim(p, f0);
  float d1 = sdBlade0Perim(rotPivot(p, 2.09439510), f1);
  float d2 = sdBlade0Perim(rotPivot(p, -2.09439510), f2);
  float d = d0;
  perimFrac = f0;
  if (d1 < d) { d = d1; perimFrac = f1; }
  if (d2 < d) { d = d2; perimFrac = f2; }
  return d;
}

float sdNexusLogo(vec2 p) {
  float fp;
  return sdNexusLogoPerim(p, fp);
}
`;

const dustChunk = `
uniform float uDustTime;
uniform vec2 uTurn;
uniform float uSpin;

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

  float homeEdge = clamp(-sdNexusLogo(home.xy) / 0.05, 0.15, 1.0);
  float travel = seed.w;
  p.xy += dir * (travel * (u - 0.5));
  p.xy += perp * (0.014 * homeEdge * sin(t * (0.85 + 1.1 * random(id * 7u + 2u)) + seed.y * 19.0));

  float wobble = (0.003 + 0.008 * random(id * 7u + 1u)) * homeEdge;
  float w1 = 0.9 + 2.1 * random(id * 7u + 3u);
  float w2 = 0.9 + 2.1 * random(id * 7u + 4u);
  p += wobble * vec3(
    sin(t * w1 + seed.y * 40.0),
    cos(t * w2 + seed.z * 30.0),
    sin(t * (w1 + w2) * 0.5 + seed.w * 20.0)
  );

  // Slow glacial clockwise spin around logo pivot
  p.xy = rotPivot(p.xy, -uSpin);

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

const dispMapVertex = `#version 300 es
precision highp float;
precision highp int;

in float aIndex;

uniform sampler2D tHome;
uniform sampler2D tOffset;
uniform float uLogoCount;

out float vDisp;

void main() {
  if (aIndex >= uLogoCount) {
    vDisp = 0.0;
    gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  ivec2 cell = ivec2(int(mod(aIndex, ${STATE_WIDTH}.0)), int(floor(aIndex / ${STATE_WIDTH}.0)));
  vec4 home = texelFetch(tHome, cell, 0);
  vec3 o = texelFetch(tOffset, cell, 0).xyz;
  vDisp = smoothstep(0.018, 0.24, length(o.xy));
  gl_Position = vec4(home.xy, 0.0, 1.0);
  gl_PointSize = 11.0;
}
`;

const dispMapFragment = `#version 300 es
precision highp float;

in float vDisp;
out vec4 fragColor;

void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float w = exp(-r2 * 2.6);
  fragColor = vec4(vDisp * w, w, 0.0, 1.0);
}
`;

const outlineFragment = `#version 300 es
precision highp float;

uniform sampler2D tDispMap;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uDpr;
uniform float uTime;
uniform float uMorph;
uniform float uEncode;
uniform float uSpin;
uniform vec3 uRim;
uniform vec3 uRimHot;
uniform vec3 uRimDeep;

in vec2 vUv;
out vec4 fragColor;
${logoGeometryChunk}

void main() {
  float heroMask = 1.0 - smoothstep(0.0, 0.32, uMorph);
  if (heroMask <= 0.002) discard;

  vec2 q = (gl_FragCoord.xy / uDpr - uCenter) / uRadius;
  vec2 qRot = rotPivot(q, uSpin);
  float perimFrac;
  float dNorm = sdNexusLogoPerim(qRot, perimFrac);
  float dPx = dNorm * uRadius;
  float maxBand = max(20.0, uRadius * 0.065);
  if (abs(dPx) > maxBand) discard;

  vec2 dispTex = texture(tDispMap, qRot * 0.5 + 0.5).rg;
  float coverage = smoothstep(0.05, 0.4, dispTex.g);
  float localDisp = smoothstep(0.04, 0.52, dispTex.r / max(dispTex.g, 0.25)) * coverage;
  if (localDisp <= 0.002) discard;

  float coreW = max(1.05, uRadius * 0.0034);
  float sheathW = max(4.2, uRadius * 0.015);
  float haloW = max(11.0, uRadius * 0.038);
  float d2 = dPx * dPx;
  float core = exp(-d2 / (coreW * coreW));
  float sheath = exp(-d2 / (sheathW * sheathW));
  float halo = exp(-d2 / (haloW * haloW));
  float shimmer = 0.84 + 0.16 * sin(perimFrac * 6.2831853 * 6.0 - uTime * 2.4);

  vec3 col = (uRimHot * core * 0.92 + uRim * sheath * 0.44 + uRimDeep * halo * 0.26) * shimmer * localDisp * heroMask;
  fragColor = vec4(col * uEncode, 0.0);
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
uniform float uLogoCount;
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

uniform vec2 uHeroSpawnCenter;
uniform float uHeroSpawnRadius;
uniform vec3 uTransBounds;
uniform float uCascadeTime;
uniform float uSpinRate;
uniform float uCascadePresence;
uniform float uCascadeVisible;
uniform float uIsMobile;

out vec3 vColor;
out float vSize;
${hashChunk}
${logoGeometryChunk}
${dustChunk}

const float CASCADE_SPLIT = ${CASCADE_SPLIT.toFixed(4)};
const vec3 CASCADE_SILVER = vec3(0.84, 0.85, 0.89);
const vec3 CASCADE_CHAMPAGNE = vec3(0.96, 0.85, 0.52);
const vec3 CASCADE_GOLD = vec3(1.0, 0.757, 0.0);
const vec3 CASCADE_AMBER = vec3(1.0, 0.54, 0.0);

vec2 evalLightfallPos(vec2 entryPos, float laneU, float zDepth, float curveV) {
  float y = entryPos.y - curveV * (uTransBounds.z * 1.18);
  float curveMag = pow(abs(laneU), 1.22) * (0.11 + 0.17 * (1.0 - zDepth)) * uViewport.x;
  float x = entryPos.x + sign(laneU) * curveMag * pow(max(curveV, 0.0), 1.95);
  return vec2(x, y);
}

void main() {
  ivec2 cell = ivec2(int(mod(aIndex, ${STATE_WIDTH}.0)), int(floor(aIndex / ${STATE_WIDTH}.0)));
  uint id = uint(aIndex);
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 seed = texelFetch(tSeed, cell, 0);

  // Unified cascade particles sharing the exact same CrystalizedBall dust renderer & pixel grain
  if (id >= uint(uLogoCount)) {
    if (uCascadeVisible < 0.5 || uCascadePresence <= 0.002) {
      vColor = vec3(0.0);
      vSize = 0.0;
      gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    vec2 bladePt = home.xy;
    float laneU = home.z;
    float memberFrac = home.w;
    float phaseOffset = seed.x;
    float cycleSpeed = seed.y;
    float zDepth = seed.z;
    float streamId = seed.w;
    uint streamUint = uint(streamId + 0.5);

    float phase = fract(uCascadeTime * cycleSpeed + phaseOffset);
    float entryX = uViewport.x * (0.5 + laneU * 0.45);
    float entryY = uTransBounds.x + (0.03 + 0.09 * random(streamUint * 13u + 7u)) * uTransBounds.z;
    vec2 entryPos = vec2(entryX, entryY);

    float depthSize = mix(1.0, 0.68 + 0.52 * (1.0 - zDepth), uDepth);
    float depthFade = mix(1.22, 0.52, zDepth);
    float twinkleFreq = 2.4 + 2.2 * random(streamUint * 17u + 3u);
    float streamTwinkle = mix(1.0, 0.72 + 0.48 * sin(uCascadeTime * twinkleFreq + streamId * 4.3), 0.45);

    // Stage 1: sparse snow/leaf flakes peeling off bottom spinning shards and shifting silver -> gold
    if (phase < CASCADE_SPLIT) {
      if (memberFrac >= 0.075) {
        vColor = vec3(0.0);
        vSize = 0.0;
        gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }

      float s = phase / CASCADE_SPLIT;
      float wakeFade = memberFrac < 0.025 ? 1.0 : smoothstep(0.52, 0.92, s) * 0.62;
      if (wakeFade <= 0.002) {
        vColor = vec3(0.0);
        vSize = 0.0;
        gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }

      float primaryWeight = (streamUint % 4u) != 3u ? 1.0 : 0.22;
      float birthSpin = uSpin - phase * (1.0 / max(cycleSpeed, 0.01)) * uSpinRate;

      vec2 b0 = rotPivot(bladePt, -birthSpin);
      vec2 b1 = rotPivot(rotPivot(bladePt, -2.09439510), -birthSpin);
      vec2 b2 = rotPivot(rotPivot(bladePt, 2.09439510), -birthSpin);
      vec2 lowest = b0;
      if (b1.y < lowest.y) lowest = b1;
      if (b2.y < lowest.y) lowest = b2;
      vec2 spawnPos = uHeroSpawnCenter + lowest * uHeroSpawnRadius;

      float smoothDrop = mix(s, s * s * (3.0 - 2.0 * s), 0.30);
      float y = mix(spawnPos.y, entryY, smoothDrop);

      float tangentKick = -uHeroSpawnRadius * 0.11 * sin(s * 3.14159265) * (1.0 - 0.45 * s);
      float flutterFreq = random(streamUint * 23u + 5u);
      float flutterAmp = mix(14.0, 26.0, 1.0 - zDepth) * mix(0.6, 1.0, 1.0 - uIsMobile);
      float leafSwayX = (
        sin(s * (6.2 + 4.2 * flutterFreq) + streamId * 1.7) * flutterAmp +
        cos(s * 11.8 + streamId * 3.1) * (flutterAmp * 0.34)
      ) * sin(s * 3.14159265);
      float leafBobY = sin(s * 9.0 + streamId * 2.3) * 4.5 * sin(s * 3.14159265);

      float spreadT = pow(s, 2.65);
      vec2 pos = vec2(mix(spawnPos.x, entryX, spreadT) + tangentKick + leafSwayX, y + leafBobY);

      if (memberFrac > 0.001) {
        float grainAngle = random(id * 11u + 3u) * 6.2831853 + s * (1.8 + 2.2 * random(id * 11u + 5u));
        float grainRad = mix(1.4, 3.8, random(id * 11u + 7u)) * (1.0 - smoothstep(0.75, 1.0, s) * 0.72);
        pos += vec2(cos(grainAngle), sin(grainAngle)) * grainRad;
      }

      float leftGuard = mix(
        mix(smoothstep(uViewport.x * 0.42, uViewport.x * 0.60, pos.x), 1.0, smoothstep(uTransBounds.x + 36.0, uTransBounds.x - 10.0, pos.y)),
        1.0,
        uIsMobile
      );
      float mobileGalleryZone =
        smoothstep(uTransBounds.x - 10.0, uTransBounds.x + 65.0, pos.y) *
        (1.0 - smoothstep(uHeroSpawnCenter.y - uHeroSpawnRadius * 0.92, uHeroSpawnCenter.y - uHeroSpawnRadius * 0.48, pos.y));
      float mobileDim = mix(1.0, mix(1.0, 0.32, mobileGalleryZone), uIsMobile);

      float nearTrans = 1.0 - smoothstep(uTransBounds.x + 30.0, uTransBounds.x + 170.0, pos.y);
      float morphMask = mix(1.0 - smoothstep(0.12, 0.48, uMorph), 1.0, nearTrans);
      float bandV = (uTransBounds.x - pos.y) / max(uTransBounds.z, 1.0);
      float botEnv = 1.0 - smoothstep(0.56, 0.88, bandV);
      float birthFade = smoothstep(0.0, 0.14, s);

      float totalWeight = 0.84 * primaryWeight * wakeFade * birthFade * leftGuard * mobileDim * morphMask * botEnv * uCascadePresence;
      if (totalWeight <= 0.002) {
        vColor = vec3(0.0);
        vSize = 0.0;
        gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }

      vec3 silverBase = mix(uTones[3], CASCADE_SILVER, 0.45);
      vec3 flakeCol = mix(mix(silverBase, CASCADE_CHAMPAGNE, smoothstep(0.08, 0.48, s)), CASCADE_GOLD, smoothstep(0.42, 0.86, s));

      float grainSize = mix(2.05, 1.35, zDepth) * uPointScale * (memberFrac < 0.025 ? 1.0 : 0.78);
      gl_Position = vec4(pos / uViewport * 2.0 - 1.0, 0.0, 1.0);
      float px = grainSize * uDpr;
      gl_PointSize = px + 2.0;
      vSize = px;
      vColor = flakeCol * totalWeight * streamTwinkle * depthFade * uEncode;
      return;
    }

    // Stage 2: curved golden Lightfall star heads & curved stardust tails built from unified gl.POINTS particles
    float v = clamp((phase - CASCADE_SPLIT) / (1.0 - CASCADE_SPLIT), 0.0, 1.0);

    if (memberFrac < 0.08) {
      // Star tip cluster (~12 crisp grains)
      float rAngle = random(id * 11u + 3u) * 6.2831853;
      float rDist = memberFrac < 0.008 ? 0.0 : pow(random(id * 11u + 7u), 0.7) * mix(1.9, 1.1, zDepth);
      vec2 pos = evalLightfallPos(entryPos, laneU, zDepth, v) + vec2(cos(rAngle), sin(rAngle)) * rDist;

      float bandV = (uTransBounds.x - pos.y) / max(uTransBounds.z, 1.0);
      float botEnv = 1.0 - smoothstep(0.56, 0.88, bandV);
      float topEnv = smoothstep(uTransBounds.x + 56.0, uTransBounds.x - 10.0, pos.y);
      float weight = (memberFrac < 0.008 ? 0.98 : 0.50) * streamTwinkle * depthFade * topEnv * botEnv * uCascadePresence;
      if (weight <= 0.002) {
        vColor = vec3(0.0);
        vSize = 0.0;
        gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }

      vec3 hotHead = mix(CASCADE_GOLD, vec3(1.0), 0.62);
      float dotSize = mix(2.35, 1.4, zDepth) * depthSize * uPointScale;
      gl_Position = vec4(pos / uViewport * 2.0 - 1.0, 0.0, 1.0);
      float px = dotSize * uDpr;
      gl_PointSize = px + 2.0;
      vSize = px;
      vColor = hotHead * weight * uEncode;
      return;
    }

    // Curved stardust tail (~133 fine particles tapering smoothly along each Lightfall streak)
    float uTail = (memberFrac - 0.08) / 0.92;
    float tailFrac = pow(uTail, 1.28);
    float tailLenV = mix(0.38, 0.60, 1.0 - zDepth) * smoothstep(-0.02, 0.22, v);
    float sampleV = v - tailFrac * tailLenV;

    vec2 pos = evalLightfallPos(entryPos, laneU, zDepth, sampleV);
    vec2 pPrev = evalLightfallPos(entryPos, laneU, zDepth, sampleV - 0.012);
    vec2 pNext = evalLightfallPos(entryPos, laneU, zDepth, sampleV + 0.012);
    vec2 tanVec = pPrev - pNext;
    float tanLen = length(tanVec);
    vec2 dir = tanLen > 1e-4 ? tanVec / tanLen : vec2(0.0, 1.0);
    vec2 perp = vec2(-dir.y, dir.x);

    float rSigned = (random(id * 13u + 5u) - 0.5) * 2.0;
    pos += perp * (rSigned * mix(0.4, 2.1, pow(tailFrac, 1.45)));

    float topEnv = smoothstep(uTransBounds.x + 42.0, uTransBounds.x - 14.0, pos.y);
    float bandV = (uTransBounds.x - pos.y) / max(uTransBounds.z, 1.0);
    float botEnv = 1.0 - smoothstep(0.56, 0.88, bandV);
    float entryGrowth = smoothstep(-0.02, 0.08, v);

    float sparklePhase = uCascadeTime * (2.6 + 3.8 * random(id * 7u + 11u)) + random(id * 7u + 13u) * 6.2831853;
    float grainSparkle = mix(0.88, 0.72 + 0.42 * sin(sparklePhase), 0.35 + 0.4 * tailFrac);
    float fall = pow(max(1.0 - tailFrac, 0.0), 1.48) * (1.0 - smoothstep(0.76, 1.0, tailFrac));
    float weight = 0.72 * fall * streamTwinkle * grainSparkle * depthFade * topEnv * botEnv * entryGrowth * uCascadePresence;

    if (weight <= 0.002) {
      vColor = vec3(0.0);
      vSize = 0.0;
      gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    vec3 tailCol = mix(CASCADE_GOLD, CASCADE_AMBER, tailFrac * 0.55);
    float dotSize = mix(2.02, 0.94, pow(tailFrac, 0.85)) * depthSize * uPointScale;
    gl_Position = vec4(pos / uViewport * 2.0 - 1.0, 0.0, 1.0);
    float px = dotSize * uDpr;
    gl_PointSize = px + 2.0;
    vSize = px;
    vColor = tailCol * weight * uEncode;
    return;
  }

  // Logo particles (0 .. uLogoCount - 1)
  float life;
  vec3 p = drift(home, seed, id, life);
  if (uStirred > 0.5) p += texelFetch(tOffset, cell, 0).xyz;

  float reveal = 1.0;
  float introSizeScale = 1.0;
  float introGlow = 0.0;

  if (uReveal < 0.999) {
    float rA = random(id * 17u + 3u);
    float rB = random(id * 17u + 11u);
    float rC = random(id * 17u + 23u);
    float rD = random(id * 17u + 37u);

    float startDelay = rA * 0.24;
    float endTime = min(startDelay + 0.68 + rB * 0.14, 1.0);
    float rawT = clamp((uReveal - startDelay) / max(endTime - startDelay, 0.01), 0.0, 1.0);

    // Smooth acceleration from wide drift + magnetic ease-out into exact blade positions
    float easeIn = rawT * rawT * (3.0 - 2.0 * rawT);
    float easeOut = 1.0 - pow(1.0 - rawT, 3.6);
    float arrive = mix(easeIn, easeOut, 0.65);
    float scatterAmt = 1.0 - arrive;

    // Borderless wide scattered cloud around the logo with organic density taper
    float scatterAngle = rC * 6.2831853;
    float scatterDist = 0.55 + 1.85 * pow(rD, 0.78);
    vec2 scatterDir = vec2(cos(scatterAngle), sin(scatterAngle));
    vec2 outwardBias = normalize(home.xy + vec2(1e-4)) * (0.28 + 0.45 * rB);
    vec2 scatterXY = scatterDir * scatterDist + outwardBias;
    float scatterZ = (rA - 0.5) * 1.4;

    // Gentle pinwheel vortex swirl + perpendicular drift wave as particles flow home
    float swirlAng = scatterAmt * scatterAmt * (0.72 + 0.48 * rB);
    float cs = cos(swirlAng);
    float sn = sin(swirlAng);
    vec2 curvedOffset = vec2(
      scatterXY.x * cs - scatterXY.y * sn,
      scatterXY.x * sn + scatterXY.y * cs
    );
    float midFlight = sin(arrive * 3.14159265);
    vec2 perp = vec2(-scatterDir.y, scatterDir.x);
    vec2 wave = perp * (sin(arrive * 4.5 + rC * 6.2831853) * midFlight * 0.14);

    p.xy += curvedOffset * scatterAmt + wave;
    p.z += scatterZ * scatterAmt;

    // Fade in softly as a shimmering scattered cloud, brightening smoothly into crisp blades
    float cloudFade = smoothstep(0.0, 0.16, uReveal - rA * 0.07);
    reveal = mix(cloudFade * 0.8, 1.0, arrive);
    introSizeScale = mix(0.68, 1.0, arrive);
    introGlow = 0.18 * midFlight;
  }

  float front = p.z * 0.5 + 0.5;
  float depthSize = mix(1.0, 0.72 + 0.56 * front, uDepth);
  float depthLight = mix(1.0, 0.48 + 0.66 * front, uDepth);
  float blink = sin(uDustTime * (2.2 + 5.8 * random(id * 7u + 5u)) + random(id * 7u + 6u) * 6.2831853);
  float twinkle = mix(1.0, smoothstep(-0.85, -0.5, blink), uTwinkle);
  float fade = smoothstep(0.03, 0.14, life);
  float alpha = random(id * 7u + 9u) < 0.55 || home.w > 3.5 ? 1.0 : 0.68;

  vec2 heroScreen = uCenter + p.xy * uRadius;
  vec2 screen = heroScreen;

  // Scroll-to-navbar flow: particles peel upward from center hero into the top-left corner dock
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

    vec2 spunHome = rotPivot(home.xy, -uSpin);
    vec2 navLocal = mix(p.xy, spunHome + (p.xy - spunHome) * 0.45, 0.65);
    vec2 navScreen = uNavCenter + navLocal * uNavRadius;

    // Graceful Bezier silver silk ribbon curving smoothly into top-left dock without clipping top edge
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

    // Keep docked top-left corner particle mark crisp and balanced (~1150 particles)
    float navKeep = float(id) <= 1150.0 ? 1.0 : 0.0;
    navDensityMask = mix(1.0, navKeep, smoothstep(0.32, 0.90, localT));

    sizeScale = mix(1.0, 0.34, easedT) + 0.18 * inFlight;
    flightBoost = 0.25 * inFlight;
    navGain = mix(1.0, 0.68, easedT);
    fade = mix(fade, 0.94, localT * 0.65);
    reveal = mix(reveal, 1.0, localT);
  }

  float size = seed.x * uPointScale * sizeScale * (0.38 + 0.92 * life) * depthSize * introSizeScale;
  gl_Position = vec4(screen / uViewport * 2.0 - 1.0, 0.0, 1.0);
  float px = size * uDpr;
  gl_PointSize = navDensityMask > 0.01 ? (px + 1.8) : 0.0;
  vSize = px;

  int tone = int(home.w + 0.5);
  vec3 color = uTones[tone] + uRimTone * (flightBoost * 0.24);
  vColor =
    color *
    navGain *
    navDensityMask *
    (1.0 + flightBoost * 0.32 + introGlow) *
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
uniform float uLogoCount;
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
  uint id = uint(cell.y * ${STATE_WIDTH} + cell.x);
  if (uReset > 0.5 || id >= uint(uLogoCount)) {
    outOffset = vec4(0.0);
    outVelocity = vec4(0.0);
    return;
  }
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 seed = texelFetch(tSeed, cell, 0);
  vec3 o = texelFetch(tOffset, cell, 0).xyz;
  vec3 v = texelFetch(tVelocity, cell, 0).xyz;
  float life;
  vec3 base = drift(home, seed, id, life);
  vec3 p = base + o;

  // Wide brush scatter + balanced critically-damped return spring (~1.8-2.2s settle)
  vec2 gap = p.xy - uBrush.xy;
  float gapSq = dot(gap, gap);
  float touch = exp(-gapSq / 0.14) * uBrushPower;
  vec2 pushDir = gap / max(sqrt(gapSq), 0.04);
  float brushSpd = length(uBrush.zw);
  vec3 scatterVel = vec3(
    uBrush.zw * 1.25 + pushDir * (0.95 * min(brushSpd, 3.5)),
    (random(id * 11u + 3u) - 0.5) * 0.9 * min(brushSpd, 3.0)
  );

  float k = mix(5.2, 10.5, random(id * 7u + 11u)) * (1.0 + 0.35 * dot(o, o));
  float kActive = k * (1.0 - 0.6 * clamp(touch, 0.0, 1.0));
  vec3 acc = -kActive * o - 2.12 * sqrt(kActive) * v;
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

// Gold-selective HDR bloom extraction so silver blades stay sharp while gold flakes & Lightfall trails emit silky optical bloom
const bloomExtractFragment = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uDecode;

in vec2 vUv;
out vec4 fragColor;

vec3 goldSample(vec2 uv) {
  vec3 c = max(texture(uSource, uv).rgb * uDecode, 0.0);
  float goldChroma = smoothstep(0.06, 0.30, max(c.r - c.b, 0.0));
  return min(c * goldChroma * 0.85, vec3(6.0));
}

void main() {
  vec3 acc = goldSample(vUv - uTexel);
  acc += goldSample(vUv + uTexel);
  acc += goldSample(vUv + vec2(uTexel.x, -uTexel.y));
  acc += goldSample(vUv + vec2(-uTexel.x, uTexel.y));
  fragColor = vec4(acc * 0.25, 1.0);
}
`;

const bloomDownsampleFragment = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform vec2 uTexel;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 c = texture(uSource, vUv - uTexel).rgb;
  c += texture(uSource, vUv + uTexel).rgb;
  c += texture(uSource, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
  c += texture(uSource, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  fragColor = vec4(c * 0.25, 1.0);
}
`;

const bloomBlurFragment = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform vec2 uStep;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 c = texture(uSource, vUv).rgb * 0.181862;
  c += (texture(uSource, vUv + uStep * 1.423135).rgb + texture(uSource, vUv - uStep * 1.423135).rgb) * 0.284316;
  c += (texture(uSource, vUv + uStep * 3.326702).rgb + texture(uSource, vUv - uStep * 3.326702).rgb) * 0.106598;
  c += (texture(uSource, vUv + uStep * 5.242989).rgb + texture(uSource, vUv - uStep * 5.242989).rgb) * 0.018156;
  fragColor = vec4(c, 1.0);
}
`;

const compositeFragment = `#version 300 es
precision highp float;

uniform sampler2D tScene;
uniform sampler2D tBloom0;
uniform sampler2D tBloom1;
uniform sampler2D tBloom2;
uniform float uBloomStrength;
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
  if (uBloomStrength > 0.001) {
    vec3 halo = texture(tBloom0, vUv).rgb * 0.45;
    halo += texture(tBloom1, vUv).rgb * 0.35;
    halo += texture(tBloom2, vUv).rgb * 0.20;
    light += halo * uBloomStrength;
  }
  float peak = max(light.r, max(light.g, light.b));
  light += vec3(max(peak - 1.7, 0.0) * 0.22);
  vec3 shown = soften(light);
  float alpha = clamp(max(shown.r, max(shown.g, shown.b)), 0.0, 1.0);
  fragColor = vec4(shown, alpha);
}
`;

interface RuntimeSettings {
  palette: ReturnType<typeof buildSilverPalette>;
  particleCount: number;
  particleShape: 'square' | 'round';
  depth: number;
  sway: number;
  twinkle: number;
  dustSpeed: number;
  interactive: boolean;
  hoverStrength: number;
  intro: boolean;
  paused: boolean;
}

export function NexusParticleLogo({
  heroAnchorRef,
  navSlotRef,
  headerRef,
  transitionRef,
  color = '#c4c6ce',
  particleCount = 28000,
  particleShape = 'round',
  depth = 0.7,
  sway = 0.32,
  twinkle = 0.72,
  dustSpeed = 1.35,
  interactive = true,
  hoverStrength = 0.8,
  intro = true,
  paused = false,
  onIntroStart,
  className = '',
}: NexusParticleLogoProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<RuntimeSettings | null>(null);
  const refsRef = useRef({ heroAnchorRef, navSlotRef, headerRef, transitionRef, onIntroStart });
  const wakeRef = useRef<(() => void) | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const palette = useMemo(() => buildSilverPalette(color), [color]);

  useEffect(() => {
    refsRef.current = { heroAnchorRef, navSlotRef, headerRef, transitionRef, onIntroStart };
    settingsRef.current = {
      palette,
      particleCount,
      particleShape,
      depth,
      sway,
      twinkle,
      dustSpeed,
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
      const id = requestAnimationFrame(() => {
        setWebglUnsupported(true);
        refsRef.current.onIntroStart?.();
      });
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

    const createBloomTarget = () =>
      new RenderTarget(gl, {
        width: 1,
        height: 1,
        depth: false,
        type: gl2.HALF_FLOAT,
        format: gl.RGBA,
        internalFormat: gl2.RGBA16F,
        minFilter: gl.LINEAR,
        magFilter: gl.LINEAR,
      });

    const bloomA = halfFloat ? Array.from({ length: BLOOM_LEVELS }, createBloomTarget) : [];
    const bloomB = halfFloat ? Array.from({ length: BLOOM_LEVELS }, createBloomTarget) : [];

    const dispTarget = halfFloat
      ? new RenderTarget(gl, {
          width: DISP_MAP_SIZE,
          height: DISP_MAP_SIZE,
          depth: false,
          type: gl2.HALF_FLOAT,
          format: gl.RGBA,
          internalFormat: gl2.RGBA16F,
          minFilter: gl.LINEAR,
          magFilter: gl.LINEAR,
        })
      : null;

    const dustShared = {
      uDustTime: { value: 0 },
      uTurn: { value: [0, 0] },
      uSpin: { value: 0 },
      tHome: { value: blank },
      tSeed: { value: blank },
    };

    const sharedCenter = { value: [0, 0] };
    const sharedRadius = { value: 300 };
    const sharedDpr = { value: 1 };
    const sharedMorph = { value: 0 };
    const sharedLogoCount = { value: 28000 };

    const dustUniforms = {
      ...dustShared,
      tOffset: { value: blank },
      uStirred: { value: 0 },
      uLogoCount: sharedLogoCount,
      uCenter: sharedCenter,
      uNavCenter: { value: [0, 0] },
      uViewport: { value: [1, 1] },
      uRadius: sharedRadius,
      uNavRadius: { value: 11 },
      uDpr: sharedDpr,
      uDepth: { value: 0.7 },
      uTwinkle: { value: 0.72 },
      uPointScale: { value: 1 },
      uReveal: { value: 0 },
      uEncode: { value: encode },
      uMorph: sharedMorph,
      uTones: { value: new Array<number>(15).fill(1) },
      uRimTone: { value: [1, 1, 1] },
      uShape: { value: 1 },
      uHeroSpawnCenter: { value: [0, 0] },
      uHeroSpawnRadius: { value: 300 },
      uTransBounds: { value: [-100, -400, 300] },
      uCascadeTime: { value: 14.0 },
      uSpinRate: { value: SPIN_RAD_PER_SEC },
      uCascadePresence: { value: 0 },
      uCascadeVisible: { value: 0 },
      uIsMobile: { value: 0 },
    };

    const dispMapUniforms = {
      tHome: dustShared.tHome,
      tOffset: { value: blank },
      uLogoCount: sharedLogoCount,
    };

    const outlineUniforms = {
      tDispMap: { value: dispTarget ? dispTarget.texture : blank },
      uCenter: sharedCenter,
      uRadius: sharedRadius,
      uDpr: sharedDpr,
      uTime: { value: 0 },
      uMorph: sharedMorph,
      uEncode: { value: encode },
      uSpin: dustShared.uSpin,
      uRim: { value: [1, 1, 1] },
      uRimHot: { value: [1, 1, 1] },
      uRimDeep: { value: [0.3, 0.3, 0.35] },
    };

    const stirUniforms = {
      ...dustShared,
      tOffset: { value: blank },
      tVelocity: { value: blank },
      uDt: { value: 0.016 },
      uReset: { value: 1 },
      uLogoCount: sharedLogoCount,
      uBrush: { value: [0, 0, 0, 0] },
      uBrushPower: { value: 0 },
      uKick: { value: [0, 0, 0, 0] },
    };

    const bloomExtractUniforms = {
      uSource: { value: sceneTarget.texture },
      uTexel: { value: [0.001, 0.001] },
      uDecode: { value: 1 / encode },
    };

    const bloomDownsampleUniforms = {
      uSource: { value: blank },
      uTexel: { value: [0.002, 0.002] },
    };

    const bloomBlurUniforms = {
      uSource: { value: blank },
      uStep: { value: [0.002, 0] },
    };

    const compositeUniforms = {
      tScene: { value: sceneTarget.texture },
      tBloom0: { value: bloomA[0] ? bloomA[0].texture : blank },
      tBloom1: { value: bloomA[1] ? bloomA[1].texture : blank },
      tBloom2: { value: bloomA[2] ? bloomA[2].texture : blank },
      uBloomStrength: { value: halfFloat ? 0.5 : 0 },
      uDecode: { value: 1 / encode },
    };

    const additive = (program: Program) => {
      program.setBlendFunc(gl.ONE, gl.ONE);
      return program;
    };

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

    const dispProgram = dispTarget
      ? additive(
          new Program(gl, {
            vertex: dispMapVertex,
            fragment: dispMapFragment,
            uniforms: dispMapUniforms,
            transparent: true,
            depthTest: false,
            depthWrite: false,
          })
        )
      : null;

    const outlineMesh = dispTarget
      ? new Mesh(gl, {
          geometry,
          program: additive(
            new Program(gl, {
              vertex: passVertex,
              fragment: outlineFragment,
              uniforms: outlineUniforms,
              transparent: true,
              depthTest: false,
              depthWrite: false,
            })
          ),
        })
      : null;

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

    const bloomExtractMesh = halfFloat
      ? new Mesh(gl, {
          geometry,
          program: new Program(gl, {
            vertex: passVertex,
            fragment: bloomExtractFragment,
            uniforms: bloomExtractUniforms,
            depthTest: false,
            depthWrite: false,
          }),
        })
      : null;

    const bloomDownsampleMesh = halfFloat
      ? new Mesh(gl, {
          geometry,
          program: new Program(gl, {
            vertex: passVertex,
            fragment: bloomDownsampleFragment,
            uniforms: bloomDownsampleUniforms,
            depthTest: false,
            depthWrite: false,
          }),
        })
      : null;

    const bloomBlurMesh = halfFloat
      ? new Mesh(gl, {
          geometry,
          program: new Program(gl, {
            vertex: passVertex,
            fragment: bloomBlurFragment,
            uniforms: bloomBlurUniforms,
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
      logoCount: number;
      home: Texture;
      seed: Texture;
      mesh: Mesh;
      dispMesh: Mesh | null;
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
        sharedLogoCount.value = 0;
        return;
      }
      const data = buildLogoDust(total);
      const indices = new Float32Array(data.count);
      for (let i = 0; i < data.count; i++) indices[i] = i;
      const points = new Geometry(gl, { aIndex: { size: 1, data: indices } });
      sharedLogoCount.value = data.logoCount;
      dust = {
        requested: total,
        rows: data.rows,
        logoCount: data.logoCount,
        home: dataTexture(data.home, data.rows),
        seed: dataTexture(data.seed, data.rows),
        mesh: new Mesh(gl, { mode: gl.POINTS, geometry: points, program: dustProgram }),
        dispMesh: dispProgram ? new Mesh(gl, { mode: gl.POINTS, geometry: points, program: dispProgram }) : null,
        read: stirMesh ? stateTarget(data.rows) : null,
        write: stirMesh ? stateTarget(data.rows) : null,
      };
      dustShared.tHome.value = dust.home;
      dustShared.tSeed.value = dust.seed;
      resetStir();
      stirring = 0;
    };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    let width = 1;
    let height = 1;
    let raf = 0;
    let last = performance.now();
    let dustTime = 0;
    let outlineTime = 0;
    let swayClock = 0;
    let spinClock = 0;
    let cascadeClock = 14.0;
    let introClock = 0;
    let introNotified = false;
    let morphClock = 0;
    let alive = true;
    let surge = 0;
    let stirring = 0;
    let stirEnergy = 0;
    let kick: { x: number; y: number; strength: number } | null = null;

    const pointer = { x: 0, y: 0, inside: false, fresh: true };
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

      let bw = gl.canvas.width;
      let bh = gl.canvas.height;
      for (let i = 0; i < bloomA.length; i++) {
        bw = Math.max(2, Math.floor(bw / 2));
        bh = Math.max(2, Math.floor(bh / 2));
        bloomA[i]!.setSize(bw, bh);
        bloomB[i]!.setSize(bw, bh);
      }
    };

    const resize = () => {
      resizePending = true;
      start();
    };

    const measureTargets = () => {
      const { heroAnchorRef: heroRef, navSlotRef: navRef, transitionRef: transRef } = refsRef.current;

      let heroCx = width * 0.5;
      let heroCyDom = height * 0.5;
      let rawHeroCx = heroCx;
      let rawHeroCyDom = heroCyDom;
      let heroR = Math.min(width, height) * 0.38;

      const heroEl = heroRef.current;
      if (heroEl) {
        const rect = heroEl.getBoundingClientRect();
        if (rect.width > 4 && rect.height > 4) {
          heroCx = rect.left + rect.width * 0.5;
          heroCyDom = rect.top + rect.height * 0.5;
          rawHeroCx = heroCx;
          rawHeroCyDom = heroCyDom;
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

      const fallbackTransH = Math.max(260, Math.round(height * 0.34));
      let transTopDom = height;
      let transBottomDom = height + fallbackTransH;
      let transHeight = fallbackTransH;

      const transEl = transRef?.current;
      if (transEl) {
        const rect = transEl.getBoundingClientRect();
        if (rect.height > 4) {
          transTopDom = rect.top;
          transBottomDom = rect.bottom;
          transHeight = rect.height;
        }
      }

      return {
        heroCx,
        heroCyDom,
        rawHeroCx,
        rawHeroCyDom,
        heroR,
        navCx,
        navCyDom,
        navR,
        transTopDom,
        transBottomDom,
        transHeight,
      };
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

      const headerEl = refsRef.current.headerRef?.current;
      if (headerEl) {
        const navProgress = smooth(0.18, 0.78, smoothMorph);
        headerEl.style.setProperty('--nav-logo-progress', navProgress.toFixed(4));
      }

      const presence = smooth(0, 0.4, introClock);

      const {
        heroCx,
        heroCyDom: measuredHeroCyDom,
        rawHeroCx,
        rawHeroCyDom,
        heroR,
        navCx,
        navCyDom,
        navR,
        transTopDom,
        transBottomDom,
        transHeight,
      } = measureTargets();
      const heroCyDom = Math.max(measuredHeroCyDom, navCyDom + heroR * 0.42);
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
      stirEnergy = stirEnergy * Math.exp(-dt / 0.75) + brushPower * Math.min(brushSpeed, 4) * dt;

      if (moving) {
        dustTime += dt * Math.max(0, s.dustSpeed) * (1 + surge * 0.4);
        outlineTime += dt;
        swayClock += dt * Math.max(0, s.dustSpeed);
        spinClock += dt * SPIN_RAD_PER_SEC;
        cascadeClock += dt;
      }

      rebuildDust(s.particleCount);
      const pColors = s.palette;

      const heroCyWebgl = height - heroCyDom;
      const navCyWebgl = height - navCyDom;

      dustShared.uDustTime.value = dustTime;
      dustShared.uSpin.value = spinClock;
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

      sharedCenter.value = [heroCx, heroCyWebgl];
      sharedRadius.value = heroR;
      sharedDpr.value = renderer.dpr;
      sharedMorph.value = smoothMorph;

      const cascadeVisible =
        transBottomDom > -40 && (rawHeroCyDom - heroR < height + 120 || transTopDom < height + 60);

      dustUniforms.uNavCenter.value = [navCx, navCyWebgl];
      dustUniforms.uNavRadius.value = navR;
      dustUniforms.uViewport.value = [width, height];
      dustUniforms.uDepth.value = clamp(s.depth, 0, 1);
      dustUniforms.uTwinkle.value = clamp(s.twinkle, 0, 1);
      dustUniforms.uPointScale.value = Math.max(1.38, heroR / 225);
      dustUniforms.uReveal.value = introClock;
      dustUniforms.uTones.value = pColors.tones.flat();
      dustUniforms.uRimTone.value = pColors.rim;
      dustUniforms.uShape.value = s.particleShape === 'square' ? 0 : 1;
      dustUniforms.uHeroSpawnCenter.value = [rawHeroCx, height - rawHeroCyDom];
      dustUniforms.uHeroSpawnRadius.value = heroR;
      dustUniforms.uTransBounds.value = [
        height - transTopDom,
        height - transBottomDom,
        Math.max(transHeight, 1),
      ];
      dustUniforms.uCascadeTime.value = cascadeClock;
      dustUniforms.uCascadePresence.value = smooth(0.42, 0.96, introClock);
      dustUniforms.uCascadeVisible.value = cascadeVisible ? 1 : 0;
      dustUniforms.uIsMobile.value = width < 1024 ? 1 : 0;

      outlineUniforms.uTime.value = outlineTime;
      outlineUniforms.uRim.value = pColors.rim;
      outlineUniforms.uRimHot.value = pColors.rimHot;
      outlineUniforms.uRimDeep.value = pColors.rimDeep;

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
      const currentOffsetTex = layer && layer.read ? layer.read.textures[0]! : blank;
      dustUniforms.uStirred.value = stirred ? 1 : 0;
      dustUniforms.tOffset.value = currentOffsetTex;
      dispMapUniforms.tOffset.value = currentOffsetTex;

      gl.clearColor(0, 0, 0, 0);
      if (stirred && smoothMorph < 0.32 && dust && dust.dispMesh && dispTarget && outlineMesh) {
        renderer.render({ scene: dust.dispMesh, target: dispTarget, clear: true });
        renderer.render({ scene: outlineMesh, target: sceneTarget, clear: true });
        renderer.render({ scene: dust.mesh, target: sceneTarget, clear: false });
      } else if (dust) {
        renderer.render({ scene: dust.mesh, target: sceneTarget, clear: true });
      } else {
        renderer.bindFramebuffer({ target: gl.FRAMEBUFFER, buffer: sceneTarget.buffer });
        gl.clear(gl.COLOR_BUFFER_BIT);
      }

      // Gold-selective 3-level optical HDR Gaussian bloom pass
      if (bloomExtractMesh && bloomDownsampleMesh && bloomBlurMesh && bloomA.length === BLOOM_LEVELS) {
        if (cascadeVisible) {
          bloomExtractUniforms.uSource.value = sceneTarget.texture;
          bloomExtractUniforms.uTexel.value = [1 / Math.max(gl.canvas.width, 1), 1 / Math.max(gl.canvas.height, 1)];
          renderer.render({ scene: bloomExtractMesh, target: bloomA[0]!, clear: true });

          for (let lvl = 1; lvl < BLOOM_LEVELS; lvl++) {
            const src = bloomA[lvl - 1]!;
            bloomDownsampleUniforms.uSource.value = src.texture;
            bloomDownsampleUniforms.uTexel.value = [1 / Math.max(src.width, 1), 1 / Math.max(src.height, 1)];
            renderer.render({ scene: bloomDownsampleMesh, target: bloomA[lvl]!, clear: true });
          }

          for (let lvl = 0; lvl < BLOOM_LEVELS; lvl++) {
            const a = bloomA[lvl]!;
            const b = bloomB[lvl]!;
            const invW = 1 / Math.max(a.width, 1);
            const invH = 1 / Math.max(a.height, 1);

            bloomBlurUniforms.uSource.value = a.texture;
            bloomBlurUniforms.uStep.value = [invW, 0];
            renderer.render({ scene: bloomBlurMesh, target: b, clear: true });

            bloomBlurUniforms.uSource.value = b.texture;
            bloomBlurUniforms.uStep.value = [0, invH];
            renderer.render({ scene: bloomBlurMesh, target: a, clear: true });
          }
          compositeUniforms.uBloomStrength.value = 0.5;
        } else {
          compositeUniforms.uBloomStrength.value = 0;
        }
      }

      renderer.render({ scene: compositeMesh, clear: true });
      if (!introNotified) {
        introNotified = true;
        refsRef.current.onIntroStart?.();
      }

      const settling =
        Math.abs(scrollTarget - morphClock) > 0.001 ||
        surge > 0.002 ||
        stirring > 0 ||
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
      if (Math.hypot(kx, ky) > 1.35 && scrollTarget < 0.8) return;
      if (Math.hypot(kx, ky) > 1.75) return;

      const strength = clamp(s.hoverStrength, 0, 1);
      kick = { x: kx, y: ky, strength: strength * 1.45 };
      surge = Math.max(surge, strength * 1.05);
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
    const transEl = refsRef.current.transitionRef?.current;
    if (transEl) resizeObserver.observe(transEl);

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
      bloomA.forEach(disposeTarget);
      bloomB.forEach(disposeTarget);
      disposeTarget(dispTarget);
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
