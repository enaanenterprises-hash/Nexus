/**
 * Particle programs for the landing stage.
 *
 * The mark keeps the original particle model: particles drift along their blade, twinkle,
 * lag behind the spin as trails, and scatter from the pointer through a spring simulation
 * stored in floating-point state textures. The network half is stateless: every network
 * position is a pure function of the two poses, a baked curve and the transition time.
 * Particles accumulate into a floating-point scene target that a final pass tone-maps.
 *
 * Logo space: units of the mark radius, y up, origin at the anchor centre.
 */

export const STATE_WIDTH = 256;
export const DISP_MAP_SIZE = 96;

export const passVertex = /* glsl */ `#version 300 es
in vec2 position;
out vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const hashChunk = /* glsl */ `
uint scramble(uint v) {
  v = v * 747796405u + 2891336453u;
  uint w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}

float random(uint v) {
  return float(scramble(v)) * (1.0 / 4294967295.0);
}
`;

const logoGeometryChunk = /* glsl */ `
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
`;

/** Blade drift, twinkle life cycle and spin with trailing particles that lag behind. */
const dustChunk = /* glsl */ `
uniform float uDustTime;
uniform vec2 uTurn;
uniform float uSpin;
uniform float uLagStrength;

vec3 drift(vec4 home, vec4 seed, uint id, out float life, out float trailAtten) {
  vec3 p = home.xyz;
  float t = uDustTime;
  float phase = fract(seed.y);
  float u = fract(t / seed.z + phase);
  life = sin(3.14159265 * u);

  float bIdx = floor(seed.y);
  float bladeAng = bIdx < 0.5 ? 0.0 : (bIdx < 1.5 ? -2.09439510 : 2.09439510);
  vec2 dir = vec2(-sin(bladeAng), cos(bladeAng));
  vec2 perp = vec2(dir.y, -dir.x);

  float edgeDepth = (fract(home.w) / 0.9) * 0.16;
  float homeEdge = clamp(edgeDepth / 0.05, 0.15, 1.0);
  p.xy += dir * (seed.w * (u - 0.5));
  p.xy += perp * (0.014 * homeEdge * sin(t * (0.85 + 1.1 * random(id * 7u + 2u)) + phase * 19.0));

  float wobble = (0.003 + 0.008 * random(id * 7u + 1u)) * homeEdge;
  float w1 = 0.9 + 2.1 * random(id * 7u + 3u);
  float w2 = 0.9 + 2.1 * random(id * 7u + 4u);
  p += wobble * vec3(
    sin(t * w1 + phase * 40.0),
    cos(t * w2 + seed.z * 30.0),
    sin(t * (w1 + w2) * 0.5 + seed.w * 20.0)
  );

  float rPivot = length(p.xy - NEXUS_PIVOT);
  float edgeSoft = clamp(edgeDepth / 0.08, 0.0, 1.0);
  float rLag = random(id * 11u + 19u);
  float lagAngle = 0.0;
  trailAtten = 1.0;
  if (rLag < 0.78) {
    lagAngle = (0.014 + 0.032 * (1.0 - edgeSoft * 0.6)) * (0.25 + 0.75 * rPivot) * u * uLagStrength;
  } else {
    float wakeT = (rLag - 0.78) / 0.22;
    lagAngle = (0.048 + 0.115 * wakeT * (1.0 - edgeSoft * 0.45)) * (0.35 + 0.65 * rPivot) *
      smoothstep(0.05, 0.95, u) * uLagStrength;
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

export const particleVertex = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec4 aCurveA;
in vec4 aCurveB;
in vec4 aMeta;
in vec4 aMeta2;

uniform sampler2D tHome;
uniform sampler2D tSeed;
uniform sampler2D tOffset;
uniform float uStirred;
uniform vec2 uViewport;
uniform float uDpr;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uNetOrigin;
uniform float uT;
uniform float uFlow;
uniform float uMotion;
uniform int uPose;
uniform float uReveal;
uniform float uDepth;
uniform float uTwinkle;
uniform float uPointScale;
uniform float uEncode;
uniform vec3 uTones[5];
uniform vec3 uGoldTones[5];
uniform float uActiveNode;
uniform vec2 uActiveLink;
uniform float uPulse;
uniform float uAlphaScale;
uniform float uPoseAlpha;

out vec3 vColor;
out float vSize;
${hashChunk}
${logoGeometryChunk}
${dustChunk}

vec2 bez(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  float m = 1.0 - t;
  return m * m * m * a + 3.0 * m * m * t * b + 3.0 * m * t * t * c + t * t * t * d;
}

vec2 bezTangent(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  float m = 1.0 - t;
  return 3.0 * m * m * (b - a) + 6.0 * m * t * (c - b) + 3.0 * t * t * (d - c);
}

vec2 rot2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float hashF(float n) { return fract(sin(n) * 43758.5453123); }

float easeInOut(float t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
}

void hide() {
  vColor = vec3(0.0);
  vSize = 0.0;
  gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
  gl_PointSize = 0.0;
}

void main() {
  int index = gl_VertexID;
  ivec2 cell = ivec2(index % ${STATE_WIDTH}, index / ${STATE_WIDTH});
  uint id = uint(index);
  vec4 home = texelFetch(tHome, cell, 0);
  vec4 seed = texelFetch(tSeed, cell, 0);

  float u0 = aMeta.x;
  float kind = aMeta.y;
  float nseed = aMeta.z;
  float delay = aMeta.w;

  int tone = clamp(int(floor(home.w)), 0, 4);
  vec3 silverCol = uTones[tone];
  vec3 goldCol = uGoldTones[tone];
  float alpha = random(id * 7u + 9u) < 0.55 || tone >= 4 ? 1.0 : 0.68;
  float blink = sin(uDustTime * (2.2 + 5.8 * random(id * 7u + 5u)) + random(id * 7u + 6u) * 6.2831853);
  float twinkle = mix(1.0, smoothstep(-0.85, -0.5, blink), uTwinkle);

  bool needHero = uPose == 1 || (uPose == 0 && uT < 0.999);
  bool needNet = uPose == 2 || (uPose == 0 && uT > 0.001);

  // ---------- Hero pose: the original drifting, twinkling, trailing mark ----------
  float life = 1.0;
  float trailAtten = 1.0;
  vec3 p = home.xyz;
  if (needHero) p = drift(home, seed, id, life, trailAtten);
  if (uStirred > 0.5) p += texelFetch(tOffset, cell, 0).xyz * (1.0 - smoothstep(0.0, 0.14, uT));

  float reveal = 1.0;
  float introSize = 1.0;
  float introGlow = 0.0;
  if (needHero && uReveal < 0.999) {
    float rA = random(id * 17u + 3u);
    float rB = random(id * 17u + 11u);
    float rC = random(id * 17u + 23u);
    float rD = random(id * 17u + 37u);
    float startDelay = rA * 0.24;
    float endTime = min(startDelay + 0.68 + rB * 0.14, 1.0);
    float rawT = clamp((uReveal - startDelay) / max(endTime - startDelay, 0.01), 0.0, 1.0);
    float arrive = mix(rawT * rawT * (3.0 - 2.0 * rawT), 1.0 - pow(1.0 - rawT, 3.6), 0.65);
    float scatterAmt = 1.0 - arrive;
    float scatterAngle = rC * 6.2831853;
    vec2 scatterDir = vec2(cos(scatterAngle), sin(scatterAngle));
    vec2 scatterXY = scatterDir * (0.55 + 1.85 * pow(rD, 0.78)) + normalize(home.xy + vec2(1e-4)) * (0.28 + 0.45 * rB);
    float swirlAng = scatterAmt * scatterAmt * (0.72 + 0.48 * rB);
    float midFlight = sin(arrive * 3.14159265);
    vec2 wave = vec2(-scatterDir.y, scatterDir.x) * (sin(arrive * 4.5 + rC * 6.2831853) * midFlight * 0.14);
    p.xy += rot2(scatterXY, swirlAng) * scatterAmt + wave;
    p.z += (rA - 0.5) * 1.4 * scatterAmt;
    reveal = mix(smoothstep(0.0, 0.16, uReveal - rA * 0.07) * 0.8, 1.0, arrive);
    introSize = mix(0.68, 1.0, arrive);
    introGlow = 0.18 * midFlight;
  }

  float anticipate = smoothstep(0.0, 0.06, uT) * (1.0 - smoothstep(0.08, 0.2, uT));
  p.xy += normalize(p.xy - NEXUS_PIVOT + vec2(1e-4)) * anticipate * 0.07;

  float front = p.z * 0.5 + 0.5;
  float depthSize = mix(1.0, 0.72 + 0.56 * front, uDepth);
  float depthLight = mix(1.0, 0.48 + 0.66 * front, uDepth);
  float fade = smoothstep(0.03, 0.14, life);

  vec2 hero = uCenter + vec2(p.x, -p.y) * uRadius;
  float heroSize = seed.x * uPointScale * (0.38 + 0.92 * life) * depthSize * introSize;
  float heroGain = alpha * fade * twinkle * depthLight * reveal * trailAtten * (1.0 + introGlow);

  // ---------- Network pose: filaments flow toward the core ----------
  vec2 net = hero;
  float netGain = 0.0;
  float netSize = 1.0;
  if (!needNet) {
    netGain = 0.0;
  } else if (kind < 0.5 || (kind > 2.5 && kind < 3.5)) {
    float speed = (0.012 + nseed * 0.016) * uMotion;
    float u = kind < 0.5 ? fract(u0 - uFlow * speed) : u0;
    vec2 P = bez(aCurveA.xy, aCurveB.xy, aCurveB.zw, aCurveA.zw, u);
    vec2 T = normalize(bezTangent(aCurveA.xy, aCurveB.xy, aCurveB.zw, aCurveA.zw, u) + vec2(1e-4));
    net = P + vec2(-T.y, T.x) * aMeta2.z;
    float edgeFade = kind < 0.5 ? smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.95, 1.0, u)) : (1.0 - u * 0.85);
    netGain = (0.26 + 0.34 * nseed) * edgeFade;
    netSize = 0.62;
  } else if (kind < 1.5) {
    net = aCurveA.xy + rot2(aCurveB.xy, uFlow * (0.4 + nseed * 0.4) * uMotion);
    float ignite = smoothstep(0.82 + u0 * 0.1, 0.9 + u0 * 0.1, uT);
    netGain = (0.5 + 0.3 * nseed) * mix(0.25, 1.0, ignite);
    netSize = 0.78;
  } else if (kind < 2.5) {
    net = aCurveA.xy + rot2(aCurveB.xy, uFlow * 0.25 * uMotion) * (1.0 + 0.04 * sin(uFlow * 1.3 + nseed * 6.0) * uMotion);
    netGain = 0.3 + 0.2 * nseed;
    netSize = 0.7;
  } else {
    net = aCurveA.xy + vec2(sin(uFlow * 0.13 + nseed * 20.0), cos(uFlow * 0.11 + nseed * 17.0)) * 6.0 * uMotion;
    netGain = 0.12 + 0.18 * nseed;
    netSize = 0.5;
  }
  bool onActive = uActiveNode >= 0.0 && (abs(aMeta2.x - uActiveNode) < 0.5 || abs(aMeta2.y - uActiveNode) < 0.5);
  bool onLink = uActiveLink.x >= 0.0 &&
    ((abs(aMeta2.x - uActiveLink.x) < 0.5 && abs(aMeta2.y - uActiveLink.y) < 0.5) ||
     (abs(aMeta2.x - uActiveLink.y) < 0.5 && abs(aMeta2.y - uActiveLink.x) < 0.5));
  float boost = (onActive ? 0.9 : 0.0) + (onLink ? 1.4 * uPulse : 0.0);
  netGain *= (1.0 + boost) * (0.8 + 0.4 * twinkle);
  netSize *= 1.0 + boost * 0.25;
  net += uNetOrigin;
  float netPx = seed.x * uPointScale * netSize;

  // ---------- Transition: release, travel along a baked curve, braid into the network ----------
  float k = clamp((uT - 0.03 - delay * 0.13) / 0.56, 0.0, 1.0);
  float ke = mix(easeInOut(k), 1.0 - pow(1.0 - k, 2.0), 0.55);
  vec2 pos;
  vec3 color;
  float size;
  if (uPose == 1) {
    pos = hero; color = silverCol * heroGain; size = heroSize;
  } else if (uPose == 2) {
    pos = net; color = goldCol * netGain; size = netPx;
  } else {
    vec2 outward = normalize(hero - (uCenter + vec2(NEXUS_PIVOT.x, -NEXUS_PIVOT.y) * uRadius) + vec2(1e-4));
    vec2 c1 = hero + outward * uRadius * (0.52 + 0.14 * hashF(nseed * 3.0)) + vec2(0.0, uRadius * 0.2);
    vec2 c2 = net + vec2((hashF(nseed * 5.0) - 0.5) * uViewport.x * 0.015, -uViewport.y * (0.17 + 0.025 * hashF(nseed * 11.0)));
    pos = bez(hero, c1, c2, net, ke);
    float flight = sin(3.14159 * ke);
    float warm = smoothstep(0.3, 0.85, ke);
    vec3 heroC = silverCol * heroGain;
    vec3 netC = goldCol * netGain;
    vec3 flightC = mix(silverCol, mix(uGoldTones[3], uGoldTones[4], 0.6), warm) * alpha * twinkle * (0.55 + 0.45 * trailAtten);
    color = mix(mix(heroC, flightC, smoothstep(0.0, 0.18, k)), netC, smoothstep(0.62, 1.0, ke));
    color *= 1.0 + 0.6 * flight;
    size = mix(heroSize, netPx, ke) * (1.0 + 0.25 * flight);
  }

  if (pos.y < -24.0 || pos.y > uViewport.y + 24.0) {
    hide();
    return;
  }
  vec3 outC = color * uAlphaScale * uPoseAlpha;
  if (max(outC.r, max(outC.g, outC.b)) < 0.003) {
    hide();
    return;
  }

  vec2 clip = (pos / uViewport) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  float px = size * uDpr;
  gl_PointSize = px + 1.8;
  vSize = px;
  vColor = outC * uEncode;
}
`;

export const particleFragment = /* glsl */ `#version 300 es
precision highp float;

