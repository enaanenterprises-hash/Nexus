import { DISSOLVE_CLUSTERS } from "./nexus-particle-network";

export const MAX_PARTICLES = 64000;
export const STATE_WIDTH = 256;
export const HERO_FLAKES = 480;
export const EXTRA_PARTICLES = HERO_FLAKES;

export const VANGUARD_PER_CLUSTER = 3;
export const VANGUARD_SUBSTEPS = 10;
export const TOTAL_STAMP_COUNT = DISSOLVE_CLUSTERS * VANGUARD_PER_CLUSTER * VANGUARD_SUBSTEPS;

export const passVertex = `#version 300 es
in vec2 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

export const hashChunk = `
uint scramble(uint v) {
  v = v * 747796405u + 2891336453u;
  uint w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}

float random(uint v) {
  return float(scramble(v)) * (1.0 / 4294967295.0);
}
`;

export const logoGeometryChunk = `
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

export const dustChunk = `
uniform float uDustTime;
uniform vec2 uTurn;
uniform float uSpin;
uniform float uLagStrength;

vec3 drift(vec4 home, vec4 seed, uint id, out float life, out float trailAtten) {
  vec3 p = home.xyz;
  float t = uDustTime;
  float u = fract(t / seed.z + seed.y);
  life = sin(3.14159265 * u);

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

  // Slow glacial clockwise spin + organic trailing particle inertia inside the spinning logo
  float rPivot = length(p.xy - NEXUS_PIVOT);
  float edgeSoft = clamp(-sdNexusLogo(home.xy) / 0.08, 0.0, 1.0);
  float rLag = random(id * 11u + 19u);
  float lagAngle = 0.0;
  trailAtten = 1.0;

  if (rLag < 0.78) {
    lagAngle = (0.014 + 0.032 * (1.0 - edgeSoft * 0.6)) * (0.25 + 0.75 * rPivot) * u * uLagStrength;
  } else {
    float wakeT = (rLag - 0.78) / 0.22;
    lagAngle =
      (0.048 + 0.115 * wakeT * (1.0 - edgeSoft * 0.45)) *
      (0.35 + 0.65 * rPivot) *
      smoothstep(0.05, 0.95, u) *
      uLagStrength;
    trailAtten = mix(1.0, 0.62, smoothstep(0.04, 0.14, lagAngle));
  }

  p.xy = rotPivot(p.xy, -uSpin + lagAngle);
  if (rLag >= 0.78) {
    vec2 outDir = normalize(p.xy - NEXUS_PIVOT + vec2(1e-4));
    p.xy += outDir * (lagAngle * 0.14);
  }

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

// Shared unified 96-cluster shooting-star trajectory (requires tHome & tNetworkTarget declared above)
export const trajectoryChunk = `
uniform vec2 uCenter;
uniform vec2 uViewport;
uniform float uRadius;
uniform vec3 uFlightBounds;
uniform float uHeroBottomY;
uniform vec2 uNetCore;
uniform float uReleaseSpin;
uniform float uIsMobile;

vec2 cubicHermite(vec2 p0, vec2 v0, vec2 p1, vec2 v1, float t) {
  float t2 = t * t;
  float t3 = t2 * t;
  float h00 = 2.0 * t3 - 3.0 * t2 + 1.0;
  float h10 = t3 - 2.0 * t2 + t;
  float h01 = -2.0 * t3 + 3.0 * t2;
  float h11 = t3 - t2;
  return h00 * p0 + h10 * v0 + h01 * p1 + h11 * v1;
}

// 3D perspective vault meridian directly spanning lower Hero shards into upper Network canopy
vec2 evalDomePoint(float laneU, float zDepth, float v, uint seedId) {
  float vc = clamp(v, 0.0, 1.35);
  float vg = mix(vc, pow(max(vc, 0.0), 1.28), 0.42);
  float spreadX = mix(uViewport.x * 0.38, uViewport.x * 0.45, uIsMobile);
  float x3 = laneU * 0.94;
  float z3 = 1.56 - 0.54 * sin(min(vg, 1.0) * 1.46) + zDepth * 0.72;
  float persp = 1.48 / max(z3, 0.42);
  float swayPhase = random(seedId * 13u + 5u) * 6.2831853;
  float swayAmp = (2.6 + 3.8 * (1.0 - zDepth)) * sin(clamp(vg, 0.0, 1.0) * 3.14159265);
  float sway = sin(vg * 4.4 + swayPhase) * swayAmp;
  float sx = uViewport.x * 0.5 + x3 * persp * spreadX + sway;
  float sy = uFlightBounds.x - vg * uFlightBounds.z;
  return vec2(sx, sy);
}

