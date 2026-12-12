import { DISSOLVE_CLUSTERS } from "./nexus-particle-network";

export const MAX_PARTICLES = 64000;
export const STATE_WIDTH = 256;
export const HERO_FLAKES = 1024;
export const EXTRA_PARTICLES = HERO_FLAKES;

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

vec3 drift(vec4 home, vec4 seed, uint id, out float life, out float trailAtten, out float trailWake) {
  vec3 p = home.xyz;
  float t = uDustTime;
  float u = fract(t / seed.z + seed.y);
  life = sin(3.14159265 * u);

  uint bIdx = id % 3u;
  float bladeAng = bIdx == 0u ? 0.0 : (bIdx == 1u ? -2.09439510 : 2.09439510);
  vec2 dir = vec2(-sin(bladeAng), cos(bladeAng));
  vec2 perp = vec2(dir.y, -dir.x);

  float edgeDepth = (fract(home.w) / 0.9) * 0.16;
  float homeEdge = clamp(edgeDepth / 0.05, 0.15, 1.0);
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

  // Richer glacial rotational wake: ~42% of grains trail behind the spinning blade contours
  float rPivot = length(p.xy - NEXUS_PIVOT);
  float edgeSoft = clamp(edgeDepth / 0.08, 0.0, 1.0);
  float rLag = random(id * 11u + 19u);
  float lagAngle = 0.0;
  trailAtten = 1.0;
  trailWake = 0.0;

  if (rLag < 0.58) {
    lagAngle = (0.012 + 0.022 * (1.0 - edgeSoft * 0.6)) * (0.25 + 0.75 * rPivot) * u * uLagStrength;
  } else if (rLag < 0.84) {
    float wakeT = (rLag - 0.58) / 0.26;
    lagAngle =
      (0.055 + 0.145 * wakeT * (1.0 - edgeSoft * 0.42)) *
      (0.35 + 0.65 * rPivot) *
      smoothstep(0.04, 0.94, u) *
      uLagStrength;
    trailWake = smoothstep(0.04, 0.20, lagAngle);
    trailAtten = mix(0.96, 0.54, trailWake);
  } else {
    float longT = (rLag - 0.84) / 0.16;
    lagAngle =
      (0.16 + 0.22 * longT * (1.0 - edgeSoft * 0.35)) *
      (0.45 + 0.55 * rPivot) *
      smoothstep(0.04, 0.94, u) *
      uLagStrength;
    trailWake = smoothstep(0.08, 0.34, lagAngle);
    trailAtten = mix(0.86, 0.28, trailWake);
  }

  p.xy = rotPivot(p.xy, -uSpin + lagAngle);
  if (rLag >= 0.58) {
    vec2 outDir = normalize(p.xy - NEXUS_PIVOT + vec2(1e-4));
    float curlScale = rLag >= 0.84 ? 0.22 : 0.16;
    p.xy += outDir * (lagAngle * curlScale);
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

// Pre-baked 84-cluster lower-logo funnel pour + diagonal Lightfall trajectory in stage-document space
export const trajectoryChunk = `
uniform sampler2D tClusterCurve;
uniform vec2 uViewport;
uniform float uStageTop;
uniform vec2 uHeroCenterDoc;
uniform float uRadius;
uniform float uHeroBottomDoc;
uniform float uIsMobile;

vec2 docToWebgl(vec2 docPos) {
  return vec2(docPos.x, uViewport.y - (uStageTop + docPos.y));
}

vec2 quadBezier(vec2 p0, vec2 m, vec2 q, float s) {
  float k = 1.0 - s;
  return k * k * p0 + 2.0 * k * s * m + s * s * q;
}

vec2 quadBezierDeriv(vec2 p0, vec2 m, vec2 q, float s) {
  return 2.0 * (1.0 - s) * (m - p0) + 2.0 * s * (q - m);
}

vec2 cubicBezier(vec2 p0, vec2 c1, vec2 c2, vec2 p3, float t) {
  float m = 1.0 - t;
  float m2 = m * m;
  float t2 = t * t;
  return (m2 * m) * p0 + (3.0 * m2 * t) * c1 + (3.0 * m * t2) * c2 + (t2 * t) * p3;
}

vec2 cubicBezierDeriv(vec2 p0, vec2 c1, vec2 c2, vec2 p3, float t) {
  float m = 1.0 - t;
  return 3.0 * m * m * (c1 - p0) + 6.0 * m * t * (c2 - c1) + 3.0 * t * t * (p3 - c2);
}

void evalClusterProgress(
  uint id,
  float storyClock,
  out vec4 r0,
  out vec4 r1,
  out vec4 r2,
  out vec4 r3,
  out float localU,
  out float headU,
  out float tailFade
) {
  uint cId = id % ${DISSOLVE_CLUSTERS}u;
  uint rankInCluster = id / ${DISSOLVE_CLUSTERS}u;

  r0 = texelFetch(tClusterCurve, ivec2(int(cId), 0), 0);
  r1 = texelFetch(tClusterCurve, ivec2(int(cId), 1), 0);
  r2 = texelFetch(tClusterCurve, ivec2(int(cId), 2), 0);
  r3 = texelFetch(tClusterCurve, ivec2(int(cId), 3), 0);
  float zDepth = r3.z;

  headU = clamp((storyClock - r3.x) / max(r3.y - r3.x, 0.01), 0.0, 1.0);
  float headEased = mix(headU, headU * headU * (3.0 - 2.0 * headU), 0.38);

  float rankTailDelay;
  if (rankInCluster < 24u) {
    rankTailDelay = float(rankInCluster) * 0.00055;
    tailFade = 1.0;
  } else if (rankInCluster < 256u) {
    float wakeF = clamp(float(rankInCluster - 24u) / 231.0, 0.0, 1.0);
    float delayJitter = (random(id * 37u + 13u) - 0.5) * 0.014;
    rankTailDelay = clamp(0.004 + pow(wakeF, 1.15) * mix(0.20, 0.34, 1.0 - zDepth) + delayJitter, 0.002, 0.42);
    tailFade = pow(max(1.0 - wakeF, 0.0), 1.12);
  } else {
    float mistF = clamp(float(rankInCluster - 256u) / 101.0, 0.0, 1.0);
    float delayJitter = (random(id * 37u + 13u) - 0.5) * 0.022;
    rankTailDelay = clamp(0.04 + pow(mistF, 1.05) * mix(0.24, 0.40, 1.0 - zDepth) + delayJitter, 0.02, 0.48);
    tailFade = pow(max(1.0 - mistF, 0.0), 1.08);
  }

  localU = clamp((headEased - rankTailDelay) / max(1.0 - rankTailDelay, 0.01), 0.0, 1.0);
}

vec2 evalDissolveTrajectory(
  uint id,
  vec4 r0,
  vec4 r1,
  vec4 r2,
  vec4 r3,
  vec4 netTarget,
  vec2 heroDoc,
  float localU,
  out float goldMix
) {
  uint rankInCluster = id / ${DISSOLVE_CLUSTERS}u;
  float uPour = r3.w;
  goldMix = smoothstep(uPour * 0.45, uPour + 0.16, localU);

  vec2 spineDoc;
  vec2 tanDoc;
  if (localU < uPour) {
    float s = localU / max(uPour, 0.01);
    spineDoc = quadBezier(r0.xy, r0.zw, r1.xy, s);
    tanDoc = quadBezierDeriv(r0.xy, r0.zw, r1.xy, s);
  } else {
    float t = clamp((localU - uPour) / max(1.0 - uPour, 0.01), 0.0, 1.0);
    spineDoc = cubicBezier(r1.xy, r1.zw, r2.xy, r2.zw, t);
    tanDoc = cubicBezierDeriv(r1.xy, r1.zw, r2.xy, r2.zw, t);
  }

  float tanLen = length(tanDoc);
  vec2 perpDoc = tanLen > 1e-4 ? vec2(-tanDoc.y, tanDoc.x) / tanLen : vec2(1.0, 0.0);

  vec2 startOffset = heroDoc - r0.xy;
  vec2 endOffset = netTarget.xy - r2.zw;
  float condenseIn = 1.0 - smoothstep(0.0, uPour + 0.14, localU);
  float fanOut = smoothstep(0.70, 1.0, localU);
  float inFlight = smoothstep(uPour * 0.55, uPour + 0.16, localU) * (1.0 - smoothstep(0.72, 0.92, localU));

  float wakeSpread = 0.0;
  if (rankInCluster >= 24u) {
    float g = (random(id * 23u + 5u) + random(id * 29u + 9u) - 1.0);
    if (rankInCluster < 256u) {
      float wakeF = clamp(float(rankInCluster - 24u) / 231.0, 0.0, 1.0);
      wakeSpread = g * mix(1.15, 5.4, pow(wakeF, 0.85));
    } else {
      float mistF = clamp(float(rankInCluster - 256u) / 101.0, 0.0, 1.0);
      float flutter = sin(localU * 9.0 + random(id * 43u + 7u) * 6.2831853) * 3.2;
      wakeSpread = g * mix(4.6, 12.8, mistF) + flutter;
    }
  } else {
    float headF = float(rankInCluster) / 23.0;
    wakeSpread = (random(id * 23u + 5u) - 0.5) * mix(0.6, 2.0, headF);
  }

  return spineDoc + startOffset * condenseIn + endOffset * fanOut + perpDoc * wakeSpread * inFlight;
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
  vDisp = smoothstep(0.022, 0.20, length(o.xy));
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

  vec3 col = (uRimHot * core * 0.92 + uRim * sheath * 0.44 + uRimDeep * halo * 0.26) * shimmer * localDisp * heroMask * 0.78;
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
uniform float uReleaseCascadeTime;
uniform float uSpinRate;
uniform float uCascadePresence;
uniform vec3 uNetPointerDoc;
uniform vec4 uNetState;
uniform vec4 uNetPulseNodes;

out vec3 vColor;
out float vSize;
${hashChunk}
${logoGeometryChunk}
${dustChunk}
${trajectoryChunk}

void applyNetworkCanopy(
  ivec2 cell,
  uint id,
  vec4 seed,
  vec4 netTarget,
  vec3 goldCol,
  float settleWeight,
  inout vec2 docPos,
  out float netGain,
  out float netSize,
  out vec3 netColor
) {
  float w = netTarget.w;
  netGain = 0.60;
  netSize = 0.74;
  netColor = goldCol;

  if (w >= 29.0) {
    // Top-Left Orb split stream: swirls into the Orb's ember rim and hands off smoothly to live CrystalizedBall
    float ang = (w - 30.0) + uCascadeTime * (0.95 + 0.48 * random(id * 31u + 7u));
    docPos += vec2(cos(ang), -sin(ang)) * (0.85 * settleWeight);
    bool isOrbRim = netTarget.z > 0.72;
    float handoff = smoothstep(0.84, 0.99, uStory);
    netGain = isOrbRim ? mix(1.24, 0.52, handoff) : mix(0.92, 0.24, handoff);
    netSize = isOrbRim ? mix(0.92, 0.76, handoff) : mix(0.76, 0.62, handoff);
    netColor = mix(uGoldTones[2], uGoldTones[4], isOrbRim ? 0.74 : 0.36);
    return;
  } else if (w >= 19.0) {
    // Central molten Singularity Core (lively swirling amber rim & breathing nucleus)
    float ang = (w - 20.0) + uCascadeTime * (0.85 + 0.55 * random(id * 31u + 3u));
    float breath = 1.0 + sin(uCascadeTime * 1.7 + seed.y * 6.2831853) * (0.65 + uNetState.z * 0.85);
    docPos += vec2(cos(ang), -sin(ang)) * (1.4 + breath * 1.5) * settleWeight;
    if (netTarget.z > 0.72) {
      netGain = 0.88 + uNetState.z * 0.16;
      netSize = 0.88;
      netColor = mix(uGoldTones[2], uGoldTones[3], 0.68);
    } else {
      netGain = 0.46 + uNetState.z * 0.14;
      netSize = 0.74;
      netColor = mix(uGoldTones[1], uGoldTones[2], 0.55);
    }
  } else if (w >= 9.0) {
    // 50 Branch Node Particle Orbs (continuous gentle orbital rotation + subtle breathing halo)
    float nodeIdx = floor(netTarget.z + 0.05);
    bool isRim = (netTarget.z - nodeIdx) > 0.25;
    bool isHovered = uNetState.x >= -0.5 && abs(nodeIdx - uNetState.x) < 0.35;
    bool isActive = uNetState.y >= -0.5 && abs(nodeIdx - uNetState.y) < 0.35;
    bool isHighlighted = isHovered || isActive;

    float spinSpeed = isHighlighted ? 1.35 : (0.85 + 0.38 * random(id * 31u + 5u));
    float ang = (w - 10.0) + uCascadeTime * spinSpeed;
    float expandPx = isHighlighted ? 2.8 : (0.65 + 0.60 * sin(uCascadeTime * 2.0 + seed.y * 6.2831853));
    docPos += vec2(cos(ang), -sin(ang)) * expandPx * settleWeight;

    if (isRim) {
      netGain = isHighlighted ? 1.78 : 1.15;
      netSize = isHighlighted ? 1.14 : 0.90;
      netColor = isHighlighted ? uGoldTones[4] : mix(uGoldTones[3], uGoldTones[4], 0.56);
    } else {
      netGain = isHighlighted ? 0.98 : 0.48;
      netSize = isHighlighted ? 0.88 : 0.74;
      netColor = mix(goldCol, uGoldTones[3], 0.40);
    }
  } else if (w >= 3.8) {
    // Live Inter-Node Bridges (continuous dual-direction synaptic packets while idle)
    float rawAng = (w - 4.0) / 0.7 - 3.14159265;
    float dirSign = (id % 2u) == 0u ? 1.0 : -1.0;
    float bridgeU = fract(uCascadeTime * (0.44 + 0.16 * random(id * 29u + 7u)) + seed.y);
    float bridgeBell = sin(3.14159265 * bridgeU);
    vec2 bridgeDir = vec2(cos(rawAng), -sin(rawAng));
    docPos += bridgeDir * (dirSign * (bridgeU - 0.5) * 44.0 * settleWeight);

    float packetWave = pow(0.5 + 0.5 * sin(uCascadeTime * 3.0 - bridgeU * 6.2831853), 4.0);
    float fromIdx = floor(netTarget.z + 0.005);
    float toIdx = floor(fract(netTarget.z + 0.005) * 100.0 + 0.5);
    bool activeBridge = uNetState.w >= 0.0 && (
      abs(fromIdx - uNetPulseNodes.x) < 0.4 ||
      abs(toIdx - uNetPulseNodes.x) < 0.4 ||
      abs(fromIdx - uNetPulseNodes.y) < 0.4 ||
      abs(toIdx - uNetPulseNodes.y) < 0.4
    );
    netGain = (activeBridge ? 1.46 : (0.86 + uNetState.z * 0.16)) + 0.34 * packetWave * bridgeBell;
    netSize = activeBridge ? 0.94 : mix(0.78, 0.90, packetWave);
    netColor = activeBridge ? uGoldTones[4] : mix(goldCol, uGoldTones[4], 0.48 + 0.34 * packetWave);
  } else if (w < -5.0) {
    // Ambient Canopy Stardust: calm upward-outward organic drift
    float tLive = uCascadeTime * (0.55 + 0.30 * seed.y);
    docPos += vec2(sin(tLive * 1.4 + seed.y * 19.0), cos(tLive * 1.1 + seed.y * 13.0)) * (8.5 * settleWeight);
    netGain = 0.36;
    netSize = 0.64;
    netColor = mix(uGoldTones[0], goldCol, 0.52);
  } else {
    // Primary Canopy Silk Filaments & Feathered Tails: continuous luminous outward current even at idle
    vec2 flowDir = vec2(cos(w), -sin(w));
    vec2 flowPerp = vec2(-flowDir.y, flowDir.x);
    float rFlow = random(id * 19u + 5u);
    float targetNode = floor(netTarget.z + 0.001);
    bool branchLit =
      (uNetState.x >= -0.5 && abs(targetNode - uNetState.x) < 0.35) ||
      (uNetState.y >= -0.5 && abs(targetNode - uNetState.y) < 0.35);

    if (rFlow < 0.36) {
      // Flowing energy motes streaming continuously from Core up through every branch
      float streamU = fract(uCascadeTime * (0.42 + 0.24 * random(id * 29u + 11u)) + seed.y);
      float streamBell = sin(3.14159265 * streamU);
      docPos +=
        flowDir * ((streamU - 0.5) * 54.0 * settleWeight) +
        flowPerp * (sin(streamU * 6.2831853 + seed.z * 5.0) * 1.6 * settleWeight);
      netGain = (branchLit ? 1.28 : 0.72) + 0.42 * streamBell;
      netSize = mix(0.74, 0.90, streamBell);
      netColor = mix(goldCol, uGoldTones[4], branchLit ? 0.68 : 0.52 * streamBell);
    } else {
      // Structural silk backbone with steady gentle travel + outward wave shimmer
      float phaseFlow = fract(uCascadeTime * 0.24 + seed.y) - 0.5;
      float swayPerp = sin(uCascadeTime * 1.15 + seed.y * 17.0) * 1.3;
      docPos += (flowDir * (phaseFlow * 24.0) + flowPerp * swayPerp) * settleWeight;

      float branchU = fract(netTarget.z);
      float wave = pow(0.5 + 0.5 * sin(uCascadeTime * 2.1 - branchU * 7.5 + targetNode * 0.45), 3.0);
      netGain = (branchLit ? 1.18 : 0.58) + wave * 0.28;
      netSize = branchLit ? 0.85 : mix(0.72, 0.80, wave);
      netColor = branchLit ? mix(uGoldTones[3], uGoldTones[4], 0.55) : mix(goldCol, uGoldTones[3], wave * 0.34);
    }
  }

  // Hero-style liquid spring-curl stir displacement (softened so 50-node structure holds cleanly)
  if (uStirred > 0.5 && uStory > 0.78) {
    vec2 netOffPx = texelFetch(tOffset, cell, 0).xy * 100.0;
    float stirFade = smoothstep(0.78, 0.96, uStory) * settleWeight;
    docPos += netOffPx * stirFade;
    float dispEnergy = clamp(length(netOffPx) / 22.0, 0.0, 1.0) * stirFade;
    netGain += dispEnergy * 0.48;
    netColor = mix(netColor, uGoldTones[4], dispEnergy * 0.52);
  }

  // Subtle warm proximity halo directly under cursor
  if (uNetPointerDoc.z > 0.5 && settleWeight > 0.05) {
    vec2 dPtr = docPos - uNetPointerDoc.xy;
    float ptrDist = length(dPtr);
    float ptrFall = exp(-(ptrDist * ptrDist) / (82.0 * 82.0)) * settleWeight;
    if (ptrFall > 0.004) {
      netGain += ptrFall * 0.22;
      netColor = mix(netColor, uGoldTones[4], ptrFall * 0.25);
    }
  }

  // Radial gold pulse wave expanding from Singularity Core when node or prompt triggers
  if (uNetState.w >= 0.0 && settleWeight > 0.05) {
    float waveR = uNetState.w * 540.0;
    float dCore = length(docPos - uNetPulseNodes.zw);
    float waveBand = exp(-pow((dCore - waveR) / 62.0, 2.0)) * (1.0 - uNetState.w) * settleWeight;
    netGain += waveBand * 0.78;
    netColor = mix(netColor, uGoldTones[4], waveBand * 0.68);
  }
}

void main() {
  ivec2 cell = ivec2(int(mod(aIndex, ${STATE_WIDTH}.0)), int(floor(aIndex / ${STATE_WIDTH}.0)));
  uint id = uint(aIndex);
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 seed = texelFetch(tSeed, cell, 0);

  uint logoEnd = uint(uLogoCount);
  int tone = clamp(int(floor(home.w)), 0, 4);
  vec3 silverCol = uTones[tone];
  vec3 goldCol = uGoldTones[tone];
  float alpha = random(id * 7u + 9u) < 0.55 || tone >= 4 ? 1.0 : 0.68;
  float blink = sin(uDustTime * (2.2 + 5.8 * random(id * 7u + 5u)) + random(id * 7u + 6u) * 6.2831853);
  float twinkle = mix(1.0, smoothstep(-0.85, -0.5, blink), uTwinkle);

  vec4 cR0, cR1, cR2, cR3;
  float localU = 0.0;
  float headU = 0.0;
  float tailFade = 1.0;
  bool inStory = id < logoEnd && uStory > 0.001;
  bool needFullDrift = !inStory;
  if (inStory) {
    evalClusterProgress(id, uStory, cR0, cR1, cR2, cR3, localU, headU, tailFade);
    needFullDrift = localU < (cR3.w + 0.15);
  }

  float life;
  float trailAtten;
  float trailWake;
  vec3 p;
  if (needFullDrift) {
    p = drift(home, seed, id, life, trailAtten, trailWake);
  } else {
    life = sin(3.14159265 * fract(uDustTime / seed.z + seed.y));
    p = home.xyz;
    trailAtten = 1.0;
    trailWake = 0.0;
  }

  float front = p.z * 0.5 + 0.5;
  float depthSize = mix(1.0, 0.72 + 0.56 * front, uDepth);
  float depthLight = mix(1.0, 0.48 + 0.66 * front, uDepth);
  float fade = smoothstep(0.03, 0.14, life);

  // ── POOL 2: Hero Snow Flakes -> Seamless Lightfall Merge -> Network Canopy ──
  if (id >= logoEnd) {
    if (uCascadePresence <= 0.002) {
      vColor = vec3(0.0);
      vSize = 0.0;
      gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    uint fid = id - logoEnd;
    float cycleSpeed = 0.055 + 0.032 * random(fid * 43u + 9u);
    float activeCascadeT = uStory > 0.001 ? uReleaseCascadeTime : uCascadeTime;
    float s = fract(activeCascadeT * cycleSpeed + float(fid) / ${HERO_FLAKES}.0 + random(fid * 17u + 3u) * 0.04);
    float zDepth = random(fid * 47u + 13u);
    float birthSpin = uSpin - s * (1.0 / max(cycleSpeed, 0.01)) * uSpinRate;

    vec2 b0 = rotPivot(home.xy, -birthSpin);
    vec2 b1 = rotPivot(rotPivot(home.xy, 2.09439510), -birthSpin);
    vec2 b2 = rotPivot(rotPivot(home.xy, -2.09439510), -birthSpin);
    vec2 lowest = b0;
    if (b1.y < lowest.y) lowest = b1;
    if (b2.y < lowest.y) lowest = b2;
    vec2 spawnDoc = vec2(uHeroCenterDoc.x + lowest.x * uRadius, uHeroCenterDoc.y - lowest.y * uRadius);

    float spreadR = random(fid * 31u + 7u);
    float lanePos = pow(spreadR, 0.92);
    float destX = uViewport.x * (0.03 + 0.94 * lanePos);

    float dropSpan = max(uHeroBottomDoc - 10.0 - spawnDoc.y, uRadius * 0.48);
    float yFrac = mix(s, s * s * (3.0 - 2.0 * s), 0.25);
    float xFrac = pow(s, 1.18);

    float flutterAmp = mix(10.0, 22.0, 1.0 - zDepth) * mix(0.65, 1.0, 1.0 - uIsMobile);
    float swayX = (
      sin(s * (6.2 + 4.0 * random(fid * 23u + 5u)) + float(fid) * 1.7) * flutterAmp +
      cos(s * 11.4 + float(fid) * 3.1) * (flutterAmp * 0.32)
    ) * sin(s * 3.14159265);
    float swayY = sin(s * 8.0 + float(fid)) * 3.0;

    vec2 heroFlakeDoc = vec2(
      mix(spawnDoc.x, destX, xFrac) + swayX,
      spawnDoc.y + dropSpan * yFrac + swayY
    );

    float birthFade = smoothstep(0.0, 0.14, s);
    float deathFade =
      (1.0 - smoothstep(0.74, 0.98, s)) *
      (1.0 - smoothstep(uHeroBottomDoc - 34.0, uHeroBottomDoc - 4.0, heroFlakeDoc.y));
    float balance = uIsMobile < 0.5
      ? mix(0.68, 1.0, smoothstep(uViewport.x * 0.14, uViewport.x * 0.52, heroFlakeDoc.x))
      : 1.0;
    float heroEnv = birthFade * deathFade * balance * uCascadePresence;

    vec3 heroColor = mix(silverCol, goldCol, smoothstep(0.08, 0.72, s));
    float baseSize = seed.x * uPointScale * (0.38 + 0.92 * life) * depthSize;

    if (uStory <= 0.001) {
      if (heroEnv <= 0.002) {
        vColor = vec3(0.0);
        vSize = 0.0;
        gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
      vec2 glPos = docToWebgl(heroFlakeDoc);
      gl_Position = vec4(glPos / uViewport * 2.0 - 1.0, 0.0, 1.0);
      float px = baseSize * uDpr;
      gl_PointSize = px + 1.8;
      vSize = px;
      vColor = heroColor * alpha * mix(0.65, 1.0, fade) * twinkle * depthLight * heroEnv * uEncode;
      return;
    }

    // Scroll triggered: fuse every falling snow flake directly into the EXACT same 84 Lightfall cluster lines!
    vec4 netTarget = texelFetch(tNetworkTarget, cell, 0);
    uint cId = min(uint(${DISSOLVE_CLUSTERS - 1}), uint(floor(lanePos * ${DISSOLVE_CLUSTERS}.0)));
    vec4 r0 = texelFetch(tClusterCurve, ivec2(int(cId), 0), 0);
    vec4 r1 = texelFetch(tClusterCurve, ivec2(int(cId), 1), 0);
    vec4 r2 = texelFetch(tClusterCurve, ivec2(int(cId), 2), 0);
    vec4 r3 = texelFetch(tClusterCurve, ivec2(int(cId), 3), 0);

    float headU = clamp((uStory - r3.x) / max(r3.y - r3.x, 0.01), 0.0, 1.0);
    float headEased = mix(headU, headU * headU * (3.0 - 2.0 * headU), 0.38);
    float flakeDelay = clamp(mix(0.004, 0.22, 1.0 - s) + (random(fid * 37u + 13u) - 0.5) * 0.012, 0.002, 0.34);
    float flakeU = clamp((headEased - flakeDelay) / max(1.0 - flakeDelay, 0.01), 0.0, 1.0);
    float uPour = r3.w;

    vec2 spineDoc;
    vec2 tanDoc;
    if (flakeU < uPour) {
      float ps = flakeU / max(uPour, 0.01);
      spineDoc = quadBezier(r0.xy, r0.zw, r1.xy, ps);
      tanDoc = quadBezierDeriv(r0.xy, r0.zw, r1.xy, ps);
    } else {
      float pt = clamp((flakeU - uPour) / max(1.0 - uPour, 0.01), 0.0, 1.0);
      spineDoc = cubicBezier(r1.xy, r1.zw, r2.xy, r2.zw, pt);
      tanDoc = cubicBezierDeriv(r1.xy, r1.zw, r2.xy, r2.zw, pt);
    }
    float tanLen = length(tanDoc);
    vec2 perpDoc = tanLen > 1e-4 ? vec2(-tanDoc.y, tanDoc.x) / tanLen : vec2(1.0, 0.0);

    vec2 p0 = heroEnv >= 0.16 ? heroFlakeDoc : r0.xy;
    vec2 startOffset = p0 - r0.xy;
    vec2 endOffset = netTarget.xy - r2.zw;
    float condenseIn = 1.0 - smoothstep(0.0, uPour + 0.20, flakeU);
    float fanOut = smoothstep(0.70, 1.0, flakeU);
    float inFlight = smoothstep(uPour * 0.55, uPour + 0.16, flakeU) * (1.0 - smoothstep(0.72, 0.92, flakeU));
    float tightWake = (random(fid * 23u + 5u) + random(fid * 29u + 9u) - 1.0) * 3.0;
    vec2 trajDoc = spineDoc + startOffset * condenseIn + endOffset * fanOut + perpDoc * tightWake * inFlight;

    float settleWeight = smoothstep(0.76, 1.0, flakeU);
    float netGain = 1.0;
    float netSize = 1.0;
    vec3 netColor = goldCol;
    if (settleWeight > 0.005) {
      applyNetworkCanopy(cell, id, seed, netTarget, goldCol, settleWeight, trajDoc, netGain, netSize, netColor);
    }

    vec2 screen = docToWebgl(trajDoc);
    if (screen.y < -24.0 || screen.y > uViewport.y + 24.0) {
      vColor = vec3(0.0);
      vSize = 0.0;
      gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    float mergeEnv = heroEnv >= 0.16
      ? mix(heroEnv, 1.0, smoothstep(0.0, 0.18, flakeU))
      : smoothstep(0.02, 0.22, flakeU);
    float plungeWeight = mix(0.88, 1.18, s);
    float dynamicGain = mix(1.0, plungeWeight, inFlight);
    dynamicGain = mix(dynamicGain, netGain, settleWeight);
    float sizeScale = mix(1.0, 0.98, inFlight);
    sizeScale = mix(sizeScale, netSize, settleWeight);

    vec3 ribbonGold = mix(uGoldTones[2], uGoldTones[4], 0.52 * s);
    vec3 flightColor = mix(heroColor, ribbonGold, smoothstep(0.04, 0.34, flakeU));
    vec3 finalCol = mix(flightColor, netColor, settleWeight);
    float px = baseSize * sizeScale * uDpr;
    gl_Position = vec4(screen / uViewport * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = px + 1.8;
    vSize = px;
    vColor =
      finalCol *
      dynamicGain *
      alpha *
      mix(fade, 0.92, smoothstep(0.08, 0.55, flakeU)) *
      twinkle *
      depthLight *
      mergeEnv *
      uEncode;
    return;
  }

  // ── POOL 1: Sculptural Depth Logo Particles -> Diagonal Lightfall -> Pure-Particle Network ──
  if (uStirred > 0.5 && uStory < 0.25) {
    p += texelFetch(tOffset, cell, 0).xyz * (1.0 - smoothstep(0.0, 0.24, uStory));
  }

  float edgeDepth = (fract(home.w) / 0.9) * 0.16;
  float edgeBand = 1.0 - smoothstep(0.006, 0.068, edgeDepth);
  float deepInterior = smoothstep(0.028, 0.132, edgeDepth);
  float heroDepthGain = mix(1.24, 0.40, deepInterior) + edgeBand * 0.22;
  float heroDepthSize = mix(1.08, 0.80, deepInterior);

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

  vec2 heroDoc = uHeroCenterDoc + vec2(p.x, -p.y) * uRadius;
  vec2 screen = docToWebgl(heroDoc);

  vec3 color = mix(silverCol, goldCol, trailWake * 0.22);
  float sizeScale = heroDepthSize;
  float storyGain = heroDepthGain;
  float storyMask = trailAtten;

  if (inStory) {
    vec4 netTarget = texelFetch(tNetworkTarget, cell, 0);
    float goldMix;
    vec2 trajDoc = evalDissolveTrajectory(id, cR0, cR1, cR2, cR3, netTarget, heroDoc, localU, goldMix);

    uint rankInCluster = id / ${DISSOLVE_CLUSTERS}u;
    float settleWeight = smoothstep(0.76, 1.0, localU);
    float netGain = 0.60;
    float netSize = 0.74;
    vec3 netColor = goldCol;
    if (settleWeight > 0.005) {
      applyNetworkCanopy(cell, id, seed, netTarget, goldCol, settleWeight, trajDoc, netGain, netSize, netColor);
    }

    screen = docToWebgl(trajDoc);

    vec3 activeGold = rankInCluster < 24u && headU > 0.04 && headU < 0.94
      ? mix(uGoldTones[3], uGoldTones[4], 0.68)
      : goldCol;
    vec3 flightColor = mix(color, activeGold, goldMix);
    color = mix(flightColor, netColor, settleWeight);

    float unfoldDepth = smoothstep(0.04, 0.28, localU);
    float uPour = cR3.w;
    float inPlunge = smoothstep(uPour * 0.55, uPour + 0.16, localU) * (1.0 - smoothstep(0.66, 0.92, localU));
    float plungeWeight = rankInCluster < 24u
      ? 1.24
      : (rankInCluster < 256u ? mix(0.45, 0.98, tailFade) : 0.72 * tailFade);
    float startGain = mix(heroDepthGain, 1.0, unfoldDepth);
    float dynamicGain = mix(startGain, plungeWeight, inPlunge);
    dynamicGain = mix(dynamicGain, netGain, settleWeight);

    storyGain = dynamicGain;
    storyMask = mix(trailAtten, 1.0, smoothstep(0.03, 0.18, localU));
    float baseScale = mix(heroDepthSize, 1.0, unfoldDepth);
    sizeScale = mix(baseScale, rankInCluster < 24u ? 1.04 : (rankInCluster < 256u ? 0.98 : 0.90), smoothstep(0.10, 0.36, localU));
    sizeScale = mix(sizeScale, netSize, settleWeight);
    twinkle = mix(twinkle, 0.65 + 0.35 * twinkle, inPlunge);
    fade = mix(fade, 0.92, smoothstep(0.08, 0.55, localU));
    reveal = mix(reveal, 1.0, smoothstep(0.04, 0.16, localU));
  }

  if (screen.y < -24.0 || screen.y > uViewport.y + 24.0) {
    vColor = vec3(0.0);
    vSize = 0.0;
    gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    return;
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

export const bloomExtractFragment = `#version 300 es
precision highp float;

uniform sampler2D tScene;
uniform float uDecode;
uniform float uThreshold;
uniform float uGain;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 c = texture(tScene, vUv).rgb * uDecode;
  vec3 hi = max(c - vec3(uThreshold), vec3(0.0));
  fragColor = vec4(hi * uGain, 1.0);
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
uniform sampler2D tNetworkTarget;
uniform float uDt;
uniform float uReset;
uniform float uStirMode;
uniform float uLogoCount;
uniform float uTotalCount;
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
  if (uReset > 0.5) {
    outOffset = vec4(0.0);
    outVelocity = vec4(0.0);
    return;
  }

  // Mode 1: Softer structure-preserving Network Canopy liquid stir physics (100px units)
  if (uStirMode >= 0.5) {
    if (id >= uint(uTotalCount)) {
      outOffset = vec4(0.0);
      outVelocity = vec4(0.0);
      return;
    }
    vec4 netTarget = texelFetch(tNetworkTarget, cell, 0);
    if (netTarget.w >= 29.0) {
      outOffset = vec4(0.0);
      outVelocity = vec4(0.0);
      return;
    }
    float roleFlex = netTarget.w >= 19.0 ? 0.32 : (netTarget.w >= 9.0 ? 0.42 : 1.0);
    vec3 base = vec3(netTarget.xy * 0.01, 0.0);
    vec3 o = texelFetch(tOffset, cell, 0).xyz;
    vec3 v = texelFetch(tVelocity, cell, 0).xyz;
    vec3 p = base + o;

    vec2 gap = p.xy - uBrush.xy;
    float gapSq = dot(gap, gap);
    float touch = exp(-gapSq / 0.58) * uBrushPower;
    vec2 pushDir = gap / max(sqrt(gapSq), 0.05);
    float brushSpd = min(length(uBrush.zw), 3.4);
    vec3 scatterVel = vec3(
      uBrush.zw * 0.44 + pushDir * (0.28 * brushSpd + 0.06),
      (random(id * 11u + 3u) - 0.5) * 0.16 * brushSpd
    ) * roleFlex;

    float k = mix(15.0, 24.0, random(id * 7u + 11u)) * (1.0 + 1.8 * dot(o, o));
    float kActive = k * (1.0 - 0.30 * clamp(touch, 0.0, 1.0));
    vec3 acc = -kActive * o - 2.18 * sqrt(kActive) * v;
    acc += (scatterVel - v) * touch * 10.5;

    float pace = length(v);
    if (pace > 1e-4) {
      vec3 heading = v / pace;
      vec3 curl = swirl(vec3(p.xy * 1.4, p.z));
      acc += (curl - heading * dot(curl, heading)) * min(pace, 1.35) * 0.72 * roleFlex;
    }

    if (uKick.z > 0.0) {
      vec2 radial = p.xy - uKick.xy;
      float rDist = max(length(radial), 0.06);
      float near = exp(-dot(radial, radial) / 1.4);
      vec2 tangent = vec2(-radial.y, radial.x) / rDist;
      vec3 blast = vec3((radial / rDist) * 0.45 + tangent * 0.40, 0.0);
      v += blast * uKick.z * (0.12 + 0.72 * near) * roleFlex;
    }

    v += acc * uDt;
    o += v * uDt;
    o.z *= 0.92;

    float maxReach = (0.17 + 0.11 * random(id * 13u + 17u)) * roleFlex;
    float oLen = length(o);
    if (oLen > 1e-4) {
      float softLen = maxReach * tanh(oLen / maxReach);
      o *= softLen / oLen;
    }
    outOffset = vec4(o, 1.0);
    outVelocity = vec4(v, 1.0);
    return;
  }

  // Mode 0: Original Hero Particle Logo liquid stir physics
  if (id >= uint(uLogoCount)) {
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
  float trailWake;
  vec3 base = drift(home, seed, id, life, trailAtten, trailWake);
  vec3 p = base + o;

  vec2 gap = p.xy - uBrush.xy;
  float gapSq = dot(gap, gap);
  float touch = exp(-gapSq / 0.092) * uBrushPower;
  vec2 pushDir = gap / max(sqrt(gapSq), 0.04);
  float brushSpd = min(length(uBrush.zw), 2.4);
  vec3 scatterVel = vec3(
    uBrush.zw * 0.68 + pushDir * (0.48 * brushSpd),
    (random(id * 11u + 3u) - 0.5) * 0.42 * brushSpd
  );

  float k = mix(8.5, 15.0, random(id * 7u + 11u)) * (1.0 + 0.4 * dot(o, o));
  float kActive = k * (1.0 - 0.42 * clamp(touch, 0.0, 1.0));
  vec3 acc = -kActive * o - 2.10 * sqrt(kActive) * v;
  acc += (scatterVel - v) * touch * 13.5;

  float pace = length(v);
  if (pace > 1e-4) {
    vec3 heading = v / pace;
    vec3 curl = swirl(p * 1.7);
    acc += (curl - heading * dot(curl, heading)) * min(pace, 1.35) * 1.25;
  }

  if (uKick.z > 0.0) {
    vec3 jolt = vec3(random(id * 7u + 12u), random(id * 7u + 13u), random(id * 7u + 14u)) - 0.5;
    vec2 radial = p.xy - uKick.xy;
    float rDist = max(length(radial), 0.04);
    float near = exp(-dot(radial, radial) / 0.30);
    vec2 tangent = vec2(-radial.y, radial.x) / rDist;
    vec3 blast = vec3((radial / rDist) * 0.55 + tangent * 0.46, (random(id * 7u + 15u) - 0.5) * 0.48);
    v += (jolt * 0.52 + blast) * uKick.z * (0.26 + 0.60 * near);
  }

  v += acc * uDt;
  o += v * uDt;

  float maxReach = 0.52 + 0.36 * random(id * 13u + 17u);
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
uniform sampler2D tBloom;
uniform float uDecode;
uniform float uBloomStrength;
uniform float uStageBottomWebgl;
uniform float uDpr;

in vec2 vUv;
out vec4 fragColor;

vec3 soften(vec3 x) {
  vec3 over = max(x - 0.65, 0.0);
  return min(x, 0.65) + 0.35 * (1.0 - exp(-over / 0.38));
}

void main() {
  float stageClip = smoothstep(uStageBottomWebgl - 10.0, uStageBottomWebgl + 6.0, gl_FragCoord.y / uDpr);
  if (stageClip <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec3 dustLight = texture(tScene, vUv).rgb * uDecode;
  vec3 bloomLight = texture(tBloom, vUv).rgb * uDecode;
  vec3 light = max(dustLight + bloomLight * uBloomStrength, 0.0) * stageClip;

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