in vec3 vColor;
in float vSize;
out vec4 fragColor;

void main() {
  vec2 q = (gl_PointCoord - 0.5) * (vSize + 2.0);
  float half_ = max(vSize * 0.5, 0.5);
  float cover = clamp(half_ - length(q) + 0.5, 0.0, 1.0);
  if (cover <= 0.0) discard;
  fragColor = vec4(vColor * cover, 0.0);
}
`;

/** Silver flakes peel from the lowest blade and fall to the bottom of the hero, turning gold. */
export const flakeVertex = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec4 aHome;
in vec4 aSeed;

uniform vec2 uViewport;
uniform float uDpr;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uHeroBottom;
uniform float uIsMobile;
uniform float uCascadeTime;
uniform float uSpinRate;
uniform float uCascadePresence;
uniform float uT;
uniform float uDepth;
uniform float uTwinkle;
uniform float uPointScale;
uniform float uEncode;
uniform float uFlakeCount;
uniform vec3 uTones[5];
uniform vec3 uGoldTones[5];

out vec3 vColor;
out float vSize;
${hashChunk}
${logoGeometryChunk}
${dustChunk}

void hide() {
  vColor = vec3(0.0);
  vSize = 0.0;
  gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
  gl_PointSize = 0.0;
}

void main() {
  uint fid = uint(gl_VertexID);
  uint id = fid + 900000u;
  float heroFlakeFade = 1.0 - smoothstep(0.03, 0.2, uT);
  if (heroFlakeFade <= 0.002 || uCascadePresence <= 0.002) { hide(); return; }

  int tone = clamp(int(floor(aHome.w)), 0, 4);
  float alpha = random(id * 7u + 9u) < 0.55 || tone >= 4 ? 1.0 : 0.68;
  float blink = sin(uDustTime * (2.2 + 5.8 * random(id * 7u + 5u)) + random(id * 7u + 6u) * 6.2831853);
  float twinkle = mix(1.0, smoothstep(-0.85, -0.5, blink), uTwinkle);
  float life;
  float trailAtten;
  vec3 p = drift(aHome, aSeed, id, life, trailAtten);
  float front = p.z * 0.5 + 0.5;
  float depthSize = mix(1.0, 0.72 + 0.56 * front, uDepth);
  float depthLight = mix(1.0, 0.48 + 0.66 * front, uDepth);
  float fade = smoothstep(0.03, 0.14, life);

  float cycleSpeed = 0.055 + 0.032 * random(fid * 43u + 9u);
  float s = fract(uCascadeTime * cycleSpeed + float(fid) / uFlakeCount + random(fid * 17u + 3u) * 0.04);
  float zDepth = random(fid * 47u + 13u);
  float birthSpin = uSpin - s * (1.0 / max(cycleSpeed, 0.01)) * uSpinRate;

  vec2 b0 = rotPivot(aHome.xy, -birthSpin);
  vec2 b1 = rotPivot(rotPivot(aHome.xy, 2.09439510), -birthSpin);
  vec2 b2 = rotPivot(rotPivot(aHome.xy, -2.09439510), -birthSpin);
  vec2 lowest = b0;
  if (b1.y < lowest.y) lowest = b1;
  if (b2.y < lowest.y) lowest = b2;
  vec2 spawn = vec2(uCenter.x + lowest.x * uRadius, uCenter.y - lowest.y * uRadius);

  float spreadR = random(fid * 31u + 7u);
  float destX = uIsMobile < 0.5
    ? uViewport.x * (0.03 + 0.94 * spreadR)
    : uViewport.x * (0.03 + 0.94 * pow(spreadR, 0.88));
  float dropSpan = max(uHeroBottom - 10.0 - spawn.y, uRadius * 0.48);
  float yFrac = mix(s, s * s * (3.0 - 2.0 * s), 0.25);
  float xFrac = pow(s, 1.18);
  float flutterAmp = mix(10.0, 22.0, 1.0 - zDepth) * mix(0.65, 1.0, 1.0 - uIsMobile);
  float swayX = (
    sin(s * (6.2 + 4.0 * random(fid * 23u + 5u)) + float(fid) * 1.7) * flutterAmp +
    cos(s * 11.4 + float(fid) * 3.1) * (flutterAmp * 0.32)
  ) * sin(s * 3.14159265);
  float swayY = sin(s * 8.0 + float(fid)) * 3.0;
  float scrollBoost = smoothstep(0.0, 0.2, uT) * 0.38;
  vec2 pos = vec2(
    mix(spawn.x, destX, min(1.15, xFrac + scrollBoost)) + swayX,
    spawn.y + dropSpan * min(1.22, yFrac + scrollBoost) + swayY
  );

  float birthFade = smoothstep(0.0, 0.14, s);
  float deathFade = (1.0 - smoothstep(0.74, 0.98, s)) * (1.0 - smoothstep(uHeroBottom - 34.0, uHeroBottom - 4.0, pos.y));
  float balance = uIsMobile < 0.5 ? mix(0.68, 1.0, smoothstep(uViewport.x * 0.14, uViewport.x * 0.52, pos.x)) : 1.0;
  float env = birthFade * deathFade * balance * heroFlakeFade * uCascadePresence;
  if (env <= 0.002 || pos.y < -24.0 || pos.y > uViewport.y + 24.0) { hide(); return; }

  vec3 color = mix(uTones[tone], uGoldTones[tone], smoothstep(0.08, 0.76, s));
  float size = aSeed.x * uPointScale * (0.48 + 0.72 * life) * depthSize;
  vec2 clip = (pos / uViewport) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  float px = size * uDpr;
  gl_PointSize = px + 1.8;
  vSize = px;
  vColor = color * alpha * mix(0.65, 1.0, fade) * twinkle * depthLight * env * uEncode;
}
`;