vec2 evalDissolveTrajectory(
  uint id,
  vec4 netTarget,
  vec2 heroPos,
  float storyClock,
  out float localU,
  out float vDome,
  out float tailFade,
  out float goldMix
) {
  uint cId = id % ${DISSOLVE_CLUSTERS}u;
  uint rankInCluster = id / ${DISSOLVE_CLUSTERS}u;

  // Cluster leader determines shared patch launch time & dome meridian so all ~312 particles
  // of each blade patch condense cleanly into one single Lightfall shooting star
  vec2 headHome = texelFetch(tHome, ivec2(int(cId), 0), 0).xy;
  float headTargetX = texelFetch(tNetworkTarget, ivec2(int(cId), 0), 0).x;

  vec2 spunHead = rotPivot(headHome, -uReleaseSpin);
  float bottomFirst = smoothstep(-0.92, 0.92, spunHead.y);

  float cRandA = random(cId * 37u + 11u);
  float cRandB = random(cId * 41u + 3u);
  float zDepth = random(cId * 47u + 13u);

  float cStart = bottomFirst * 0.22 + cRandA * 0.08;
  float cDur = 0.54 + cRandB * 0.12;
  float cEnd = min(cStart + cDur, 0.985);

  float rankTailDelay;
  if (rankInCluster < 14u) {
    rankTailDelay = float(rankInCluster) * 0.0008;
  } else if (rankInCluster < 210u) {
    float f = clamp(float(rankInCluster - 14u) / 195.0, 0.0, 1.0);
    rankTailDelay = pow(f, 1.25) * mix(0.14, 0.24, 1.0 - zDepth);
  } else {
    float f = clamp(float(rankInCluster - 210u) / 102.0, 0.0, 1.0);
    rankTailDelay = pow(f, 1.1) * mix(0.18, 0.30, 1.0 - zDepth);
  }

  float baseU = clamp((storyClock - cStart) / max(cEnd - cStart, 0.01), 0.0, 1.0);
  localU = clamp((baseU - rankTailDelay) / max(1.0 - rankTailDelay, 0.01), 0.0, 1.0);
  goldMix = smoothstep(0.015, 0.20, localU);

  float laneU = clamp((headTargetX / max(uViewport.x, 1.0) - 0.5) * 2.02, -0.94, 0.94);

  // Staggered dome entry/exit heights + exact C1 velocity matching across all 3 legs
  float w1V = 0.02 + 0.11 * random(cId * 53u + 17u);
  float w2V = 0.88 + 0.10 * random(cId * 59u + 29u);
  vec2 w1 = evalDomePoint(laneU, zDepth, w1V, cId);
  vec2 domeVel1 = (evalDomePoint(laneU, zDepth, w1V + 0.05, cId) - w1) / 0.05;
  vec2 w2 = evalDomePoint(laneU, zDepth, w2V, cId);
  vec2 domeVel2 = (evalDomePoint(laneU, zDepth, w2V + 0.05, cId) - w2) / 0.05;

  float leg2Span = max(w2V - w1V, 0.2);
  vec2 v1 = domeVel1 * (leg2Span * (0.24 / 0.44));
  vec2 v2 = domeVel2 * (leg2Span * (0.32 / 0.44));

  // Clockwise tangential + downward gravitational peel from rotating shards
  vec2 fromPivot = heroPos - uCenter;
  vec2 cwTangent = vec2(fromPivot.y, -fromPivot.x);
  float rDist = max(length(fromPivot), 1.0);
  vec2 v0 = (cwTangent / rDist) * (uRadius * 0.40) + vec2(0.0, -uRadius * 0.62);

  // Smooth arrival velocity aligned with Network Bezier filament tangent or Core swirl
  vec2 v3;
  if (netTarget.w > 4.0) {
    vec2 toCore = netTarget.xy - uNetCore;
    vec2 orbTan = length(toCore) > 1.0 ? vec2(-toCore.y, toCore.x) / length(toCore) : vec2(1.0, 0.0);
    v3 = orbTan * 48.0 + vec2(0.0, -24.0);
  } else if (netTarget.w < -4.0) {
    v3 = vec2(0.0, -45.0);
  } else {
    v3 = vec2(cos(netTarget.w), sin(netTarget.w)) * 68.0;
  }

  float leg2T = clamp((localU - 0.24) / 0.44, 0.0, 1.0);
  vDome = mix(w1V, w2V, leg2T);
  tailFade = 1.0;

  if (localU < 0.24) {
    float t1 = localU / 0.24;
    vec2 pBase = cubicHermite(heroPos, v0, w1, v1, t1);
    if (rankInCluster >= 14u) {
      float blur = smoothstep(0.18, 0.96, t1) * (rankInCluster < 210u ? 1.4 : 4.2);
      pBase.x += (random(id * 23u + 5u) - 0.5) * blur;
    }
    return pBase;
  }

  if (localU < 0.68) {
    vec2 pBase = evalDomePoint(laneU, zDepth, vDome, cId);
    if (rankInCluster >= 14u) {
      vec2 pAhead = evalDomePoint(laneU, zDepth, vDome + 0.015, cId);
      vec2 dVec = pAhead - pBase;
      float dLen = length(dVec);
      vec2 perp = dLen > 1e-4 ? vec2(-dVec.y, dVec.x) / dLen : vec2(1.0, 0.0);
      float g = (random(id * 23u + 5u) + random(id * 29u + 9u) - 1.0);
      if (rankInCluster < 210u) {
        float wakeF = clamp(float(rankInCluster - 14u) / 195.0, 0.0, 1.0);
        pBase += perp * (g * mix(0.45, 2.2, wakeF));
        tailFade = pow(max(1.0 - wakeF, 0.0), 1.35);
      } else {
        float mistF = clamp(float(rankInCluster - 210u) / 102.0, 0.0, 1.0);
        pBase += perp * (g * mix(2.2, 6.8, mistF));
        tailFade = pow(max(1.0 - mistF, 0.0), 1.25);
      }
    } else {
      float headF = float(rankInCluster) / 13.0;
      pBase.x += (random(id * 23u + 5u) - 0.5) * (0.25 + 0.55 * headF);
    }
    return pBase;
  }

  float t3 = clamp((localU - 0.68) / 0.32, 0.0, 1.0);
  return cubicHermite(w2, v2, netTarget.xy, v3, t3);
}
`;

export const dispMapVertex = `#version 300 es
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

