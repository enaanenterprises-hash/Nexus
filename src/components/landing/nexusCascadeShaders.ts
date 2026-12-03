import { Geometry } from 'ogl';
import type { OGLRenderingContext } from 'ogl';

export const CASCADE_COUNT = 180;
export const RIBBON_SEGMENTS = 18;
export const CASCADE_SPLIT = 0.34;
export const SPIN_RAD_PER_SEC = 0.16;

const seededFloat = (start: number) => {
  let state = start >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export interface CascadeGeometries {
  ribbonGeometry: Geometry;
  headGeometry: Geometry;
}

export function buildCascadeGeometries(gl: OGLRenderingContext): CascadeGeometries {
  const rand = seededFloat(4242);

  // Stratified full-width lanes shuffled deterministically for Lightfall density=0.7 balance
  const lanes = new Float32Array(CASCADE_COUNT);
  for (let i = 0; i < CASCADE_COUNT; i++) {
    const base = -0.96 + ((i + 0.5) / CASCADE_COUNT) * 1.92;
    lanes[i] = Math.max(-0.98, Math.min(0.98, base + (rand() - 0.5) * (1.5 / CASCADE_COUNT)));
  }
  for (let i = CASCADE_COUNT - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = lanes[i]!;
    lanes[i] = lanes[j]!;
    lanes[j] = tmp;
  }

  const particleId = new Float32Array(CASCADE_COUNT);
  const seedA = new Float32Array(CASCADE_COUNT * 4);
  const seedB = new Float32Array(CASCADE_COUNT * 4);

  for (let i = 0; i < CASCADE_COUNT; i++) {
    particleId[i] = i;
    const phaseOffset = (i / CASCADE_COUNT + rand() * (1 / CASCADE_COUNT)) % 1;
    // Slow calm cycle (~9.5-14.5s) matching Lightfall speed=0.2 feel across Stage 2
    const cycleSpeed = 0.068 + rand() * 0.038;
    const bladeU = rand();
    const bladeV = rand();

    seedA[i * 4] = phaseOffset;
    seedA[i * 4 + 1] = cycleSpeed;
    seedA[i * 4 + 2] = bladeU;
    seedA[i * 4 + 3] = bladeV;

    seedB[i * 4] = lanes[i]!;
    seedB[i * 4 + 1] = rand(); // zDepth 0 = foreground, 1 = distant background
    seedB[i * 4 + 2] = rand(); // flutter & twinkle frequency seed
    seedB[i * 4 + 3] = i % 3 === 0 ? 1 : 0; // primary hero-shedding snow/leaf flakes
  }

  const ribbonVertCount = (RIBBON_SEGMENTS + 1) * 2;
  const ribbonData = new Float32Array(ribbonVertCount * 2);
  for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
    const t = i / RIBBON_SEGMENTS;
    ribbonData[i * 4] = t;
    ribbonData[i * 4 + 1] = -1;
    ribbonData[i * 4 + 2] = t;
    ribbonData[i * 4 + 3] = 1;
  }

  const cornerData = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

  const ribbonGeometry = new Geometry(gl, {
    aRibbon: { size: 2, data: ribbonData },
    aParticleId: { size: 1, data: new Float32Array(particleId), instanced: 1 },
    aSeedA: { size: 4, data: new Float32Array(seedA), instanced: 1 },
    aSeedB: { size: 4, data: new Float32Array(seedB), instanced: 1 },
  });

  const headGeometry = new Geometry(gl, {
    aCorner: { size: 2, data: cornerData },
    aParticleId: { size: 1, data: new Float32Array(particleId), instanced: 1 },
    aSeedA: { size: 4, data: new Float32Array(seedA), instanced: 1 },
    aSeedB: { size: 4, data: new Float32Array(seedB), instanced: 1 },
  });

  return { ribbonGeometry, headGeometry };
}

