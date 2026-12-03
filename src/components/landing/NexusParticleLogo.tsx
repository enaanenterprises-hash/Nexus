'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Geometry, Mesh, Program, RenderTarget, Renderer, Texture, Triangle } from 'ogl';
import { NexusMark } from './NexusLogo';
import {
  buildNetworkFilamentTargets,
  DISSOLVE_CLUSTERS,
} from './nexus-particle-network';
import {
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
  TOTAL_STAMP_COUNT,
  trailDecayFragment,
  trailStampFragment,
  trailStampVertex,
} from './nexus-particle-shaders';
import './NexusParticleLogo.css';

export interface NexusParticleLogoProps {
  heroAnchorRef: RefObject<HTMLElement | null>;
  networkStageRef?: RefObject<HTMLElement | null>;
  networkWrapperRef?: RefObject<HTMLElement | null>;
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
const INTRO_SECONDS = 2.15;
const SETTLE_SECONDS = 4.5;
const STORY_FORWARD_SECONDS = 3.1;
const STORY_REVERSE_SECONDS = 1.65;
const SPIN_RAD_PER_SEC = 0.042;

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
      mixRgb(base, slate, 0.36),
      mixRgb(base, slate, 0.16),
      base,
      mixRgb(base, platinum, 0.56),
      mixRgb(base, platinum, 0.92),
    ],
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
    Math.min(30048, maxLogo)
  );
  const perPatch = Math.floor(logoBudget / DISSOLVE_CLUSTERS);
  const patchesPerBlade = DISSOLVE_CLUSTERS / 3; // 32 spatial patches per blade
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
    if (random() > 0.58 + 0.42 * sheen) return null;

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
    return {
      lx,
      ly,
      x,
      y,
      z: (random() * 2 - 1) * thickness * 0.45,
      tone,
      s0: tone === 4 ? 1.8 : random() < 0.22 ? 2.0 : 1.35,
      s1: random(),
      s2: 2.6 + random() * 3.4,
      s3: (0.07 + random() * 0.12) * safeScale,
    };
  };

  // Sample exact equal budgets per blade and partition each blade into 8x4 = 32 spatial patches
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
    const rowsPerBlade = 8;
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
    home[idx * 4 + 3] = sample.tone;
    seed[idx * 4] = sample.s0;
    seed[idx * 4 + 1] = sample.s1;
    seed[idx * 4 + 2] = sample.s2;
    seed[idx * 4 + 3] = sample.s3;
  };

  for (let cId = 0; cId < patches.length; cId++) {
    const items = patches[cId]!.items;
    for (let rank = 0; rank < perPatch; rank++) {
      const sample = items[rank]!;
      writeSlot(rank * patches.length + cId, sample);
    }
  }

  for (let f = 0; f < flakes.length; f++) {
    writeSlot(actualLogoCount + f, flakes[f]!);
  }

  return { home, seed, count: totalCount, logoCount: actualLogoCount, rows, logoRows };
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
  heroCx: number;
  heroCyDom: number;
  heroR: number;
  heroSectionH: number;
  heroBottomDom: number;
  netOffsetX: number;
  netOffsetY: number;
  netWidth: number;
  netHeight: number;
}