/** Spring simulation: the pointer pushes particles away; they ease back to their drift path. */
export const stirFragment = /* glsl */ `#version 300 es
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
  vec3 p = drift(home, seed, id, life, trailAtten) + o;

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
  if (oLen > 1e-4) o *= (maxReach * tanh(oLen / maxReach)) / oLen;
  outOffset = vec4(o, 1.0);
  outVelocity = vec4(v, 1.0);
}
`;

/** Displacement map in logo space: where scattered particles have left their place. */
export const dispMapVertex = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D tHome;
uniform sampler2D tOffset;
out float vDisp;
void main() {
  ivec2 cell = ivec2(gl_VertexID % ${STATE_WIDTH}, gl_VertexID / ${STATE_WIDTH});
  vec4 home = texelFetch(tHome, cell, 0);
  vec3 o = texelFetch(tOffset, cell, 0).xyz;
  vDisp = smoothstep(0.022, 0.20, length(o.xy));
  gl_Position = vec4(home.xy, 0.0, 1.0);
  gl_PointSize = 11.0;
}
`;

export const dispMapFragment = /* glsl */ `#version 300 es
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

/** Rim light along the blade edges wherever the pointer has scattered particles. */
export const outlineFragment = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D tDispMap;
uniform vec2 uCenterGl;
uniform float uRadius;
uniform float uDpr;
uniform float uTime;
uniform float uT;
uniform float uEncode;
uniform float uSpin;
uniform vec3 uRim;
uniform vec3 uRimHot;
uniform vec3 uRimDeep;

