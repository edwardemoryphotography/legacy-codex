/**
 * Legacy Codex — WebGL2 / GLSL ES 3.00 Particle Engine
 * Zero external dependencies. Graceful Canvas2D volumetric fallback.
 *
 * Exports on window.LegacyCodexParticles:
 *   - VERSION
 *   - STATES
 *   - STATE_PRESETS
 *   - LANDSCAPE_PRESETS
 *   - PlumeSphereEngine(canvas, options)
 *   - ParticleLandscapeEngine(canvas, options)
 */
(function (global) {
  'use strict';

  const VERSION = '1.0.0';

  const STATES = ['idle', 'listening', 'thinking', 'routing', 'committed', 'error'];

  const STATE_ALIASES = {
    idle: 'idle',
    ready: 'idle',
    ambient: 'idle',
    settled: 'idle',
    insufficient: 'idle',
    listening: 'listening',
    voice: 'listening',
    speaking: 'listening',
    thinking: 'thinking',
    deriving: 'thinking',
    busy: 'thinking',
    reasoning: 'thinking',
    processing: 'thinking',
    routing: 'routing',
    acting: 'routing',
    reconstructing: 'routing',
    connecting: 'routing',
    committed: 'committed',
    accepted: 'committed',
    completed: 'committed',
    settling: 'committed',
    success: 'committed',
    error: 'error',
    blocked: 'error',
    failed: 'error',
    interrupted: 'error',
  };

  function normalizeState(s) {
    if (!s || typeof s !== 'string') return 'idle';
    const key = s.trim().toLowerCase();
    return STATE_ALIASES[key] || 'idle';
  }

  function hexToRgb01(hex) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    return [
      ((n >> 16) & 255) / 255,
      ((n >> 8) & 255) / 255,
      (n & 255) / 255,
    ];
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Strictly adheres to Legacy Codex palette invariants (no Ember #FFB05C).
  const STATE_PRESETS = {
    idle: {
      speed: 0.22,
      turbulence: 0.28,
      curlFreq: 1.85,
      coreScale: 1.0,
      radialBreath: 0.018,
      breathFreq: 0.9, // ~7s tide
      coronaSpread: 1.10,
      coronaAlpha: 0.84,
      filamentContrast: 0.62,
      orbitalCurrent: 0.06,
      pulseRate: 0.0,
      brightness: 1.18,
      deepColor: hexToRgb01('#2462b8'),
      midColor: hexToRgb01('#7ecbff'),
      crestColor: hexToRgb01('#eaf8ff'),
      haloColor: hexToRgb01('#174999'),
    },
    listening: {
      speed: 0.48,
      turbulence: 0.36,
      curlFreq: 2.05,
      coreScale: 1.02,
      radialBreath: 0.045,
      breathFreq: 2.35,
      coronaSpread: 1.24,
      coronaAlpha: 0.90,
      filamentContrast: 0.68,
      orbitalCurrent: 0.14,
      pulseRate: 0.35,
      brightness: 1.12,
      deepColor: hexToRgb01('#15528c'),
      midColor: hexToRgb01('#4ad0f0'),
      crestColor: hexToRgb01('#e8fcff'),
      haloColor: hexToRgb01('#175f9e'),
    },
    thinking: {
      speed: 1.25,
      turbulence: 0.92,
      curlFreq: 2.95,
      coreScale: 0.95,
      radialBreath: 0.03,
      breathFreq: 2.8,
      coronaSpread: 1.38,
      coronaAlpha: 0.96,
      filamentContrast: 1.0,
      orbitalCurrent: 0.45,
      pulseRate: 1.15,
      brightness: 1.14,
      deepColor: hexToRgb01('#0e3275'),
      midColor: hexToRgb01('#48abff'),
      crestColor: hexToRgb01('#f2fbff'),
      haloColor: hexToRgb01('#1a55b5'),
    },
    routing: {
      speed: 0.92,
      turbulence: 0.6,
      curlFreq: 2.4,
      coreScale: 0.98,
      radialBreath: 0.024,
      breathFreq: 2.1,
      coronaSpread: 1.28,
      coronaAlpha: 0.90,
      filamentContrast: 0.86,
      orbitalCurrent: 1.0,
      pulseRate: 0.65,
      brightness: 1.10,
      deepColor: hexToRgb01('#173382'),
      midColor: hexToRgb01('#5e96ff'),
      crestColor: hexToRgb01('#a6ecff'),
      haloColor: hexToRgb01('#2048ab'),
    },
    committed: {
      speed: 0.18,
      turbulence: 0.18,
      curlFreq: 1.65,
      coreScale: 1.01,
      radialBreath: 0.014,
      breathFreq: 0.85,
      coronaSpread: 0.96,
      coronaAlpha: 0.78,
      filamentContrast: 0.72,
      orbitalCurrent: 0.04,
      pulseRate: 0.0,
      brightness: 1.12,
      deepColor: hexToRgb01('#16547a'),
      midColor: hexToRgb01('#5cd4eb'),
      crestColor: hexToRgb01('#ebffff'),
      haloColor: hexToRgb01('#19648a'),
    },
    error: {
      speed: 0.07,
      turbulence: 0.12,
      curlFreq: 1.5,
      coreScale: 0.93,
      radialBreath: 0.008,
      breathFreq: 0.55,
      coronaSpread: 0.74,
      coronaAlpha: 0.42,
      filamentContrast: 0.38,
      orbitalCurrent: 0.02,
      pulseRate: 0.0,
      brightness: 0.74,
      deepColor: hexToRgb01('#331f2a'),
      midColor: hexToRgb01('#8c5666'),
      crestColor: hexToRgb01('#c99eab'),
      haloColor: hexToRgb01('#402432'),
    },
  };

  const LANDSCAPE_PRESETS = {
    idle: {
      waveSpeed: 0.18,
      ridgeAmp: 0.48,
      dotAlpha: 0.32,
      crestWave: 0.0,
      longFlow: 0.0,
      colorLow: hexToRgb01('#687d99'),
      colorHigh: hexToRgb01('#cbdcf2'),
    },
    listening: {
      waveSpeed: 0.32,
      ridgeAmp: 0.58,
      dotAlpha: 0.38,
      crestWave: 0.22,
      longFlow: 0.05,
      colorLow: hexToRgb01('#568ba3'),
      colorHigh: hexToRgb01('#aae8fa'),
    },
    thinking: {
      waveSpeed: 0.68,
      ridgeAmp: 0.80,
      dotAlpha: 0.48,
      crestWave: 1.0,
      longFlow: 0.25,
      colorLow: hexToRgb01('#567eb8'),
      colorHigh: hexToRgb01('#c2e4ff'),
    },
    routing: {
      waveSpeed: 0.52,
      ridgeAmp: 0.66,
      dotAlpha: 0.42,
      crestWave: 0.45,
      longFlow: 1.0,
      colorLow: hexToRgb01('#5e74ba'),
      colorHigh: hexToRgb01('#b5d4ff'),
    },
    committed: {
      waveSpeed: 0.14,
      ridgeAmp: 0.38,
      dotAlpha: 0.34,
      crestWave: 0.12,
      longFlow: 0.0,
      colorLow: hexToRgb01('#59889c'),
      colorHigh: hexToRgb01('#b8edf7'),
    },
    error: {
      waveSpeed: 0.05,
      ridgeAmp: 0.26,
      dotAlpha: 0.20,
      crestWave: 0.0,
      longFlow: 0.0,
      colorLow: hexToRgb01('#59444e'),
      colorHigh: hexToRgb01('#a68894'),
    },
  };

  // =========================================================================
  // Shared Utilities: Motion Preference, Voice Level, Seeded PRNG, WebGL Helpers
  // =========================================================================

  function detectMotionMode(explicitReduced) {
    if (typeof explicitReduced === 'boolean') {
      return explicitReduced ? 'reduced' : 'normal';
    }
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (root) {
        if (root.getAttribute('data-reduced-motion') === 'true') return 'reduced';
        const dm = root.getAttribute('data-motion');
        if (dm === 'reduced') return 'reduced';
        if (dm === 'soft') return 'soft';
      }
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      try {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          return 'reduced';
        }
      } catch (_) {
        // Ignore matchMedia errors
      }
    }
    return 'normal';
  }

  function readCssVoiceLevel(canvas) {
    if (typeof window === 'undefined' || !window.getComputedStyle) return 0;
    try {
      const target = canvas || document.documentElement;
      const raw = window.getComputedStyle(target).getPropertyValue('--codex-voice-level');
      if (raw) {
        const parsed = parseFloat(raw);
        if (!Number.isNaN(parsed)) return clamp(parsed, 0, 1);
      }
      if (canvas && document.documentElement) {
        const rootRaw = window
          .getComputedStyle(document.documentElement)
          .getPropertyValue('--codex-voice-level');
        if (rootRaw) {
          const parsed = parseFloat(rootRaw);
          if (!Number.isNaN(parsed)) return clamp(parsed, 0, 1);
        }
      }
    } catch (_) {
      // Ignore style read errors
    }
    return 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Fast deterministic 3D smooth value noise for initial cumulus manifold clustering
  function hash3(ix, iy, iz) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 1274126177);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function vnoise3(x, y, z) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const uz = fz * fz * (3 - 2 * fz);

    const c000 = hash3(ix, iy, iz);
    const c100 = hash3(ix + 1, iy, iz);
    const c010 = hash3(ix, iy + 1, iz);
    const c110 = hash3(ix + 1, iy + 1, iz);
    const c001 = hash3(ix, iy, iz + 1);
    const c101 = hash3(ix + 1, iy, iz + 1);
    const c011 = hash3(ix, iy + 1, iz + 1);
    const c111 = hash3(ix + 1, iy + 1, iz + 1);

    const x00 = c000 + (c100 - c000) * ux;
    const x10 = c010 + (c110 - c010) * ux;
    const x01 = c001 + (c101 - c001) * ux;
    const x11 = c011 + (c111 - c011) * ux;
    const y0 = x00 + (x10 - x00) * uy;
    const y1 = x01 + (x11 - x01) * uy;
    return (y0 + (y1 - y0) * uz) * 2 - 1;
  }

  function cpuBillow3(x, y, z) {
    const n1 = Math.abs(vnoise3(x * 2.4, y * 2.4, z * 2.4));
    const n2 = Math.abs(vnoise3(x * 5.0 + 3.1, y * 5.0 - 1.7, z * 5.0 + 2.3));
    const n3 = Math.abs(vnoise3(x * 9.8 - 2.4, y * 9.8 + 4.1, z * 9.8 - 1.2));
    return n1 * 0.55 + n2 * 0.30 + n3 * 0.15;
  }

  function compileShader(gl, type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || 'Unknown shader compile error';
      gl.deleteShader(sh);
      throw new Error(`GLSL compile error: ${log}`);
    }
    return sh;
  }

  function createProgram(gl, vsSource, fsSource) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || 'Unknown program link error';
      gl.deleteProgram(prog);
      throw new Error(`GLSL link error: ${log}`);
    }
    return prog;
  }

  function getUniformLocations(gl, program, names) {
    const map = Object.create(null);
    for (let i = 0; i < names.length; i++) {
      map[names[i]] = gl.getUniformLocation(program, names[i]);
    }
    return map;
  }

  // =========================================================================
  // Shared GLSL ES 3.00 3D Simplex Noise & Convection Field Library
  // =========================================================================

  const GLSL_NOISE_3D = /* glsl */ `
vec4 permute4(vec4 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}
vec4 taylorInvSqrt4(vec4 r) {
  return 1.79284291400159 - 0.85373472095314 * r;
}

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod(i, 289.0);
  vec4 p = permute4(permute4(permute4(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt4(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// Boiling cumulus convection field:
// Layered abs(snoise) creates fluffy, rounded cauliflower/cumulus granulation cells
// separated by rich deep sapphire crevices, plus synaptic ridge lines for thinking.
vec2 convectionField(vec3 p, float freq, float t) {
  vec3 q = p * (freq * 1.48);
  vec3 drift1 = vec3(t * 0.22, -t * 0.16, t * 0.18);
  vec3 drift2 = vec3(-t * 0.28, t * 0.21, -t * 0.24);

  // Subtle organic domain warp (keeps cells puffy rather than stretched ribbons)
  vec3 warp = vec3(
    snoise(q * 0.55 + drift1),
    snoise(q * 0.55 + drift1 + vec3(4.1, -2.7, 1.9)),
    snoise(q * 0.55 + drift1 + vec3(-3.3, 1.4, 5.2))
  );
  vec3 qw = q + warp * 0.34;

  float n1 = snoise(qw + drift1 * 0.55);
  float n2 = snoise(qw * 2.05 + drift2 + vec3(2.3, -1.9, 3.7));
  float n3 = snoise(qw * 4.10 - drift1 * 0.95 + vec3(-4.2, 2.8, -1.5));

  // Fluffy multi-scale billow cells: mix smooth puff & abs-cell valleys
  float b1 = mix(0.5 + 0.5 * n1, abs(n1), 0.68);
  float b2 = mix(0.5 + 0.5 * n2, abs(n2), 0.72);
  float b3 = abs(n3);
  float billow = b1 * 0.44 + b2 * 0.34 + b3 * 0.22;
  float plume = smoothstep(0.14, 0.78, billow);

  // Crisp convective filaments along cell walls (emphasized in thinking/routing)
  float r1 = 1.0 - abs(n1);
  float r2 = 1.0 - abs(n2);
  float ridge = pow(clamp(r1 * 0.55 + r2 * 0.45, 0.0, 1.0), 4.0);

  return vec2(plume, ridge);
}

mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
}

mat3 rotX(float a) {
  float c = cos(a), s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
}
`;

  // =========================================================================
  // PlumeSphereEngine Shaders (Pass 0 Core/Halo, Pass 1 Plume Cloud, Pass 2 Crest/Corona)
  // =========================================================================

  const SPHERE_BACKDROP_VS = /* glsl */ `#version 300 es
precision highp float;

const vec2 QUAD[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);

uniform vec2 uAspectScale;
uniform float uFitScale;
uniform float uCoreScale;

out vec2 vSphereXY;

void main() {
  vec2 ndc = QUAD[gl_VertexID];
  gl_Position = vec4(ndc, 0.0, 1.0);
  // Map NDC back into isotropic sphere coordinate space (sphere radius = uCoreScale)
  vSphereXY = ndc / (uAspectScale * uFitScale);
}
`;

  const SPHERE_BACKDROP_FS = /* glsl */ `#version 300 es
precision highp float;

${GLSL_NOISE_3D}

uniform float uTime;
uniform float uFitScale;
uniform float uTurbulence;
uniform float uCurlFreq;
uniform float uCoreScale;
uniform float uCoronaSpread;
uniform float uCoronaAlpha;
uniform float uFilamentContrast;
uniform float uBrightness;
uniform float uCommitFlash;
uniform float uCommitRing;
uniform float uPulseWave;
uniform vec2 uRot;
uniform vec3 uDeepColor;
uniform vec3 uMidColor;
uniform vec3 uCrestColor;
uniform vec3 uHaloColor;

in vec2 vSphereXY;
out vec4 fragColor;

void main() {
  float r = length(vSphereXY) / max(uCoreScale, 0.2);

  // Strict radial canvas-edge mask: canvasR == 1.0 at nearest canvas edge -> alpha hits 0.0 cleanly inside the box
  float canvasR = length(vSphereXY) * uFitScale;
  float canvasEdgeFade = pow(1.0 - smoothstep(0.60, 0.95, canvasR), 1.35);

  // Deep sapphire atmospheric corona glow behind stardust (never clips canvas borders)
  float limbDist = max(0.0, r - 0.94);
  float haloTight = exp(-limbDist * (3.5 / max(0.65, uCoronaSpread))) * 0.62;
  float haloWide  = exp(-r * r * (1.10 / max(0.65, uCoronaSpread))) * 0.30;
  float haloEnergy = (haloTight + haloWide) * uCoronaAlpha * canvasEdgeFade;

  vec3 haloRgb = mix(uHaloColor * 0.78, uMidColor * 0.88, clamp(haloTight * 1.12, 0.0, 1.0));
  haloRgb *= (0.84 + 0.24 * uBrightness);

  // Luminous subsurface volumetric cumulus core (rich cerulean valleys + glowing powder-blue cloud domes)
  vec3 coreRgb = vec3(0.0);
  float coreAlpha = 0.0;
  if (r < 1.04) {
    vec2 p = vSphereXY / max(uCoreScale, 0.2);
    float rClamped = min(r, 0.999);
    float z = sqrt(max(0.0, 1.0 - rClamped * rClamped));
    vec3 viewNormal = vec3(p, z);

    // Match the particle cloud's 3D rotation
    mat3 invR = transpose(rotX(uRot.x) * rotY(uRot.y));
    vec3 worldN = invR * viewNormal;

    vec2 conv = convectionField(worldN, uCurlFreq * 1.05, uTime);
    float plume = conv.x;
    float ridge = conv.y;

    float fresnel = pow(1.0 - clamp(z, 0.0, 1.0), 2.0);
    float keyLight = 0.82 + 0.18 * clamp(dot(viewNormal, normalize(vec3(-0.18, 0.28, 0.94))), 0.0, 1.0);

    // Rich cerulean valleys (#2864b4) lifting smoothly into luminous powder-blue & ice-white cumulus peaks
    vec3 col = mix(uDeepColor * 1.02, uMidColor * 1.08, smoothstep(0.08, 0.72, plume));
    col = mix(col, uCrestColor * 0.96, pow(smoothstep(0.32, 0.96, plume), 1.65) * (0.48 + 0.20 * uFilamentContrast));
    col += uCrestColor * ridge * (0.08 + 0.22 * uFilamentContrast) * (0.48 + 0.52 * uTurbulence);
    col += mix(uMidColor, uCrestColor, 0.78) * fresnel * 0.44;

    // Coherent thinking pole-to-pole pulse wave
    float poleWave = exp(-pow((viewNormal.y * 0.5 + 0.5) - fract(uPulseWave), 2.0) * 18.0);
    col += uCrestColor * poleWave * smoothstep(0.01, 0.4, uPulseWave) * 0.16 * uFilamentContrast;

    col *= keyLight * min(uBrightness, 1.18);
    // Gentle filmic knee so bright clouds keep glacial blue nuance
    col = col / (1.0 + col * 0.16);

    // Soft feathered photosphere silhouette
    coreAlpha = smoothstep(1.03, 0.89, r) * 0.95;
    coreRgb = col;
  }

  // Crisp expanding harmonic ring on commit lock-in (also masked cleanly inside canvas)
  float commitGlow = 0.0;
  if (uCommitFlash > 0.002) {
    float ringPos = mix(0.84, 1.66, uCommitRing);
    float ringBand = exp(-pow((r - ringPos) * 14.0, 2.0));
    commitGlow = ringBand * uCommitFlash * 0.82 * (1.0 - smoothstep(0.74, 0.97, canvasR));
  }

  // Composite core over halo in premultiplied space
  float haloA = clamp(haloEnergy * 0.76, 0.0, 0.94);
  vec3 haloPremul = haloRgb * haloA;
  vec3 corePremul = coreRgb * coreAlpha;

  vec3 outRgb = corePremul + haloPremul * (1.0 - coreAlpha);
  float outA = coreAlpha + haloA * (1.0 - coreAlpha);

  if (commitGlow > 0.001) {
    vec3 cAdd = uCrestColor * commitGlow;
    outRgb += cAdd;
    outA = clamp(outA + commitGlow * 0.65, 0.0, 1.0);
  }

  fragColor = vec4(outRgb, clamp(outA, 0.0, 1.0));
}
`;

  // Pass 1: Volumetric Convection Plume Cloud Particles (premultiplied alpha, back-to-front layered)
  const PLUME_PARTICLE_VS = /* glsl */ `#version 300 es
precision highp float;

${GLSL_NOISE_3D}

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aMeta; // x=layer(0=interior,1=shell), y=size, z=phase, w=seed
layout(location = 2) in vec4 aFlow; // xyz=tangent curl dir, w=staticBillow

uniform vec2 uAspectScale;
uniform float uFitScale;
uniform float uSpherePx;
uniform float uDpr;
uniform float uTime;
uniform float uTurbulence;
uniform float uCurlFreq;
uniform float uCoreScale;
uniform float uRadialBreath;
uniform float uBreathPhase;
uniform float uFilamentContrast;
uniform float uOrbitalCurrent;
uniform float uPulseRate;
uniform float uPulseTime;
uniform float uBrightness;
uniform float uCommitFlash;
uniform float uCommitRing;
uniform float uVoiceLevel;
uniform float uDockedMix;
uniform vec2 uRot;
uniform vec2 uPointer;
uniform vec3 uDeepColor;
uniform vec3 uMidColor;
uniform vec3 uCrestColor;

out vec3 vColor;
out float vAlpha;
out float vSoftness;

void main() {
  vec3 p = aPos;
  float rBase = length(p);
  vec3 dir = p / max(rBase, 0.0001);
  float layer = aMeta.x;
  float baseSize = aMeta.y;
  float phase = aMeta.z;
  float seed = aMeta.w;

  // Dual-pole structured meridian orbital current (strongest in 'routing')
  float lat = asin(clamp(dir.y, -1.0, 1.0));
  float lon = atan(dir.z, dir.x);
  float meridianBand = 0.5 + 0.5 * cos(lon * 2.0 + sin(lat * 2.4) * 1.4 - uTime * 1.65);
  float orbitalAngle = uOrbitalCurrent * (0.28 + 0.52 * cos(lat)) * sin(uTime * 0.95 + phase * 0.25) * 0.38;
  float spiralTwist = uOrbitalCurrent * uTime * (0.35 + 0.45 * abs(dir.y)) * (dir.y >= 0.0 ? 1.0 : -1.0);
  mat3 orbRot = rotY(spiralTwist * 0.28 + orbitalAngle * 0.5);
  vec3 advPos = orbRot * p;
  vec3 advDir = normalize(advPos);

  // Live 3D animated boiling cumulus convection field
  vec2 conv = convectionField(advDir * (0.88 + 0.22 * rBase), uCurlFreq, uTime);
  float plume = mix(aFlow.w, conv.x, 0.80);
  float ridge = conv.y;

  // Curl-like tangential & radial displacement so clouds genuinely churn and billow
  float curlWave = sin(uTime * (1.15 + uTurbulence * 0.85) + phase + plume * 5.0);
  vec3 tangDisp = normalize(aFlow.xyz + vec3(0.0001)) * (curlWave * 0.032 + (plume - 0.5) * 0.062) * (0.30 + uTurbulence * 1.05);

  // Rhythmic concentric breathing tide + voice-responsive expansion in listening
  float breath = sin(uBreathPhase - rBase * 3.2) * uRadialBreath;
  float listenWave = sin(rBase * 12.0 - uTime * 4.2) * uVoiceLevel * 0.04;

  // Coherent traveling pole-to-pole wave during thinking
  float waveFront = fract(uPulseTime * 0.55);
  float poleY = advDir.y * 0.5 + 0.5;
  float dWave = min(abs(poleY - waveFront), 1.0 - abs(poleY - waveFront));
  float thinkingPulse = exp(-dWave * dWave * 28.0) * smoothstep(0.05, 0.85, uPulseRate);

  // Commit lock-in settle impulse
  float commitExpand = sin(uCommitRing * 3.14159265) * uCommitFlash * 0.045;

  float radialOffset = (plume - 0.42) * (0.062 + uTurbulence * 0.088)
                     + ridge * uTurbulence * 0.035
                     + breath
                     + listenWave
                     + thinkingPulse * 0.024
                     + commitExpand;

  vec3 displaced = advPos + advDir * radialOffset + tangDisp;
  // Re-constrain cleanly to preserve crisp fluffy photosphere silhouette
  float maxR = mix(0.955, 1.028, layer);
  float curR = length(displaced);
  if (curR > maxR) {
    displaced *= (maxR + (curR - maxR) * 0.20) / curR;
  }

  // Apply sphere orientation & gentle pointer parallax
  mat3 viewMat = rotX(uRot.x) * rotY(uRot.y);
  vec3 vPos = viewMat * (displaced * uCoreScale);

  // Subtle gravitational attraction toward pointer on near hemisphere
  vec2 toPtr = uPointer - vPos.xy;
  float ptrDist = length(toPtr);
  vPos.xy += toPtr * exp(-ptrDist * 2.4) * 0.024 * (1.0 - uDockedMix) * smoothstep(-0.2, 0.6, vPos.z);

  // Occlude far hemisphere cleanly so front-side boiling clouds remain crisp and deeply 3D
  float zNorm = vPos.z / max(uCoreScale, 0.2);
  float hemiFade = smoothstep(-0.34, 0.26, zNorm);
  if (hemiFade <= 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec3(0.0);
    vAlpha = 0.0;
    vSoftness = 1.0;
    return;
  }

  // Mild perspective foreshortening for authentic 3D volume
  float camZ = 4.2;
  float persp = camZ / (camZ - vPos.z * 0.85);
  vec2 proj = vPos.xy * persp;

  gl_Position = vec4(proj * uFitScale * uAspectScale, 0.0, 1.0);

  // Optical 3D plume shading: rich cerulean valleys -> powder-blue cumulus domes -> frosted ice-white crests
  vec3 vNormal = normalize(vPos + vec3(0.0, 0.0, 0.0001));
  float fresnel = pow(1.0 - clamp(vNormal.z, 0.0, 1.0), 1.95);
  float keyLight = 0.84 + 0.16 * clamp(dot(vNormal, normalize(vec3(-0.22, 0.34, 0.91))), 0.0, 1.0);

  float crestFactor = smoothstep(0.20, 0.82, plume);
  float peakHighlight = pow(smoothstep(0.36, 0.90, plume), 1.35);

  vec3 col = mix(uDeepColor * 1.02, uMidColor * 1.14, smoothstep(0.08, 0.56, plume));
  col = mix(col, uCrestColor * 1.06, peakHighlight * (0.72 + 0.20 * uFilamentContrast));

  // Synaptic convective filaments riding high ridges in thinking & routing (balanced, no whiteout)
  float filamentBoost = ridge * (0.14 + 0.58 * uFilamentContrast) * (0.38 + 0.62 * uTurbulence);
  col = mix(col, uCrestColor * 1.08, clamp(filamentBoost, 0.0, 0.76));

  // Dual-pole orbital ribbons in routing
  float routeRibbon = pow(meridianBand, 3.0) * uOrbitalCurrent * 0.52;
  col = mix(col, uCrestColor * 1.04, clamp(routeRibbon, 0.0, 0.58));

  // Thinking traveling wave luminance (controlled so valleys stay deep sapphire)
  col += uCrestColor * thinkingPulse * 0.24 * uFilamentContrast;

  // Soft luminous frosty photosphere limb (gentle, integrated with billowing interior)
  col = mix(col, uCrestColor * 1.02, fresnel * (0.38 + 0.18 * layer));

  // Commit crystalline peak
  col = mix(col, vec3(0.92, 0.99, 1.0), uCommitFlash * 0.48);

  col *= keyLight * uBrightness;
  // Soft filmic shoulder to preserve lush powder-blue & ice-white saturation on bright domes
  col = col / (1.0 + col * 0.18);

  // Fine particle micro-shimmer (calm, zero strobe)
  float shimmer = 0.92 + 0.08 * sin(uTime * 1.45 + phase * 2.0 + seed * 6.2831);
  vColor = col * shimmer;

  // Fuller billowing cloud opacity on crests; crevices stay rich translucent cerulean
  float baseA = mix(0.34, 0.62, layer) * mix(0.62, 1.18, crestFactor);
  baseA += fresnel * 0.16 + filamentBoost * 0.14 + thinkingPulse * 0.10;
  vAlpha = clamp(baseA * hemiFade * mix(1.0, 1.18, uDockedMix), 0.0, 0.90);

  // Puffier micro-clouds across 56px docked emblem to 600px studio canvas
  float scaleFactor = clamp(uSpherePx / 360.0, 0.26, 1.9);
  float dockedFloor = mix(1.45, 2.0, uDockedMix);
  float sizePx = max(dockedFloor, baseSize * (2.55 + 1.80 * (1.0 - layer) + 0.72 * crestFactor) * scaleFactor) * uDpr * persp;
  gl_PointSize = clamp(sizePx, 1.25 * uDpr, 16.0 * uDpr);

  // Fluffy volumetric cloud puff in interior, fine granular frost on photosphere shell
  vSoftness = mix(0.60, 0.28, layer);
}
`;

  const PLUME_PARTICLE_FS = /* glsl */ `#version 300 es
precision highp float;

in vec3 vColor;
in float vAlpha;
in float vSoftness;

out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d2 = dot(c, c);
  if (d2 > 0.25) discard;

  float d = sqrt(d2) * 2.0;
  // Fluffy volumetric micro-puff falloff
  float falloff = exp(-d * d * mix(3.4, 2.2, vSoftness)) * smoothstep(1.0, 0.62, d);
  float a = vAlpha * falloff;
  if (a < 0.004) discard;

  fragColor = vec4(vColor * a, a);
}
`;

  // Pass 2: Fine Crest Mist, Synaptic Filaments & Feathered Radial Stardust Corona (Additive)
  const CORONA_PARTICLE_VS = /* glsl */ `#version 300 es
precision highp float;

${GLSL_NOISE_3D}

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aMeta; // x=kind(0=crestSpark,1=coronaDust), y=size, z=phase, w=seed
layout(location = 2) in vec4 aFlow; // xyz=tangent dir, w=radialNorm(0..1 for corona)

uniform vec2 uAspectScale;
uniform float uFitScale;
uniform float uSpherePx;
uniform float uDpr;
uniform float uTime;
uniform float uTurbulence;
uniform float uCurlFreq;
uniform float uCoreScale;
uniform float uRadialBreath;
uniform float uBreathPhase;
uniform float uCoronaSpread;
uniform float uCoronaAlpha;
uniform float uFilamentContrast;
uniform float uOrbitalCurrent;
uniform float uPulseRate;
uniform float uPulseTime;
uniform float uBrightness;
uniform float uCommitFlash;
uniform float uCommitRing;
uniform float uVoiceLevel;
uniform float uDockedMix;
uniform vec2 uRot;
uniform vec2 uPointer;
uniform vec3 uDeepColor;
uniform vec3 uMidColor;
uniform vec3 uCrestColor;

out vec3 vColor;
out float vAlpha;
out float vCrisp;

void main() {
  float kind = aMeta.x;
  float baseSize = aMeta.y;
  float phase = aMeta.z;
  float seed = aMeta.w;
  float radNorm = aFlow.w;

  vec3 dir = normalize(aPos);
  mat3 viewMat = rotX(uRot.x) * rotY(uRot.y);

  float camZ = 4.2;

  if (kind < 0.5) {
    // --- Fine Interior Cumulus Crest Luminance & Synaptic Filaments ---
    float lat = asin(clamp(dir.y, -1.0, 1.0));
    float lon = atan(dir.z, dir.x);
    float meridianBand = 0.5 + 0.5 * cos(lon * 2.0 + sin(lat * 2.4) * 1.4 - uTime * 1.65);
    float spiralTwist = uOrbitalCurrent * uTime * (0.38 + 0.45 * abs(dir.y)) * (dir.y >= 0.0 ? 1.0 : -1.0);
    vec3 advPos = rotY(spiralTwist * 0.28) * aPos;
    vec3 advDir = normalize(advPos);

    vec2 conv = convectionField(advDir, uCurlFreq * 1.05, uTime);
    float plume = conv.x;
    float ridge = conv.y;

    float waveFront = fract(uPulseTime * 0.55);
    float poleY = advDir.y * 0.5 + 0.5;
    float dWave = min(abs(poleY - waveFront), 1.0 - abs(poleY - waveFront));
    float thinkingPulse = exp(-dWave * dWave * 24.0) * smoothstep(0.05, 0.85, uPulseRate);

    float breath = sin(uBreathPhase - 2.8) * uRadialBreath;
    vec3 tang = normalize(aFlow.xyz + vec3(0.0001)) * sin(uTime * 1.3 + phase) * 0.028 * (0.3 + uTurbulence);
    vec3 pos = advPos + advDir * ((plume - 0.35) * (0.062 + uTurbulence * 0.082) + breath + thinkingPulse * 0.026) + tang;

    vec3 vPos = viewMat * (pos * uCoreScale);
    float zNorm = vPos.z / max(uCoreScale, 0.2);
    float hemiFade = smoothstep(-0.14, 0.30, zNorm);
    if (hemiFade <= 0.01) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vColor = vec3(0.0);
      vAlpha = 0.0;
      vCrisp = 0.5;
      return;
    }

    float persp = camZ / (camZ - vPos.z * 0.85);
    gl_Position = vec4(vPos.xy * persp * uFitScale * uAspectScale, 0.0, 1.0);

    vec3 vNormal = normalize(vPos + vec3(0.0, 0.0, 0.0001));
    float fresnel = pow(1.0 - clamp(vNormal.z, 0.0, 1.0), 2.1);

    // Emphasize bright interior cumulus peaks & synaptic ridges (avoid heavy white-beaded rim)
    float crestVis = smoothstep(0.42, 0.90, plume);
    float ridgeVis = ridge * (0.18 + 0.80 * uFilamentContrast);
    float routeVis = pow(meridianBand, 3.2) * uOrbitalCurrent * 0.72;
    float energyVis = clamp(crestVis * 0.74 + fresnel * 0.34 + ridgeVis * 0.68 + routeVis + thinkingPulse * 0.60, 0.0, 1.0);

    float twinkle = 0.78 + 0.22 * sin(uTime * (1.6 + uTurbulence * 1.0) + phase * 3.0);
    vec3 col = mix(uMidColor * 1.12, uCrestColor * 1.08, clamp(crestVis * 0.72 + ridgeVis * 0.50, 0.0, 1.0));
    col = mix(col, vec3(0.94, 0.99, 1.0), clamp(uCommitFlash * 0.60 + thinkingPulse * 0.35, 0.0, 0.80));

    vColor = col * min(uBrightness, 1.15) * twinkle;
    vAlpha = clamp(energyVis * 0.20 * hemiFade, 0.0, 0.44);
    vCrisp = 0.45;

    float scaleFactor = clamp(uSpherePx / 360.0, 0.26, 1.65);
    gl_PointSize = clamp(max(0.95, baseSize * (1.10 + 0.65 * energyVis) * scaleFactor) * uDpr * persp, 0.95 * uDpr, 3.4 * uDpr);
  } else {
    // --- Fine Feathered Radial Stardust Mist Corona ---
    // Tighter corona in docked 56px mode so nothing clips the 1:1 square
    float spread = uCoronaSpread * mix(1.0, 0.54, uDockedMix);

    // Organic wispy nebular streamers in the corona
    float wisp = 0.5 + 0.5 * snoise(dir * 2.8 + vec3(uTime * 0.12, -uTime * 0.09, uTime * 0.1));
    float radialExtend = radNorm * (0.72 + 0.42 * wisp) * spread;

    // Gentle outward radial breathing & listening ripples
    float breathe = sin(uBreathPhase - radNorm * 4.5) * uRadialBreath * (1.0 + radNorm * 1.7);
    float listenRipple = sin(radNorm * 14.0 - uTime * 4.6) * (0.015 + uVoiceLevel * 0.080) * (1.0 - radNorm * 0.4);

    // Coherent radial energy wave radiating out through corona during thinking
    float thinkWave = 0.0;
    if (uPulseRate > 0.05) {
      float wf = fract(uPulseTime * 0.55);
      float dw = abs(radNorm - wf);
      thinkWave = exp(-dw * dw * 26.0) * smoothstep(0.05, 0.85, uPulseRate) * (1.0 - radNorm * 0.35);
    }

    // Commit harmonic ring expanding outward through corona
    float commitRingBoost = 0.0;
    if (uCommitFlash > 0.002) {
      float dw = abs((0.98 + radialExtend) - mix(0.88, 1.68, uCommitRing));
      commitRingBoost = exp(-dw * dw * 48.0) * uCommitFlash;
    }

    // Slow gentle azimuthal drift in the stardust field
    float driftAngle = (0.04 + uOrbitalCurrent * 0.28) * uTime * (0.35 + 0.65 * (1.0 - radNorm)) * (seed > 0.5 ? 1.0 : -1.0);
    vec3 cDir = rotY(driftAngle * 0.35) * dir;
    vec3 tangDrift = normalize(aFlow.xyz + vec3(0.0001)) * sin(uTime * (0.45 + uTurbulence * 0.4) + phase) * (0.022 + 0.040 * radNorm) * (0.4 + uTurbulence * 0.7);

    float rFinal = (0.985 + radialExtend + breathe + listenRipple + thinkWave * 0.045 + commitRingBoost * 0.055) * uCoreScale;
    vec3 pos = cDir * rFinal + tangDrift * uCoreScale;

    vec3 vPos = viewMat * pos;
    // Slight depth-parallax shift with pointer
    vPos.xy += uPointer * (0.042 * (0.3 + radNorm)) * (1.0 - uDockedMix);

    float persp = camZ / (camZ - vPos.z * 0.72);
    vec2 proj = vPos.xy * persp;
    gl_Position = vec4(proj * uFitScale * uAspectScale, 0.0, 1.0);

    // Strict radial canvas-edge mask so corona stardust dissolves cleanly inside canvas boundaries
    float canvasR = length(proj) * uFitScale;
    float canvasFade = 1.0 - smoothstep(0.68, 0.96, canvasR);

    // Concentrate feathery mist right around the photosphere boundary and exterior void
    float projR = length(proj) / max(uCoreScale, 0.2);
    float exteriorMask = smoothstep(0.84, 1.02, projR);
    float foregroundDust = smoothstep(0.20, 0.85, vPos.z / max(rFinal, 0.2)) * 0.14 * (1.0 - smoothstep(0.0, 0.42, radNorm));
    float visMask = clamp(exteriorMask + foregroundDust, 0.0, 1.0);

    // Delicate blue-white feathery mist: glacial sky blue at limb -> cerulean mid -> deep sapphire outer void
    float rimProx = 1.0 - clamp(radNorm, 0.0, 1.0);
    vec3 col = mix(uDeepColor * 1.18, uMidColor * 1.08, smoothstep(0.04, 0.68, rimProx));
    col = mix(col, uCrestColor * 0.96, pow(rimProx, 2.8) * 0.62);
    col += uCrestColor * (thinkWave * 0.45 + commitRingBoost * 0.95);

    // Subtle sparkle modulation
    float sparkle = 0.68 + 0.32 * sin(uTime * (1.1 + seed * 1.5) + phase * 4.0);
    float outlier = step(0.88, seed) * 0.34;
    float distFade = pow(rimProx, 1.18) * (0.76 + 0.34 * wisp) + outlier * pow(rimProx, 0.68);

    vColor = col * min(uBrightness, 1.12) * (0.84 + 0.28 * sparkle);
    vAlpha = clamp(distFade * uCoronaAlpha * visMask * canvasFade * (0.68 + thinkWave * 0.42 + commitRingBoost * 0.78), 0.0, 0.76);
    vCrisp = 0.55;

    // Ultra-fine feathery stardust specks (zero chunky white beads around rim!)
    float scaleFactor = clamp(uSpherePx / 380.0, 0.30, 1.45);
    float px = max(0.85, baseSize * (0.72 + 0.48 * rimProx + outlier * 0.42) * scaleFactor) * uDpr * persp;
    gl_PointSize = clamp(px, 0.85 * uDpr, 2.65 * uDpr);
  }
}
`;

  const CORONA_PARTICLE_FS = /* glsl */ `#version 300 es
precision highp float;

in vec3 vColor;
in float vAlpha;
in float vCrisp;

out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d2 = dot(c, c);
  if (d2 > 0.25) discard;

  float d = sqrt(d2) * 2.0;
  // Soft feathery stardust pinpoint falloff
  float core = exp(-d * d * mix(2.6, 4.4, vCrisp));
  float falloff = core * smoothstep(1.0, 0.45, d);
  float a = vAlpha * falloff;
  if (a < 0.003) discard;

  vec3 premul = vColor * a;
  float outA = clamp(max(a, max(premul.r, max(premul.g, premul.b))), 0.0, 1.0);
  fragColor = vec4(premul, outA);
}
`;

  // =========================================================================
  // ParticleLandscapeEngine Shaders (photo-1.jpg refined 3D topographic point cloud)
  // =========================================================================

  const LANDSCAPE_VS = /* glsl */ `#version 300 es
precision highp float;

${GLSL_NOISE_3D}

layout(location = 0) in vec2 aGrid; // normalized [-1, 1] x [-1, 1]
layout(location = 1) in float aSeed;

uniform vec2 uResolution;
uniform float uDpr;
uniform float uTime;
uniform float uRidgeAmp;
uniform float uDotAlpha;
uniform float uCrestWave;
uniform float uLongFlow;
uniform float uCommitFlash;
uniform vec2 uPointer;
uniform vec3 uColorLow;
uniform vec3 uColorHigh;

out vec3 vColor;
out float vAlpha;

float terrainHeight(vec2 xz, float t) {
  // Asymmetric rolling mountain ridges with a graceful central basin (echoing photo-1.jpg)
  vec2 p = xz * vec2(1.45, 1.35);
  vec2 drift = vec2(t * 0.20 + uLongFlow * t * 0.34, -t * 0.13);

  float macro1 = snoise(vec3(p * 0.85 + drift * 0.5, t * 0.07));
  float macro2 = snoise(vec3(p * 1.75 - drift * 0.7 + vec2(3.2, -1.9), t * 0.10));
  float detail = snoise(vec3(p * 3.35 + drift * 0.9 + vec2(-2.1, 4.3), t * 0.12));

  // Sculpted twin diagonal ridges framing a calm central valley (matches labs.sntx.co)
  float ridgeLeft  = exp(-pow(length(xz - vec2(-0.56, -0.32)) * 1.38, 2.0)) * 1.05;
  float ridgeRight = exp(-pow(length(xz - vec2( 0.52,  0.22)) * 1.28, 2.0)) * 0.90;
  float ridgeBack  = exp(-pow(length(xz - vec2( 0.22, -0.52)) * 1.50, 2.0)) * 0.62;
  float valleyDip  = -exp(-pow(length(xz - vec2(-0.02, 0.14)) * 1.75, 2.0)) * 0.38;

  float h = (macro1 * 0.50 + macro2 * 0.28 + detail * 0.14) + ridgeLeft + ridgeRight + ridgeBack + valleyDip;
  return h * uRidgeAmp;
}

void main() {
  vec2 xz = aGrid;
  float h = terrainHeight(xz, uTime);

  // Subtle traveling radial contour ripple during thinking
  float distCenter = length(xz);
  float thinkRipple = 0.0;
  if (uCrestWave > 0.01) {
    float wave = sin(distCenter * 10.0 - uTime * 2.6);
    thinkRipple = smoothstep(0.25, 1.0, wave) * uCrestWave;
    h += wave * 0.05 * uCrestWave;
  }

  // Longitudinal flow modulation during routing
  float routeFlow = 0.0;
  if (uLongFlow > 0.01) {
    routeFlow = smoothstep(0.35, 1.0, sin(xz.x * 8.5 - uTime * 3.0 + xz.y * 2.5)) * uLongFlow;
  }

  // 3D world coordinates of terrain surface
  vec3 world = vec3(xz.x * 2.55, h * 0.96 - 0.18, xz.y * 2.25);

  // Refined oblique camera (GLSL mat3 is column-major: negative pitch tilts far horizon z<0 upward)
  float yaw = -0.22 + uPointer.x * 0.09;
  float pitch = -0.44 - uPointer.y * 0.05;
  vec3 camPos = rotX(pitch) * rotY(yaw) * world;

  // Perspective projection preserving aspect ratio
  float camDist = 3.25;
  float zDepth = camDist - camPos.z;
  float fov = 1.66;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 proj = vec2(camPos.x / max(aspect * 0.68, 0.62), camPos.y * 1.18) * (fov / max(zDepth, 0.45));
  proj.y -= 0.04;

  gl_Position = vec4(proj, 0.0, 1.0);

  // Soft elliptical perimeter vignette so landscape dissolves cleanly into obsidian void
  float edgeX = 1.0 - smoothstep(0.58, 1.00, abs(xz.x));
  float edgeZ = 1.0 - smoothstep(0.56, 1.00, abs(xz.y));
  float radialFade = 1.0 - smoothstep(0.68, 1.18, distCenter);
  float vignette = edgeX * edgeZ * (0.45 + 0.55 * radialFade);

  // Height-based luminance: valleys whisper-dim slate, ridges catch crisp cool silver moonlight
  float elevNorm = clamp((h / max(uRidgeAmp, 0.1) + 0.28) * 0.68, 0.0, 1.0);
  float ridgeLuma = mix(0.28, 1.0, pow(elevNorm, 1.15));

  // Depth perspective attenuation (gentle atmospheric haze into horizon)
  float depthFade = clamp(1.25 - (zDepth - 1.35) * 0.20, 0.42, 1.06);

  vec3 col = mix(uColorLow, uColorHigh, clamp(elevNorm * 0.98 + thinkRipple * 0.38 + routeFlow * 0.28, 0.0, 1.0));
  col += vec3(0.24, 0.42, 0.58) * (thinkRipple * 0.48 + routeFlow * 0.34 + uCommitFlash * 0.35);

  float microTwinkle = 0.90 + 0.10 * sin(uTime * 0.8 + aSeed * 6.2831);
  vColor = col * microTwinkle;
  // Crisp sculptural ridge clarity closer to photo-1.jpg while preserving obsidian restraint
  float effAlpha = uDotAlpha * 2.75 * ridgeLuma * vignette * depthFade * (1.0 + thinkRipple * 0.45 + routeFlow * 0.30 + uCommitFlash * 0.38);
  vAlpha = clamp(effAlpha, 0.0, 0.92);

  // Whisper-fine crisp stippled dots
  float perspSize = (2.88 / max(zDepth, 0.70));
  float px = clamp((1.18 + 0.58 * elevNorm + 0.24 * aSeed) * perspSize, 1.2, 2.65) * uDpr;
  gl_PointSize = px;
}
`;

  const LANDSCAPE_FS = /* glsl */ `#version 300 es
precision highp float;

in vec3 vColor;
in float vAlpha;

out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d2 = dot(c, c);
  if (d2 > 0.25) discard;

  float d = sqrt(d2) * 2.0;
  float a = vAlpha * smoothstep(1.0, 0.15, d);
  if (a < 0.004) discard;

  fragColor = vec4(vColor * a, a);
}
`;

  // =========================================================================
  // PlumeSphereEngine
  // =========================================================================

  class PlumeSphereEngine {
    constructor(canvas, options = {}) {
      if (!canvas) throw new Error('PlumeSphereEngine requires a canvas element');
      this.canvas = canvas;
      this.options = options;

      this.mode = options.mode === 'docked' ? 'docked' : options.mode === 'studio' ? 'studio' : 'hero';
      this.state = normalizeState(options.state || 'idle');
      this.interactive = options.interactive !== false;
      this.explicitReducedMotion = typeof options.reducedMotion === 'boolean' ? options.reducedMotion : null;
      this.motionMode = detectMotionMode(this.explicitReducedMotion);

      const defaultCount = this.mode === 'docked' ? 14000 : 40000;
      this.particleCount = clamp(Math.round(options.particleCount || defaultCount), 6000, 52000);

      // Continuous user/studio overrides (null = follow state preset)
      this.overrides = {
        turbulence: typeof options.turbulence === 'number' ? options.turbulence : null,
        speed: typeof options.speed === 'number' ? options.speed : null,
        corona: typeof options.corona === 'number' ? options.corona : null,
        energy: typeof options.energy === 'number' ? options.energy : null,
        intensity: typeof options.intensity === 'number' ? options.intensity : null,
        voiceLevel: typeof options.voiceLevel === 'number' ? options.voiceLevel : null,
        engaged: typeof options.engaged === 'number' ? options.engaged : 0,
      };

      // Live smoothed physics state (τ ≈ 380ms exponential spring/lerp)
      const preset = STATE_PRESETS[this.state];
      this.cur = {
        speed: preset.speed,
        turbulence: preset.turbulence,
        curlFreq: preset.curlFreq,
        coreScale: preset.coreScale,
        radialBreath: preset.radialBreath,
        breathFreq: preset.breathFreq,
        coronaSpread: preset.coronaSpread,
        coronaAlpha: preset.coronaAlpha,
        filamentContrast: preset.filamentContrast,
        orbitalCurrent: preset.orbitalCurrent,
        pulseRate: preset.pulseRate,
        brightness: preset.brightness,
        deepColor: preset.deepColor.slice(),
        midColor: preset.midColor.slice(),
        crestColor: preset.crestColor.slice(),
        haloColor: preset.haloColor.slice(),
        dockedMix: this.mode === 'docked' ? 1.0 : 0.0,
      };

      // Time accumulators (smoothly integrated so speed changes never cause phase jumps!)
      this.simTime = 1.75;
      this.breathPhase = 0.6;
      this.pulseTime = 0.0;
      this.rotY = 0.35;
      this.rotX = 0.14;

      // Commit 1100ms harmonic lock-in state
      this.commitElapsed = 99;
      this.commitDuration = 1.1;
      this.commitFlash = 0;
      this.commitRing = 0;
      this.manualPulse = 0;

      // Pointer parallax state
      this.pointerTarget = { x: 0, y: 0 };
      this.pointerCur = { x: 0, y: 0 };

      // Sizing & metrics
      this.width = 1;
      this.height = 1;
      this.dpr = 1;
      this.spherePx = 300;
      this.fps = 60;
      this._rafId = null;
      this._running = false;
      this._lastTs = 0;
      this._destroyed = false;
      this._needsStaticFrame = true;

      // Initialize WebGL2 or graceful Canvas2D fallback
      this.backend = 'none';
      this.gl = null;
      this.ctx2d = null;
      this._initRenderer();
      this._bindEvents();
      this.resize();

      // Always render an immediate crisp first frame (vital for screenshots & reduced motion)
      this.render(0);

      if (options.autoStart !== false) {
        this.start();
      }
    }

    _initRenderer() {
      let gl = null;
      try {
        gl = this.canvas.getContext('webgl2', {
          alpha: true,
          antialias: false,
          depth: false,
          stencil: false,
          premultipliedAlpha: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
      } catch (_) {
        gl = null;
      }

      if (gl) {
        try {
          this._initWebGL2(gl);
          this.gl = gl;
          this.backend = 'webgl2';
          return;
        } catch (err) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[LegacyCodexParticles] WebGL2 init failed, using Canvas2D fallback:', err);
          }
          this.gl = null;
        }
      }

      this._initCanvas2D();
      this.backend = 'canvas2d';
    }

    _initWebGL2(gl) {
      // Compile all 3 optical passes
      this.progBackdrop = createProgram(gl, SPHERE_BACKDROP_VS, SPHERE_BACKDROP_FS);
      this.uBackdrop = getUniformLocations(gl, this.progBackdrop, [
        'uAspectScale', 'uFitScale', 'uCoreScale', 'uTime', 'uTurbulence', 'uCurlFreq',
        'uCoronaSpread', 'uCoronaAlpha', 'uFilamentContrast', 'uBrightness',
        'uCommitFlash', 'uCommitRing', 'uPulseWave', 'uRot',
        'uDeepColor', 'uMidColor', 'uCrestColor', 'uHaloColor',
      ]);

      this.progPlume = createProgram(gl, PLUME_PARTICLE_VS, PLUME_PARTICLE_FS);
      this.uPlume = getUniformLocations(gl, this.progPlume, [
        'uAspectScale', 'uFitScale', 'uSpherePx', 'uDpr', 'uTime', 'uTurbulence', 'uCurlFreq',
        'uCoreScale', 'uRadialBreath', 'uBreathPhase', 'uFilamentContrast', 'uOrbitalCurrent',
        'uPulseRate', 'uPulseTime', 'uBrightness', 'uCommitFlash', 'uCommitRing', 'uVoiceLevel',
        'uDockedMix', 'uRot', 'uPointer', 'uDeepColor', 'uMidColor', 'uCrestColor',
      ]);

      this.progCorona = createProgram(gl, CORONA_PARTICLE_VS, CORONA_PARTICLE_FS);
      this.uCorona = getUniformLocations(gl, this.progCorona, [
        'uAspectScale', 'uFitScale', 'uSpherePx', 'uDpr', 'uTime', 'uTurbulence', 'uCurlFreq',
        'uCoreScale', 'uRadialBreath', 'uBreathPhase', 'uCoronaSpread', 'uCoronaAlpha',
        'uFilamentContrast', 'uOrbitalCurrent', 'uPulseRate', 'uPulseTime', 'uBrightness',
        'uCommitFlash', 'uCommitRing', 'uVoiceLevel', 'uDockedMix', 'uRot', 'uPointer',
        'uDeepColor', 'uMidColor', 'uCrestColor',
      ]);

      // Empty VAO for fullscreen backdrop quad
      this.vaoBackdrop = gl.createVertexArray();

      // Generate deterministic, cumulus-clustered 3D particle geometry
      const rand = mulberry32(20261226);
      const total = this.particleCount;
      const plumeCount = Math.round(total * 0.63); // ~63% volumetric convection plume body
      const crestCount = Math.round(total * 0.10); // ~10% luminous interior crest & filament sparkles
      const coronaCount = total - plumeCount - crestCount; // ~27% dense fine feathery stardust corona

      this.plumeCount = plumeCount;
      this.coronaTotalCount = crestCount + coronaCount;

      // Interleaved stride = 11 floats: aPos(3), aMeta(4), aFlow(4)
      const STRIDE = 11;
      const plumeData = new Float32Array(plumeCount * STRIDE);
      const interiorCount = Math.round(plumeCount * 0.44);

      for (let i = 0; i < plumeCount; i++) {
        const isShell = i >= interiorCount;
        // Uniform random direction on unit sphere
        const u = rand() * 2 - 1;
        const theta = rand() * Math.PI * 2;
        const sq = Math.sqrt(Math.max(0, 1 - u * u));
        let dx = sq * Math.cos(theta);
        let dy = u;
        let dz = sq * Math.sin(theta);

        // 2-step gradient climb toward 3D cumulus billow crests so particles cluster organically into puffy clouds
        const eps = 0.035;
        for (let step = 0; step < 2; step++) {
          const b0 = cpuBillow3(dx, dy, dz);
          const gx = cpuBillow3(dx + eps, dy, dz) - b0;
          const gy = cpuBillow3(dx, dy + eps, dz) - b0;
          const gz = cpuBillow3(dx, dy, dz + eps) - b0;
          const climb = isShell ? 0.28 : 0.22;
          dx += gx * climb;
          dy += gy * climb;
          dz += gz * climb;
          const invL = 1 / Math.max(Math.hypot(dx, dy, dz), 1e-5);
          dx *= invL;
          dy *= invL;
          dz *= invL;
        }

        const staticBillow = clamp((cpuBillow3(dx, dy, dz) - 0.10) / 0.58, 0, 1);

        // Radial layering: inner volumetric clouds drawn FIRST, outer photosphere shell drawn SECOND
        let r;
        if (!isShell) {
          r = 0.56 + Math.pow(rand(), 0.72) * 0.30; // [0.56, 0.86]
        } else {
          r = 0.85 + Math.pow(rand(), 0.55) * 0.155; // [0.85, 1.005]
        }

        // Tangent curl basis perpendicular to radial vector
        const rx = rand() * 2 - 1;
        const ry = rand() * 2 - 1;
        const rz = rand() * 2 - 1;
        let tx = dy * rz - dz * ry;
        let ty = dz * rx - dx * rz;
        let tz = dx * ry - dy * rx;
        const tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen;
        ty /= tLen;
        tz /= tLen;

        const off = i * STRIDE;
        plumeData[off + 0] = dx * r;
        plumeData[off + 1] = dy * r;
        plumeData[off + 2] = dz * r;
        plumeData[off + 3] = isShell ? 1.0 : 0.0;
        plumeData[off + 4] = 0.62 + Math.pow(rand(), 1.3) * 1.48;
        plumeData[off + 5] = rand() * Math.PI * 2;
        plumeData[off + 6] = rand();
        plumeData[off + 7] = tx;
        plumeData[off + 8] = ty;
        plumeData[off + 9] = tz;
        plumeData[off + 10] = staticBillow;
      }

      const coronaData = new Float32Array(this.coronaTotalCount * STRIDE);
      for (let i = 0; i < this.coronaTotalCount; i++) {
        const isCorona = i >= crestCount;
        const u = rand() * 2 - 1;
        const theta = rand() * Math.PI * 2;
        const sq = Math.sqrt(Math.max(0, 1 - u * u));
        const dx = sq * Math.cos(theta);
        const dy = u;
        const dz = sq * Math.sin(theta);

        const rx = rand() * 2 - 1;
        const ry = rand() * 2 - 1;
        const rz = rand() * 2 - 1;
        let tx = dy * rz - dz * ry;
        let ty = dz * rx - dx * rz;
        let tz = dx * ry - dy * rx;
        const tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen;
        ty /= tLen;
        tz /= tLen;

        const off = i * STRIDE;
        if (!isCorona) {
          // Photosphere crest & filament sparkles
          const r = 0.91 + rand() * 0.115;
          coronaData[off + 0] = dx * r;
          coronaData[off + 1] = dy * r;
          coronaData[off + 2] = dz * r;
          coronaData[off + 3] = 0.0; // kind = crestSpark
          coronaData[off + 4] = 0.65 + Math.pow(rand(), 1.6) * 1.35;
          coronaData[off + 5] = rand() * Math.PI * 2;
          coronaData[off + 6] = rand();
          coronaData[off + 7] = tx;
          coronaData[off + 8] = ty;
          coronaData[off + 9] = tz;
          coronaData[off + 10] = 0.0;
        } else {
          // Feathered radial stardust corona — dense frosty fringe dissolving into distant star dust
          const radNorm = Math.pow(rand(), 2.65);
          coronaData[off + 0] = dx;
          coronaData[off + 1] = dy;
          coronaData[off + 2] = dz;
          coronaData[off + 3] = 1.0; // kind = coronaDust
          coronaData[off + 4] = 0.55 + Math.pow(rand(), 2.0) * 1.55;
          coronaData[off + 5] = rand() * Math.PI * 2;
          coronaData[off + 6] = rand();
          coronaData[off + 7] = tx;
          coronaData[off + 8] = ty;
          coronaData[off + 9] = tz;
          coronaData[off + 10] = radNorm;
        }
      }

      const setupVao = (data) => {
        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        const bytes = STRIDE * 4;
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, bytes, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, bytes, 12);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, bytes, 28);
        gl.bindVertexArray(null);
        return { vao, vbo };
      };

      const pBuf = setupVao(plumeData);
      this.vaoPlume = pBuf.vao;
      this.vboPlume = pBuf.vbo;

      const cBuf = setupVao(coronaData);
      this.vaoCorona = cBuf.vao;
      this.vboCorona = cBuf.vbo;

      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
    }

    _initCanvas2D() {
      this.ctx2d = this.canvas.getContext('2d');
      const rand = mulberry32(20261227);
      const count = this.mode === 'docked' ? 950 : 2800;
      this.fallbackParticles = [];
      for (let i = 0; i < count; i++) {
        const isCorona = i >= count * 0.72;
        const u = rand() * 2 - 1;
        const theta = rand() * Math.PI * 2;
        const sq = Math.sqrt(Math.max(0, 1 - u * u));
        const dx = sq * Math.cos(theta);
        const dy = u;
        const dz = sq * Math.sin(theta);
        const billow = clamp((cpuBillow3(dx, dy, dz) - 0.1) / 0.58, 0, 1);
        const r = isCorona ? 0.98 + Math.pow(rand(), 2.5) * 0.85 : 0.72 + rand() * 0.29;
        this.fallbackParticles.push({
          x: dx * r,
          y: dy * r,
          z: dz * r,
          r,
          billow,
          isCorona,
          size: isCorona ? 0.8 + rand() * 1.4 : 1.5 + rand() * 2.6,
          phase: rand() * Math.PI * 2,
        });
      }
    }

    _bindEvents() {
      this._onResize = () => this.resize();
      this._onPointerMove = (e) => {
        if (!this.interactive || this.mode === 'docked') return;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1.5, 1.5);
        const ny = clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1.5, 1.5);
        this.pointerTarget.x = nx;
        this.pointerTarget.y = ny;
      };
      this._onPointerLeave = () => {
        this.pointerTarget.x = 0;
        this.pointerTarget.y = 0;
      };

      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(this.canvas);
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('resize', this._onResize, { passive: true });
        if (this.interactive) {
          window.addEventListener('pointermove', this._onPointerMove, { passive: true });
          window.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
        }
        if (window.matchMedia) {
          try {
            this._mql = window.matchMedia('(prefers-reduced-motion: reduce)');
            this._onMotionChange = () => this._syncMotionMode();
            if (this._mql.addEventListener) {
              this._mql.addEventListener('change', this._onMotionChange);
            }
          } catch (_) {
            // Ignore
          }
        }
      }

      if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
        this._mo = new MutationObserver(() => this._syncMotionMode());
        this._mo.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-reduced-motion', 'data-motion'],
        });
      }
    }

    _syncMotionMode() {
      const next = detectMotionMode(this.explicitReducedMotion);
      if (next !== this.motionMode) {
        this.motionMode = next;
        this._needsStaticFrame = true;
        if (next === 'reduced') {
          this.render(0);
          this.stop();
        } else if (this._running && !this._rafId) {
          this._lastTs = performance.now();
          this._rafId = requestAnimationFrame((ts) => this._tick(ts));
        }
      }
    }

    resize() {
      if (this._destroyed) return;
      const rect = this.canvas.getBoundingClientRect();
      const cssW = Math.max(1, Math.round(this.canvas.clientWidth || this.canvas.offsetWidth || rect.width || 300));
      const cssH = Math.max(1, Math.round(this.canvas.clientHeight || this.canvas.offsetHeight || rect.height || 300));
      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
      const pxW = Math.max(1, Math.round(cssW * dpr));
      const pxH = Math.max(1, Math.round(cssH * dpr));

      if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
        this.canvas.width = pxW;
        this.canvas.height = pxH;
      }
      this.width = pxW;
      this.height = pxH;
      this.dpr = dpr;
      this.spherePx = Math.min(cssW, cssH);

      if (this.gl) {
        this.gl.viewport(0, 0, pxW, pxH);
      }

      this._needsStaticFrame = true;
      if (this.motionMode === 'reduced' || !this._running) {
        this.render(0);
      }
    }

    setState(nextState, opts = {}) {
      const normalized = normalizeState(nextState);
      const changed = normalized !== this.state;
      this.state = normalized;

      if (normalized === 'committed' && (changed || opts.forcePulse)) {
        this.triggerCommitPulse();
      } else if ((normalized === 'thinking' || normalized === 'routing') && changed) {
        this.manualPulse = Math.max(this.manualPulse, 0.35);
      }

      if (opts.instant || this.motionMode === 'reduced') {
        this._snapToTarget();
        this.render(0);
      }
      return this;
    }

    setMode(mode) {
      const next = mode === 'docked' ? 'docked' : mode === 'studio' ? 'studio' : 'hero';
      this.mode = next;
      if (this.motionMode === 'reduced') {
        this.cur.dockedMix = next === 'docked' ? 1.0 : 0.0;
        this.render(0);
      }
      return this;
    }

    setParams(params = {}) {
      if (!params || typeof params !== 'object') return this;
      const keys = ['turbulence', 'speed', 'corona', 'energy', 'intensity', 'voiceLevel', 'engaged'];
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (Object.prototype.hasOwnProperty.call(params, k)) {
          const val = params[k];
          this.overrides[k] = val === null || val === undefined ? null : Number(val);
        }
      }
      if (this.motionMode === 'reduced') {
        this._snapToTarget();
        this.render(0);
      }
      return this;
    }

    resetParams() {
      this.overrides.turbulence = null;
      this.overrides.speed = null;
      this.overrides.corona = null;
      this.overrides.energy = null;
      this.overrides.intensity = null;
      this.overrides.voiceLevel = null;
      this.overrides.engaged = 0;
      if (this.motionMode === 'reduced') {
        this._snapToTarget();
        this.render(0);
      }
      return this;
    }

    setReducedMotion(flag) {
      this.explicitReducedMotion = typeof flag === 'boolean' ? flag : null;
      this.motionMode = detectMotionMode(this.explicitReducedMotion);
      if (this.motionMode === 'reduced') {
        this._snapToTarget();
        this.commitFlash = 0;
        this.render(0);
        if (this._rafId) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
      } else if (this._running && !this._rafId) {
        this._lastTs = performance.now();
        this._rafId = requestAnimationFrame((ts) => this._tick(ts));
      }
      return this;
    }

    setPointer(nx, ny) {
      this.pointerTarget.x = clamp(Number(nx) || 0, -1.5, 1.5);
      this.pointerTarget.y = clamp(Number(ny) || 0, -1.5, 1.5);
      return this;
    }

    triggerCommitPulse() {
      if (this.motionMode === 'reduced') {
        this.commitFlash = 0;
        this.render(0);
        return this;
      }
      this.commitElapsed = 0;
      this.commitFlash = 1.0;
      this.commitRing = 0.0;
      return this;
    }

    pulse(strength = 1.0) {
      if (this.motionMode === 'reduced') return this;
      this.manualPulse = clamp(Math.max(this.manualPulse, Number(strength) || 1.0), 0, 1.5);
      return this;
    }

    _computeTarget() {
      const p = STATE_PRESETS[this.state] || STATE_PRESETS.idle;
      const ov = this.overrides;

      // Truthful voice level: explicit param or CSS var --codex-voice-level (only active in listening)
      let voiceLvl = 0;
      if (this.state === 'listening') {
        voiceLvl = ov.voiceLevel !== null ? clamp(ov.voiceLevel, 0, 1) : readCssVoiceLevel(this.canvas);
      }

      // Composer focus subtle attentiveness lift (+0.12) on idle without falsely entering thinking
      const engagedLift = this.state === 'idle' ? clamp(ov.engaged || 0, 0, 1) * 0.12 : 0;

      const energyMult = ov.energy !== null ? clamp(ov.energy, 0.1, 2.5) : 1.0;
      const intensityMult = ov.intensity !== null ? clamp(ov.intensity, 0.2, 2.0) : 1.0;

      const speed = (ov.speed !== null ? clamp(ov.speed, 0, 3.0) : p.speed + engagedLift * 0.6) * energyMult;
      const turbulence = ov.turbulence !== null
        ? clamp(ov.turbulence, 0, 2.0)
        : clamp(p.turbulence + engagedLift * 0.4, 0, 1.6);

      const coronaSpread = ov.corona !== null
        ? clamp(ov.corona, 0.25, 2.2)
        : p.coronaSpread + voiceLvl * 0.25 + engagedLift * 0.35;

      const coronaAlpha = clamp(
        (ov.corona !== null ? lerp(0.35, 0.98, clamp(ov.corona / 1.5, 0, 1)) : p.coronaAlpha + engagedLift * 0.5) * intensityMult,
        0.15,
        1.0
      );

      const coreScale = p.coreScale + voiceLvl * 0.05;
      const radialBreath = p.radialBreath + voiceLvl * 0.09;
      const brightness = clamp((p.brightness + engagedLift * 0.4) * intensityMult, 0.35, 1.65);

      return {
        speed,
        turbulence,
        curlFreq: p.curlFreq,
        coreScale,
        radialBreath,
        breathFreq: p.breathFreq,
        coronaSpread,
        coronaAlpha,
        filamentContrast: clamp(p.filamentContrast * (0.75 + 0.25 * energyMult), 0.15, 1.25),
        orbitalCurrent: p.orbitalCurrent,
        pulseRate: p.pulseRate * energyMult,
        brightness,
        deepColor: p.deepColor,
        midColor: p.midColor,
        crestColor: p.crestColor,
        haloColor: p.haloColor,
        voiceLvl,
        dockedMix: this.mode === 'docked' ? 1.0 : 0.0,
      };
    }

    _snapToTarget() {
      const t = this._computeTarget();
      const c = this.cur;
      c.speed = t.speed;
      c.turbulence = t.turbulence;
      c.curlFreq = t.curlFreq;
      c.coreScale = t.coreScale;
      c.radialBreath = t.radialBreath;
      c.breathFreq = t.breathFreq;
      c.coronaSpread = t.coronaSpread;
      c.coronaAlpha = t.coronaAlpha;
      c.filamentContrast = t.filamentContrast;
      c.orbitalCurrent = t.orbitalCurrent;
      c.pulseRate = t.pulseRate;
      c.brightness = t.brightness;
      c.dockedMix = t.dockedMix;
      for (let i = 0; i < 3; i++) {
        c.deepColor[i] = t.deepColor[i];
        c.midColor[i] = t.midColor[i];
        c.crestColor[i] = t.crestColor[i];
        c.haloColor[i] = t.haloColor[i];
      }
    }

    _stepPhysics(dt) {
      const target = this._computeTarget();
      const c = this.cur;
      const isReduced = this.motionMode === 'reduced';
      const motionScale = this.motionMode === 'soft' ? 0.35 : 1.0;

      // Smooth exponential spring/lerp with τ ≈ 380ms
      const k = isReduced ? 1.0 : 1.0 - Math.exp(-dt / 0.38);

      c.speed = lerp(c.speed, target.speed, k);
      c.turbulence = lerp(c.turbulence, target.turbulence, k);
      c.curlFreq = lerp(c.curlFreq, target.curlFreq, k);
      c.coreScale = lerp(c.coreScale, target.coreScale, k);
      c.radialBreath = lerp(c.radialBreath, target.radialBreath, k);
      c.breathFreq = lerp(c.breathFreq, target.breathFreq, k);
      c.coronaSpread = lerp(c.coronaSpread, target.coronaSpread, k);
      c.coronaAlpha = lerp(c.coronaAlpha, target.coronaAlpha, k);
      c.filamentContrast = lerp(c.filamentContrast, target.filamentContrast, k);
      c.orbitalCurrent = lerp(c.orbitalCurrent, target.orbitalCurrent, k);
      c.pulseRate = lerp(c.pulseRate, target.pulseRate, k);
      c.brightness = lerp(c.brightness, target.brightness, k);
      c.dockedMix = lerp(c.dockedMix, target.dockedMix, 1.0 - Math.exp(-dt / 0.24));

      for (let i = 0; i < 3; i++) {
        c.deepColor[i] = lerp(c.deepColor[i], target.deepColor[i], k);
        c.midColor[i] = lerp(c.midColor[i], target.midColor[i], k);
        c.crestColor[i] = lerp(c.crestColor[i], target.crestColor[i], k);
        c.haloColor[i] = lerp(c.haloColor[i], target.haloColor[i], k);
      }

      if (!isReduced && dt > 0) {
        const effDt = dt * motionScale;
        this.simTime += effDt * (0.28 + c.speed * 1.15);
        this.breathPhase += effDt * c.breathFreq;
        this.pulseTime += effDt * (0.45 + c.pulseRate * 0.85);

        // Serene slow 3D orbital drift
        this.rotY += effDt * (0.075 + c.speed * 0.14 + c.orbitalCurrent * 0.12);
        this.rotX = lerp(this.rotX, 0.14 - this.pointerCur.y * 0.22 * (1 - c.dockedMix), 1.0 - Math.exp(-dt / 0.35));

        const pk = 1.0 - Math.exp(-dt / 0.22);
        this.pointerCur.x = lerp(this.pointerCur.x, this.pointerTarget.x, pk);
        this.pointerCur.y = lerp(this.pointerCur.y, this.pointerTarget.y, pk);

        // 1100ms harmonic commit lock-in curve
        if (this.commitElapsed < this.commitDuration) {
          this.commitElapsed += dt;
          const u = clamp(this.commitElapsed / this.commitDuration, 0, 1);
          this.commitRing = 1.0 - Math.pow(1.0 - u, 2.4); // ease-out expansion
          this.commitFlash = Math.pow(1.0 - u, 1.85);
        } else {
          this.commitFlash = 0;
        }

        if (this.manualPulse > 0.001) {
          this.manualPulse = Math.max(0, this.manualPulse - dt * 1.4);
        }
      } else if (isReduced) {
        this.commitFlash = 0;
        this.manualPulse = 0;
      }

      return target.voiceLvl;
    }

    render(dt = 0) {
      if (this._destroyed) return;
      const voiceLvl = this._stepPhysics(clamp(dt, 0, 0.1));

      if (this.backend === 'webgl2' && this.gl) {
        this._renderWebGL2(voiceLvl);
      } else if (this.ctx2d) {
        this._renderCanvas2D(voiceLvl);
      }
      this._needsStaticFrame = false;
    }

    _renderWebGL2(voiceLvl) {
      const gl = this.gl;
      const c = this.cur;

      const minDim = Math.min(this.width, this.height);
      const ax = minDim / Math.max(this.width, 1);
      const ay = minDim / Math.max(this.height, 1);
      const fitScale = lerp(0.555, 0.72, c.dockedMix);

      // Commit settle: brief core dip 0.94 -> 1.01 on harmonic lock-in
      const commitScaleDip = this.commitFlash > 0.001
        ? -0.065 * Math.sin(this.commitRing * Math.PI) * this.commitFlash
        : 0;
      const coreScale = c.coreScale + commitScaleDip;
      const rotYFinal = this.rotY + this.pointerCur.x * 0.28 * (1 - c.dockedMix);
      const rotXFinal = this.rotX;
      const effPulseRate = Math.max(c.pulseRate, this.manualPulse * 0.9);
      const effBrightness = c.brightness + this.commitFlash * 0.34 + this.manualPulse * 0.18;

      gl.viewport(0, 0, this.width, this.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // --- Pass 0: Deep Sapphire Atmospheric Halo & Subsurface Volumetric Core ---
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progBackdrop);
      const ub = this.uBackdrop;
      gl.uniform2f(ub.uAspectScale, ax, ay);
      gl.uniform1f(ub.uFitScale, fitScale);
      gl.uniform1f(ub.uCoreScale, coreScale);
      gl.uniform1f(ub.uTime, this.simTime);
      gl.uniform1f(ub.uTurbulence, c.turbulence);
      gl.uniform1f(ub.uCurlFreq, c.curlFreq);
      gl.uniform1f(ub.uCoronaSpread, c.coronaSpread * lerp(1.0, 0.62, c.dockedMix));
      gl.uniform1f(ub.uCoronaAlpha, c.coronaAlpha);
      gl.uniform1f(ub.uFilamentContrast, c.filamentContrast);
      gl.uniform1f(ub.uBrightness, effBrightness);
      gl.uniform1f(ub.uCommitFlash, this.commitFlash);
      gl.uniform1f(ub.uCommitRing, this.commitRing);
      gl.uniform1f(ub.uPulseWave, effPulseRate > 0.05 ? this.pulseTime * 0.55 : 0.0);
      gl.uniform2f(ub.uRot, rotXFinal, rotYFinal);
      gl.uniform3fv(ub.uDeepColor, c.deepColor);
      gl.uniform3fv(ub.uMidColor, c.midColor);
      gl.uniform3fv(ub.uCrestColor, c.crestColor);
      gl.uniform3fv(ub.uHaloColor, c.haloColor);

      gl.bindVertexArray(this.vaoBackdrop);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // --- Pass 1: Volumetric Convection Plume Cloud Particles (premultiplied alpha) ---
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progPlume);
      const up = this.uPlume;
      gl.uniform2f(up.uAspectScale, ax, ay);
      gl.uniform1f(up.uFitScale, fitScale);
      gl.uniform1f(up.uSpherePx, this.spherePx);
      gl.uniform1f(up.uDpr, this.dpr);
      gl.uniform1f(up.uTime, this.simTime);
      gl.uniform1f(up.uTurbulence, c.turbulence);
      gl.uniform1f(up.uCurlFreq, c.curlFreq);
      gl.uniform1f(up.uCoreScale, coreScale);
      gl.uniform1f(up.uRadialBreath, c.radialBreath);
      gl.uniform1f(up.uBreathPhase, this.breathPhase);
      gl.uniform1f(up.uFilamentContrast, c.filamentContrast);
      gl.uniform1f(up.uOrbitalCurrent, c.orbitalCurrent);
      gl.uniform1f(up.uPulseRate, effPulseRate);
      gl.uniform1f(up.uPulseTime, this.pulseTime);
      gl.uniform1f(up.uBrightness, effBrightness);
      gl.uniform1f(up.uCommitFlash, this.commitFlash);
      gl.uniform1f(up.uCommitRing, this.commitRing);
      gl.uniform1f(up.uVoiceLevel, voiceLvl);
      gl.uniform1f(up.uDockedMix, c.dockedMix);
      gl.uniform2f(up.uRot, rotXFinal, rotYFinal);
      gl.uniform2f(up.uPointer, this.pointerCur.x, this.pointerCur.y);
      gl.uniform3fv(up.uDeepColor, c.deepColor);
      gl.uniform3fv(up.uMidColor, c.midColor);
      gl.uniform3fv(up.uCrestColor, c.crestColor);

      gl.bindVertexArray(this.vaoPlume);
      gl.drawArrays(gl.POINTS, 0, this.plumeCount);

      // --- Pass 2: Luminous Crest Sparkles & Feathered Radial Stardust Corona (premultiplied additive) ---
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progCorona);
      const uc = this.uCorona;
      gl.uniform2f(uc.uAspectScale, ax, ay);
      gl.uniform1f(uc.uFitScale, fitScale);
      gl.uniform1f(uc.uSpherePx, this.spherePx);
      gl.uniform1f(uc.uDpr, this.dpr);
      gl.uniform1f(uc.uTime, this.simTime);
      gl.uniform1f(uc.uTurbulence, c.turbulence);
      gl.uniform1f(uc.uCurlFreq, c.curlFreq);
      gl.uniform1f(uc.uCoreScale, coreScale);
      gl.uniform1f(uc.uRadialBreath, c.radialBreath);
      gl.uniform1f(uc.uBreathPhase, this.breathPhase);
      gl.uniform1f(uc.uCoronaSpread, c.coronaSpread);
      gl.uniform1f(uc.uCoronaAlpha, c.coronaAlpha);
      gl.uniform1f(uc.uFilamentContrast, c.filamentContrast);
      gl.uniform1f(uc.uOrbitalCurrent, c.orbitalCurrent);
      gl.uniform1f(uc.uPulseRate, effPulseRate);
      gl.uniform1f(uc.uPulseTime, this.pulseTime);
      gl.uniform1f(uc.uBrightness, effBrightness);
      gl.uniform1f(uc.uCommitFlash, this.commitFlash);
      gl.uniform1f(uc.uCommitRing, this.commitRing);
      gl.uniform1f(uc.uVoiceLevel, voiceLvl);
      gl.uniform1f(uc.uDockedMix, c.dockedMix);
      gl.uniform2f(uc.uRot, rotXFinal, rotYFinal);
      gl.uniform2f(uc.uPointer, this.pointerCur.x, this.pointerCur.y);
      gl.uniform3fv(uc.uDeepColor, c.deepColor);
      gl.uniform3fv(uc.uMidColor, c.midColor);
      gl.uniform3fv(uc.uCrestColor, c.crestColor);

      gl.bindVertexArray(this.vaoCorona);
      gl.drawArrays(gl.POINTS, 0, this.coronaTotalCount);
      gl.bindVertexArray(null);
    }

    _renderCanvas2D() {
      const ctx = this.ctx2d;
      const c = this.cur;
      const w = this.width;
      const h = this.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = Math.min(w, h) * lerp(0.28, 0.36, c.dockedMix) * c.coreScale;

      ctx.clearRect(0, 0, w, h);

      const rgbStr = (arr, a) =>
        `rgba(${Math.round(clamp(arr[0] * 255, 0, 255))},${Math.round(clamp(arr[1] * 255, 0, 255))},${Math.round(clamp(arr[2] * 255, 0, 255))},${a.toFixed(3)})`;

      // Outer deep sapphire halo
      const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius * (1.85 * c.coronaSpread));
      haloGrad.addColorStop(0, rgbStr(c.midColor, 0.45 * c.coronaAlpha));
      haloGrad.addColorStop(0.45, rgbStr(c.haloColor, 0.25 * c.coronaAlpha));
      haloGrad.addColorStop(1, 'rgba(2,4,10,0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 2.0, 0, Math.PI * 2);
      ctx.fill();

      // Volumetric subsurface core
      const coreGrad = ctx.createRadialGradient(cx - radius * 0.16, cy - radius * 0.18, radius * 0.1, cx, cy, radius);
      coreGrad.addColorStop(0, rgbStr(c.midColor, 0.85));
      coreGrad.addColorStop(0.75, rgbStr(c.deepColor, 0.92));
      coreGrad.addColorStop(0.96, rgbStr(c.crestColor, 0.78));
      coreGrad.addColorStop(1, 'rgba(2,4,10,0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.02, 0, Math.PI * 2);
      ctx.fill();

      // Projected volumetric plume & corona particles
      const cyRot = Math.cos(this.rotY);
      const syRot = Math.sin(this.rotY);
      const cxRot = Math.cos(this.rotX);
      const sxRot = Math.sin(this.rotX);

      ctx.globalCompositeOperation = 'lighter';
      const pts = this.fallbackParticles;
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const rx = pt.x * cyRot + pt.z * syRot;
        const rz0 = -pt.x * syRot + pt.z * cyRot;
        const ry = pt.y * cxRot - rz0 * sxRot;
        const rz = pt.y * sxRot + rz0 * cxRot;

        if (!pt.isCorona && rz < -0.25) continue;

        const wobble = Math.sin(this.simTime * (1.2 + c.turbulence) + pt.phase) * 0.03 * c.turbulence;
        const rMult = pt.isCorona ? lerp(1.0, c.coronaSpread, 0.65) : 1.0 + wobble;
        const px = cx + rx * radius * rMult;
        const py = cy - ry * radius * rMult;

        const isCrest = pt.billow > 0.56;
        const col = isCrest ? c.crestColor : pt.isCorona ? c.midColor : c.midColor;
        const alpha = pt.isCorona
          ? clamp((1.9 - pt.r) * 0.55 * c.coronaAlpha, 0.05, 0.75)
          : clamp((0.25 + pt.billow * 0.5) * c.brightness * 0.65, 0.08, 0.7);

        ctx.fillStyle = rgbStr(col, alpha);
        const sz = pt.size * this.dpr * clamp(this.spherePx / 320, 0.45, 1.4);
        ctx.beginPath();
        ctx.arc(px, py, sz, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    start() {
      if (this._destroyed) return this;
      this._running = true;
      if (this.motionMode === 'reduced') {
        this.render(0);
        return this;
      }
      if (!this._rafId) {
        this._lastTs = performance.now();
        this._rafId = requestAnimationFrame((ts) => this._tick(ts));
      }
      return this;
    }

    stop() {
      this._running = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      return this;
    }

    _tick(ts) {
      if (!this._running || this._destroyed || this.motionMode === 'reduced') {
        this._rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this.fps = lerp(this.fps, 1 / dt, 0.08);
      this.render(dt);
      this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
    }

    getState() {
      return this.state;
    }

    getMetrics() {
      return {
        state: this.state,
        mode: this.mode,
        backend: this.backend,
        particleCount: this.backend === 'webgl2' ? this.particleCount : (this.fallbackParticles ? this.fallbackParticles.length : 0),
        reducedMotion: this.motionMode === 'reduced',
        motionMode: this.motionMode,
        fps: Math.round(this.fps),
        width: this.width,
        height: this.height,
        dpr: this.dpr,
        params: {
          speed: Number(this.cur.speed.toFixed(3)),
          turbulence: Number(this.cur.turbulence.toFixed(3)),
          coronaSpread: Number(this.cur.coronaSpread.toFixed(3)),
          coronaAlpha: Number(this.cur.coronaAlpha.toFixed(3)),
          brightness: Number(this.cur.brightness.toFixed(3)),
        },
      };
    }

    destroy() {
      this._destroyed = true;
      this.stop();
      if (this._ro) this._ro.disconnect();
      if (this._mo) this._mo.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', this._onResize);
        window.removeEventListener('pointermove', this._onPointerMove);
        window.removeEventListener('pointerleave', this._onPointerLeave);
        if (this._mql && this._mql.removeEventListener && this._onMotionChange) {
          this._mql.removeEventListener('change', this._onMotionChange);
        }
      }
      if (this.gl) {
        const gl = this.gl;
        if (this.vaoBackdrop) gl.deleteVertexArray(this.vaoBackdrop);
        if (this.vaoPlume) gl.deleteVertexArray(this.vaoPlume);
        if (this.vboPlume) gl.deleteBuffer(this.vboPlume);
        if (this.vaoCorona) gl.deleteVertexArray(this.vaoCorona);
        if (this.vboCorona) gl.deleteBuffer(this.vboCorona);
        if (this.progBackdrop) gl.deleteProgram(this.progBackdrop);
        if (this.progPlume) gl.deleteProgram(this.progPlume);
        if (this.progCorona) gl.deleteProgram(this.progCorona);
        this.gl = null;
      }
    }
  }

  // =========================================================================
  // ParticleLandscapeEngine (Subtle 3D Topographic Point-Cloud Horizon)
  // =========================================================================

  class ParticleLandscapeEngine {
    constructor(canvas, options = {}) {
      if (!canvas) throw new Error('ParticleLandscapeEngine requires a canvas element');
      this.canvas = canvas;
      this.options = options;

      this.state = normalizeState(options.state || 'idle');
      this.cols = clamp(Math.round(options.cols || 108), 32, 160);
      this.rows = clamp(Math.round(options.rows || 68), 24, 110);
      this.interactive = options.interactive !== false;
      this.explicitReducedMotion = typeof options.reducedMotion === 'boolean' ? options.reducedMotion : null;
      this.motionMode = detectMotionMode(this.explicitReducedMotion);

      this.overrides = {
        speed: typeof options.speed === 'number' ? options.speed : null,
        amplitude: typeof options.amplitude === 'number' ? options.amplitude : null,
        opacity: typeof options.opacity === 'number' ? options.opacity : null,
        voiceLevel: typeof options.voiceLevel === 'number' ? options.voiceLevel : null,
      };

      const p = LANDSCAPE_PRESETS[this.state];
      this.cur = {
        waveSpeed: p.waveSpeed,
        ridgeAmp: p.ridgeAmp,
        dotAlpha: p.dotAlpha,
        crestWave: p.crestWave,
        longFlow: p.longFlow,
        colorLow: p.colorLow.slice(),
        colorHigh: p.colorHigh.slice(),
      };

      this.simTime = 2.4;
      this.commitFlash = 0;
      this.pointerTarget = { x: 0, y: 0 };
      this.pointerCur = { x: 0, y: 0 };
      this.width = 1;
      this.height = 1;
      this.dpr = 1;
      this.fps = 60;
      this._rafId = null;
      this._running = false;
      this._lastTs = 0;
      this._destroyed = false;

      this.backend = 'none';
      this.gl = null;
      this.ctx2d = null;
      this._initRenderer();
      this._bindEvents();
      this.resize();
      this.render(0);

      if (options.autoStart !== false) {
        this.start();
      }
    }

    _initRenderer() {
      let gl = null;
      try {
        gl = this.canvas.getContext('webgl2', {
          alpha: true,
          antialias: false,
          depth: false,
          stencil: false,
          premultipliedAlpha: true,
          preserveDrawingBuffer: true,
          powerPreference: 'default',
        });
      } catch (_) {
        gl = null;
      }

      if (gl) {
        try {
          this._initWebGL2(gl);
          this.gl = gl;
          this.backend = 'webgl2';
          return;
        } catch (err) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[LegacyCodexParticles] Landscape WebGL2 init failed, using Canvas2D fallback:', err);
          }
          this.gl = null;
        }
      }

      this.ctx2d = this.canvas.getContext('2d');
      this.backend = 'canvas2d';
    }

    _initWebGL2(gl) {
      this.prog = createProgram(gl, LANDSCAPE_VS, LANDSCAPE_FS);
      this.u = getUniformLocations(gl, this.prog, [
        'uResolution', 'uDpr', 'uTime', 'uRidgeAmp', 'uDotAlpha', 'uCrestWave',
        'uLongFlow', 'uCommitFlash', 'uPointer', 'uColorLow', 'uColorHigh',
      ]);

      const rand = mulberry32(88421);
      const count = this.cols * this.rows;
      this.pointCount = count;
      const data = new Float32Array(count * 3);

      let ptr = 0;
      for (let r = 0; r < this.rows; r++) {
        const nz = (r / (this.rows - 1)) * 2 - 1;
        for (let c = 0; c < this.cols; c++) {
          const nx = (c / (this.cols - 1)) * 2 - 1;
          // Micro jitter keeps stippled grid orderly like photo-1.jpg while avoiding moiré aliasing
          data[ptr++] = nx + (rand() - 0.5) * 0.0045;
          data[ptr++] = nz + (rand() - 0.5) * 0.0045;
          data[ptr++] = rand();
        }
      }

      this.vao = gl.createVertexArray();
      this.vbo = gl.createBuffer();
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 12, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 12, 8);
      gl.bindVertexArray(null);

      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
    }

    _bindEvents() {
      this._onResize = () => this.resize();
      this._onPointerMove = (e) => {
        if (!this.interactive) return;
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        this.pointerTarget.x = clamp((e.clientX / w) * 2 - 1, -1, 1);
        this.pointerTarget.y = clamp((e.clientY / h) * 2 - 1, -1, 1);
      };

      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(this.canvas);
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('resize', this._onResize, { passive: true });
        if (this.interactive) {
          window.addEventListener('pointermove', this._onPointerMove, { passive: true });
        }
        if (window.matchMedia) {
          try {
            this._mql = window.matchMedia('(prefers-reduced-motion: reduce)');
            this._onMotionChange = () => this._syncMotionMode();
            if (this._mql.addEventListener) {
              this._mql.addEventListener('change', this._onMotionChange);
            }
          } catch (_) {
            // Ignore
          }
        }
      }
      if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
        this._mo = new MutationObserver(() => this._syncMotionMode());
        this._mo.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-reduced-motion', 'data-motion'],
        });
      }
    }

    _syncMotionMode() {
      const next = detectMotionMode(this.explicitReducedMotion);
      if (next !== this.motionMode) {
        this.motionMode = next;
        if (next === 'reduced') {
          this.render(0);
          this.stop();
        } else if (this._running && !this._rafId) {
          this._lastTs = performance.now();
          this._rafId = requestAnimationFrame((ts) => this._tick(ts));
        }
      }
    }

    resize() {
      if (this._destroyed) return;
      const rect = this.canvas.getBoundingClientRect();
      const cssW = Math.max(1, Math.round(this.canvas.clientWidth || this.canvas.offsetWidth || rect.width || 800));
      const cssH = Math.max(1, Math.round(this.canvas.clientHeight || this.canvas.offsetHeight || rect.height || 500));
      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
      const pxW = Math.max(1, Math.round(cssW * dpr));
      const pxH = Math.max(1, Math.round(cssH * dpr));

      if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
        this.canvas.width = pxW;
        this.canvas.height = pxH;
      }
      this.width = pxW;
      this.height = pxH;
      this.dpr = dpr;

      if (this.gl) {
        this.gl.viewport(0, 0, pxW, pxH);
      }

      if (this.motionMode === 'reduced' || !this._running) {
        this.render(0);
      }
    }

    setState(nextState, opts = {}) {
      const normalized = normalizeState(nextState);
      const changed = normalized !== this.state;
      this.state = normalized;
      if (normalized === 'committed' && changed && this.motionMode !== 'reduced') {
        this.commitFlash = 1.0;
      }
      if (opts.instant || this.motionMode === 'reduced') {
        this._snapToTarget();
        this.render(0);
      }
      return this;
    }

    setParams(params = {}) {
      if (!params || typeof params !== 'object') return this;
      const keys = ['speed', 'amplitude', 'opacity', 'voiceLevel'];
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (Object.prototype.hasOwnProperty.call(params, k)) {
          const val = params[k];
          this.overrides[k] = val === null || val === undefined ? null : Number(val);
        }
      }
      if (this.motionMode === 'reduced') {
        this._snapToTarget();
        this.render(0);
      }
      return this;
    }

    resetParams() {
      this.overrides.speed = null;
      this.overrides.amplitude = null;
      this.overrides.opacity = null;
      this.overrides.voiceLevel = null;
      if (this.motionMode === 'reduced') {
        this._snapToTarget();
        this.render(0);
      }
      return this;
    }

    setReducedMotion(flag) {
      this.explicitReducedMotion = typeof flag === 'boolean' ? flag : null;
      this.motionMode = detectMotionMode(this.explicitReducedMotion);
      if (this.motionMode === 'reduced') {
        this._snapToTarget();
        this.commitFlash = 0;
        this.render(0);
        if (this._rafId) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
      } else if (this._running && !this._rafId) {
        this._lastTs = performance.now();
        this._rafId = requestAnimationFrame((ts) => this._tick(ts));
      }
      return this;
    }

    setPointer(nx, ny) {
      this.pointerTarget.x = clamp(Number(nx) || 0, -1, 1);
      this.pointerTarget.y = clamp(Number(ny) || 0, -1, 1);
      return this;
    }

    triggerCommitPulse() {
      if (this.motionMode !== 'reduced') this.commitFlash = 1.0;
      return this;
    }

    pulse(strength = 1.0) {
      if (this.motionMode !== 'reduced') {
        this.commitFlash = clamp(Math.max(this.commitFlash, Number(strength) || 0.8), 0, 1.2);
      }
      return this;
    }

    _computeTarget() {
      const p = LANDSCAPE_PRESETS[this.state] || LANDSCAPE_PRESETS.idle;
      const ov = this.overrides;
      let voiceLvl = 0;
      if (this.state === 'listening') {
        voiceLvl = ov.voiceLevel !== null ? clamp(ov.voiceLevel, 0, 1) : readCssVoiceLevel(this.canvas);
      }

      return {
        waveSpeed: ov.speed !== null ? clamp(ov.speed, 0, 2.5) : p.waveSpeed,
        ridgeAmp: ov.amplitude !== null ? clamp(ov.amplitude, 0.05, 1.6) : p.ridgeAmp + voiceLvl * 0.25,
        dotAlpha: ov.opacity !== null ? clamp(ov.opacity, 0.0, 0.95) : p.dotAlpha,
        crestWave: p.crestWave,
        longFlow: p.longFlow,
        colorLow: p.colorLow,
        colorHigh: p.colorHigh,
      };
    }

    _snapToTarget() {
      const t = this._computeTarget();
      const c = this.cur;
      c.waveSpeed = t.waveSpeed;
      c.ridgeAmp = t.ridgeAmp;
      c.dotAlpha = t.dotAlpha;
      c.crestWave = t.crestWave;
      c.longFlow = t.longFlow;
      for (let i = 0; i < 3; i++) {
        c.colorLow[i] = t.colorLow[i];
        c.colorHigh[i] = t.colorHigh[i];
      }
    }

    _stepPhysics(dt) {
      const t = this._computeTarget();
      const c = this.cur;
      const isReduced = this.motionMode === 'reduced';
      const motionScale = this.motionMode === 'soft' ? 0.35 : 1.0;
      const k = isReduced ? 1.0 : 1.0 - Math.exp(-dt / 0.42);

      c.waveSpeed = lerp(c.waveSpeed, t.waveSpeed, k);
      c.ridgeAmp = lerp(c.ridgeAmp, t.ridgeAmp, k);
      c.dotAlpha = lerp(c.dotAlpha, t.dotAlpha, k);
      c.crestWave = lerp(c.crestWave, t.crestWave, k);
      c.longFlow = lerp(c.longFlow, t.longFlow, k);
      for (let i = 0; i < 3; i++) {
        c.colorLow[i] = lerp(c.colorLow[i], t.colorLow[i], k);
        c.colorHigh[i] = lerp(c.colorHigh[i], t.colorHigh[i], k);
      }

      if (!isReduced && dt > 0) {
        this.simTime += dt * motionScale * (0.35 + c.waveSpeed * 1.45);
        const pk = 1.0 - Math.exp(-dt / 0.35);
        this.pointerCur.x = lerp(this.pointerCur.x, this.pointerTarget.x, pk);
        this.pointerCur.y = lerp(this.pointerCur.y, this.pointerTarget.y, pk);
        if (this.commitFlash > 0.001) {
          this.commitFlash = Math.max(0, this.commitFlash - dt * 1.05);
        }
      } else if (isReduced) {
        this.commitFlash = 0;
      }
    }

    render(dt = 0) {
      if (this._destroyed) return;
      this._stepPhysics(clamp(dt, 0, 0.1));
      if (this.backend === 'webgl2' && this.gl) {
        this._renderWebGL2();
      } else if (this.ctx2d) {
        this._renderCanvas2D();
      }
    }

    _renderWebGL2() {
      const gl = this.gl;
      const c = this.cur;

      gl.viewport(0, 0, this.width, this.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(this.prog);
      const u = this.u;
      gl.uniform2f(u.uResolution, this.width, this.height);
      gl.uniform1f(u.uDpr, this.dpr);
      gl.uniform1f(u.uTime, this.simTime);
      gl.uniform1f(u.uRidgeAmp, c.ridgeAmp);
      gl.uniform1f(u.uDotAlpha, c.dotAlpha);
      gl.uniform1f(u.uCrestWave, c.crestWave);
      gl.uniform1f(u.uLongFlow, c.longFlow);
      gl.uniform1f(u.uCommitFlash, this.commitFlash);
      gl.uniform2f(u.uPointer, this.pointerCur.x, this.pointerCur.y);
      gl.uniform3fv(u.uColorLow, c.colorLow);
      gl.uniform3fv(u.uColorHigh, c.colorHigh);

      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.POINTS, 0, this.pointCount);
      gl.bindVertexArray(null);
    }

    _renderCanvas2D() {
      const ctx = this.ctx2d;
      const c = this.cur;
      const w = this.width;
      const h = this.height;
      ctx.clearRect(0, 0, w, h);

      const cols = 60;
      const rows = 38;
      const yaw = -0.18 + this.pointerCur.x * 0.08;
      const pitch = 0.52 + this.pointerCur.y * 0.04;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cx = Math.cos(pitch), sx = Math.sin(pitch);

      for (let r = 0; r < rows; r++) {
        const nz = (r / (rows - 1)) * 2 - 1;
        for (let col = 0; col < cols; col++) {
          const nx = (col / (cols - 1)) * 2 - 1;
          const elev = (
            Math.sin(nx * 2.5 + this.simTime * 0.4) * Math.cos(nz * 2.2 - this.simTime * 0.25) * 0.55
            + Math.exp(-((nx + 0.55) ** 2 + (nz + 0.3) ** 2) * 2.2) * 0.75
            + Math.exp(-((nx - 0.52) ** 2 + (nz - 0.2) ** 2) * 2.0) * 0.65
          ) * c.ridgeAmp;

          const wx = nx * 2.3;
          const wy = elev * 0.6 - 0.16;
          const wz = nz * 1.9;

          const rx = wx * cy + wz * sy;
          const rz0 = -wx * sy + wz * cy;
          const ry = wy * cx - rz0 * sx;
          const rz = wy * sx + rz0 * cx;

          const zDepth = 3.25 - rz;
          if (zDepth < 0.4) continue;
          const scale = (1.6 / zDepth) * Math.min(w, h) * 0.55;
          const sxPos = w * 0.5 + rx * scale;
          const syPos = h * 0.54 - ry * scale;

          const edge = (1 - Math.max(0, (Math.abs(nx) - 0.55) / 0.45)) * (1 - Math.max(0, (Math.abs(nz) - 0.52) / 0.48));
          const alpha = clamp(c.dotAlpha * edge * (0.35 + clamp(elev + 0.4, 0, 1) * 0.75), 0, 0.7);
          if (alpha < 0.02) continue;

          const cr = Math.round(lerp(c.colorLow[0], c.colorHigh[0], clamp(elev + 0.4, 0, 1)) * 255);
          const cg = Math.round(lerp(c.colorLow[1], c.colorHigh[1], clamp(elev + 0.4, 0, 1)) * 255);
          const cb = Math.round(lerp(c.colorLow[2], c.colorHigh[2], clamp(elev + 0.4, 0, 1)) * 255);
          ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`;
          const sz = Math.max(1, 1.35 * this.dpr);
          ctx.fillRect(sxPos, syPos, sz, sz);
        }
      }
    }

    start() {
      if (this._destroyed) return this;
      this._running = true;
      if (this.motionMode === 'reduced') {
        this.render(0);
        return this;
      }
      if (!this._rafId) {
        this._lastTs = performance.now();
        this._rafId = requestAnimationFrame((ts) => this._tick(ts));
      }
      return this;
    }

    stop() {
      this._running = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      return this;
    }

    _tick(ts) {
      if (!this._running || this._destroyed || this.motionMode === 'reduced') {
        this._rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this.fps = lerp(this.fps, 1 / dt, 0.08);
      this.render(dt);
      this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
    }

    getState() {
      return this.state;
    }

    getMetrics() {
      return {
        state: this.state,
        backend: this.backend,
        pointCount: this.backend === 'webgl2' ? this.pointCount : 2280,
        reducedMotion: this.motionMode === 'reduced',
        fps: Math.round(this.fps),
        width: this.width,
        height: this.height,
      };
    }

    destroy() {
      this._destroyed = true;
      this.stop();
      if (this._ro) this._ro.disconnect();
      if (this._mo) this._mo.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', this._onResize);
        window.removeEventListener('pointermove', this._onPointerMove);
        if (this._mql && this._mql.removeEventListener && this._onMotionChange) {
          this._mql.removeEventListener('change', this._onMotionChange);
        }
      }
      if (this.gl) {
        const gl = this.gl;
        if (this.vao) gl.deleteVertexArray(this.vao);
        if (this.vbo) gl.deleteBuffer(this.vbo);
        if (this.prog) gl.deleteProgram(this.prog);
        this.gl = null;
      }
    }
  }

  const api = {
    VERSION,
    STATES,
    STATE_PRESETS,
    LANDSCAPE_PRESETS,
    PlumeSphereEngine,
    ParticleLandscapeEngine,
  };

  if (global) {
    global.LegacyCodexParticles = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