export function NexusParticleLogo({
  heroAnchorRef,
  networkStageRef,
  networkWrapperRef,
  color = '#c4c6ce',
  particleCount = 30000,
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
  const refsRef = useRef({
    heroAnchorRef,
    networkStageRef,
    networkWrapperRef,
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
      networkStageRef,
      networkWrapperRef,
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
    let trailRead = makeScreenTarget(true);
    let trailWrite = makeScreenTarget(true);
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
    const sharedViewport = { value: [1, 1] };
    const sharedRadius = { value: 300 };
    const sharedDpr = { value: 1 };
    const sharedStory = { value: 0 };
    const sharedLogoCount = { value: 30048 };
    const sharedFlightBounds = { value: [400, -300, 700] };
    const sharedHeroBottomY = { value: 0 };
    const sharedNetCore = { value: [0, 0] };
    const sharedReleaseSpin = { value: 0 };
    const sharedIsMobile = { value: 0 };
    const sharedCascadeTime = { value: 14.0 };

    const dustUniforms = {
      ...dustShared,
      tOffset: { value: blank },
      tNetworkTarget: { value: blank },
      uStirred: { value: 0 },
      uLogoCount: sharedLogoCount,
      uCenter: sharedCenter,
      uViewport: sharedViewport,
      uRadius: sharedRadius,
      uFlightBounds: sharedFlightBounds,
      uHeroBottomY: sharedHeroBottomY,
      uNetCore: sharedNetCore,
      uReleaseSpin: sharedReleaseSpin,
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
      uSpinRate: { value: SPIN_RAD_PER_SEC },
      uCascadePresence: { value: 0 },
    };

    const trailDecayUniforms = {
      tTrailPrev: { value: trailRead.texture },
      uTexel: { value: [0.001, 0.001] },
      uDecay: { value: 0.94 },
      uFloor: { value: halfFloat ? 0.00025 : 0.0038 },
    };

    const trailStampUniforms = {
      tHome: dustShared.tHome,
      tNetworkTarget: dustUniforms.tNetworkTarget,
      uCenter: sharedCenter,
      uViewport: sharedViewport,
      uRadius: sharedRadius,
      uFlightBounds: sharedFlightBounds,
      uHeroBottomY: sharedHeroBottomY,
      uNetCore: sharedNetCore,
      uReleaseSpin: sharedReleaseSpin,
      uIsMobile: sharedIsMobile,
      uGoldHot: { value: goldTones[4]! },
      uGoldCore: { value: goldTones[2]! },
      uPrevStory: { value: 0 },
      uStory: sharedStory,
      uDpr: sharedDpr,
      uEncode: { value: encode },
      uSpin: dustShared.uSpin,
      uLogoCount: sharedLogoCount,
    };

    const blurUniforms = {
      tSource: { value: trailRead.texture },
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
      uDt: { value: 0.016 },
      uReset: { value: 1 },
      uLogoCount: sharedLogoCount,
      uBrush: { value: [0, 0, 0, 0] },
      uBrushPower: { value: 0 },
      uKick: { value: [0, 0, 0, 0] },
    };

    const compositeUniforms = {
      tScene: { value: sceneTarget.texture },
      tTrail: { value: trailRead.texture },
      tBloom: { value: bloomB.texture },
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

    const trailStampProgram = additive(
      new Program(gl, {
        vertex: trailStampVertex,
        fragment: trailStampFragment,
        uniforms: trailStampUniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );

    const trailDecayMesh = new Mesh(gl, {
      geometry,
      program: new Program(gl, {
        vertex: passVertex,
        fragment: trailDecayFragment,
        uniforms: trailDecayUniforms,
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

    const stampIndices = new Float32Array(TOTAL_STAMP_COUNT);
    for (let i = 0; i < TOTAL_STAMP_COUNT; i++) stampIndices[i] = i;
    const stampMesh = new Mesh(gl, {
      mode: gl.POINTS,
      geometry: new Geometry(gl, { aStampId: { size: 1, data: stampIndices } }),
      program: trailStampProgram,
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
      logoRows: number;
      logoCount: number;
      home: Texture;
      seed: Texture;
      networkTarget: Texture;
      mesh: Mesh;
      dispMesh: Mesh | null;
      read: RenderTarget | null;
      write: RenderTarget | null;
    }

    let dust: DustLayer | null = null;
    let cachedTargets: StageTargets = {
      heroCx: 500,
      heroCyDom: 400,
      heroR: 220,
      heroSectionH: 900,
      heroBottomDom: 900,
      netOffsetX: 0,
      netOffsetY: 900,
      netWidth: 1200,
      netHeight: 720,
    };
    let netCoreWebgl: [number, number] = [600, 300];
    let netLayoutSignature = '';

    const updateNetworkTargets = (force = false) => {
      if (!dust) return;
      const sig = `${Math.round(height)}:${Math.round(cachedTargets.netOffsetX)}:${Math.round(cachedTargets.netOffsetY)}:${Math.round(cachedTargets.netWidth)}:${Math.round(cachedTargets.netHeight)}:${dust.logoCount}`;
      if (!force && sig === netLayoutSignature) return;
      netLayoutSignature = sig;

      const { data, coreWebgl } = buildNetworkFilamentTargets({
        logoCount: dust.logoCount,
        stateWidth: STATE_WIDTH,
        rows: dust.logoRows,
        stageHeight: height,
        netOffsetX: cachedTargets.netOffsetX,
        netOffsetY: cachedTargets.netOffsetY,
        netWidth: cachedTargets.netWidth,
        netHeight: cachedTargets.netHeight,
      });
      netCoreWebgl = coreWebgl;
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
      const netInit = new Float32Array(STATE_WIDTH * data.logoRows * 4);
      const networkTex = dataTexture(netInit, data.logoRows);
      dust = {
        requested: total,
        rows: data.rows,
        logoRows: data.logoRows,
        logoCount: data.logoCount,
        home: dataTexture(data.home, data.rows),
        seed: dataTexture(data.seed, data.rows),
        networkTarget: networkTex,
        mesh: new Mesh(gl, { mode: gl.POINTS, geometry: points, program: dustProgram }),
        dispMesh: dispProgram ? new Mesh(gl, { mode: gl.POINTS, geometry: points, program: dispProgram }) : null,
        read: stirMesh ? stateTarget(data.logoRows) : null,
        write: stirMesh ? stateTarget(data.logoRows) : null,
      };
      dustShared.tHome.value = dust.home;
      dustShared.tSeed.value = dust.seed;
      dustUniforms.tNetworkTarget.value = dust.networkTarget;
      trailStampUniforms.tNetworkTarget.value = dust.networkTarget;
      resetStir();
      stirring = 0;
      updateNetworkTargets(true);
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
    let storyState: 'HERO' | 'NETWORK' = 'HERO';
    let storyClock = 0;
    let prevStoryClock = 0;
    let releaseSpin = 0;
    let trailCooldown = 0;
    let trailsWereActive = false;
    let alive = true;
    let surge = 0;
    let stirring = 0;
    let stirEnergy = 0;
    let kick: { x: number; y: number; strength: number } | null = null;

    const pointer = { x: 0, y: 0, inside: false, fresh: true };
    const brush = { x: 0, y: 0, vx: 0, vy: 0 };
    const look = { x: 0, y: 0, vx: 0, vy: 0 };

    const measureTargets = () => {
      const stageRect = container.getBoundingClientRect();
      const { heroAnchorRef: heroRef, networkStageRef: netRef } = refsRef.current;

      let heroCx = width * 0.72;
      let heroCyDom = (window.innerHeight || 900) * 0.48;
      let heroR = Math.min(width, 900) * 0.28;
      let heroSectionH = window.innerHeight || 900;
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
      let netWidth = width;
      let netHeight = Math.max(480, height - heroBottomDom);

      const netEl = netRef?.current;
      if (netEl) {
        const rect = netEl.getBoundingClientRect();
        if (rect.width > 20 && rect.height > 20) {
          netOffsetX = rect.left - stageRect.left;
          netOffsetY = rect.top - stageRect.top;
          netWidth = rect.width;
          netHeight = rect.height;
        }
      }

      cachedTargets = {
        heroCx,
        heroCyDom,
        heroR,
        heroSectionH,
        heroBottomDom,
        netOffsetX,
        netOffsetY,
        netWidth,
        netHeight,
      };
    };

    let resizePending = true;
    const applyResize = () => {
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      const isCompact = width < 1024;
      const pixelBudget = isCompact ? 4.2e6 : 5.6e6;
      const desiredDpr = Math.max(1.25, Math.min(window.devicePixelRatio || 1, 2));
      const maxDim = Math.max(width, height, 1);
      renderer.dpr = Math.max(
        0.75,
        Math.min(desiredDpr, 2, Math.sqrt(pixelBudget / (width * height)), maxTexSize / maxDim)
      );
      renderer.setSize(width, height);
      const bw = Math.max(1, gl.canvas.width);
      const bh = Math.max(1, gl.canvas.height);
      sceneTarget.setSize(bw, bh);
      trailRead.setSize(bw, bh);
      trailWrite.setSize(bw, bh);
      clearTarget(trailRead);
      clearTarget(trailWrite);

      const halfW = Math.max(1, Math.round(bw * 0.5));
      const halfH = Math.max(1, Math.round(bh * 0.5));
      bloomA.setSize(halfW, halfH);
      bloomB.setSize(halfW, halfH);
      clearTarget(bloomA);
      clearTarget(bloomB);

      measureTargets();
      updateNetworkTargets(false);
    };

    const resize = () => {
      resizePending = true;
      start();
    };

    const syncScrollTrigger = (initial = false) => {
      const heroH = Math.max(360, cachedTargets.heroSectionH || window.innerHeight || 900);
      const triggerDown = clamp(heroH * 0.14, 95, 155);
      const triggerUp = clamp(heroH * 0.05, 32, 60);
      const y = window.scrollY;

      if (initial) {
        if (y >= triggerDown) {
          storyState = 'NETWORK';
          storyClock = 1;
          prevStoryClock = 1;
        } else {
          storyState = 'HERO';
          storyClock = 0;
          prevStoryClock = 0;
        }
        return;
      }

      if (storyState === 'HERO' && y >= triggerDown) {
        storyState = 'NETWORK';
        releaseSpin = spinClock;
      } else if (storyState === 'NETWORK' && y <= triggerUp) {
        storyState = 'HERO';
      }
    };

    measureTargets();
    syncScrollTrigger(true);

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

      syncScrollTrigger(false);

      const moving = !s.paused && !reducedMotion;
      introClock = s.intro && !reducedMotion ? Math.min(1, introClock + dt / INTRO_SECONDS) : 1;

      prevStoryClock = storyClock;
      if (reducedMotion) {
        storyClock = storyState === 'NETWORK' ? 1 : 0;
      } else if (storyState === 'NETWORK') {
        storyClock = Math.min(1, storyClock + dt / STORY_FORWARD_SECONDS);
      } else {
        storyClock = Math.max(0, storyClock - dt / STORY_REVERSE_SECONDS);
      }

      const storyMoving = Math.abs(storyClock - prevStoryClock) > 1e-5;
      if (storyMoving && !reducedMotion) {
        trailCooldown = 0.95;
      } else {
        trailCooldown = Math.max(0, trailCooldown - dt);
      }

      const netWrap = refsRef.current.networkWrapperRef?.current;
      if (netWrap) {
        const canvasOpacity = reducedMotion ? 1 : smooth(0.58, 0.94, storyClock);
        const uiOpacity = reducedMotion ? 1 : smooth(0.72, 0.98, storyClock);
        netWrap.style.setProperty('--network-canvas-opacity', canvasOpacity.toFixed(4));
        netWrap.style.setProperty('--network-ui-opacity', uiOpacity.toFixed(4));
      }

      const presence = smooth(0, 0.4, introClock);
      const { heroCx, heroCyDom, heroR, heroBottomDom, netOffsetY, netHeight } = cachedTargets;
      const flightTopDom = Math.min(heroCyDom + heroR * 0.28, heroBottomDom - 120);
      const flightBotDom = netOffsetY + netHeight * 0.34;
      const hitR = Math.max(heroR, 30);

      const strength = s.interactive && !reducedMotion && storyClock < 0.12 ? clamp(s.hoverStrength, 0, 1) : 0;
      const px = pointer.x - heroCx;
      const py = heroCyDom - pointer.y;
      const normReach = Math.hypot(px / hitR, py / hitR);
      const nearActive = normReach <= 2.35;
      surge *= Math.exp(-dt / 0.65);

      const bx = px / Math.max(heroR, 1);
      const by = py / Math.max(heroR, 1);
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
      const brushPower = pointer.inside && nearActive ? strength * inLogo * presence : 0;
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

      dustShared.uDustTime.value = dustTime;
      dustShared.uSpin.value = spinClock;
      dustShared.uLagStrength.value = moving
        ? smooth(0.55, 1.0, introClock) * (1.0 - smooth(0.0, 0.25, storyClock))
        : 0;

      const gaze = pointer.inside && nearActive ? strength * presence : 0;
      const lookX = clamp(bx, -1.4, 1.4) * gaze;
      const lookY = clamp(by, -1.4, 1.4) * gaze;
      look.vx += (40 * (lookX - look.x) - 11 * look.vx) * dt;
      look.vy += (40 * (lookY - look.y) - 11 * look.vy) * dt;
      look.x += look.vx * dt;
      look.y += look.vy * dt;
      const swing = clamp(s.sway, 0, 1);
      dustShared.uTurn.value = [
        (swing * 0.34 * Math.sin(swayClock * 0.23) + look.x * 0.24) * (1.0 - smooth(0.0, 0.25, storyClock)),
        (swing * 0.1 * Math.sin(swayClock * 0.17 + 1.3) - look.y * 0.14) * (1.0 - smooth(0.0, 0.25, storyClock)),
      ];

      sharedCenter.value = [heroCx, heroCyWebgl];
      sharedViewport.value = [width, height];
      sharedRadius.value = heroR;
      sharedDpr.value = renderer.dpr;
      sharedStory.value = storyClock;
      sharedFlightBounds.value = [
        height - flightTopDom,
        height - flightBotDom,
        Math.max(flightBotDom - flightTopDom, 280),
      ];
      sharedHeroBottomY.value = height - heroBottomDom;
      sharedNetCore.value = netCoreWebgl;
      sharedReleaseSpin.value = releaseSpin;
      sharedIsMobile.value = width < 1024 ? 1 : 0;
      sharedCascadeTime.value = cascadeClock;

      dustUniforms.uDepth.value = clamp(s.depth, 0, 1);
      dustUniforms.uTwinkle.value = clamp(s.twinkle, 0, 1);
      dustUniforms.uPointScale.value = Math.max(1.38, heroR / 225);
      dustUniforms.uReveal.value = introClock;
      dustUniforms.uTones.value = pColors.tones.flat();
      dustUniforms.uRimTone.value = pColors.rim;
      dustUniforms.uShape.value = s.particleShape === 'square' ? 0 : 1;
      dustUniforms.uCascadePresence.value = smooth(0.42, 0.96, introClock);

      trailStampUniforms.uPrevStory.value = prevStoryClock;
      trailStampUniforms.uSpin.value = spinClock;

      outlineUniforms.uTime.value = outlineTime;
      outlineUniforms.uRim.value = pColors.rim;
      outlineUniforms.uRimHot.value = pColors.rimHot;
      outlineUniforms.uRimDeep.value = pColors.rimDeep;

      const layer = dust;
      if (layer && stirMesh && (stirEnergy > 0.002 || kick)) stirring = SETTLE_SECONDS;
      let stirred = false;
      if (layer && layer.read && layer.write && stirMesh && stirring > 0 && storyClock < 0.25) {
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

      // 1. Update ping-pong golden shooting-star motion trails strictly during active Hero <-> Network flight
      if (trailCooldown > 0 && !reducedMotion) {
        trailsWereActive = true;
        trailDecayUniforms.tTrailPrev.value = trailRead.texture;
        trailDecayUniforms.uTexel.value = [1 / Math.max(trailWrite.width, 1), 1 / Math.max(trailWrite.height, 1)];
        trailDecayUniforms.uDecay.value = Math.exp(-dt * 2.35);
        renderer.render({ scene: trailDecayMesh, target: trailWrite, clear: false });

        if (dust && moving && storyMoving) {
          renderer.render({ scene: stampMesh, target: trailWrite, clear: false });
        }

        const swapTrail = trailRead;
        trailRead = trailWrite;
        trailWrite = swapTrail;

        // 2-pass separable bloom strictly on the trail buffer (zero fog on silver hero logo)
        blurUniforms.tSource.value = trailRead.texture;
        blurUniforms.uStep.value = [1.35 / Math.max(bloomA.width, 1), 0];
        renderer.render({ scene: blurMesh, target: bloomA, clear: true });

        blurUniforms.tSource.value = bloomA.texture;
        blurUniforms.uStep.value = [0, 1.35 / Math.max(bloomB.height, 1)];
        renderer.render({ scene: blurMesh, target: bloomB, clear: true });

        compositeUniforms.tTrail.value = trailRead.texture;
        compositeUniforms.tBloom.value = bloomB.texture;
      } else {
        if (trailsWereActive) {
          clearTarget(trailRead);
          clearTarget(trailWrite);
          trailsWereActive = false;
        }
        compositeUniforms.tTrail.value = blank;
        compositeUniforms.tBloom.value = blank;
      }

      // 2. Render sharp live CrystalizedBall dust particles
      gl.clearColor(0, 0, 0, 0);
      if (stirred && storyClock < 0.22 && dust && dust.dispMesh && dispTarget && outlineMesh) {
        renderer.render({ scene: dust.dispMesh, target: dispTarget, clear: true });
        renderer.render({ scene: outlineMesh, target: sceneTarget, clear: true });
        renderer.render({ scene: dust.mesh, target: sceneTarget, clear: false });
      } else if (dust) {
        renderer.render({ scene: dust.mesh, target: sceneTarget, clear: true });
      } else {
        clearTarget(sceneTarget);
      }

      // 3. Final composite
      renderer.render({ scene: compositeMesh, clear: true });

      if (!introNotified) {
        introNotified = true;
        refsRef.current.onIntroStart?.();
      }

      const settling =
        trailCooldown > 0 ||
        (storyState === 'NETWORK' && storyClock < 1) ||
        (storyState === 'HERO' && storyClock > 0) ||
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
      const stageRect = container.getBoundingClientRect();
      pointer.x = e.clientX - stageRect.left;
      pointer.y = e.clientY - stageRect.top;
      pointer.inside =
        pointer.x >= 0 && pointer.y >= 0 && pointer.x <= width && pointer.y <= height;
      if (pointer.inside) start();
    };

    const onPointerDown = (e: PointerEvent) => {
      const s = settingsRef.current;
      if (!s || !s.interactive || reducedMotion || storyClock >= 0.15) return;
      const stageRect = container.getBoundingClientRect();
      const lx = e.clientX - stageRect.left;
      const ly = e.clientY - stageRect.top;
      pointer.x = lx;
      pointer.y = ly;
      pointer.inside = true;

      const { heroCx, heroCyDom, heroR } = cachedTargets;
      const activeR = Math.max(heroR, 30);
      const kx = (lx - heroCx) / activeR;
      const ky = (heroCyDom - ly) / activeR;
      if (Math.hypot(kx, ky) > 1.35) return;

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
      syncScrollTrigger(false);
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
    const netEl = refsRef.current.networkStageRef?.current;
    if (netEl) resizeObserver.observe(netEl);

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
      disposeTarget(dispTarget);
      disposeTarget(bloomA);
      disposeTarget(bloomB);
      disposeTarget(trailRead);
      disposeTarget(trailWrite);
      disposeTarget(sceneTarget);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, [goldTones, goldTonesFlat, heroAnchorRef]);

  if (webglUnsupported) {
    return (
      <div className={`nexus-particle-stage pointer-events-none ${className}`.trim()}>
        <div className="flex h-[100svh] items-center justify-center lg:ml-auto lg:w-[41%] lg:pr-10">
          <NexusMark className="h-56 w-56 opacity-90" variant="silver" />
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className={`nexus-particle-stage ${className}`.trim()} aria-hidden="true" />;
}