export function buildCascadeShaders(hashChunk: string, logoGeometryChunk: string) {
  const trajectoryChunk = `
  uniform vec2 uViewport;
  uniform float uDpr;
  uniform float uEncode;
  uniform vec2 uHeroSpawnCenter;
  uniform float uHeroSpawnRadius;
  uniform vec3 uTransBounds;
  uniform float uCascadeTime;
  uniform float uSpin;
  uniform float uSpinRate;
  uniform float uCascadePresence;
  uniform float uMorph;
  uniform float uIsMobile;

  const float SPLIT = ${CASCADE_SPLIT.toFixed(4)};

  vec2 computeEntryPos(float id, vec4 sB) {
    float laneU = sB.x;
    float entryX = uViewport.x * (0.5 + laneU * 0.45);
    float entryJitter = random(uint(id) * 13u + 7u);
    float entryY = uTransBounds.x + (0.04 + 0.08 * entryJitter) * uTransBounds.z;
    return vec2(entryX, entryY);
  }

  vec2 evalStage2Curve(vec2 entryPos, float stage2V, vec4 sB) {
    float laneU = sB.x;
    float zDepth = sB.y;
    float y = entryPos.y - stage2V * (uTransBounds.z * 1.15);
    float curveDir = sign(laneU);
    float curveMag = pow(abs(laneU), 1.2) * (0.11 + 0.17 * (1.0 - zDepth)) * uViewport.x;
    float curvedT = pow(max(stage2V, 0.0), 1.95);
    float x = entryPos.x + curveDir * curveMag * curvedT;
    return vec2(x, y);
  }

  vec2 evalStage1Pos(float id, float p, vec4 sA, vec4 sB, vec2 entryPos) {
    float cycleSec = 1.0 / max(sA.y, 0.01);
    float birthSpin = uSpin - p * cycleSec * uSpinRate;

    // Sample cleanly inside BLADE_0 and pick whichever rotating shard sweeps through the bottom
    float lx = mix(0.22, 0.59, sA.z);
    float maxY = 0.84 - (lx - 0.185) * 0.692;
    float ly = mix(-0.08, maxY, sA.w);
    vec2 bladePt = vec2(lx, ly);

    vec2 b0 = rotPivot(bladePt, -birthSpin);
    vec2 b1 = rotPivot(rotPivot(bladePt, -2.09439510), -birthSpin);
    vec2 b2 = rotPivot(rotPivot(bladePt, 2.09439510), -birthSpin);
    vec2 lowest = b0;
    if (b1.y < lowest.y) lowest = b1;
    if (b2.y < lowest.y) lowest = b2;
    vec2 spawnPos = uHeroSpawnCenter + lowest * uHeroSpawnRadius;

    float zDepth = sB.y;
    float s = clamp(p / SPLIT, 0.0, 1.0);
    float smoothDrop = mix(s, s * s * (3.0 - 2.0 * s), 0.35);
    float y = mix(spawnPos.y, entryPos.y, smoothDrop);

    float tangentKick = -uHeroSpawnRadius * 0.13 * sin(s * 3.14159265) * (1.0 - 0.45 * s);
    float flutterAmp = mix(15.0, 28.0, 1.0 - zDepth) * mix(0.6, 1.0, 1.0 - uIsMobile);
    float leafSway = (
      sin(s * (6.5 + 4.5 * sB.z) + id * 1.7) * flutterAmp +
      cos(s * 12.5 + id * 3.1) * (flutterAmp * 0.34)
    ) * sin(s * 3.14159265);

    float spreadT = pow(s, 2.75);
    float x = mix(spawnPos.x, entryPos.x, spreadT) + tangentKick + leafSway;
    return vec2(x, y);
  }
  `;

  const cascadeRibbonVertex = `#version 300 es
  precision highp float;

  in vec2 aRibbon;
  in float aParticleId;
  in vec4 aSeedA;
  in vec4 aSeedB;

  ${hashChunk}
  ${logoGeometryChunk}
  ${trajectoryChunk}

  out float vAlong;
  out float vAcross;
  out float vDepth;
  out float vFreq;
  out float vTailVis;
  out float vId;
  out float vFragY;

  const float RIBBON_HALF_W = 18.0;

  void main() {
    float phase = fract(uCascadeTime * aSeedA.y + aSeedA.x);
    float stage2V = (phase - SPLIT) / (1.0 - SPLIT);
    float tailVis = smoothstep(-0.02, 0.14, stage2V);
    float zDepth = aSeedB.y;

    // Long graceful Lightfall trails (~36-56% of transition band, growing cleanly on entry)
    float tailSpanV = mix(0.36, 0.56, 1.0 - zDepth) * smoothstep(0.0, 0.24, stage2V);
    float sampleV = stage2V - aRibbon.x * tailSpanV;

    vec2 entryPos = computeEntryPos(aParticleId, aSeedB);
    vec2 pos = evalStage2Curve(entryPos, sampleV, aSeedB);
    vec2 pPrev = evalStage2Curve(entryPos, sampleV - 0.015, aSeedB);
    vec2 pNext = evalStage2Curve(entryPos, sampleV + 0.015, aSeedB);

    vec2 tanVec = pPrev - pNext;
    float tanLen = length(tanVec);
    vec2 dir = tanLen > 1e-4 ? tanVec / tanLen : vec2(0.0, 1.0);
    vec2 perp = vec2(dir.y, -dir.x);

    vec2 screen = pos + perp * (aRibbon.y * RIBBON_HALF_W);

    vAlong = aRibbon.x;
    vAcross = aRibbon.y * RIBBON_HALF_W;
    vDepth = zDepth;
    vFreq = aSeedB.z;
    vTailVis = tailVis;
    vId = aParticleId;
    vFragY = screen.y;

    gl_Position = vec4(screen / uViewport * 2.0 - 1.0, 0.0, 1.0);
  }
  `;

  const cascadeRibbonFragment = `#version 300 es
  precision highp float;

  uniform vec3 uTransBounds;
  uniform float uCascadeTime;
  uniform float uCascadePresence;
  uniform float uEncode;

  in float vAlong;
  in float vAcross;
  in float vDepth;
  in float vFreq;
  in float vTailVis;
  in float vId;
  in float vFragY;

  out vec4 fragColor;

  const vec3 GOLD = vec3(1.0, 0.757, 0.0);
  const vec3 AMBER = vec3(1.0, 0.55, 0.02);

  void main() {
    if (vTailVis <= 0.002) discard;

    float absAcross = abs(vAcross);
    float crossEdge = 1.0 - smoothstep(10.0, 17.5, absAcross);
    if (crossEdge <= 0.002) discard;

    // Crisp tapered Lightfall streak (streakWidth=0.9, bloom=0.35, glow=2.9)
    float coreW = mix(1.25, 0.42, vAlong) * mix(0.82, 1.15, 1.0 - vDepth);
    float sheathW = mix(4.2, 1.5, vAlong) * mix(0.82, 1.15, 1.0 - vDepth);

    float core = exp(-0.5 * (vAcross * vAcross) / max(coreW * coreW, 0.14));
    float sheath = exp(-0.5 * (vAcross * vAcross) / max(sheathW * sheathW, 0.8));

    float fall = pow(max(1.0 - vAlong, 0.0), 1.45) * (1.0 - smoothstep(0.76, 1.0, vAlong));
    float twinkle = mix(1.0, 0.74 + 0.48 * sin(uCascadeTime * (2.6 + 2.2 * vFreq) + vId * 4.3), 0.45);
    float depthFade = mix(1.25, 0.58, vDepth);

    // Smooth entry at transition top & complete dissolve before #F5F5F5 manifesto
    float topEnv = smoothstep(uTransBounds.x + 48.0, uTransBounds.x - 14.0, vFragY);
    float bandV = (uTransBounds.x - vFragY) / max(uTransBounds.z, 1.0);
    float botEnv = 1.0 - smoothstep(0.56, 0.88, bandV);
    float env = topEnv * botEnv * vTailVis * crossEdge * uCascadePresence;
    if (env <= 0.002) discard;

    vec3 streakCol = mix(GOLD, AMBER, vAlong * 0.55);
    vec3 col = streakCol * (core * 2.3 + sheath * 0.58) * fall * twinkle * depthFade * env;
    fragColor = vec4(col * uEncode, 0.0);
  }
  `;

  const cascadeHeadVertex = `#version 300 es
  precision highp float;

  in vec2 aCorner;
  in float aParticleId;
  in vec4 aSeedA;
  in vec4 aSeedB;

  ${hashChunk}
  ${logoGeometryChunk}
  ${trajectoryChunk}

  out vec2 vLocalPx;
  out float vQuadRadius;
  out float vPhase;
  out float vDepth;
  out float vFreq;
  out float vPrimary;
  out float vId;
  out float vFragY;
  out float vLeftMask;
  out float vMobileDim;

  void main() {
    float phase = fract(uCascadeTime * aSeedA.y + aSeedA.x);
    vec2 entryPos = computeEntryPos(aParticleId, aSeedB);
    vec2 pos = phase < SPLIT
      ? evalStage1Pos(aParticleId, phase, aSeedA, aSeedB, entryPos)
      : evalStage2Curve(entryPos, clamp((phase - SPLIT) / (1.0 - SPLIT), 0.0, 1.0), aSeedB);

    float zDepth = aSeedB.y;
    float inStage2 = smoothstep(SPLIT - 0.04, SPLIT + 0.08, phase);
    // Generous quad radius so circular bloom decays smoothly to 0.0 well inside the quad edge
    float radiusPx = mix(mix(13.0, 17.0, 1.0 - zDepth), mix(24.0, 32.0, 1.0 - zDepth), inStage2);
    vec2 screen = pos + aCorner * radiusPx;

    // Protect desktop gallery / headline area while primary flakes fall from right-hand spinning logo
    float stage1LeftGuard = mix(smoothstep(uViewport.x * 0.42, uViewport.x * 0.60, pos.x), 1.0, inStage2);
    float stage1UpperBand = smoothstep(uTransBounds.x + 28.0, uTransBounds.x - 10.0, pos.y);
    float leftMask = mix(stage1LeftGuard, 1.0, stage1UpperBand);

    // Subtle mobile dim over gallery cards while keeping exit from spinning shards and transition clear
    float mobileGalleryZone =
      smoothstep(uTransBounds.x - 10.0, uTransBounds.x + 65.0, pos.y) *
      (1.0 - smoothstep(uHeroSpawnCenter.y - uHeroSpawnRadius * 0.92, uHeroSpawnCenter.y - uHeroSpawnRadius * 0.48, pos.y));
    float mobileDim = mix(1.0, mix(1.0, 0.34, mobileGalleryZone * (1.0 - inStage2)), uIsMobile);

    vLocalPx = aCorner * radiusPx;
    vQuadRadius = radiusPx;
    vPhase = phase;
    vDepth = zDepth;
    vFreq = aSeedB.z;
    vPrimary = aSeedB.w;
    vId = aParticleId;
    vFragY = screen.y;
    vLeftMask = leftMask;
    vMobileDim = mobileDim;

    gl_Position = vec4(screen / uViewport * 2.0 - 1.0, 0.0, 1.0);
  }
  `;

  const cascadeHeadFragment = `#version 300 es
  precision highp float;

  uniform vec3 uTransBounds;
  uniform float uCascadeTime;
  uniform float uCascadePresence;
  uniform float uMorph;
  uniform float uEncode;

  in vec2 vLocalPx;
  in float vQuadRadius;
  in float vPhase;
  in float vDepth;
  in float vFreq;
  in float vPrimary;
  in float vId;
  in float vFragY;
  in float vLeftMask;
  in float vMobileDim;

  out vec4 fragColor;

  const float SPLIT = ${CASCADE_SPLIT.toFixed(4)};
  const vec3 GOLD = vec3(1.0, 0.757, 0.0);
  const vec3 CHAMPAGNE = vec3(0.98, 0.87, 0.54);
  const vec3 SILVER = vec3(0.86, 0.87, 0.91);

  void main() {
    float r = length(vLocalPx);
    float nr = r / max(vQuadRadius, 1.0);
    // Strict circular radial taper to zero before reaching quad edge (zero square sprites)
    float circleMask = 1.0 - smoothstep(0.55, 0.95, nr);
    if (circleMask <= 0.001) discard;

    float s = clamp(vPhase / SPLIT, 0.0, 1.0);
    float inStage2 = smoothstep(SPLIT - 0.04, SPLIT + 0.08, vPhase);

    // Stage 1: silver flake detaching from bottom shard -> champagne -> radiant Lightfall gold
    float goldMix = smoothstep(0.08, 0.82, s);
    vec3 flakeTone = mix(mix(SILVER, CHAMPAGNE, smoothstep(0.08, 0.46, s)), GOLD, smoothstep(0.40, 0.84, s));

    float birthFade = smoothstep(0.0, 0.14, s);
    float morphMask = mix(1.0 - smoothstep(0.12, 0.48, uMorph), 1.0, inStage2);
    float stage1Weight = mix(0.14, 1.0, vPrimary) * birthFade * vLeftMask * vMobileDim * morphMask;

    float depthScale = mix(1.12, 0.72, vDepth);
    float flakeCoreR = mix(2.25, 1.65, vDepth);
    float flakeCore = exp(-0.5 * (r * r) / (flakeCoreR * flakeCoreR));
    float flakeGlow = exp(-0.5 * (r * r) / 14.0) * (0.24 + 0.44 * goldMix);
    vec3 stage1Col = flakeTone * (flakeCore * 1.25 + flakeGlow) * stage1Weight;

    // Stage 2: tight incandescent white-gold star orb (headGlow=0.6) + smooth circular golden halo (bloom=0.35)
    float headR = 1.6 * depthScale;
    float haloR = 3.8 * depthScale;
    float bloomR = 7.6 * depthScale;
    float headCore = exp(-0.5 * (r * r) / (headR * headR));
    float headHalo = exp(-0.5 * (r * r) / (haloR * haloR));
    float headBloom = exp(-0.5 * (r * r) / (bloomR * bloomR));

    vec3 hotHead = mix(GOLD, vec3(1.0), 0.62);
    float twinkle = mix(1.0, 0.74 + 0.48 * sin(uCascadeTime * (2.6 + 2.2 * vFreq) + vId * 4.3), 0.45);
    vec3 stage2Col = (hotHead * headCore * 2.55 + GOLD * headHalo * 0.75 + GOLD * headBloom * 0.22) * twinkle * depthScale;

    // Dissolve cleanly before the #F5F5F5 bottom ramp
    float bandV = (uTransBounds.x - vFragY) / max(uTransBounds.z, 1.0);
    float botEnv = 1.0 - smoothstep(0.56, 0.88, bandV);
    vec3 col = mix(stage1Col, stage2Col * inStage2, inStage2) * circleMask * botEnv * uCascadePresence;
    if (max(col.r, max(col.g, col.b)) <= 0.002) discard;

    fragColor = vec4(col * uEncode, 0.0);
  }
  `;

  return {
    cascadeRibbonVertex,
    cascadeRibbonFragment,
    cascadeHeadVertex,
    cascadeHeadFragment,
  };
}