export const dispMapFragment = `#version 300 es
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

export const outlineFragment = `#version 300 es
precision highp float;

uniform sampler2D tDispMap;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uDpr;
uniform float uTime;
uniform float uStory;
uniform float uEncode;
uniform float uSpin;
uniform vec3 uRim;
uniform vec3 uRimHot;
uniform vec3 uRimDeep;

in vec2 vUv;
out vec4 fragColor;
${logoGeometryChunk}

void main() {
  float heroMask = 1.0 - smoothstep(0.0, 0.22, uStory);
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

export const dustVertex = `#version 300 es
precision highp float;
precision highp int;

in float aIndex;

uniform sampler2D tHome;
uniform sampler2D tSeed;
uniform sampler2D tOffset;
uniform sampler2D tNetworkTarget;
uniform float uStirred;
uniform float uLogoCount;
uniform float uDpr;
uniform float uDepth;
uniform float uTwinkle;
uniform float uPointScale;
uniform float uReveal;
uniform float uEncode;
uniform float uStory;
uniform vec3 uTones[5];
uniform vec3 uGoldTones[5];
uniform vec3 uRimTone;
uniform float uCascadeTime;
uniform float uSpinRate;
uniform float uCascadePresence;

out vec3 vColor;
out float vSize;
${hashChunk}
${logoGeometryChunk}
${dustChunk}
${trajectoryChunk}

void main() {
  ivec2 cell = ivec2(int(mod(aIndex, ${STATE_WIDTH}.0)), int(floor(aIndex / ${STATE_WIDTH}.0)));
  uint id = uint(aIndex);
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 seed = texelFetch(tSeed, cell, 0);

  float life;
  float trailAtten;
  vec3 p = drift(home, seed, id, life, trailAtten);
  float front = p.z * 0.5 + 0.5;
  float depthSize = mix(1.0, 0.72 + 0.56 * front, uDepth);
  float depthLight = mix(1.0, 0.48 + 0.66 * front, uDepth);
  float blink = sin(uDustTime * (2.2 + 5.8 * random(id * 7u + 5u)) + random(id * 7u + 6u) * 6.2831853);
  float twinkle = mix(1.0, smoothstep(-0.85, -0.5, blink), uTwinkle);
  float fade = smoothstep(0.03, 0.14, life);
  float alpha = random(id * 7u + 9u) < 0.55 || home.w > 3.5 ? 1.0 : 0.68;

  int tone = int(home.w + 0.5);
  vec3 silverCol = uTones[tone];
  vec3 goldCol = uGoldTones[tone];

  uint logoEnd = uint(uLogoCount);

  // ── POOL 2: Hero gentle snow/leaf flakes peeling off bottom spinning shards ─
  if (id >= logoEnd) {
    float heroFlakeFade = 1.0 - smoothstep(0.02, 0.24, uStory);
    if (heroFlakeFade <= 0.002 || uCascadePresence <= 0.002) {
      vColor = vec3(0.0);
      vSize = 0.0;
      gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    uint fid = id - logoEnd;
    float cycleSpeed = 0.055 + 0.032 * random(fid * 43u + 9u);
    float s = fract(uCascadeTime * cycleSpeed + float(fid) / ${HERO_FLAKES}.0 + random(fid * 17u + 3u) * 0.04);
    float zDepth = random(fid * 47u + 13u);
    float birthSpin = uSpin - s * (1.0 / max(cycleSpeed, 0.01)) * uSpinRate;

    vec2 b0 = rotPivot(home.xy, -birthSpin);
    vec2 b1 = rotPivot(rotPivot(home.xy, 2.09439510), -birthSpin);
    vec2 b2 = rotPivot(rotPivot(home.xy, -2.09439510), -birthSpin);
    vec2 lowest = b0;
    if (b1.y < lowest.y) lowest = b1;
    if (b2.y < lowest.y) lowest = b2;
    vec2 spawnPos = uCenter + lowest * uRadius;

    float dropSpan = max(spawnPos.y - (uHeroBottomY + 14.0), uRadius * 0.42);
    float y = spawnPos.y - dropSpan * mix(s, s * s * (3.0 - 2.0 * s), 0.30);
    float flutterAmp = mix(10.0, 22.0, 1.0 - zDepth) * mix(0.65, 1.0, 1.0 - uIsMobile);
    float swayX = (
      sin(s * (6.2 + 4.0 * random(fid * 23u + 5u)) + float(fid) * 1.7) * flutterAmp +
      cos(s * 11.4 + float(fid) * 3.1) * (flutterAmp * 0.32)
    ) * sin(s * 3.14159265);
    float xDrift = (random(fid * 31u + 7u) - 0.5) * uRadius * 0.55 * pow(s, 1.6);
    vec2 pos = vec2(spawnPos.x + xDrift + swayX, y + sin(s * 8.0 + float(fid)) * 3.0);

    float birthFade = smoothstep(0.0, 0.14, s);
    float deathFade = (1.0 - smoothstep(0.72, 0.98, s)) * smoothstep(uHeroBottomY + 4.0, uHeroBottomY + 38.0, pos.y);
    float leftGuard = mix(smoothstep(uViewport.x * 0.44, uViewport.x * 0.58, pos.x), 1.0, uIsMobile);
    float env = birthFade * deathFade * leftGuard * heroFlakeFade * uCascadePresence;

    if (env <= 0.002) {
      vColor = vec3(0.0);
      vSize = 0.0;
      gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    vec3 color = mix(silverCol, goldCol, smoothstep(0.08, 0.80, s));
    float size = seed.x * uPointScale * (0.48 + 0.72 * life) * depthSize;
    gl_Position = vec4(pos / uViewport * 2.0 - 1.0, 0.0, 1.0);
    float px = size * uDpr;
    gl_PointSize = px + 1.8;
    vSize = px;
    vColor = color * alpha * mix(0.65, 1.0, fade) * twinkle * depthLight * env * uEncode;
    return;
  }

  // ── POOL 1: Exact Hero Logo Particles -> Unified Lightfall -> Network Filaments ─
  if (uStirred > 0.5 && uStory < 0.25) {
    p += texelFetch(tOffset, cell, 0).xyz * (1.0 - smoothstep(0.0, 0.24, uStory));
  }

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
    float easeIn = rawT * rawT * (3.0 - 2.0 * rawT);
    float easeOut = 1.0 - pow(1.0 - rawT, 3.6);
    float arrive = mix(easeIn, easeOut, 0.65);
    float scatterAmt = 1.0 - arrive;

    float scatterAngle = rC * 6.2831853;
    float scatterDist = 0.55 + 1.85 * pow(rD, 0.78);
    vec2 scatterDir = vec2(cos(scatterAngle), sin(scatterAngle));
    vec2 outwardBias = normalize(home.xy + vec2(1e-4)) * (0.28 + 0.45 * rB);
    vec2 scatterXY = scatterDir * scatterDist + outwardBias;
    float scatterZ = (rA - 0.5) * 1.4;

    float swirlAng = scatterAmt * scatterAmt * (0.72 + 0.48 * rB);
    float cs = cos(swirlAng);
    float sn = sin(swirlAng);
    vec2 curvedOffset = vec2(scatterXY.x * cs - scatterXY.y * sn, scatterXY.x * sn + scatterXY.y * cs);
    float midFlight = sin(arrive * 3.14159265);
    vec2 perp = vec2(-scatterDir.y, scatterDir.x);
    vec2 wave = perp * (sin(arrive * 4.5 + rC * 6.2831853) * midFlight * 0.14);

    p.xy += curvedOffset * scatterAmt + wave;
    p.z += scatterZ * scatterAmt;

    float cloudFade = smoothstep(0.0, 0.16, uReveal - rA * 0.07);
    reveal = mix(cloudFade * 0.8, 1.0, arrive);
    introSizeScale = mix(0.68, 1.0, arrive);
    introGlow = 0.18 * midFlight;
  }

  vec2 heroScreen = uCenter + p.xy * uRadius;
  vec2 screen = heroScreen;

  vec3 color = silverCol;
  float sizeScale = 1.0;
  float storyGain = 1.0;
  float storyMask = trailAtten;

  if (uStory > 0.001) {
    vec4 netTarget = texelFetch(tNetworkTarget, cell, 0);
    float localU, vDome, tailFade, goldMix;
    vec2 trajPos = evalDissolveTrajectory(id, netTarget, heroScreen, uStory, localU, vDome, tailFade, goldMix);

    uint rankInCluster = id / ${DISSOLVE_CLUSTERS}u;
    float settleWeight = smoothstep(0.80, 1.0, localU);

    // Subtle living motion once particles arrive on Network filaments / Singularity Core
    if (settleWeight > 0.01) {
      float tLive = uCascadeTime * (0.36 + 0.24 * seed.y);
      if (netTarget.w > 4.0) {
        float ang = netTarget.w - 10.0 + uCascadeTime * (0.45 + 0.35 * random(id * 31u + 3u));
        vec2 orbDrift = vec2(cos(ang), sin(ang)) * (1.2 + 1.8 * sin(tLive * 2.0 + seed.y * 6.28));
        trajPos += orbDrift * settleWeight;
      } else if (netTarget.w < -4.0) {
        trajPos += vec2(sin(tLive * 1.4 + seed.y * 19.0), cos(tLive * 1.1 + seed.y * 13.0)) * (4.0 * settleWeight);
      } else {
        float phaseFlow = fract(uCascadeTime * 0.12 + seed.y) - 0.5;
        vec2 tanDir = vec2(cos(netTarget.w), sin(netTarget.w));
        trajPos += tanDir * (phaseFlow * 16.0 * settleWeight);
      }
    }

    screen = trajPos;

    vec3 activeGold = rankInCluster < 14u && vDome > 0.04 && vDome < 0.96
      ? mix(uGoldTones[3], uGoldTones[4], 0.80)
      : goldCol;
    color = mix(silverCol, activeGold, goldMix);

    float inPlunge = smoothstep(0.14, 0.28, localU) * (1.0 - smoothstep(0.64, 0.86, localU));
    float plungeWeight = rankInCluster < 14u
      ? 1.28
      : (rankInCluster < 210u ? 0.56 * tailFade : 0.22 * tailFade);
    float settleBrightness = netTarget.w > 4.0 ? 0.42 : 0.26;
    float dynamicGain = mix(1.0, plungeWeight, inPlunge);
    dynamicGain = mix(dynamicGain, settleBrightness, smoothstep(0.76, 1.0, uStory));

    storyGain = dynamicGain;
    storyMask = mix(trailAtten, 1.0, smoothstep(0.03, 0.18, localU));
    sizeScale = mix(1.0, rankInCluster < 14u ? 0.96 : (rankInCluster < 210u ? 0.76 : 0.62), smoothstep(0.16, 0.42, localU));
    sizeScale = mix(sizeScale, netTarget.w > 4.0 ? 0.74 : 0.56, settleWeight);
    fade = mix(fade, 0.92, smoothstep(0.08, 0.55, localU));
    reveal = mix(reveal, 1.0, smoothstep(0.04, 0.16, localU));
  }

  float size = seed.x * uPointScale * sizeScale * (0.38 + 0.92 * life) * depthSize * introSizeScale;
  gl_Position = vec4(screen / uViewport * 2.0 - 1.0, 0.0, 1.0);
  float px = size * uDpr;
  gl_PointSize = px + 1.8;
  vSize = px;

  vColor =
    (color + uRimTone * (introGlow * 0.25)) *
    storyGain *
    storyMask *
    (1.0 + introGlow) *
    alpha *
    fade *
    twinkle *
    depthLight *
    reveal *
    uEncode;
}
`;

export const dustFragment = `#version 300 es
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

export const trailDecayFragment = `#version 300 es
precision highp float;

uniform sampler2D tTrailPrev;
uniform vec2 uTexel;
uniform float uDecay;
uniform float uFloor;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 d = uTexel * 0.55;
  vec3 c = texture(tTrailPrev, vUv).rgb * 0.80;
  c += texture(tTrailPrev, vUv + vec2(d.x, 0.0)).rgb * 0.05;
  c += texture(tTrailPrev, vUv - vec2(d.x, 0.0)).rgb * 0.05;
  c += texture(tTrailPrev, vUv + vec2(0.0, d.y)).rgb * 0.05;
  c += texture(tTrailPrev, vUv - vec2(0.0, d.y)).rgb * 0.05;
  vec3 decayed = max(c * uDecay - vec3(uFloor), vec3(0.0));
  fragColor = vec4(decayed, 1.0);
}
`;

export const trailStampVertex = `#version 300 es
precision highp float;
precision highp int;

