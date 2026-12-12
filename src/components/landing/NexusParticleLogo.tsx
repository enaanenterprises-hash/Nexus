'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Geometry, Mesh, Program, RenderTarget, Renderer, Texture, Triangle } from 'ogl';
import { NexusMark } from './NexusLogo';
import {
  buildNetworkFilamentTargets,
  DISSOLVE_CLUSTERS,
  ORB_CLUSTERS,
  type NetworkParticleInteraction,
} from './nexus-particle-network';
import {
  bloomExtractFragment,
  blurFragment,
  compositeFragment,
  dispMapFragment,
  dispMapVertex,
  dustFragment,
  dustVertex,
  EXTRA_PARTICLES,
  MAX_PARTICLES,
  outlineFragment,
  passVertex,
  STATE_WIDTH,
  stirFragment,
} from './nexus-particle-shaders';
import './NexusParticleLogo.css';

export interface NexusParticleLogoProps {
  heroAnchorRef: RefObject<HTMLElement | null>;
  stageWrapperRef?: RefObject<HTMLElement | null>;
  networkStageRef?: RefObject<HTMLElement | null>;
  networkWrapperRef?: RefObject<HTMLElement | null>;
  networkInteractRef?: RefObject<NetworkParticleInteraction>;
  networkOrbRef?: RefObject<HTMLButtonElement | null>;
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

const DISP_MAP_SIZE = 96;
const INTRO_SECONDS = 1.9;
const SETTLE_SECONDS = 3.2;
const STORY_FORWARD_SECONDS = 2.35;
const STORY_REVERSE_SECONDS = 1.4;
const POST_LAND_GUARD_MS = 320;
const POST_HERO_GUARD_MS = 240;
const WHEEL_TRIGGER_THRESHOLD = 32;
const WHEEL_REVERSE_THRESHOLD = 24;
const SPIN_RAD_PER_SEC = 0.042;

const quintic = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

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
  const base = parseHexRgb(tintHex, [0.91, 0.87, 0.78]);
  const highlight: [number, number, number] = [0.99, 0.96, 0.89];
  const espressoShadow: [number, number, number] = [0.22, 0.16, 0.11];
  const tones: [number, number, number][] = [
    mixRgb(base, espressoShadow, 0.44),
    mixRgb(base, espressoShadow, 0.22),
    base,
    mixRgb(base, highlight, 0.56),
    mixRgb(base, highlight, 0.92),
  ];

  return {
    rim: mixRgb(base, [0.96, 0.91, 0.80], 0.45),
    rimHot: highlight,
    rimDeep: mixRgb(base, espressoShadow, 0.56),
    tones,
    tonesFlat: tones.flat(),
  };
};

const buildGoldPalette = (goldHex = '#ffc100') => {
  const base = parseHexRgb(goldHex, [1.0, 0.757, 0.0]);
  const ivory: [number, number, number] = [1.0, 0.98, 0.88];
  const umber: [number, number, number] = [0.28, 0.14, 0.01];

  return [
    mixRgb(base, umber, 0.48),
    mixRgb(base, umber, 0.22),
    base,
    mixRgb(base, ivory, 0.45),
    mixRgb(base, ivory, 0.86),
  ];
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

const CLUSTER_CURVE_META = (() => {
  const rnd = seeded(9001);
  return Array.from({ length: DISSOLVE_CLUSTERS }, () => ({
    randA: rnd(),
    randB: rnd(),
    zDepth: rnd(),
    phase: rnd() * Math.PI * 2,
  }));
})();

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

interface LogoSample {
  lx: number;
  ly: number;
  x: number;
  y: number;
  z: number;
  tone: number;
  edgeDepth: number;
  s0: number;
  s1: number;
  s2: number;
  s3: number;
}

const buildLogoDust = (requested: number) => {
  const random = seeded(1337);
  const maxLogo = Math.floor((MAX_PARTICLES - EXTRA_PARTICLES) / DISSOLVE_CLUSTERS) * DISSOLVE_CLUSTERS;
  const logoBudget = clamp(
    Math.round(requested / DISSOLVE_CLUSTERS) * DISSOLVE_CLUSTERS,
    DISSOLVE_CLUSTERS,
    Math.min(30072, maxLogo)
  );
  const perPatch = Math.floor(logoBudget / DISSOLVE_CLUSTERS);
  const patchesPerBlade = DISSOLVE_CLUSTERS / 3; // 28 spatial patches per blade
  const perBlade = perPatch * patchesPerBlade;

  const bladeAngles = [0, (-2 * Math.PI) / 3, (2 * Math.PI) / 3];
  const minX = 0.185;
  const maxX = 0.631;
  const minY = -0.1198;
  const maxY = 0.86;

  const sampleBladePoint = (bladeIdx: number): LogoSample | null => {
    const lx = minX + random() * (maxX - minX);
    const ly = minY + random() * (maxY - minY);
    const d = sdBlade0Cpu(lx, ly);
    if (d > -0.004) return null;

    const edgeDepth = -d;
    const sheen = 0.55 + 0.45 * Math.sin(lx * 8.8 + ly * 4.8);
    const edgeProx = 1.0 - smooth(0.004, 0.115, edgeDepth);
    const acceptProb =
      edgeDepth < 0.022 ? 0.96 : 0.22 + 0.78 * Math.pow(edgeProx, 1.35) * (0.76 + 0.24 * sheen);
    if (random() > acceptProb) return null;

    const [x, y] = rotateAroundPivot(lx, ly, bladeAngles[bladeIdx]!);

    const q = random();
    const isRim = edgeDepth < 0.032;
    const tone = isRim
      ? q < 0.42
        ? 4
        : q < 0.78
          ? 3
          : 2
      : sheen > 0.76
        ? q < 0.46
          ? 2
          : q < 0.80
            ? 3
            : 1
        : q < 0.38
          ? 0
          : q < 0.74
            ? 1
            : 2;

    const thickness = Math.sqrt(clamp(edgeDepth / 0.16, 0.08, 1.0));
    const safeScale = clamp(edgeDepth / 0.09, 0.12, 1.0);
    return {
      lx,
      ly,
      x,
      y,
      z: (random() * 2 - 1) * thickness * 0.45,
      tone,
      edgeDepth,
      s0: isRim ? (tone === 4 ? 1.95 : 1.55 + random() * 0.42) : 1.02 + random() * 0.5,
      s1: random(),
      s2: 2.6 + random() * 3.4,
      s3: (0.07 + random() * 0.12) * safeScale,
    };
  };

  // Sample exact equal budgets per blade and partition each blade into 7x4 = 28 spatial patches
  const patches: Array<{ cx: number; items: LogoSample[] }> = [];
  for (let b = 0; b < 3; b++) {
    const bladeSamples: LogoSample[] = [];
    let guard = 0;
    while (bladeSamples.length < perBlade && guard < perBlade * 80) {
      guard++;
      const sample = sampleBladePoint(b);
      if (sample) bladeSamples.push(sample);
    }

    bladeSamples.sort((u, v) => u.ly - v.ly);
    const rowsPerBlade = 7;
    const colsPerSlice = 4;
    const sliceSize = perPatch * colsPerSlice;
    for (let r = 0; r < rowsPerBlade; r++) {
      const slice = bladeSamples.slice(r * sliceSize, (r + 1) * sliceSize);
      slice.sort((u, v) => u.lx - v.lx);
      for (let c = 0; c < colsPerSlice; c++) {
        const items = slice.slice(c * perPatch, (c + 1) * perPatch);
        if (items.length === 0) continue;
        // Sort bottom-to-top inside patch so rank 0 forms the natural leading meteor tip
        items.sort((u, v) => u.y - v.y);
        let cx = 0;
        for (const item of items) cx += item.x;
        cx /= items.length;
        patches.push({ cx, items });
      }
    }
  }

  // Align horizontal patch order left-to-right with the 96 horizontal Network sectors
  patches.sort((a, b) => a.cx - b.cx);

  const actualLogoCount = patches.length * perPatch;
  const flakes: LogoSample[] = [];
  let flakeGuard = 0;
  while (flakes.length < EXTRA_PARTICLES && flakeGuard < EXTRA_PARTICLES * 80) {
    flakeGuard++;
    const sample = sampleBladePoint(flakes.length % 3);
    if (sample) flakes.push(sample);
  }

  const totalCount = actualLogoCount + flakes.length;
  const rows = Math.max(1, Math.ceil(totalCount / STATE_WIDTH));
  const logoRows = Math.max(1, Math.ceil(actualLogoCount / STATE_WIDTH));
  const home = new Float32Array(STATE_WIDTH * rows * 4);
  const seed = new Float32Array(STATE_WIDTH * rows * 4);

  const writeSlot = (idx: number, sample: LogoSample) => {
    home[idx * 4] = sample.x;
    home[idx * 4 + 1] = sample.y;
    home[idx * 4 + 2] = sample.z;
    home[idx * 4 + 3] = sample.tone + clamp(sample.edgeDepth / 0.16, 0.0, 0.92) * 0.9;
    seed[idx * 4] = sample.s0;
    seed[idx * 4 + 1] = sample.s1;
    seed[idx * 4 + 2] = sample.s2;
    seed[idx * 4 + 3] = sample.s3;
  };

  const clusterHomeLeaders = new Float32Array(DISSOLVE_CLUSTERS * 2);
  for (let cId = 0; cId < patches.length; cId++) {
    const items = patches[cId]!.items;
    const leader = items[0];
    clusterHomeLeaders[cId * 2] = leader ? leader.x : PIVOT_X;
    clusterHomeLeaders[cId * 2 + 1] = leader ? leader.y : PIVOT_Y;
    for (let rank = 0; rank < perPatch; rank++) {
      const sample = items[rank]!;
      writeSlot(rank * patches.length + cId, sample);
    }
  }

  for (let f = 0; f < flakes.length; f++) {
    writeSlot(actualLogoCount + f, flakes[f]!);
  }

  return {
    home,
    seed,
    count: totalCount,
    logoCount: actualLogoCount,
    rows,
    logoRows,
    clusterHomeLeaders,
  };
};

function probeFloatColorTarget(gl: WebGL2RenderingContext): boolean {
  const extFloat = gl.getExtension('EXT_color_buffer_float');
  if (!extFloat) return false;
  gl.getExtension('OES_texture_float_linear');
  const tex = gl.createTexture();
  const fb = gl.createFramebuffer();
  if (!tex || !fb) return false;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb);
  gl.deleteTexture(tex);
  return complete && gl.getError() === gl.NO_ERROR;
}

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