in vec2 vUv;
out vec4 fragColor;
${logoGeometryChunk}

void main() {
  float heroMask = 1.0 - smoothstep(0.0, 0.14, uT);
  if (heroMask <= 0.002) discard;
  vec2 q = (gl_FragCoord.xy / uDpr - uCenterGl) / uRadius;
  vec2 qRot = rotPivot(q, uSpin);
  float perimFrac;
  float dPx = sdNexusLogoPerim(qRot, perimFrac) * uRadius;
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
  float shimmer = 0.84 + 0.16 * sin(perimFrac * 6.2831853 * 6.0 - uTime * 2.4);
  vec3 col = (uRimHot * exp(-d2 / (coreW * coreW)) * 0.92 + uRim * exp(-d2 / (sheathW * sheathW)) * 0.44 +
    uRimDeep * exp(-d2 / (haloW * haloW)) * 0.26) * shimmer * localDisp * heroMask * 0.78;
  fragColor = vec4(col * uEncode, 0.0);
}
`;

/** Tone-maps the accumulated light: soft highlight shoulder plus dithering against banding. */
export const compositeFragment = /* glsl */ `#version 300 es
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
  vec3 light = max(texture(tScene, vUv).rgb * uDecode, 0.0);
  float peak = max(light.r, max(light.g, light.b));
  light += vec3(max(peak - 1.65, 0.0) * 0.20);
  vec3 shown = soften(light);
  float r1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float r2 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(17.0, 31.0), vec2(0.06711056, 0.00583715))));
  float dither = (r1 + r2 - 1.0) / 255.0;
  float alpha = clamp(max(shown.r, max(shown.g, shown.b)), 0.0, 1.0);
  shown = clamp(shown + vec3(dither * smoothstep(0.0, 0.04, alpha)), 0.0, 1.0);
  fragColor = vec4(shown, alpha);
}
`;
