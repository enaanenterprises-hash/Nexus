/**
 * Stateless particle program. Every position is a pure function of the two poses, the
 * transition time and the clock, so the timeline is deterministic, reversible and costs
 * the CPU one uniform upload per frame.
 */
export const particleVertex = /* glsl */ `#version 300 es
precision highp float;

in vec4 aLogo;
in vec4 aCurveA;
in vec4 aCurveB;
in vec4 aMeta;
in vec4 aMeta2;

uniform vec2 uViewport;
uniform float uDpr;
uniform vec3 uMark;          // centre x, centre y, size of the 100-unit mark box (CSS px, viewport space)
uniform float uSpin;
uniform vec2 uNetOrigin;     // network rect origin (CSS px, viewport space)
uniform vec2 uCore;          // core position relative to the network rect
uniform float uT;            // transition 0 = hero, 1 = network
uniform float uTime;
uniform float uMotion;       // 0 under reduced motion
uniform int uPose;           // 0 animated, 1 hero only, 2 network only
uniform vec4 uPointer;       // x, y, strength, radius
uniform vec2 uLinkA;
uniform vec2 uLinkB;
uniform float uLinkAlpha;
uniform float uActiveNode;
uniform vec2 uActiveLink;
uniform float uPulse;
uniform float uPointSize;
uniform float uAlphaScale;
uniform float uPoseAlpha;

out vec3 vColor;
out float vAlpha;

vec2 bez(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  float m = 1.0 - t;
  return m * m * m * a + 3.0 * m * m * t * b + 3.0 * m * t * t * c + t * t * t * d;
}

vec2 bezTangent(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  float m = 1.0 - t;
  return 3.0 * m * m * (b - a) + 6.0 * m * t * (c - b) + 3.0 * t * t * (d - c);
}

vec2 rot(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float hash(float n) { return fract(sin(n) * 43758.5453123); }

float easeInOut(float t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
}

void main() {
  float u0 = aMeta.x;
  float kind = aMeta.y;
  float seed = aMeta.z;
  float delay = aMeta.w;
  float isLink = aMeta2.w;
  float tone = aLogo.w;

  // ---------- Hero pose: the mark, plus the gold link to the docked card ----------
  vec2 lp = aLogo.xy;
  float anticipate = smoothstep(0.0, 0.11, uT) * (1.0 - smoothstep(0.14, 0.32, uT));
  lp += normalize(lp + vec2(1e-4)) * anticipate * 0.035;

  vec3 p3 = vec3(lp, aLogo.z * 0.06);
  float ry = 0.16 * sin(uTime * 0.23) * uMotion;
  float rx = 0.07 * sin(uTime * 0.17 + 1.3) * uMotion;
  p3.xz = rot(p3.xz, ry);
  p3.yz = rot(p3.yz, rx);
  vec2 heroLocal = rot(p3.xy, uSpin);
  heroLocal += vec2(sin(uTime * 0.9 + seed * 40.0), cos(uTime * 0.7 + seed * 31.0)) * 0.0014 * uMotion;
  vec2 hero = uMark.xy + heroLocal * uMark.z;
  float heroAlpha = 0.22 + 0.78 * tone;
  float heroSize = (0.8 + 0.45 * tone) * (1.0 + p3.z * 1.2);

  if (isLink > 0.5) {
    float s = fract(seed * 7.13 + uTime * 0.06 * uMotion);
    vec2 ab = uLinkB - uLinkA;
    vec2 n = normalize(vec2(-ab.y, ab.x) + vec2(1e-4));
    float bow = length(ab) * 0.18;
    vec2 c1 = uLinkA + ab * 0.35 + n * bow;
    vec2 c2 = uLinkA + ab * 0.7 + n * bow * 0.5;
    hero = bez(uLinkA, c1, c2, uLinkB, s) + vec2(hash(seed * 7.0) - 0.5, hash(seed * 9.0) - 0.5) * 2.4;
    heroAlpha = uLinkAlpha * (0.35 + 0.65 * hash(seed * 13.0)) * smoothstep(0.0, 0.12, s) * (1.0 - smoothstep(0.88, 1.0, s));
    heroSize = 0.9;
  }

  vec2 away = hero - uPointer.xy;
  float d2 = dot(away, away);
  float r = max(uPointer.w, 1.0);
  hero += normalize(away + vec2(1e-3)) * uPointer.z * 18.0 * exp(-d2 / (r * r)) * (0.6 + seed * 0.8) * (1.0 - isLink);

  // ---------- Network pose: filaments flow toward the core ----------
  vec2 net;
  float netAlpha;
  float netSize = 1.0;
  float edgeFade = 1.0;
  if (kind < 0.5 || (kind > 2.5 && kind < 3.5)) {
    float speed = (0.012 + seed * 0.016) * uMotion;
    float u = kind < 0.5 ? fract(u0 - uTime * speed) : u0;
    vec2 P = bez(aCurveA.xy, aCurveB.xy, aCurveB.zw, aCurveA.zw, u);
    vec2 T = normalize(bezTangent(aCurveA.xy, aCurveB.xy, aCurveB.zw, aCurveA.zw, u) + vec2(1e-4));
    net = P + vec2(-T.y, T.x) * aMeta2.z;
    edgeFade = kind < 0.5 ? smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.95, 1.0, u)) : (1.0 - u * 0.85);
    netAlpha = (0.32 + 0.5 * seed) * edgeFade;
  } else if (kind < 1.5) {
    net = aCurveA.xy + rot(aCurveB.xy, uTime * (0.4 + seed * 0.4) * uMotion);
    float ignite = smoothstep(0.7 + u0 * 0.14, 0.78 + u0 * 0.14, uT);
    netAlpha = (0.7 + 0.3 * seed) * mix(0.25, 1.0, ignite);
    netSize = 1.35;
  } else if (kind < 2.5) {
    net = aCurveA.xy + rot(aCurveB.xy, uTime * 0.25 * uMotion) * (1.0 + 0.04 * sin(uTime * 1.3 + seed * 6.0) * uMotion);
    netAlpha = 0.22 + 0.3 * seed;
    netSize = 1.05;
  } else {
    net = aCurveA.xy + vec2(sin(uTime * 0.13 + seed * 20.0), cos(uTime * 0.11 + seed * 17.0)) * 6.0 * uMotion;
    netAlpha = 0.18 + 0.25 * seed;
    netSize = 0.8;
  }

  bool onActive = uActiveNode >= 0.0 && (abs(aMeta2.x - uActiveNode) < 0.5 || abs(aMeta2.y - uActiveNode) < 0.5);
  bool onLink = uActiveLink.x >= 0.0 &&
    ((abs(aMeta2.x - uActiveLink.x) < 0.5 && abs(aMeta2.y - uActiveLink.y) < 0.5) ||
     (abs(aMeta2.x - uActiveLink.y) < 0.5 && abs(aMeta2.y - uActiveLink.x) < 0.5));
  float boost = (onActive ? 0.9 : 0.0) + (onLink ? 1.4 * uPulse : 0.0);
  netAlpha *= 1.0 + boost;
  netSize *= 1.0 + boost * 0.25;
  net += uNetOrigin;

  // ---------- Transition: release, travel along a baked curve, braid into the network ----------
  float k = clamp((uT - 0.11 - delay * 0.3) / 0.58, 0.0, 1.0);
  float ke = easeInOut(k);
  vec2 pos;
  float alpha;
  float size;
  float warm;
  if (uPose == 1) {
    pos = hero; alpha = heroAlpha; size = heroSize; warm = isLink;
  } else if (uPose == 2) {
    pos = net; alpha = netAlpha; size = netSize; warm = 1.0;
  } else {
    vec2 outward = normalize(heroLocal + vec2(1e-4));
    vec2 c1 = hero + outward * uMark.z * (0.26 + 0.07 * hash(seed * 3.0)) + vec2(0.0, uMark.z * 0.1);
    vec2 c2 = net + vec2((hash(seed * 5.0) - 0.5) * uViewport.x * 0.015, -uViewport.y * (0.17 + 0.025 * hash(seed * 11.0)));
    pos = bez(hero, c1, c2, net, ke);
    alpha = mix(max(heroAlpha, isLink * 0.5 * smoothstep(0.0, 0.2, k)), netAlpha, smoothstep(0.55, 1.0, ke));
    float flight = sin(3.14159 * ke);
    alpha *= 1.0 + 1.1 * flight;
    size = mix(heroSize, netSize, ke) * (1.0 + 0.55 * flight);
    warm = max(isLink, smoothstep(0.3, 0.85, ke));
  }

  vec3 silver = mix(vec3(0.46, 0.47, 0.5), vec3(0.97, 0.97, 1.0), tone);
  vec3 gold = mix(vec3(0.62, 0.38, 0.1), vec3(1.0, 0.85, 0.52), clamp(tone * 0.7 + seed * 0.3, 0.0, 1.0));
  if (kind > 1.5 && kind < 2.5) gold = mix(gold, vec3(1.0, 0.9, 0.66), 0.35 * warm);
  vColor = mix(silver, gold, warm);
  vAlpha = clamp(alpha * uAlphaScale * uPoseAlpha, 0.0, 1.0);

  vec2 clip = (pos / uViewport) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  float px = uPointSize * size * (0.75 + 0.6 * seed) * uDpr;
  gl_PointSize = vAlpha < 0.004 ? 0.0 : px;
}
`;

export const particleFragment = /* glsl */ `#version 300 es
precision mediump float;

in vec3 vColor;
in float vAlpha;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float a = exp(-r2 * 3.2) * vAlpha;
  outColor = vec4(vColor * a, a);
}
`;