in float aStampId;

uniform sampler2D tHome;
uniform sampler2D tNetworkTarget;
uniform vec3 uGoldHot;
uniform vec3 uGoldCore;
uniform float uPrevStory;
uniform float uStory;
uniform float uDpr;
uniform float uEncode;
uniform float uSpin;
uniform float uLogoCount;

out vec3 vColor;
${hashChunk}
${logoGeometryChunk}
${trajectoryChunk}

void main() {
  uint sid = uint(aStampId);
  if (abs(uStory - uPrevStory) <= 0.00001 || uStory <= 0.004 || uStory >= 0.988) {
    vColor = vec3(0.0);
    gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  uint id = sid / ${VANGUARD_SUBSTEPS}u;
  uint substep = sid % ${VANGUARD_SUBSTEPS}u;
  if (float(id) >= uLogoCount) {
    vColor = vec3(0.0);
    gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  ivec2 cell = ivec2(int(mod(float(id), ${STATE_WIDTH}.0)), int(floor(float(id) / ${STATE_WIDTH}.0)));
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 netTarget = texelFetch(tNetworkTarget, cell, 0);

  vec2 heroPos = uCenter + rotPivot(home.xy, -uSpin) * uRadius;
  float frac = float(substep) / float(${VANGUARD_SUBSTEPS - 1}u);
  float subStory = mix(uPrevStory, uStory, frac);

  float localU, vDome, tailFade, goldMix;
  vec2 pos = evalDissolveTrajectory(id, netTarget, heroPos, subStory, localU, vDome, tailFade, goldMix);

  float reverseScale = uStory < uPrevStory ? 0.22 : 1.0;
  float inMotion = smoothstep(0.06, 0.22, localU) * (1.0 - smoothstep(0.76, 0.96, localU));
  float env = inMotion * mix(0.42, 0.74, goldMix) * mix(0.50, 1.0, frac) * reverseScale;
  if (env <= 0.002) {
    vColor = vec3(0.0);
    gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  gl_Position = vec4(pos / uViewport * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = (2.4 + 0.9 * (1.0 - vDome * 0.4)) * uDpr;
  vec3 col = mix(uGoldCore, uGoldHot, 0.52 * frac);
  vColor = col * env * uEncode;
}
`;

export const trailStampFragment = `#version 300 es
precision highp float;

in vec3 vColor;
out vec4 fragColor;

void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float w = exp(-r2 * 4.4);
  fragColor = vec4(vColor * w, 0.0);
}
`;

export const blurFragment = `#version 300 es
precision highp float;

uniform sampler2D tSource;
uniform vec2 uStep;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 c = texture(tSource, vUv).rgb * 0.227027;
  c += (texture(tSource, vUv + uStep * 1.384615).rgb + texture(tSource, vUv - uStep * 1.384615).rgb) * 0.316216;
  c += (texture(tSource, vUv + uStep * 3.230769).rgb + texture(tSource, vUv - uStep * 3.230769).rgb) * 0.070270;
  fragColor = vec4(c, 1.0);
}
`;

export const stirFragment = `#version 300 es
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
  float trailAtten;
  vec3 base = drift(home, seed, id, life, trailAtten);
  vec3 p = base + o;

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

export const compositeFragment = `#version 300 es
precision highp float;

uniform sampler2D tScene;
uniform sampler2D tTrail;
uniform sampler2D tBloom;
uniform float uDecode;

in vec2 vUv;
out vec4 fragColor;

vec3 soften(vec3 x) {
  vec3 over = max(x - 0.65, 0.0);
  return min(x, 0.65) + 0.35 * (1.0 - exp(-over / 0.38));
}

void main() {
  vec3 dustLight = texture(tScene, vUv).rgb * uDecode;
  vec3 trailLight = texture(tTrail, vUv).rgb * uDecode * 0.94;
  vec3 bloomLight = texture(tBloom, vUv).rgb * uDecode * 0.36;
  vec3 light = max(dustLight + trailLight + bloomLight, 0.0);

  float peak = max(light.r, max(light.g, light.b));
  light += vec3(max(peak - 1.65, 0.0) * 0.20);
  vec3 shown = soften(light);

  // Triangular-PDF dithering kills 8-bit dark halo banding
  float r1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float r2 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(17.0, 31.0), vec2(0.06711056, 0.00583715))));
  float dither = (r1 + r2 - 1.0) / 255.0;

  float alpha = clamp(max(shown.r, max(shown.g, shown.b)), 0.0, 1.0);
  shown = clamp(shown + vec3(dither * smoothstep(0.0, 0.04, alpha)), 0.0, 1.0);
  fragColor = vec4(shown, alpha);
}
`;