interface StageTargets {
  stageDocTop: number;
  stageHeight: number;
  heroCx: number;
  heroCyDom: number;
  heroR: number;
  heroSectionH: number;
  heroBottomDom: number;
  workspaceTopDoc: number;
  netOffsetX: number;
  netOffsetY: number;
  netWidth: number;
  netHeight: number;
  orbDocX: number;
  orbDocY: number;
  orbRadius: number;
}

export function NexusParticleLogo({
  heroAnchorRef,
  stageWrapperRef,
  networkStageRef,
  networkWrapperRef,
  networkInteractRef,
  networkOrbRef,
  color = '#E8DEC8',
  particleCount = 30000,
  particleShape = 'round',
  depth = 0.7,
  sway = 0.32,
  twinkle = 0.72,
  dustSpeed = 1.35,
  interactive = true,
  hoverStrength = 0.68,
  intro = true,
  paused = false,
  onIntroStart,
  className = '',
}: NexusParticleLogoProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<RuntimeSettings | null>(null);
  const refsRef = useRef({
    heroAnchorRef,
    stageWrapperRef,
    networkStageRef,
    networkWrapperRef,
    networkInteractRef,
    networkOrbRef,
    onIntroStart,
  });
  const wakeRef = useRef<(() => void) | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const palette = useMemo(() => buildSilverPalette(color), [color]);
  const goldTones = useMemo(() => buildGoldPalette('#ffc100'), []);
  const goldTonesFlat = useMemo(() => goldTones.flat(), [goldTones]);

  useEffect(() => {
    refsRef.current = {
      heroAnchorRef,
      stageWrapperRef,
      networkStageRef,
      networkWrapperRef,
      networkInteractRef,
      networkOrbRef,
      onIntroStart,
    };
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
        const netWrap = refsRef.current.networkWrapperRef?.current;
        if (netWrap) {
          netWrap.style.setProperty('--network-canvas-opacity', '1');
          netWrap.style.setProperty('--network-ui-opacity', '1');
        }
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
    const halfFloat = probeFloatColorTarget(gl2);
    const encode = halfFloat ? 1 : 0.25;
    const maxTexSize = Math.min(4096, Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096);

    const geometry = new Triangle(gl);
    const blank = new Texture(gl, {
      image: new Uint8Array(4),
      width: 1,
      height: 1,
      minFilter: gl.LINEAR,
      magFilter: gl.LINEAR,
      generateMipmaps: false,
      flipY: false,
    });

    const makeScreenTarget = (linear = false) =>
      new RenderTarget(gl, {
        width: 1,
        height: 1,
        depth: false,
        type: halfFloat ? gl2.HALF_FLOAT : gl.UNSIGNED_BYTE,
        format: gl.RGBA,
        internalFormat: halfFloat ? gl2.RGBA16F : gl.RGBA,
        minFilter: linear ? gl.LINEAR : gl.NEAREST,
        magFilter: linear ? gl.LINEAR : gl.NEAREST,
      });

    const sceneTarget = makeScreenTarget(false);
    const bloomA = makeScreenTarget(true);
    const bloomB = makeScreenTarget(true);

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
      uLagStrength: { value: 0 },
      tHome: { value: blank },
      tSeed: { value: blank },
    };

    const sharedCenter = { value: [0, 0] };
    const sharedHeroCenterDoc = { value: [0, 0] };
    const sharedViewport = { value: [1, 1] };
    const sharedStageTop = { value: 0 };
    const sharedRadius = { value: 300 };
    const sharedDpr = { value: 1 };
    const sharedStory = { value: 0 };
    const sharedLogoCount = { value: 30072 };
    const sharedTotalCount = { value: 31096 };
    const sharedHeroBottomDoc = { value: 900 };
    const sharedIsMobile = { value: 0 };
    const sharedCascadeTime = { value: 14.0 };
    const sharedReleaseCascadeTime = { value: 14.0 };
    const sharedClusterCurve = { value: blank };
    const sharedNetPointerDoc = { value: [0, 0, 0] };
    const sharedNetState = { value: [-1, -1, 0.22, -1] };
    const sharedNetPulseNodes = { value: [-1, -1, 600, 1200] };

    const dustUniforms = {
      ...dustShared,
      tOffset: { value: blank },
      tNetworkTarget: { value: blank },
      tClusterCurve: sharedClusterCurve,
      uStirred: { value: 0 },
      uLogoCount: sharedLogoCount,
      uCenter: sharedCenter,
      uHeroCenterDoc: sharedHeroCenterDoc,
      uViewport: sharedViewport,
      uStageTop: sharedStageTop,
      uRadius: sharedRadius,
      uHeroBottomDoc: sharedHeroBottomDoc,
      uIsMobile: sharedIsMobile,
      uDpr: sharedDpr,
      uDepth: { value: 0.7 },
      uTwinkle: { value: 0.72 },
      uPointScale: { value: 1 },
      uReveal: { value: 0 },
      uEncode: { value: encode },
      uStory: sharedStory,
      uTones: { value: new Array<number>(15).fill(1) },
      uGoldTones: { value: goldTonesFlat },
      uRimTone: { value: [1, 1, 1] },
      uShape: { value: 1 },
      uCascadeTime: sharedCascadeTime,
      uReleaseCascadeTime: sharedReleaseCascadeTime,
      uSpinRate: { value: SPIN_RAD_PER_SEC },
      uCascadePresence: { value: 0 },
      uNetPointerDoc: sharedNetPointerDoc,
      uNetState: sharedNetState,
      uNetPulseNodes: sharedNetPulseNodes,
    };

    const bloomExtractUniforms = {
      tScene: { value: sceneTarget.texture },
      uDecode: { value: 1 / encode },
      uThreshold: { value: 0.65 },
      uGain: { value: 0.85 },
    };

    const blurUniforms = {
      tSource: { value: bloomB.texture },
      uStep: { value: [0.001, 0] },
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
      uStory: sharedStory,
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
      tNetworkTarget: { value: blank },
      uDt: { value: 0.016 },
      uReset: { value: 1 },
      uStirMode: { value: 0 },
      uLogoCount: sharedLogoCount,
      uTotalCount: sharedTotalCount,
      uBrush: { value: [0, 0, 0, 0] },
      uBrushPower: { value: 0 },
      uKick: { value: [0, 0, 0, 0] },
    };

    const compositeUniforms = {
      tScene: { value: sceneTarget.texture },
      tBloom: { value: bloomB.texture },
      uDecode: { value: 1 / encode },
      uBloomStrength: { value: 0 },
      uStageBottomWebgl: { value: 0 },
      uDpr: sharedDpr,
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

    const bloomExtractMesh = new Mesh(gl, {
      geometry,
      program: new Program(gl, {
        vertex: passVertex,
        fragment: bloomExtractFragment,
        uniforms: bloomExtractUniforms,
        depthTest: false,
        depthWrite: false,
      }),
    });

    const blurMesh = new Mesh(gl, {
      geometry,
      program: new Program(gl, {
        vertex: passVertex,
        fragment: blurFragment,
        uniforms: blurUniforms,
        depthTest: false,
        depthWrite: false,
      }),
    });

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

    const clearTarget = (target: RenderTarget) => {
      renderer.bindFramebuffer(target);
      renderer.setViewport(target.width, target.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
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

    const dataTexture = (data: Float32Array, rows: number, texWidth = STATE_WIDTH) =>
      new Texture(gl, {
        image: data,
        width: texWidth,
        height: rows,
        type: gl.FLOAT,
        format: gl.RGBA,
        internalFormat: gl2.RGBA32F,
        minFilter: gl.NEAREST,
        magFilter: gl.NEAREST,
        generateMipmaps: false,
        flipY: false,
      });

    const clusterCurveData = new Float32Array(DISSOLVE_CLUSTERS * 4 * 4);
    const clusterCurveTex = dataTexture(clusterCurveData, 4, DISSOLVE_CLUSTERS);
    sharedClusterCurve.value = clusterCurveTex;

    interface DustLayer {
      requested: number;
      rows: number;
      logoRows: number;
      logoCount: number;
      totalCount: number;
      coreDoc: [number, number];
      home: Texture;
      seed: Texture;
      networkTarget: Texture;
      clusterHomeLeaders: Float32Array;
      clusterTargetDocs: Float32Array;
      mesh: Mesh;
      dispMesh: Mesh | null;
      read: RenderTarget | null;
      write: RenderTarget | null;
    }

    let dust: DustLayer | null = null;
    let cachedTargets: StageTargets = {
      stageDocTop: 0,
      stageHeight: 1800,
      heroCx: 500,
      heroCyDom: 400,
      heroR: 220,
      heroSectionH: 900,
      heroBottomDom: 900,
      workspaceTopDoc: 900,
      netOffsetX: 0,
      netOffsetY: 900,
      netWidth: 1200,
      netHeight: 720,
      orbDocX: 61,
      orbDocY: 940,
      orbRadius: 22,
    };
    let netLayoutSignature = '';

    const updateClusterCurves = (spinRad: number) => {
      if (!dust) return;
      const viewW = Math.max(width, 320);
      const { heroCx, heroCyDom, heroR } = cachedTargets;
      const leaders = dust.clusterHomeLeaders;
      const targets = dust.clusterTargetDocs;
      const stride = DISSOLVE_CLUSTERS * 4;

      for (let cId = 0; cId < DISSOLVE_CLUSTERS; cId++) {
        const meta = CLUSTER_CURVE_META[cId]!;
        const hx = leaders[cId * 2] ?? PIVOT_X;
        const hy = leaders[cId * 2 + 1] ?? PIVOT_Y;
        const [rx, ry] = rotateAroundPivot(hx, hy, -spinRad);

        const p0x = heroCx + rx * heroR;
        const p0y = heroCyDom - ry * heroR;
        const p3x = targets[cId * 2] ?? viewW * 0.5;
        const p3y = targets[cId * 2 + 1] ?? cachedTargets.netOffsetY + 240;

        const isOrbStream = cId < ORB_CLUSTERS;
        const orbSpan = (cId + 0.5) / ORB_CLUSTERS;
        const sectorU = isOrbStream
          ? 0.05 + 0.09 * orbSpan
          : (cId - ORB_CLUSTERS + 0.5) / (DISSOLVE_CLUSTERS - ORB_CLUSTERS);
        const laneCentered = sectorU * 2 - 1;
        const fullWidthX = viewW * (0.04 + 0.92 * sectorU);

        // Funnel particles down into the lower spinning logo for a split second before Lightfall eruption
        const heightNorm = clamp((heroCyDom + heroR * 0.72 - p0y) / Math.max(heroR * 1.45, 40), 0, 1);
        const pourBlend = smooth(0.05, 0.75, heightNorm);
        const pourTargetX =
          heroCx +
          (p0x - heroCx) * 0.48 +
          laneCentered * heroR * 0.34 +
          (meta.randA - 0.5) * heroR * 0.22;
        const pourTargetY = heroCyDom + heroR * (0.56 + 0.22 * meta.zDepth);
        const qx = p0x + (pourTargetX - p0x) * pourBlend;
        const qy = Math.max(p0y + 18, p0y + (pourTargetY - p0y) * pourBlend);
        const uPour = 0.08 + 0.16 * pourBlend;

        const mPourX = p0x + (qx - p0x) * 0.45 + Math.max(0, heroCyDom - p0y) * 0.14;
        const mPourY = p0y + (qy - p0y) * 0.58;

        const dx = p3x - qx;
        const dy = Math.max(isOrbStream ? 120 : 240, p3y - qy);
        let c1x: number;
        let c1y: number;
        let c2x: number;
        let c2y: number;

        if (isOrbStream) {
          // Graceful split stream: peels leftward off the main cascade and spirals into the top-left Orb
          const tx = qx - mPourX;
          const ty = qy - mPourY;
          const tLen = Math.hypot(tx, ty) || 1;
          c1x = qx + dx * 0.36 + (tx / tLen) * 32 - viewW * (0.08 + 0.06 * orbSpan);
          c1y = qy + dy * 0.32 + (ty / tLen) * 28 + 26;
          c2x = p3x + 88 + orbSpan * 68;
          c2y = p3y - 22 - orbSpan * 28;
        } else {
          const midLinearX = qx + dx * 0.52;
          const fullSpanPull = (fullWidthX - midLinearX) * 0.46;
          const rawC1x = qx + dx * 0.30 + fullSpanPull * 0.48;
          const rawC1y = qy + dy * 0.36 + (meta.zDepth - 0.5) * 40;

          // Blend departure tangent with lower-logo pour exit vector for zero kink
          const tx = qx - mPourX;
          const ty = qy - mPourY;
          const tLen = Math.hypot(tx, ty) || 1;
          const c1Len = Math.hypot(rawC1x - qx, rawC1y - qy);
          c1x = qx + (rawC1x - qx) * 0.68 + (tx / tLen) * c1Len * 0.24;
          c1y = qy + (rawC1y - qy) * 0.68 + (ty / tLen) * c1Len * 0.24;

          c2x = qx + dx * 0.76 + fullSpanPull * 0.72 + laneCentered * (viewW < 1024 ? 16 : 28);
          c2y = qy + dy * 0.74;
        }

        const bottomFirst = smooth(-0.92, 0.92, ry);
        const cStart = bottomFirst * 0.14 + meta.randA * 0.07;
        const cDur = 0.60 + meta.randB * 0.12;
        const cEnd = Math.min(cStart + cDur, 0.985);

        const r0Off = cId * 4;
        const r1Off = stride + cId * 4;
        const r2Off = stride * 2 + cId * 4;
        const r3Off = stride * 3 + cId * 4;

        clusterCurveData[r0Off] = p0x;
        clusterCurveData[r0Off + 1] = p0y;
        clusterCurveData[r0Off + 2] = mPourX;
        clusterCurveData[r0Off + 3] = mPourY;

        clusterCurveData[r1Off] = qx;
        clusterCurveData[r1Off + 1] = qy;
        clusterCurveData[r1Off + 2] = c1x;
        clusterCurveData[r1Off + 3] = c1y;

        clusterCurveData[r2Off] = c2x;
        clusterCurveData[r2Off + 1] = c2y;
        clusterCurveData[r2Off + 2] = p3x;
        clusterCurveData[r2Off + 3] = p3y;

        clusterCurveData[r3Off] = cStart;
        clusterCurveData[r3Off + 1] = cEnd;
        clusterCurveData[r3Off + 2] = meta.zDepth;
        clusterCurveData[r3Off + 3] = uPour;
      }

      clusterCurveTex.image = clusterCurveData;
      clusterCurveTex.needsUpdate = true;
    };

    const updateNetworkTargets = (force = false) => {
      if (!dust) return;
      const sig = `${Math.round(cachedTargets.netOffsetX)}:${Math.round(cachedTargets.netOffsetY)}:${Math.round(cachedTargets.netWidth)}:${Math.round(cachedTargets.netHeight)}:${Math.round(cachedTargets.orbDocX)}:${Math.round(cachedTargets.orbDocY)}:${dust.logoCount}:${dust.totalCount}`;
      if (!force && sig === netLayoutSignature) return;
      netLayoutSignature = sig;

      const { data, coreDoc, clusterTargets } = buildNetworkFilamentTargets({
        logoCount: dust.logoCount,
        totalCount: dust.totalCount,
        stateWidth: STATE_WIDTH,
        rows: dust.rows,
        netOffsetX: cachedTargets.netOffsetX,
        netOffsetY: cachedTargets.netOffsetY,
        netWidth: cachedTargets.netWidth,
        netHeight: cachedTargets.netHeight,
        orbDocX: cachedTargets.orbDocX,
        orbDocY: cachedTargets.orbDocY,
        orbRadius: cachedTargets.orbRadius,
      });
      dust.coreDoc = coreDoc;
      dust.clusterTargetDocs.set(clusterTargets);
      dust.networkTarget.image = data;
      dust.networkTarget.needsUpdate = true;
    };

    const disposeDust = () => {
      if (!dust) return;
      dust.mesh.geometry.remove();
      if (dust.home.texture) gl.deleteTexture(dust.home.texture);
      if (dust.seed.texture) gl.deleteTexture(dust.seed.texture);
      if (dust.networkTarget.texture) gl.deleteTexture(dust.networkTarget.texture);
      disposeTarget(dust.read);
      disposeTarget(dust.write);
      dust = null;
      netLayoutSignature = '';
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

    const rebuildDust = (requested: number, spinForCurves: number) => {
      const total = clamp(Math.round(requested / 100) * 100, 0, MAX_PARTICLES);
      if (dust && dust.requested === total) return;
      disposeDust();
      if (!total) {
        dust = null;
        sharedLogoCount.value = 0;
        sharedTotalCount.value = 0;
        return;
      }
      const data = buildLogoDust(total);
      const indices = new Float32Array(data.count);
      for (let i = 0; i < data.count; i++) indices[i] = i;
      const points = new Geometry(gl, { aIndex: { size: 1, data: indices } });
      sharedLogoCount.value = data.logoCount;
      sharedTotalCount.value = data.count;
      const netInit = new Float32Array(STATE_WIDTH * data.rows * 4);
      const networkTex = dataTexture(netInit, data.rows);
      dust = {
        requested: total,
        rows: data.rows,
        logoRows: data.logoRows,
        logoCount: data.logoCount,
        totalCount: data.count,
        coreDoc: [600, 1200],
        home: dataTexture(data.home, data.rows),
        seed: dataTexture(data.seed, data.rows),
        networkTarget: networkTex,
        clusterHomeLeaders: data.clusterHomeLeaders,
        clusterTargetDocs: new Float32Array(DISSOLVE_CLUSTERS * 2),
        mesh: new Mesh(gl, { mode: gl.POINTS, geometry: points, program: dustProgram }),
        dispMesh: dispProgram ? new Mesh(gl, { mode: gl.POINTS, geometry: points, program: dispProgram }) : null,
        read: stirMesh ? stateTarget(data.rows) : null,
        write: stirMesh ? stateTarget(data.rows) : null,
      };
      dustShared.tHome.value = dust.home;
      dustShared.tSeed.value = dust.seed;
      dustUniforms.tNetworkTarget.value = dust.networkTarget;
      stirUniforms.tNetworkTarget.value = dust.networkTarget;
      resetStir();
      stirring = 0;
      updateNetworkTargets(true);
      updateClusterCurves(spinForCurves);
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
    let phase: 'HERO' | 'TO_NETWORK' | 'NETWORK' | 'TO_HERO' = 'HERO';
    let storyClock = 0;
    let releaseSpin = 0;
    let releaseCascadeClock = 14.0;
    let lastPulseSerial = 0;
    let activePulseStartMs = -10000;
    let glideStartY = 0;
    let glideTargetY = 0;
    let transitionStartNow = -1;
    let lastAppliedScrollY = -1;
    let lastCanvasOp = -1;
    let lastUiOp = -1;
    let stageTransitionFlag = false;
    let landGuardUntil = 0;
    let heroGuardUntil = 0;
    let bypassHoldUntil = 0;
    let wheelDownAccum = 0;
    let wheelUpAccum = 0;
    let touchStartY = 0;
    let programmaticScroll = false;
    let wasStageVisible = true;
    let alive = true;
    let surge = 0;
    let stirring = 0;
    let stirEnergy = 0;
    let kick: { x: number; y: number; strength: number } | null = null;

    const pointer = { x: 0, y: 0, inside: false, fresh: true };
    const brush = { x: 0, y: 0, vx: 0, vy: 0 };
    const netBrush = { x: 0, y: 0, vx: 0, vy: 0, fresh: true };
    const look = { x: 0, y: 0, vx: 0, vy: 0 };

    const getStageElement = () => {
      const explicit = refsRef.current.stageWrapperRef?.current;
      if (explicit) return explicit;
      return refsRef.current.heroAnchorRef.current?.closest('section')?.parentElement ?? null;
    };

    const getStageRect = () => {
      const el = getStageElement();
      if (el) return el.getBoundingClientRect();
      return {
        left: 0,
        top: -window.scrollY,
        bottom: (window.innerHeight || 900) * 2 - window.scrollY,
        width: window.innerWidth || 1440,
        height: (window.innerHeight || 900) * 2,
      };
    };

    const setTransitioningAttr = (active: boolean) => {
      if (stageTransitionFlag === active) return;
      stageTransitionFlag = active;
      if (active) {
        document.documentElement.dataset.stageTransitioning = 'true';
      } else {
        delete document.documentElement.dataset.stageTransitioning;
      }
    };

    const clampScrollInstant = (y: number): number => {
      const rounded = Math.max(0, Math.round(y));
      if (rounded === lastAppliedScrollY) return rounded;
      programmaticScroll = true;
      window.scrollTo({
        top: rounded,
        left: 0,
        behavior: 'instant' as ScrollBehavior,
      });
      programmaticScroll = false;
      lastAppliedScrollY = rounded;
      return rounded;
    };

    const measureTargets = () => {
      const stageRect = getStageRect();
      const { heroAnchorRef: heroRef, networkStageRef: netRef } = refsRef.current;

      const viewW = window.innerWidth || 1440;
      const viewH = window.innerHeight || 900;
      const stageDocTop = stageRect.top + window.scrollY;
      const stageHeight = stageRect.height > 100 ? stageRect.height : viewH * 2;
      let heroCx = viewW * 0.72;
      let heroCyDom = viewH * 0.48;
      let heroR = Math.min(viewW, viewH) * 0.28;
      let heroSectionH = viewH;
      let heroBottomDom = heroSectionH;

      const heroEl = heroRef.current;
      if (heroEl) {
        const rect = heroEl.getBoundingClientRect();
        if (rect.width > 4 && rect.height > 4) {
          heroCx = rect.left - stageRect.left + rect.width * 0.5;
          heroCyDom = rect.top - stageRect.top + rect.height * 0.5;
          heroR = Math.min(rect.width, rect.height) * 0.5;
        }
        const sectionEl = heroEl.closest('section');
        if (sectionEl) {
          const sr = sectionEl.getBoundingClientRect();
          if (sr.height > 100) {
            heroSectionH = sr.height;
            heroBottomDom = sr.bottom - stageRect.top;
          }
        }
      }

      let netOffsetX = 0;
      let netOffsetY = heroBottomDom;
      let netWidth = viewW;
      let netHeight = Math.max(480, viewH * 0.85);
      let workspaceTopDoc = heroBottomDom;

      const netEl = netRef?.current;
      if (netEl) {
        const rect = netEl.getBoundingClientRect();
        if (rect.width > 20 && rect.height > 20) {
          netOffsetX = rect.left - stageRect.left;
          netOffsetY = rect.top - stageRect.top;
          netWidth = rect.width;
          netHeight = rect.height;
        }
        const wsEl = netEl.closest('section');
        if (wsEl) {
          workspaceTopDoc = Math.max(100, wsEl.getBoundingClientRect().top - stageRect.top);
        }
      }

      let orbDocX = netOffsetX + (viewW < 640 ? 51 : 61);
      let orbDocY = netOffsetY + 40;
      const orbRadius = 22;
      const orbEl = refsRef.current.networkOrbRef?.current;
      if (orbEl) {
        const oRect = orbEl.getBoundingClientRect();
        if (oRect.width > 4 && oRect.height > 4) {
          orbDocX = oRect.left - stageRect.left + oRect.width * 0.5;
          orbDocY = oRect.top - stageRect.top + oRect.height * 0.5;
        }
      }

      cachedTargets = {
        stageDocTop,
        stageHeight,
        heroCx,
        heroCyDom,
        heroR,
        heroSectionH,
        heroBottomDom,
        workspaceTopDoc,
        netOffsetX,
        netOffsetY,
        netWidth,
        netHeight,
        orbDocX,
        orbDocY,
        orbRadius,
      };
    };

    const getWorkspaceScrollTop = () =>
      Math.max(100, Math.round(cachedTargets.stageDocTop + cachedTargets.workspaceTopDoc));

    let resizePending = true;
    const applyResize = () => {
      width = Math.max(1, window.innerWidth || container.clientWidth);
      height = Math.max(1, window.innerHeight || container.clientHeight);
      const isCompact = width < 1024;
      const pixelBudget = isCompact ? 2.2e6 : 2.8e6;
      const desiredDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const maxDim = Math.max(width, height, 1);
      renderer.dpr = Math.max(
        0.75,
        Math.min(desiredDpr, 1.5, Math.sqrt(pixelBudget / (width * height)), maxTexSize / maxDim)
      );
      renderer.setSize(width, height);
      const bw = Math.max(1, gl.canvas.width);
      const bh = Math.max(1, gl.canvas.height);
      sceneTarget.setSize(bw, bh);

      const halfW = Math.max(1, Math.round(bw * 0.25));
      const halfH = Math.max(1, Math.round(bh * 0.25));
      bloomA.setSize(halfW, halfH);
      bloomB.setSize(halfW, halfH);
      clearTarget(bloomA);
      clearTarget(bloomB);

      measureTargets();
      updateNetworkTargets(false);
      updateClusterCurves(phase === 'HERO' ? spinClock : releaseSpin);
    };

    const resize = () => {
      resizePending = true;
      start();
    };

    const beginForwardTransition = (startY?: number) => {
      if (reducedMotion) {
        phase = 'NETWORK';
        storyClock = 1;
        setTransitioningAttr(false);
        return;
      }
      if (phase === 'TO_NETWORK' || phase === 'NETWORK') return;
      measureTargets();
      const wsTop = getWorkspaceScrollTop();
      releaseSpin = spinClock;
      releaseCascadeClock = cascadeClock;
      updateClusterCurves(releaseSpin);
      phase = 'TO_NETWORK';
      setTransitioningAttr(true);
      resetStir();
      stirring = 0;
      stirEnergy = 0;
      pointer.fresh = true;
      netBrush.fresh = true;
      transitionStartNow = -1;
      lastAppliedScrollY = -1;
      glideStartY = clamp(startY ?? window.scrollY, 0, Math.min(36, wsTop * 0.35));
      glideTargetY = wsTop;
      wheelDownAccum = 0;
      wheelUpAccum = 0;
      if (window.scrollY > glideStartY + 12) {
        clampScrollInstant(glideStartY);
      }
      start();
    };

    const beginReverseTransition = (startY?: number) => {
      if (reducedMotion) {
        phase = 'HERO';
        storyClock = 0;
        setTransitioningAttr(false);
        return;
      }
      if (phase === 'TO_HERO' || phase === 'HERO') return;
      measureTargets();
      updateClusterCurves(releaseSpin);
      const wsTop = getWorkspaceScrollTop();
      phase = 'TO_HERO';
      setTransitioningAttr(true);
      resetStir();
      stirring = 0;
      stirEnergy = 0;
      pointer.fresh = true;
      netBrush.fresh = true;
      transitionStartNow = -1;
      lastAppliedScrollY = -1;
      glideStartY = clamp(startY ?? wsTop, Math.round(wsTop * 0.85), wsTop);
      glideTargetY = 0;
      wheelDownAccum = 0;
      wheelUpAccum = 0;
      if (window.scrollY < glideStartY - 8) {
        clampScrollInstant(glideStartY);
      }
      start();
    };

    const bypassStageLock = (ev?: Event) => {
      phase = 'NETWORK';
      storyClock = 1;
      setTransitioningAttr(false);
      resetStir();
      stirring = 0;
      stirEnergy = 0;
      pointer.fresh = true;
      netBrush.fresh = true;
      transitionStartNow = -1;
      lastAppliedScrollY = -1;
      landGuardUntil = 0;
      heroGuardUntil = 0;
      bypassHoldUntil = performance.now() + 1600;
      wheelDownAccum = 0;
      wheelUpAccum = 0;
      const netWrap = refsRef.current.networkWrapperRef?.current;
      if (netWrap) {
        netWrap.style.setProperty('--network-canvas-opacity', '1');
        netWrap.style.setProperty('--network-ui-opacity', '1');
        delete netWrap.dataset.canvasHidden;
        lastCanvasOp = 1;
        lastUiOp = 1;
      }
      const targetId = (ev as CustomEvent<{ targetId?: string }> | undefined)?.detail?.targetId;
      if (targetId) {
        requestAnimationFrame(() => {
          document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      start();
    };

    const initScrollPhase = () => {
      measureTargets();
      const wsTop = getWorkspaceScrollTop();
      if (window.scrollY >= wsTop * 0.5 || window.location.hash === '#waitlist') {
        phase = 'NETWORK';
        storyClock = 1;
      } else {
        phase = 'HERO';
        storyClock = 0;
      }
    };

    initScrollPhase();

    const frame = (now: number) => {
      raf = 0;
      if (resizePending) {
        resizePending = false;
        applyResize();
      }
      if (!alive) return;
      const s = settingsRef.current;
      const rawDt = Math.max(1 / 240, (now - last) / 1000);
      const dt = Math.min(0.04, rawDt);
      last = now;
      if (!s) return;

      const moving = !s.paused && !reducedMotion;
      const introDt = Math.min(0.09, rawDt);
      introClock = s.intro && !reducedMotion ? Math.min(1, introClock + introDt / INTRO_SECONDS) : 1;

      let activeScrollY = window.scrollY;
      if (reducedMotion) {
        storyClock = phase === 'NETWORK' ? 1 : 0;
        setTransitioningAttr(false);
      } else if (phase === 'TO_NETWORK') {
        if (transitionStartNow < 0) transitionStartNow = now;
        const elapsedMs = Math.max(0, now - transitionStartNow);
        storyClock = clamp(elapsedMs / (STORY_FORWARD_SECONDS * 1000), 0, 1);
        const camT = quintic(clamp((storyClock - 0.04) / 0.84, 0, 1));
        activeScrollY = clampScrollInstant(glideStartY + (glideTargetY - glideStartY) * camT);
        if (storyClock >= 1) {
          phase = 'NETWORK';
          setTransitioningAttr(false);
          transitionStartNow = -1;
          landGuardUntil = performance.now() + POST_LAND_GUARD_MS;
          activeScrollY = clampScrollInstant(glideTargetY);
        }
      } else if (phase === 'TO_HERO') {
        if (transitionStartNow < 0) transitionStartNow = now;
        const elapsedMs = Math.max(0, now - transitionStartNow);
        storyClock = clamp(1 - elapsedMs / (STORY_REVERSE_SECONDS * 1000), 0, 1);
        const revT = quintic(clamp((1 - storyClock) / 0.92, 0, 1));
        activeScrollY = clampScrollInstant(glideStartY * (1 - revT));
        if (storyClock <= 0) {
          phase = 'HERO';
          setTransitioningAttr(false);
          transitionStartNow = -1;
          spinClock = releaseSpin;
          cascadeClock = releaseCascadeClock;
          heroGuardUntil = performance.now() + POST_HERO_GUARD_MS;
          activeScrollY = clampScrollInstant(0);
        }
      } else {
        storyClock = phase === 'NETWORK' ? 1 : 0;
        setTransitioningAttr(false);
      }

      const stageTop = cachedTargets.stageDocTop - activeScrollY;
      const stageBottom = stageTop + cachedTargets.stageHeight;
      if (stageBottom < -40 || stageTop > height + 40) {
        if (wasStageVisible) {
          wasStageVisible = false;
          renderer.bindFramebuffer({ buffer: null });
          renderer.setViewport(gl.canvas.width, gl.canvas.height);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        return;
      }
      wasStageVisible = true;

      const netWrap = refsRef.current.networkWrapperRef?.current;
      if (netWrap) {
        const canvasOpacity = reducedMotion ? 1 : smooth(0.58, 0.94, storyClock);
        const uiOpacity = reducedMotion ? 1 : smooth(0.72, 0.98, storyClock);
        if (Math.abs(canvasOpacity - lastCanvasOp) >= 0.002 || lastCanvasOp < 0) {
          lastCanvasOp = canvasOpacity;
          netWrap.style.setProperty('--network-canvas-opacity', canvasOpacity.toFixed(4));
          if (canvasOpacity <= 0.005) {
            netWrap.dataset.canvasHidden = 'true';
          } else {
            delete netWrap.dataset.canvasHidden;
          }
        }
        if (Math.abs(uiOpacity - lastUiOp) >= 0.002 || lastUiOp < 0) {
          lastUiOp = uiOpacity;
          netWrap.style.setProperty('--network-ui-opacity', uiOpacity.toFixed(4));
        }
      }

      const presence = smooth(0, 0.4, introClock);
      const { heroCx, heroCyDom, heroR, heroBottomDom } = cachedTargets;
      const heroCyViewDom = stageTop + heroCyDom;
      const hitR = Math.max(heroR, 30);

      const strength = s.interactive && !reducedMotion && storyClock < 0.12 ? clamp(s.hoverStrength, 0, 1) : 0;
      const px = pointer.x - heroCx;
      const py = heroCyViewDom - pointer.y;
      const normReach = Math.hypot(px / hitR, py / hitR);
      const nearActive = normReach <= 1.65;
      surge *= Math.exp(-dt / 0.65);

      const bx = px / Math.max(heroR, 1);
      const by = py / Math.max(heroR, 1);
      if (Math.hypot(bx - brush.x, by - brush.y) > 0.55) pointer.fresh = true;
      if (pointer.fresh) {
        brush.x = bx;
        brush.y = by;
        brush.vx = 0;
        brush.vy = 0;
        pointer.fresh = false;
      }
      const follow = 1 - Math.exp(-dt / 0.06);
      brush.vx += ((bx - brush.x) / dt - brush.vx) * follow;
      brush.vy += ((by - brush.y) / dt - brush.vy) * follow;
      brush.x = bx;
      brush.y = by;
      const brushSpeed = Math.hypot(brush.vx, brush.vy);
      const cap = brushSpeed > 2.6 ? 2.6 / brushSpeed : 1;
      const inLogo = Math.exp(-Math.max(0, Math.hypot(bx, by) - 1.02) * 2.2);
      const heroBrushPower = pointer.inside && nearActive ? strength * inLogo * presence : 0;

      // Network Canopy Brush (in 100px-normalized stage-doc coords so 50-node structure holds crisply)
      const inNetworkInteract =
        storyClock > 0.82 && !reducedMotion && s.interactive && pointer.inside;
      const netPxDoc = pointer.x;
      const netPyDoc = pointer.y - stageTop;
      const inNetStage =
        netPxDoc >= cachedTargets.netOffsetX - 30 &&
        netPxDoc <= cachedTargets.netOffsetX + cachedTargets.netWidth + 30 &&
        netPyDoc >= cachedTargets.netOffsetY - 30 &&
        netPyDoc <= cachedTargets.netOffsetY + cachedTargets.netHeight + 30;
      const nbx = netPxDoc * 0.01;
      const nby = netPyDoc * 0.01;
      if (Math.hypot(nbx - netBrush.x, nby - netBrush.y) > 2.5) netBrush.fresh = true;
      if (netBrush.fresh || storyClock <= 0.82) {
        netBrush.x = nbx;
        netBrush.y = nby;
        netBrush.vx = 0;
        netBrush.vy = 0;
        netBrush.fresh = !pointer.inside || storyClock <= 0.82;
      } else {
        const netFollow = 1 - Math.exp(-dt / 0.055);
        netBrush.vx += ((nbx - netBrush.x) / dt - netBrush.vx) * netFollow;
        netBrush.vy += ((nby - netBrush.y) / dt - netBrush.vy) * netFollow;
        netBrush.x = nbx;
        netBrush.y = nby;
      }
      const netBrushSpd = Math.hypot(netBrush.vx, netBrush.vy);
      const netCap = netBrushSpd > 3.4 ? 3.4 / netBrushSpd : 1;
      const netBrushPower =
        inNetworkInteract && inNetStage
          ? clamp(s.hoverStrength, 0, 1) * 0.78 * smooth(0.82, 0.98, storyClock)
          : 0;

      if (storyClock < 0.18) {
        stirEnergy =
          stirEnergy * Math.exp(-dt / 0.62) + heroBrushPower * Math.min(brushSpeed, 2.6) * dt;
      } else if (storyClock > 0.82) {
        stirEnergy =
          stirEnergy * Math.exp(-dt / 0.58) +
          netBrushPower * (Math.min(netBrushSpd, 3.4) + 0.08) * dt;
      } else {
        stirEnergy = 0;
      }

      if (moving) {
        dustTime += dt * Math.max(0, s.dustSpeed) * (1 + surge * 0.4);
        outlineTime += dt;
        swayClock += dt * Math.max(0, s.dustSpeed);
        if (phase === 'HERO') {
          spinClock += dt * SPIN_RAD_PER_SEC;
          releaseCascadeClock = cascadeClock;
        }
        cascadeClock += dt;
      }

      rebuildDust(s.particleCount, phase === 'HERO' ? spinClock : releaseSpin);
      const pColors = s.palette;
      const heroCyViewWebgl = height - (stageTop + heroCyDom);

      dustShared.uDustTime.value = dustTime;
      dustShared.uSpin.value = phase === 'HERO' ? spinClock : releaseSpin;
      dustShared.uLagStrength.value = moving
        ? smooth(0.55, 1.0, introClock) * (1.0 - smooth(0.0, 0.25, storyClock))
        : 0;

      const gaze = pointer.inside && nearActive ? strength * presence : 0;
      const lookX = clamp(bx, -1.2, 1.2) * gaze;
      const lookY = clamp(by, -1.2, 1.2) * gaze;
      look.vx += (40 * (lookX - look.x) - 11 * look.vx) * dt;
      look.vy += (40 * (lookY - look.y) - 11 * look.vy) * dt;
      look.x += look.vx * dt;
      look.y += look.vy * dt;
      const swing = clamp(s.sway, 0, 1);
      const turnScale = 1.0 - smooth(0.0, 0.25, storyClock);
      dustShared.uTurn.value[0] = (swing * 0.34 * Math.sin(swayClock * 0.23) + look.x * 0.135) * turnScale;
      dustShared.uTurn.value[1] = (swing * 0.1 * Math.sin(swayClock * 0.17 + 1.3) - look.y * 0.085) * turnScale;

      sharedCenter.value[0] = heroCx;
      sharedCenter.value[1] = heroCyViewWebgl;
      sharedHeroCenterDoc.value[0] = heroCx;
      sharedHeroCenterDoc.value[1] = heroCyDom;
      sharedViewport.value[0] = width;
      sharedViewport.value[1] = height;
      sharedStageTop.value = stageTop;
      sharedRadius.value = heroR;
      sharedDpr.value = renderer.dpr;
      sharedStory.value = storyClock;
      sharedHeroBottomDoc.value = heroBottomDom;
      sharedIsMobile.value = width < 1024 ? 1 : 0;
      sharedCascadeTime.value = cascadeClock;
      sharedReleaseCascadeTime.value = releaseCascadeClock;

      const netInteract = refsRef.current.networkInteractRef?.current;
      if (netInteract && netInteract.pulseSerial !== lastPulseSerial) {
        lastPulseSerial = netInteract.pulseSerial;
        activePulseStartMs = now;
      }
      const netPointerActive = storyClock > 0.72 && pointer.inside;
      sharedNetPointerDoc.value[0] = pointer.x;
      sharedNetPointerDoc.value[1] = pointer.y - stageTop;
      sharedNetPointerDoc.value[2] = netPointerActive ? 1 : 0;
      sharedNetState.value[0] = netInteract ? netInteract.hoveredNodeIdx : -1;
      sharedNetState.value[1] = netInteract ? netInteract.activeNodeIdx : -1;
      sharedNetState.value[2] = netInteract ? netInteract.energy : 0.22;
      const pulseElapsedSec = activePulseStartMs > 0 ? (now - activePulseStartMs) / 1000 : -1;
      sharedNetState.value[3] =
        pulseElapsedSec >= 0 && pulseElapsedSec < 1.45 ? pulseElapsedSec / 1.45 : -1;
      sharedNetPulseNodes.value[0] = netInteract ? netInteract.pulseFromIdx : -1;
      sharedNetPulseNodes.value[1] = netInteract ? netInteract.pulseToIdx : -1;
      sharedNetPulseNodes.value[2] = dust ? dust.coreDoc[0] : cachedTargets.netOffsetX + cachedTargets.netWidth * 0.5;
      sharedNetPulseNodes.value[3] = dust ? dust.coreDoc[1] : cachedTargets.netOffsetY + cachedTargets.netHeight * 0.5;

      dustUniforms.uDepth.value = clamp(s.depth, 0, 1);
      dustUniforms.uTwinkle.value = clamp(s.twinkle, 0, 1);
      dustUniforms.uPointScale.value = Math.max(0.84, heroR / 200);
      dustUniforms.uReveal.value = introClock;
      dustUniforms.uTones.value = pColors.tonesFlat;
      dustUniforms.uRimTone.value = pColors.rim;
      dustUniforms.uShape.value = s.particleShape === 'square' ? 0 : 1;
      dustUniforms.uCascadePresence.value = smooth(0.42, 0.96, introClock);

      outlineUniforms.uTime.value = outlineTime;
      outlineUniforms.uRim.value = pColors.rim;
      outlineUniforms.uRimHot.value = pColors.rimHot;
      outlineUniforms.uRimDeep.value = pColors.rimDeep;

      compositeUniforms.uStageBottomWebgl.value = height - stageBottom;

      const layer = dust;
      const canStirHero = storyClock < 0.18;
      const canStirNetwork = storyClock > 0.82 && !reducedMotion;
      if (layer && stirMesh && (canStirHero || canStirNetwork) && (stirEnergy > 0.002 || kick)) {
        stirring = SETTLE_SECONDS;
      }
      let stirred = false;
      if (layer && layer.read && layer.write && stirMesh && stirring > 0 && (canStirHero || canStirNetwork)) {
        stirUniforms.uDt.value = Math.min(dt, 1 / 30);
        if (canStirHero) {
          stirUniforms.uStirMode.value = 0;
          stirUniforms.uBrush.value = [brush.x, brush.y, brush.vx * cap, brush.vy * cap];
          stirUniforms.uBrushPower.value = heroBrushPower;
        } else {
          stirUniforms.uStirMode.value = 1;
          stirUniforms.uBrush.value = [
            netBrush.x,
            netBrush.y,
            netBrush.vx * netCap,
            netBrush.vy * netCap,
          ];
          stirUniforms.uBrushPower.value = netBrushPower;
        }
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

      // 1. Render exact live particle layer
      gl.clearColor(0, 0, 0, 0);
      if (stirred && storyClock < 0.18 && dust && dust.dispMesh && dispTarget && outlineMesh) {
        renderer.render({ scene: dust.dispMesh, target: dispTarget, clear: true });
        renderer.render({ scene: outlineMesh, target: sceneTarget, clear: true });
        renderer.render({ scene: dust.mesh, target: sceneTarget, clear: false });
      } else if (dust) {
        renderer.render({ scene: dust.mesh, target: sceneTarget, clear: true });
      } else {
        clearTarget(sceneTarget);
      }

      // 2. Thresholded optical starlight sheen on mid-flight tips + subtle core luminescence when settled
      const flightBloom = !reducedMotion
        ? smooth(0.02, 0.16, storyClock) * (1 - smooth(0.82, 0.99, storyClock))
        : 0;
      const settledCoreBloom = !reducedMotion ? smooth(0.78, 0.98, storyClock) * 0.055 : 0;
      const effectiveBloom = Math.max(
        flightBloom * (phase === 'TO_HERO' ? 0.08 : 0.14),
        settledCoreBloom,
      );
      if (effectiveBloom > 0.004) {
        renderer.render({ scene: bloomExtractMesh, target: bloomB, clear: true });

        blurUniforms.tSource.value = bloomB.texture;
        blurUniforms.uStep.value = [1.4 / Math.max(bloomA.width, 1), 0];
        renderer.render({ scene: blurMesh, target: bloomA, clear: true });

        blurUniforms.tSource.value = bloomA.texture;
        blurUniforms.uStep.value = [0, 1.4 / Math.max(bloomB.height, 1)];
        renderer.render({ scene: blurMesh, target: bloomB, clear: true });

        compositeUniforms.tBloom.value = bloomB.texture;
        compositeUniforms.uBloomStrength.value = effectiveBloom;
      } else {
        compositeUniforms.tBloom.value = blank;
        compositeUniforms.uBloomStrength.value = 0;
      }

      // 3. Final composite bounded cleanly to Hero + Network stage
      renderer.render({ scene: compositeMesh, clear: true });

      if (!introNotified) {
        introNotified = true;
        refsRef.current.onIntroStart?.();
      }

      const transitioning = phase === 'TO_NETWORK' || phase === 'TO_HERO';
      const settling =
        transitioning ||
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
      pointer.inside =
        pointer.x >= 0 && pointer.y >= 0 && pointer.x <= width && pointer.y <= height;
      if (pointer.inside) start();
    };

    const onPointerDown = (e: PointerEvent) => {
      const s = settingsRef.current;
      if (!s || !s.interactive || reducedMotion) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('input, textarea, select, form, header, a')) return;

      const lx = e.clientX;
      const ly = e.clientY;
      pointer.x = lx;
      pointer.y = ly;
      pointer.inside = true;
      const stageTopNow = cachedTargets.stageDocTop - window.scrollY;

      if (storyClock < 0.15) {
        const { heroCx, heroCyDom, heroR } = cachedTargets;
        const activeR = Math.max(heroR, 30);
        const kx = (lx - heroCx) / activeR;
        const ky = (stageTopNow + heroCyDom - ly) / activeR;
        if (Math.hypot(kx, ky) > 1.2) return;

        const strength = clamp(s.hoverStrength, 0, 1);
        kick = { x: kx, y: ky, strength: strength * 0.78 };
        surge = Math.max(surge, strength * 0.58);
        start();
      } else if (storyClock > 0.85) {
        const docY = ly - stageTopNow;
        if (
          lx >= cachedTargets.netOffsetX &&
          lx <= cachedTargets.netOffsetX + cachedTargets.netWidth &&
          docY >= cachedTargets.netOffsetY &&
          docY <= cachedTargets.netOffsetY + cachedTargets.netHeight
        ) {
          kick = {
            x: lx * 0.01,
            y: docY * 0.01,
            strength: clamp(s.hoverStrength, 0, 1) * 0.55,
          };
          start();
        }
      }
    };

    const onPointerLeave = () => {
      pointer.inside = false;
      pointer.fresh = true;
      netBrush.fresh = true;
      start();
    };

    const onPointerOut = (e: PointerEvent) => {
      if (!e.relatedTarget) onPointerLeave();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') onPointerLeave();
    };

    const onWheel = (e: WheelEvent) => {
      if (reducedMotion) return;
      if (phase === 'TO_NETWORK' || phase === 'TO_HERO') {
        e.preventDefault();
        return;
      }
      const nowMs = performance.now();
      if (phase === 'NETWORK' && nowMs < landGuardUntil) {
        e.preventDefault();
        return;
      }
      if (phase === 'HERO' && nowMs < heroGuardUntil) {
        e.preventDefault();
        return;
      }
      const wsTop = getWorkspaceScrollTop();
      const triggerDown = clamp(cachedTargets.heroSectionH * 0.075, 44, 80);
      if (phase === 'HERO') {
        if (e.deltaY > 0) {
          wheelDownAccum += e.deltaY;
          if (wheelDownAccum >= WHEEL_TRIGGER_THRESHOLD || window.scrollY + e.deltaY >= triggerDown) {
            e.preventDefault();
            beginForwardTransition(Math.min(window.scrollY, 36));
          }
        } else {
          wheelDownAccum = 0;
        }
        return;
      }
      if (phase === 'NETWORK') {
        if (e.deltaY < 0) {
          const predictedY = window.scrollY + e.deltaY * 1.6;
          if (predictedY <= wsTop + 6) {
            e.preventDefault();
            if (window.scrollY > wsTop + 12) {
              clampScrollInstant(wsTop);
              landGuardUntil = nowMs + (window.scrollY > wsTop + 120 ? 180 : 120);
              wheelUpAccum = 0;
            } else {
              wheelUpAccum += -e.deltaY;
              if (wheelUpAccum >= WHEEL_REVERSE_THRESHOLD || e.deltaY <= -45) {
                beginReverseTransition(wsTop);
              }
            }
          }
        } else if (e.deltaY > 0) {
          wheelUpAccum = 0;
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (reducedMotion) return;
      const nowMs = performance.now();
      if (
        phase === 'TO_NETWORK' ||
        phase === 'TO_HERO' ||
        (phase === 'NETWORK' && nowMs < landGuardUntil) ||
        (phase === 'HERO' && nowMs < heroGuardUntil)
      ) {
        e.preventDefault();
        return;
      }
      const curY = e.touches[0]?.clientY ?? touchStartY;
      const dy = touchStartY - curY;
      const wsTop = getWorkspaceScrollTop();
      if (phase === 'HERO' && dy > 24) {
        e.preventDefault();
        beginForwardTransition(Math.min(window.scrollY, 36));
      } else if (phase === 'NETWORK' && window.scrollY <= wsTop + 120 && dy < -28) {
        e.preventDefault();
        beginReverseTransition(wsTop);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (reducedMotion) return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          (active as HTMLElement).isContentEditable)
      ) {
        return;
      }
      const nowMs = performance.now();
      if (phase === 'TO_NETWORK' || phase === 'TO_HERO') {
        if (
          e.key === 'ArrowDown' ||
          e.key === 'ArrowUp' ||
          e.key === 'PageDown' ||
          e.key === 'PageUp' ||
          e.key === ' ' ||
          e.key === 'Spacebar' ||
          e.key === 'Home' ||
          e.key === 'End'
        ) {
          e.preventDefault();
        }
        return;
      }
      if (
        phase === 'HERO' &&
        nowMs >= heroGuardUntil &&
        (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ' || e.key === 'Spacebar')
      ) {
        e.preventDefault();
        beginForwardTransition(Math.min(window.scrollY, 36));
      } else if (
        phase === 'NETWORK' &&
        nowMs >= landGuardUntil &&
        window.scrollY <= getWorkspaceScrollTop() + 24 &&
        (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home')
      ) {
        e.preventDefault();
        beginReverseTransition(getWorkspaceScrollTop());
      }
    };

    const onScroll = () => {
      if (programmaticScroll) return;
      lastAppliedScrollY = -1;
      const wsTop = getWorkspaceScrollTop();
      const heroH = Math.max(360, cachedTargets.heroSectionH || window.innerHeight || 900);
      const triggerDown = clamp(heroH * 0.075, 44, 80);
      const y = window.scrollY;
      const nowMs = performance.now();

      if (!reducedMotion) {
        if (phase === 'HERO') {
          if (nowMs < heroGuardUntil && y > 0) {
            clampScrollInstant(0);
          } else if (y >= triggerDown) {
            beginForwardTransition(Math.min(y, 36));
          }
        } else if (phase === 'TO_NETWORK') {
          const camT = quintic(clamp((storyClock - 0.04) / 0.84, 0, 1));
          const expectedY = glideStartY + (glideTargetY - glideStartY) * camT;
          if (Math.abs(y - expectedY) > 4) {
            clampScrollInstant(expectedY);
          }
        } else if (phase === 'TO_HERO') {
          const revT = quintic(clamp((1 - storyClock) / 0.92, 0, 1));
          const expectedY = glideStartY * (1 - revT);
          if (Math.abs(y - expectedY) > 4) {
            clampScrollInstant(expectedY);
          }
        } else if (phase === 'NETWORK') {
          if (nowMs < bypassHoldUntil) {
            // Smooth section-navigation glide active: do not reverse-lock while passing wsTop
          } else if (nowMs < landGuardUntil && Math.abs(y - wsTop) > 2) {
            clampScrollInstant(wsTop);
          } else if (y <= wsTop - 2) {
            beginReverseTransition(wsTop);
          }
        }
      } else {
        phase = y >= triggerDown ? 'NETWORK' : 'HERO';
      }

      start();
    };

    const onTriggerNetwork = () => {
      beginForwardTransition(window.scrollY);
    };

    const onReturnHero = () => {
      const wsTop = getWorkspaceScrollTop();
      if (phase === 'NETWORK' && window.scrollY <= wsTop + 48 && !reducedMotion) {
        beginReverseTransition(window.scrollY);
        return;
      }
      phase = 'HERO';
      storyClock = 0;
      setTransitioningAttr(false);
      resetStir();
      stirring = 0;
      stirEnergy = 0;
      pointer.fresh = true;
      netBrush.fresh = true;
      transitionStartNow = -1;
      heroGuardUntil = performance.now() + 300;
      wheelDownAccum = 0;
      wheelUpAccum = 0;
      clampScrollInstant(0);
      start();
    };

    const onHashChange = () => {
      if (window.location.hash === '#waitlist') {
        bypassStageLock();
      }
    };

    const onVisibility = () => {
      if (!document.hidden) start();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerout', onPointerOut, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('blur', onPointerLeave);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('nexus:trigger-network', onTriggerNetwork);
    window.addEventListener('nexus:return-hero', onReturnHero);
    window.addEventListener('nexus:bypass-stage-lock', bypassStageLock);
    document.addEventListener('visibilitychange', onVisibility);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const stageEl = getStageElement();
    if (stageEl) resizeObserver.observe(stageEl);
    if (heroAnchorRef.current) resizeObserver.observe(heroAnchorRef.current);
    const netEl = refsRef.current.networkStageRef?.current;
    if (netEl) resizeObserver.observe(netEl);
    const orbEl = refsRef.current.networkOrbRef?.current;
    if (orbEl) resizeObserver.observe(orbEl);

    wakeRef.current = start;
    resize();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      delete document.documentElement.dataset.stageTransitioning;
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerout', onPointerOut);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onPointerLeave);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resize);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('nexus:trigger-network', onTriggerNetwork);
      window.removeEventListener('nexus:return-hero', onReturnHero);
      window.removeEventListener('nexus:bypass-stage-lock', bypassStageLock);
      document.removeEventListener('visibilitychange', onVisibility);
      wakeRef.current = null;
      disposeDust();
      if (clusterCurveTex.texture) gl.deleteTexture(clusterCurveTex.texture);
      disposeTarget(dispTarget);
      disposeTarget(bloomA);
      disposeTarget(bloomB);
      disposeTarget(sceneTarget);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, [goldTones, goldTonesFlat, heroAnchorRef]);

  if (webglUnsupported) {
    return (
      <div className={`nexus-particle-stage pointer-events-none ${className}`.trim()}>
        <div className="flex h-[100svh] items-center justify-center pt-16 lg:ml-auto lg:w-[41%] lg:pt-0 lg:pr-10">
          <NexusMark className="h-56 w-56 opacity-90" variant="silver" />
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className={`nexus-particle-stage ${className}`.trim()} aria-hidden="true" />;
}
