/**
 * iris.js: the hero animation. Raw WebGL2, no dependencies.
 *
 * Draw order each frame:
 *   1. ground pass  - dark ground, faint sclera, deep iris stroma
 *   2. strands      - instanced ribbons that travel from scattered noise into radial fibres
 *   3. cornea pass  - pupil, limbus, brow shadow, window reflection, closing sclera disc
 */

/* A classic script, not a module, so that it also loads from file://. */
(function () {
'use strict';


/**
 * @typedef {Object} IrisOptions
 * @property {'hero' | 'contact'} [mode]
 * @property {boolean} [reducedMotion]
 * @property {() => void} [onLost] Called if a lost context is not restored within a few seconds, or cannot be rebuilt.
 */

/**
 * @typedef {Object} IrisHandle
 * @property {(progress: number) => void} setProgress Hero scroll progress, 0..1.
 * @property {(amount: number) => void} setExcite 0..1, dilates the pupil.
 * @property {() => void} pulse Constrict and spring back.
 * @property {() => void} destroy
 */

/**
 * @typedef {Object} Programs
 * @property {WebGLProgram} ground
 * @property {WebGLProgram} strand
 * @property {WebGLProgram} cornea
 * @property {Record<string, WebGLUniformLocation | null>[]} uniforms Ordered as ground, strand, cornea.
 * @property {WebGLVertexArrayObject} strandVao
 * @property {WebGLVertexArrayObject} emptyVao
 * @property {WebGLBuffer} strandBuffer
 * @property {WebGLTexture} noise
 */

const TUNE = {
  strandsLarge: 9500,
  strandsSmall: 4600,
  segments: 16,
  maxDpr: 1.75,
  /* no frame for this long, with the intro unfinished, means rAF has stalled */
  stallMs: 700,
  /* quality steps: render scale and share of the strands. One past the last is a still eye. */
  ladder: [
    { scale: 1, share: 1 },
    { scale: 0.82, share: 1 },
    { scale: 0.65, share: 1 },
    { scale: 0.65, share: 0.35 },
  ],
  /* composition, as fractions of the canvas */
  heroLandscape: { x: 0.675, y: 0.45, radius: 0.462 },
  heroPortrait: { x: 0.54, y: 0.33, radius: 0.44 },
  contactLandscape: { x: 0.74, y: 0.92, radius: 0.75 },
  contactPortrait: { x: 0.6, y: 1.0, radius: 0.75 },
  contactDim: 0.76,
  contactFocusSeconds: 1.2,
  introSeconds: 2.4,
  /* pupil radius as a fraction of the iris radius */
  pupilRest: 0.29,
  pupilExcite: 0.13,
  pupilTravel: 0.62,
  /* scroll choreography */
  coverAt: 0.45,
  discFrom: 0.75,
  discTo: 0.98,
  /* gaze */
  gazeStiffness: 38,
  saccadeStiffness: 420,
};

const UNIFORM_NAMES = [
  'uRes', 'uCenter', 'uRadius', 'uPupil', 'uGaze', 'uTime', 'uIntro', 'uRipple', 'uDim',
  'uNoise', 'uScatter', 'uDpr', 'uWidthScale', 'uTravel', 'uDisc', 'uSegments', 'uRest',
];

/* Anatomy shared by every pass, so the base colour, the fibres and the margin agree. */
const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
#define TAU 6.28318530718

uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uPupil;
uniform vec2 uGaze;
uniform float uTime;
uniform float uIntro;
uniform float uRipple;
uniform float uDim;
uniform float uDpr;
uniform float uTravel;
uniform float uRest;
uniform sampler2D uNoise;

const vec3 GROUND = vec3(10.0, 13.0, 15.0) / 255.0;
const vec3 SCLERA = vec3(237.0, 240.0, 239.0) / 255.0;

/* u wraps around the circle, so integer multiples of u are seamless */
vec4 noiseAt(float u, float v) { return textureLod(uNoise, vec2(u, v), 0.0); }

float pupilEdge(float a) {
  float u = a / TAU;
  return uPupil * (1.0 + (noiseAt(u * 2.0, 0.31).g - 0.5) * 0.07 + (noiseAt(u * 7.0, 0.83).a - 0.5) * 0.028);
}

/* the raised, uneven ring about a third of the way out */
float collarette(float a) {
  float u = a / TAU;
  return 0.29 + (noiseAt(u * 1.0, 0.13).g - 0.5) * 0.19 + (noiseAt(u * 3.0, 0.57).b - 0.5) * 0.11;
}

float hash11(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

/*
 * Crypts: pointed, lens shaped openings in the stroma, one possible per angular cell.
 * Returns (darkness, sideways push in radians) so fibres part around them instead of crossing.
 */
vec2 cryptRow(float a, float s, float cells, float offset, float halfWidth, float halfLength, float seed) {
  float x = a / TAU * cells;
  float base = floor(x);
  float mask = 0.0;
  float push = 0.0;
  /* most of the annulus is nowhere near this row, so skip the work there */
  if (abs(s - 0.29 - offset) > 0.36) return vec2(0.0);
  for (int k = -1; k <= 1; k++) {
    float cell = base + float(k);
    float id = mod(cell, cells) + seed;
    if (hash11(id) < 0.34) continue;
    float size = 0.5 + hash11(id + 7.1) * 0.8;
    float centre = (cell + 0.5 + (hash11(id + 1.3) - 0.5) * 0.7) / cells * TAU;
    float cs = collarette(centre) + offset + (hash11(id + 3.9) - 0.5) * 0.07;
    float along = (s - cs) / (halfLength * size);
    if (abs(along) > 1.3) continue;
    float profile = max(1.0 - along * along / 1.69, 0.0);
    float w = halfWidth * size * TAU / cells;
    float across = (a - centre) / w;
    float ragged = (noiseAt(a / TAU * 17.0, s * 2.0).a - 0.5) * 0.9;
    float shape = abs(across) + abs(along) + ragged * 0.35;
    mask = max(mask, 1.0 - smoothstep(0.55, 1.15, shape));
    push += sign(across) * w * 0.85 * profile * exp(-across * across * 0.45) * min(abs(across) * 1.6, 1.0);
  }
  return vec2(mask, push);
}

vec2 cryptAt(float a, float s) {
  vec2 inner = cryptRow(a, s, 21.0, 0.100, 0.45, 0.115, 2.0);
  vec2 outer = cryptRow(a, s, 34.0, 0.29, 0.33, 0.085, 61.0);
  return vec2(max(inner.x, outer.x * 0.8), inner.y + outer.y * 0.7);
}

vec3 pigment(float a, float s, float reach) {
  float u = a / TAU;
  float col = collarette(a);
  float flame = col + 0.03
    + (noiseAt(u * 3.0, s * 0.4 + 0.4).b - 0.5) * 0.48
    + (noiseAt(u * 7.0, s * 0.6).a - 0.5) * 0.22
    /* a few tongues run far out, a few barely start */
    + pow(noiseAt(u * 3.0, 0.91).a, 3.0) * 0.34 - pow(noiseAt(u * 2.0, 0.37).b, 3.0) * 0.16
    + reach;

  vec3 amberDeep = vec3(0.34, 0.17, 0.065);
  vec3 amber = vec3(0.70, 0.43, 0.14);
  vec3 ochre = vec3(0.52, 0.45, 0.22);
  vec3 moss = vec3(0.17, 0.34, 0.31);
  vec3 teal = vec3(14.0, 106.0, 126.0) / 255.0;
  vec3 tealLit = vec3(108.0, 196.0, 212.0) / 255.0;
  vec3 slate = vec3(0.09, 0.24, 0.32);

  vec3 warm = mix(amberDeep, amber, smoothstep(0.0, col, s + (noiseAt(u * 9.0, 0.2).r - 0.5) * 0.2));
  warm = mix(warm, ochre, smoothstep(col, col + 0.16, s));

  float coolness = smoothstep(0.34, 0.66, s) * (0.55 + noiseAt(u * 3.0, s * 0.8 + 0.1).r * 0.75);
  vec3 cool = mix(teal, tealLit, clamp(coolness, 0.0, 1.0) * 0.72);
  cool = mix(cool, slate, smoothstep(0.66, 0.9, s));

  float t = smoothstep(flame - 0.15, flame + 0.17, s);
  vec3 c = mix(warm, moss, smoothstep(0.0, 0.55, t));
  c = mix(c, cool, smoothstep(0.4, 1.0, t));
  return c;
}

/* light from the upper left is focused by the cornea onto the lower right of the iris */
float lighting(vec2 q) {
  float brow = mix(0.46, 1.0, smoothstep(-0.95, 0.12, q.y + q.x * q.x * 0.18));
  float caustic = smoothstep(-0.15, 0.85, dot(q, vec2(0.50, 0.87)));
  float away = smoothstep(0.2, 1.0, dot(q, vec2(-0.75, -0.66)));
  return brow * (0.90 + caustic * 0.36 - away * 0.12);
}

/* the eye is a sphere: looking sideways foreshortens along the gaze */
vec2 gazeShift() { return uGaze * 0.075 * uRadius; }
vec2 tilt(vec2 q, float inverse) {
  float len = length(uGaze);
  if (len < 0.0001) return q;
  vec2 d = uGaze / len;
  float c = cos(min(len, 1.0) * 0.36);
  float k = inverse > 0.5 ? (1.0 / c - 1.0) : (c - 1.0);
  return q + d * dot(q, d) * k;
}
`;

/* fragment shaders only: it reads gl_FragCoord */
const DITHER = /* glsl */ `
/* one step of triangular noise, so slow dark gradients do not break into rings */
float dither() {
  vec3 p = fract(vec3(gl_FragCoord.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  float a = fract((p.x + p.y) * p.z);
  float b = fract((p.y + p.z) * p.x);
  return (a - b) / 255.0;
}
`;

const FULLSCREEN_VERTEX = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const GROUND_FRAGMENT = COMMON + DITHER + /* glsl */ `
out vec4 outColor;

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = tilt((px - uCenter - gazeShift()) / uRadius, 1.0);
  float r = length(q);
  float a = atan(q.y, q.x);
  float u = a / TAU;
  float focus = smoothstep(0.55, 2.2, uIntro);
  vec3 col = GROUND;

  /* a barely lit white of the eye, which is what makes the disc read as an eye and not a planet */
  if (r > 0.97) {
    float lid = smoothstep(-0.9, 0.5, q.y);
    float wide = exp(-pow(max(r - 1.0, 0.0) * 3.0, 2.0)) * exp(-q.y * q.y * 0.55);
    vec3 white = vec3(0.096, 0.126, 0.140) + vec3(0.020, 0.022, 0.021) * smoothstep(-0.4, 1.0, q.x * 0.5 + q.y);
    col = mix(col, white, wide * mix(0.3, 1.0, lid) * focus * (1.0 - uTravel));
  }

  if (r < 1.06) {
    float pe = pupilEdge(a);
    float s = clamp((r - pe) / (1.0 - pe), 0.0, 1.0);
    float streak = noiseAt(u * 22.0 + (noiseAt(u * 4.0, s).r - 0.5) * 0.12, s * 0.22).a;
    float mottled = noiseAt(u * 7.0, s * 1.4).b;
    vec3 base = pigment(a, s, 0.0) * (0.17 + streak * 0.46 + mottled * 0.26);
    base *= 1.0 - cryptAt(a, s).x * 0.74;
    float ring = collarette(a);
    base *= 1.0 + exp(-pow((s - ring) / 0.05, 2.0)) * 0.3 - exp(-pow((s - ring - 0.085) / 0.05, 2.0)) * 0.3;
    base *= 1.0 - smoothstep(0.82, 1.0, s) * 0.42;
    base *= lighting(q);
    float inside = 1.0 - smoothstep(0.985, 1.03, r);
    col = mix(col, base, inside * focus);
  }

  outColor = vec4(mix(GROUND, col, uDim) + dither() * (1.0 - smoothstep(0.75, 1.0, uTravel)), 1.0);
}
`;

const STRAND_VERTEX = COMMON + /* glsl */ `
layout(location = 0) in vec4 aStrand; /* angle, s0, s1, kind */
layout(location = 1) in vec4 aRand;

uniform float uScatter;
uniform float uWidthScale;
uniform float uSegments;

out vec4 vColor;
out float vSide;

float hash(float n) { return fract(sin(n) * 43758.5453123); }

/* radial position within the annulus, 0 at the pupil margin and 1 at the limbus */
float radialAt(float t, float a) {
  float kind = aStrand.w;
  /* the collarette is short radial tufts of very different lengths, not a braid */
  if (kind > 2.5 && kind < 3.5) {
    return collarette(a) + (aRand.y - 0.55) * 0.13 + (t - 0.5) * (0.07 + aRand.z * aRand.z * 0.22);
  }
  return mix(aStrand.y, aStrand.z, t);
}

float angleAt(float t) {
  float kind = aStrand.w;
  float a0 = aStrand.x;
  float u = a0 / TAU;
  float s = mix(aStrand.y, aStrand.z, t);
  if (kind > 2.5 && kind < 3.5) s = 0.29 + (t - 0.5) * 0.18;
  /* a stretched pupil leaves less room, so the fibres buckle */
  /* not while flying through: up close, extra kinks read as tangles */
  float squeeze = 1.0 + max(uPupil - uRest, 0.0) * 1.4 * (1.0 - smoothstep(0.0, 0.35, uTravel));
  float wave = (noiseAt(u * 5.0, s * 0.14).r - 0.5) * 0.10
    + (noiseAt(u * 13.0, s * 0.18).b - 0.5) * 0.012
    + sin(s * (6.0 + aRand.x * 4.0) + aRand.y * TAU) * 0.0028 * squeeze;
  /* some fibres lean across their neighbours, weaving the lattice around the crypts */
  float lean = (aRand.z - 0.5) * (kind > 2.5 && kind < 3.5 ? 0.07 : (aRand.w > 0.85 ? 0.10 : 0.03));
  /* the stretched pupil shortens every bend, so relax them as we fly in */
  float calm = 1.0 - 0.6 * smoothstep(0.0, 0.5, uTravel);
  wave *= calm;
  float a = a0 + wave * squeeze + lean * (t - 0.5);
  /* gather into bundles away from the ends */
  float bundles = 68.0;
  float centre = (floor(a0 / TAU * bundles) + 0.5) / bundles * TAU;
  return mix(a, centre + wave * squeeze, sin(clamp(s, 0.0, 1.0) * 3.14159) * 0.34);
}

vec2 irisPoint(float t, float settle, out float s, out float a, out vec2 hole) {
  a = angleAt(t);
  s = radialAt(t, a);
  float front = uRipple * 1.7;
  float ripple = exp(-pow((s - front) / 0.11, 2.0)) * exp(-uRipple * 2.6);
  float pe = pupilEdge(a);
  float r = mix(pe, 1.0, s - ripple * 0.045);
  hole = cryptAt(a, s);
  float turned = a + hole.y * (1.0 - 0.6 * smoothstep(0.0, 0.5, uTravel)) + settle * (0.55 - s * 0.3);
  vec2 q = vec2(cos(turned), sin(turned)) * r;
  return uCenter + gazeShift() * (1.0 + (1.0 - s) * 0.12) + tilt(q, 0.0) * uRadius;
}

void main() {
  float id = float(gl_InstanceID);
  float t = float(gl_VertexID / 2) / uSegments;
  float side = (gl_VertexID & 1) == 1 ? 1.0 : -1.0;
  float kind = aStrand.w;
  float mid = (aStrand.y + aStrand.z) * 0.5;

  /* focus travels outward and around, so the eye resolves as a wave */
  float sweep = 0.5 + 0.5 * sin(aStrand.x + 2.2);
  float delay = 0.08 + mid * 0.55 + sweep * 0.26 + aRand.x * 0.22;
  float e = clamp((uIntro - delay) / (0.85 + aRand.y * 0.4), 0.0, 1.0);
  e = e < 0.5 ? 4.0 * e * e * e : 1.0 - pow(-2.0 * e + 2.0, 3.0) * 0.5;
  float loose = 1.0 - e;

  float s;
  float a;
  float s2;
  float a2;
  vec2 hole;
  vec2 hole2;
  float dt = 1.0 / uSegments;
  vec2 target = irisPoint(t, loose, s, a, hole);
  vec2 ahead = irisPoint(t + dt, loose, s2, a2, hole2);
  vec2 tangent = ahead - target;
  vec2 pos = target;

  if (loose > 0.0001) {
    vec2 home = vec2(hash(id * 1.37 + aRand.x), hash(id * 2.11 + aRand.y)) * (uRes * 1.1) - uRes * 0.05;
    float spin = hash(id * 3.7) * TAU + uTime * (aRand.z - 0.5) * 1.6;
    float len = (5.0 + 24.0 * aRand.w * aRand.w) * uDpr;
    vec2 drift = vec2(sin(uTime * (0.5 + aRand.x) + aRand.y * TAU), cos(uTime * (0.4 + aRand.z) + aRand.x * TAU)) * 16.0 * uDpr;
    vec2 dir = vec2(cos(spin), sin(spin));
    vec2 scattered = home + drift + dir * (t - 0.5) * len;
    /* contact only needs a short refocus, so its fragments start close to home */
    scattered = mix(target + drift * 0.6 + dir * len * 0.3, scattered, uScatter);
    pos = mix(target, scattered, loose);
    vec2 arm = pos - uCenter;
    pos += vec2(-arm.y, arm.x) * sin(e * 3.14159) * 0.16 * uScatter;
    tangent = mix(tangent, dir * len * dt, loose);
  }

  float u = a / TAU;
  vec2 q = tilt((target - uCenter - gazeShift()) / uRadius, 1.0);
  float clump = noiseAt(aStrand.x / TAU * 9.0, s * 0.55).g;
  float fine = noiseAt(aStrand.x / TAU * 31.0, s * 1.6 + 0.3).r;
  float crypt = hole.x;

  float width;
  float alpha;
  float light;
  float reach = (noiseAt(aStrand.x / TAU * 19.0, 0.53).r - 0.5) * 0.20 + (aRand.x - 0.5) * 0.08;
  vec3 tint = pigment(a, s, reach);
  /* a third of the fibres near the boundary turn from amber to teal along their own length */
  if (kind > 0.5 && kind < 3.5 && hash(id * 9.17) < 0.34) {
    float border = 1.0 - smoothstep(0.08, 0.2, abs(mix(aStrand.y, aStrand.z, 0.5) - collarette(a) - 0.06));
    if (kind > 2.5) border = 1.0;
    vec3 blend = mix(vec3(0.70, 0.43, 0.14), vec3(0.055, 0.415, 0.494), smoothstep(0.1, 0.9, t));
    tint = mix(tint, blend, border * 0.85);
  }

  if (kind < 0.5) {
    width = 0.014 + aRand.y * 0.017;
    alpha = 0.60;
    light = 0.30 + aRand.z * 0.42;
    crypt *= 0.95;
  } else if (kind < 1.5) {
    width = 0.0055 + aRand.y * 0.0070;
    alpha = 0.78;
    light = 0.54 + aRand.z * 0.62;
  } else if (kind < 2.5) {
    width = 0.0026 + aRand.y * 0.0034;
    alpha = 0.88;
    light = 0.74 + aRand.z * aRand.z * 0.86;
    /* a few pale collagen strands catch the light */
    if (aRand.w > 0.66) tint = mix(tint, vec3(0.84, 0.91, 0.86), (0.25 + 0.45 * smoothstep(0.25, 0.6, s)) * (1.0 - smoothstep(0.66, 0.86, s)));
  } else if (kind < 3.5) {
    width = 0.0034 + aRand.z * 0.0056;
    alpha = 0.66 * (1.0 - 0.35 * smoothstep(0.0, 0.6, uTravel));
    light = 0.62 + aRand.x * 0.70;
    tint = mix(tint, vec3(0.72, 0.60, 0.40), 0.20);
    crypt = 0.0;
  } else {
    width = 0.0030 + aRand.y * 0.0040;
    alpha = 0.72;
    light = 0.55 + aRand.z * 0.85;
    crypt = 0.0;
  }

  light *= 0.42 + clump * 0.78 + fine * 0.44;
  alpha *= 1.0 - crypt * 0.96;
  alpha *= 0.35 + 0.65 * smoothstep(0.28, 0.52, noiseAt(aStrand.x / TAU * 14.0, s * 2.6 + aRand.x).b);
  float rim = (noiseAt(aStrand.x / TAU * 7.0, 0.44).g - 0.5) * 0.035;
  alpha *= 1.0 - smoothstep(0.935 + rim, 1.02 + rim * 0.4, s);
  float ring = collarette(a);
  light *= 1.0 + exp(-pow((s - ring) / 0.045, 2.0)) * 0.24 - exp(-pow((s - ring - 0.08) / 0.045, 2.0)) * 0.35;
  light *= 1.0 - smoothstep(0.76, 1.0, s) * 0.62;
  light *= 1.0 + exp(-pow((s - uRipple * 1.7) / 0.11, 2.0)) * exp(-uRipple * 2.6) * 0.5;

  vec3 settled = tint * light * lighting(q);

  /* fibres that reach the limbus keep their width, so they merge instead of ending as hairs */
  float tip = max(1.0 - smoothstep(0.62, 1.0, t), smoothstep(0.93, 1.0, aStrand.z) * step(kind, 2.5));
  float taper = smoothstep(0.0, 0.22, t) * tip;
  float settledWidth = width * (0.28 + 0.72 * taper) * uRadius * uWidthScale;

  float pick = hash(id * 5.3);
  vec3 noiseTint = pick > 0.9 ? vec3(0.91, 0.59, 0.18) : (pick > 0.5 ? vec3(0.42, 0.77, 0.83) : vec3(0.55, 0.62, 0.64));
  float noiseAlpha = (0.20 + 0.40 * hash(id * 7.9)) * uScatter + (1.0 - uScatter) * alpha * 0.55;

  float focus = smoothstep(0.25, 1.0, e);
  vec3 color = mix(noiseTint, settled, focus);
  float opacity = mix(noiseAlpha, alpha, focus);
  float w = mix(1.15 * uDpr, settledWidth, focus);

  /* hairlines below a pixel shimmer: keep them a pixel wide and fade them instead */
  float minW = 1.1 * uDpr;
  if (w < minW) {
    opacity *= max(w / minW, 0.3);
    w = minW;
  }

  vec2 normal = normalize(vec2(-tangent.y, tangent.x) + vec2(1e-5, 0.0));
  vec2 p = pos + normal * side * (w * 0.5 + 0.5);
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);

  /* one flank of each fibre faces the window */
  float facing = dot(normal * side, vec2(-0.55, -0.83));
  vColor = vec4(mix(GROUND, color * (1.0 + facing * 0.30 * focus), uDim), opacity);
  vSide = side;
}
`;

const STRAND_FRAGMENT = /* glsl */ `#version 300 es
precision mediump float;
in vec4 vColor;
in float vSide;
out vec4 outColor;

void main() {
  float edge = 1.0 - smoothstep(0.25, 1.0, abs(vSide));
  float a = vColor.a * edge;
  outColor = vec4(vColor.rgb * a, a);
}
`;

const CORNEA_FRAGMENT = COMMON + DITHER + /* glsl */ `
uniform float uDisc;
out vec4 outColor;

/* premultiplied "over" */
void over(inout vec4 acc, vec3 color, float a) {
  acc = vec4(color * a, a) + acc * (1.0 - a);
}

float windowPane(vec2 p, vec2 half_, float soft) {
  /* bowed by the curve of the cornea */
  p.y += p.x * p.x * 0.9;
  p.x += p.y * p.y * 0.7 + p.y * 0.16;
  vec2 d = abs(p) - half_ + 0.04;
  float box = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.04;
  return 1.0 - smoothstep(-soft, soft, box);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec4 acc = vec4(0.0);

  if (uTravel < 1.0) {
    vec2 q = tilt((px - uCenter - gazeShift()) / uRadius, 1.0);
    float r = length(q);
    float a = atan(q.y, q.x);
    float aa = 1.5 / uRadius;
    float focus = smoothstep(0.5, 1.9, uIntro);
    float pe = pupilEdge(a);

    if (r < 1.25) {
      /* limbal ring: a soft dark rim where the iris slides under the white */
      float wobble = (noiseAt(a / TAU * 3.0, 0.71).g - 0.5) * 0.012;
      float inner = smoothstep(0.885, 1.005, r + wobble);
      float outer = 1.0 - smoothstep(1.008, 1.045, r + wobble);
      over(acc, mix(GROUND, vec3(0.018, 0.085, 0.108), 0.55), inner * outer * 0.80 * focus);

      /* shadow of the brow and upper lid */
      float brow = (1.0 - smoothstep(-0.95, -0.12, q.y + q.x * q.x * 0.22)) * (1.0 - smoothstep(0.98, 1.2, r));
      over(acc, GROUND, brow * 0.55 * focus);

      /* pigment ruff: the crinkled brown frill on the pupil margin */
      float crinkle = noiseAt(a / TAU * 23.0, 0.47).a;
      float ruff = exp(-pow((r - pe - 0.006) / (0.010 + crinkle * 0.022), 2.0));
      over(acc, mix(vec3(0.10, 0.045, 0.012), vec3(0.34, 0.17, 0.05), crinkle) * uDim, ruff * 0.85 * focus);

      float edge = pe - 0.004 + (crinkle - 0.5) * 0.016;
      float pupil = 1.0 - smoothstep(edge - aa - 0.008, edge + aa + 0.008, r);
      over(acc, GROUND, pupil * focus);
    }

    /* reflections sit on the cornea, in front of the iris, so they move against the gaze */
    float gloss = focus * (1.0 - smoothstep(0.0, 0.6, uTravel)) * uDim * uDim;
    vec2 w = q + uGaze * 0.11 - vec2(-0.215, -0.205);
    float c = cos(-0.42);
    float sn = sin(-0.42);
    w = mat2(c, -sn, sn, c) * w;
    float pane = windowPane(w, vec2(0.105, 0.14), 0.026);
    /* one glazing bar, off centre: a cross would read as a logo */
    float mullion = smoothstep(0.002, 0.020, abs(w.x + w.y * 0.22 - 0.022));
    float fall = mix(1.0, 0.42, smoothstep(-0.14, 0.14, w.y));
    float shine = pane * mix(0.68, 1.0, mullion) * fall * 0.33 + windowPane(w, vec2(0.14, 0.17), 0.12) * 0.05;

    vec2 g = q + uGaze * 0.07 - vec2(0.33, 0.29);
    shine += exp(-dot(g, g) * 900.0) * 0.22 + exp(-dot(g, g) * 90.0) * 0.035;

    vec3 light = vec3(0.86, 0.93, 0.95) * shine;
    acc.rgb += light * gloss;
  }

  if (acc.a > 0.002 && uTravel < 1.0) {
    acc.rgb = max(acc.rgb + dither() * (1.0 - smoothstep(0.75, 1.0, uTravel)), 0.0);
  }

  if (uDisc > 0.0) {
    float d = length(px - uRes * 0.5);
    float soft = 1.5 * uDpr + uDisc * 0.007;
    float cover = 1.0 - smoothstep(uDisc - soft, uDisc + soft, d);
    /* refraction at the rim: a cool fringe outside, a shaded lip inside */
    float fade = 1.0 - smoothstep(0.55, 1.0, uDisc / length(uRes * 0.5));
    float outer = exp(-pow((d - uDisc - soft * 3.0) / (soft * 3.5), 2.0));
    over(acc, vec3(0.10, 0.30, 0.36), outer * 0.55 * fade);
    float lip = smoothstep(uDisc - soft * 3.0 - uDisc * 0.09, uDisc, d);
    vec3 disc = mix(SCLERA, vec3(0.70, 0.80, 0.81), lip * lip * lip * fade);
    /* a hairline of split light where the edge bends it */
    disc = mix(disc, vec3(0.55, 0.82, 0.87), exp(-pow((d - uDisc + soft * 1.6) / soft, 2.0)) * 0.55 * fade);
    over(acc, disc, cover);
  }

  outColor = acc;
}
`;

/** @param {number} v */
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** @param {number} a @param {number} b @param {number} t */
const lerp = (a, b, t) => a + (b - a) * t;

/** @param {number} edge0 @param {number} edge1 @param {number} v */
const smooth = (edge0, edge1, v) => {
  const t = clamp01((v - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

/** Seeded so every visitor meets the same eye. @param {number} seed */
const randomFrom = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Tileable fractal value noise, one frequency per channel. Baking it once keeps the shaders cheap.
 * @param {number} size
 */
const buildNoise = (size) => {
  const random = randomFrom(90210);
  const data = new Uint8Array(size * size * 4);
  const bases = [4, 7, 11, 16];
  bases.forEach((base, channel) => {
    const field = new Float32Array(size * size);
    let amplitude = 1;
    let total = 0;
    for (let octave = 0; octave < 3; octave += 1) {
      const cells = base << octave;
      const lattice = new Float32Array(cells * cells);
      for (let i = 0; i < lattice.length; i += 1) lattice[i] = random();
      for (let y = 0; y < size; y += 1) {
        const gy = (y / size) * cells;
        const y0 = Math.floor(gy);
        const y1 = (y0 + 1) % cells;
        const fy = smooth(0, 1, gy - y0);
        for (let x = 0; x < size; x += 1) {
          const gx = (x / size) * cells;
          const x0 = Math.floor(gx);
          const x1 = (x0 + 1) % cells;
          const fx = smooth(0, 1, gx - x0);
          const top = lerp(lattice[y0 * cells + x0], lattice[y0 * cells + x1], fx);
          const bottom = lerp(lattice[y1 * cells + x0], lattice[y1 * cells + x1], fx);
          field[y * size + x] += lerp(top, bottom, fy) * amplitude;
        }
      }
      total += amplitude;
      amplitude *= 0.5;
    }
    for (let i = 0; i < field.length; i += 1) {
      /* stretch the contrast that averaging octaves takes away */
      data[i * 4 + channel] = Math.round(clamp01((field[i] / total - 0.5) * 1.5 + 0.5) * 255);
    }
  });
  return data;
};

/** Instances are written back to front, so plain alpha blending layers them. @param {number} count */
const buildStrands = (count) => {
  const random = randomFrom(1977);
  const layers = [
    { kind: 0, share: 0.2 },
    { kind: 1, share: 0.34 },
    { kind: 4, share: 0.1 },
    { kind: 3, share: 0.11 },
    { kind: 2, share: 0.25 },
  ];
  const data = new Float32Array(count * 8);
  let index = 0;
  layers.forEach((layer, layerIndex) => {
    const isLast = layerIndex === layers.length - 1;
    const amount = isLast ? count - index : Math.round(count * layer.share);
    for (let i = 0; i < amount; i += 1) {
      const angle = ((i + random() * 1.8 - 0.9) / amount) * Math.PI * 2;
      let start = 0;
      let end = 1;
      if (layer.kind === 0) {
        start = random() < 0.4 ? random() * 0.1 : 0.2 + random() * 0.45;
        end = start + 0.28 + random() * 0.45;
      }
      if (layer.kind === 1) {
        start = random() < 0.45 ? 0.22 + random() * 0.14 : 0.3 + random() * 0.55;
        end = start + 0.14 + random() * 0.4;
      }
      if (layer.kind === 2) {
        start = random() < 0.35 ? 0.24 + random() * 0.14 : 0.26 + random() * 0.6;
        end = start + 0.08 + random() * 0.3;
      }
      if (layer.kind === 4) {
        start = random() * 0.07;
        end = 0.17 + random() * 0.2;
      }
      /* most outer fibres run all the way to the limbus, so the iris has one clean edge */
      if (layer.kind <= 2 && end > 0.66 && random() < 0.85) end = 1.02;
      data.set(
        [angle, start, Math.min(end, 1.02), layer.kind, random(), random(), random(), random()],
        index * 8,
      );
      index += 1;
    }
  });
  return data;
};

/** @param {WebGL2RenderingContext} gl @param {number} type @param {string} source */
const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
};

/** @param {WebGL2RenderingContext} gl @param {string} vertex @param {string} fragment */
const link = (gl, vertex, fragment) => {
  const program = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, vertex);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  if (!program || !vs || !fs) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
};

/**
 * @param {WebGL2RenderingContext} gl
 * @param {number} strandCount
 * @returns {Programs | null}
 */
const createResources = (gl, strandCount) => {
  const ground = link(gl, FULLSCREEN_VERTEX, GROUND_FRAGMENT);
  const strand = link(gl, STRAND_VERTEX, STRAND_FRAGMENT);
  const cornea = link(gl, FULLSCREEN_VERTEX, CORNEA_FRAGMENT);
  const strandVao = gl.createVertexArray();
  const emptyVao = gl.createVertexArray();
  const strandBuffer = gl.createBuffer();
  const noise = gl.createTexture();
  if (!ground || !strand || !cornea || !strandVao || !emptyVao || !strandBuffer || !noise) return null;

  gl.bindVertexArray(strandVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, strandBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, buildStrands(strandCount), gl.STATIC_DRAW);
  for (let location = 0; location < 2; location += 1) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 32, location * 16);
    gl.vertexAttribDivisor(location, 1);
  }
  gl.bindVertexArray(null);

  gl.bindTexture(gl.TEXTURE_2D, noise);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildNoise(256));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const uniforms = [ground, strand, cornea].map((program) =>
    Object.fromEntries(UNIFORM_NAMES.map((name) => [name, gl.getUniformLocation(program, name)])),
  );
  return { ground, strand, cornea, uniforms, strandVao, emptyVao, strandBuffer, noise };
};

const STILL = TUNE.ladder.length;
/* the quality the last iris got down to, so the next one does not have to find out again */
let rememberedLevel = 0;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {IrisOptions} [options]
 * @returns {IrisHandle | null} null when WebGL2 is unavailable.
 */
function createIris(canvas, options = {}) {
  const isContact = options.mode === 'contact';
  const reducedMotion = options.reducedMotion === true;
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const isSmall = window.matchMedia('(pointer: coarse), (max-width: 720px)').matches;
  const fullCount = isSmall ? TUNE.strandsSmall : TUNE.strandsLarge;
  let level = rememberedLevel;
  const stepAt = (value) => TUNE.ladder[Math.min(value, STILL - 1)];
  let strandCount = Math.round(fullCount * stepAt(level).share);
  let resources = createResources(gl, strandCount);
  if (!resources) return null;

  /* canvas metrics, in device pixels */
  let width = 1;
  let height = 1;
  let dpr = 1;
  let renderScale = stepAt(level).scale;

  let progress = 0;
  let frame = 0;
  let lastStamp = 0;
  let time = 0;
  let intro = reducedMotion ? 10 : 0;
  let onScreen = !isContact;
  let lost = false;
  let lostTimer = 0;
  let destroyed = false;
  let holdDrawn = false;
  /* frame-rate meters, and what has already been tried */
  const meter = { slow: 0, slowTime: 0, sluggish: 0, stuck: 0, stuckTime: 0, fast: 0 };
  let quietUntil = performance.now() + 2000;
  let still = level === STILL;
  let climbed = false;
  let locked = false;
  let retried = false;
  let retryTimer = 0;
  let seen = false;
  if (still) intro = 10;
  let lastFrameAt = performance.now();
  let watchdog = 0;
  let progressTimer = 0;
  let stillTimer = 0;

  let exciteTarget = 0;
  let excite = 0;
  let spring = 0;
  let springVelocity = 0;
  let rippleAge = 10;

  let gazeX = 0;
  let gazeY = 0;
  let gazeVX = 0;
  let gazeVY = 0;
  let targetX = 0;
  let targetY = 0;
  let saccadeX = 0;
  let saccadeY = 0;
  let pointerIdle = 10;
  let saccadeWait = 1.5;

  const isHeldBlack = () => !isContact && progress >= TUNE.coverAt && progress <= TUNE.discFrom;

  /* reused every frame so drawing allocates nothing */
  const view = { centreX: 0, centreY: 0, radius: 1, pupil: TUNE.pupilRest, calm: 1, travel: 0 };

  /**
   * Binds a program and the uniforms every pass shares.
   * @param {number} pass
   * @param {WebGLProgram} program
   */
  const bindPass = (pass, program) => {
    const u = resources?.uniforms[pass];
    if (!u) return null;
    gl.useProgram(program);
    gl.uniform2f(u.uRes, width, height);
    gl.uniform2f(u.uCenter, view.centreX, view.centreY);
    gl.uniform1f(u.uRadius, view.radius);
    gl.uniform1f(u.uPupil, view.pupil);
    gl.uniform2f(u.uGaze, gazeX * view.calm, gazeY * view.calm);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uIntro, intro);
    gl.uniform1f(u.uRipple, rippleAge);
    gl.uniform1f(u.uDim, isContact ? TUNE.contactDim : 1);
    gl.uniform1f(u.uDpr, dpr);
    gl.uniform1f(u.uTravel, view.travel);
    gl.uniform1f(u.uRest, TUNE.pupilRest);
    gl.uniform1i(u.uNoise, 0);
    return u;
  };

  const draw = () => {
    if (lost || destroyed || !resources) return;
    const portrait = height > width;
    const minSide = Math.min(width, height);
    const layout = isContact
      ? portrait ? TUNE.contactPortrait : TUNE.contactLandscape
      : portrait ? TUNE.heroPortrait : TUNE.heroLandscape;

    let centreX = width * layout.x;
    let centreY = height * layout.y;
    let radius = (!isContact && portrait ? width : minSide) * layout.radius;
    const restRadius = radius;

    const travel = isContact ? 0 : clamp01(progress / TUNE.coverAt);
    const eased = smooth(0, 1, travel);
    const hippus = reducedMotion ? 0 : Math.sin(time * 1.13) * 0.006 + Math.sin(time * 2.31 + 1.7) * 0.004
      + Math.sin(time * 0.47 + 4) * 0.008;
    let pupil = TUNE.pupilRest + hippus + excite * TUNE.pupilExcite + spring;
    pupil = lerp(pupil, TUNE.pupilTravel, eased);

    if (!isContact) {
      centreX = lerp(centreX, width * 0.5, eased);
      centreY = lerp(centreY, height * 0.5, eased);
      /* exponential zoom reads as flying forward at a steady speed; 0.93 allows for the uneven margin */
      const coverRadius = (Math.hypot(width, height) * 0.5 * 1.04) / (TUNE.pupilTravel * 0.93);
      radius *= Math.pow(coverRadius / radius, Math.pow(travel, 1.7));
    }

    let disc = 0;
    if (!isContact && progress > TUNE.discFrom) {
      const open = clamp01((progress - TUNE.discFrom) / (TUNE.discTo - TUNE.discFrom));
      const reach = Math.hypot(width, height) * 0.5 * 1.1 + 8 * dpr;
      disc = reach * Math.pow(open, 1.7);
    }

    gl.viewport(0, 0, width, height);
    gl.clearColor(10 / 255, 13 / 255, 15 / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DITHER);

    const passedThrough = travel >= 1;
    if (passedThrough && disc <= 0) return;

    view.centreX = centreX;
    view.centreY = centreY;
    view.radius = radius;
    view.pupil = pupil;
    view.calm = 1 - eased;
    view.travel = passedThrough ? 1 : travel;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, resources.noise);
    gl.bindVertexArray(resources.emptyVao);

    if (!passedThrough) {
      gl.disable(gl.BLEND);
      bindPass(0, resources.ground);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    if (!passedThrough) {
      const u = bindPass(1, resources.strand);
      if (u) {
        gl.uniform1f(u.uScatter, isContact ? 0.07 : 1);
        /* fibres thicken more slowly than the eye grows, so they stay fine as we fly in */
        gl.uniform1f(u.uWidthScale, Math.pow(restRadius / radius, 0.16) * (isSmall ? 1.3 : 1));
        gl.uniform1f(u.uSegments, TUNE.segments);
        gl.bindVertexArray(resources.strandVao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (TUNE.segments + 1) * 2, strandCount);
        gl.bindVertexArray(resources.emptyVao);
      }
    }

    const u = bindPass(2, resources.cornea);
    if (u) {
      gl.uniform1f(u.uDisc, disc);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindVertexArray(null);
  };

  /** @param {number} dt */
  const simulate = (dt) => {
    time += dt;
    rippleAge = Math.min(rippleAge + dt, 10);
    excite += (exciteTarget - excite) * (1 - Math.exp(-dt * 6));

    springVelocity += (-90 * spring - 11 * springVelocity) * dt;
    spring += springVelocity * dt;

    pointerIdle += dt;
    saccadeWait -= dt;
    if (saccadeWait <= 0) {
      saccadeWait = 0.7 + Math.random() * 2.2;
      const reach = pointerIdle > 2.5 ? 0.16 : 0.025;
      saccadeX = (Math.random() - 0.5) * reach * 2;
      saccadeY = (Math.random() - 0.5) * reach;
    }
    const stiffness = pointerIdle > 2.5 ? TUNE.saccadeStiffness : TUNE.gazeStiffness;
    const damping = 2 * Math.sqrt(stiffness);
    const wantX = (pointerIdle > 2.5 ? targetX * 0.35 : targetX) + saccadeX;
    const wantY = (pointerIdle > 2.5 ? targetY * 0.35 : targetY) + saccadeY;
    /* sub-steps keep the stiff saccade spring stable on slow frames */
    const steps = Math.ceil(dt / 0.008);
    const step = dt / Math.max(steps, 1);
    for (let i = 0; i < steps; i += 1) {
      gazeVX += ((wantX - gazeX) * stiffness - gazeVX * damping) * step;
      gazeVY += ((wantY - gazeY) * stiffness - gazeVY * damping) * step;
      gazeX += gazeVX * step;
      gazeY += gazeVY * step;
    }
  };

  const shouldRun = () =>
    !destroyed && !lost && !still && !reducedMotion && onScreen && !document.hidden && !(isHeldBlack() && holdDrawn);

  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastStamp = 0;
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, TUNE.maxDpr) * renderScale;
    const nextWidth = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const nextHeight = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    canvas.width = width;
    canvas.height = height;
    holdDrawn = false;
  };

  /** Jumps to the finished eye and draws it at once, without waiting for a frame. */
  const settle = () => {
    intro = 10;
    draw();
  };

  const inView = () => {
    const box = canvas.getBoundingClientRect();
    return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
  };

  /* A visible page can still be given no frames (covered window, embedded pane). */
  const armWatchdog = () => {
    if (watchdog || reducedMotion || intro >= TUNE.introSeconds) return;
    watchdog = window.setTimeout(() => {
      watchdog = 0;
      if (destroyed || lost || document.hidden || !inView()) return;
      if (performance.now() - lastFrameAt < TUNE.stallMs) {
        armWatchdog();
        return;
      }
      /* a long main-thread task delays the timer and the frame alike: let the frame land */
      const last = lastFrameAt;
      watchdog = window.setTimeout(() => {
        watchdog = 0;
        if (lastFrameAt === last) settle();
        else armWatchdog();
      }, 100);
    }, TUNE.stallMs);
  };

  const clearMeters = () => {
    meter.slow = 0;
    meter.slowTime = 0;
    meter.sluggish = 0;
    meter.stuck = 0;
    meter.stuckTime = 0;
    meter.fast = 0;
  };

  /** @param {number} next */
  const setLevel = (next) => {
    level = next;
    rememberedLevel = next;
    clearMeters();
    renderScale = stepAt(next).scale;
    const count = Math.round(fullCount * stepAt(next).share);
    if (count !== strandCount && resources) {
      strandCount = count;
      gl.bindBuffer(gl.ARRAY_BUFFER, resources.strandBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, buildStrands(strandCount), gl.STATIC_DRAW);
    }
    still = next === STILL;
    if (still) {
      intro = 10;
      gazeX = 0;
      gazeY = 0;
      spring = 0;
      excite = 0;
      rippleAge = 10;
      if (!retried) retryTimer = window.setTimeout(retry, 10000);
    }
    resize();
  };

  /** A still eye gets one more chance to move. */
  const retry = () => {
    if (!still || retried || destroyed || lost || document.hidden || !inView()) return;
    retried = true;
    window.clearTimeout(retryTimer);
    setLevel(STILL - 1);
    quietUntil = performance.now() + 500;
    wake();
  };

  /** @param {number} next */
  const stepDown = (next) => {
    /* having climbed and fallen again, stay down rather than swing back and forth */
    if (climbed) locked = true;
    setLevel(Math.min(next, STILL));
  };

  /**
   * One quality controller, fed the real time each frame took.
   * @param {number} elapsed
   */
  const judge = (elapsed) => {
    /* long gaps one after another while visible are the GPU; a single one is a stall */
    if (elapsed > 0.5) {
      meter.stuck += 1;
      meter.stuckTime += elapsed;
      if (meter.stuck >= 3 && meter.stuckTime > 1.5) stepDown(STILL);
      return;
    }
    meter.stuck = 0;
    meter.stuckTime = 0;
    /* loading is busy for everyone */
    if (performance.now() < quietUntil) return;

    if (elapsed > 0.06) {
      meter.fast = 0;
      meter.slow += 1;
      meter.slowTime += elapsed;
      if (meter.slow >= 3 && meter.slowTime >= 0.3) stepDown(level + (meter.slowTime / meter.slow > 0.12 ? 2 : 1));
      return;
    }
    if (meter.slow > 0) {
      meter.slow -= 1;
      meter.slowTime *= meter.slow / (meter.slow + 1);
    }
    /* merely sluggish: give up resolution only */
    if (elapsed > 0.025) {
      meter.fast = 0;
      meter.sluggish += 1;
      if (meter.sluggish > 45 && level < 2) stepDown(level + 1);
      return;
    }
    meter.sluggish = Math.max(0, meter.sluggish - 2);
    meter.fast += elapsed;
    if (meter.fast < 5 || level === 0 || locked) return;
    climbed = true;
    setLevel(level - 1);
  };

  /** @param {number} stamp */
  const tick = (stamp) => {
    frame = 0;
    lastFrameAt = performance.now();
    /* the first frame after a pause has no real duration */
    const measured = lastStamp > 0;
    const elapsed = measured ? (stamp - lastStamp) / 1000 : 1 / 60;
    lastStamp = stamp;
    simulate(Math.min(Math.max(elapsed, 0), 0.05));
    /* the intro keeps real time at any frame rate; contact's is the same motion, compressed */
    const pace = isContact ? TUNE.introSeconds / TUNE.contactFocusSeconds : 1;
    intro += Math.min(Math.max(elapsed, 0), 1) * pace;
    if (measured) judge(elapsed);

    draw();
    holdDrawn = isHeldBlack();
    if (shouldRun()) frame = requestAnimationFrame(tick);
    else lastStamp = 0;
  };

  const wake = () => {
    if (destroyed || lost) return;
    if (reducedMotion) {
      draw();
      return;
    }
    /* a still eye redraws only when something moved it, and not on every event */
    if (still) {
      if (stillTimer) return;
      stillTimer = window.setTimeout(() => {
        stillTimer = 0;
        draw();
      }, 120);
      return;
    }
    if (!shouldRun()) return;
    armWatchdog();
    if (frame) return;
    lastFrameAt = performance.now();
    frame = requestAnimationFrame(tick);
  };

  /** @param {PointerEvent} event */
  const onPointerMove = (event) => {
    if (!onScreen) return;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dx = event.clientX - box.left - box.width * 0.5;
    const dy = event.clientY - box.top - box.height * 0.5;
    const portrait = box.height > box.width;
    const layout = isContact
      ? portrait ? TUNE.contactPortrait : TUNE.contactLandscape
      : portrait ? TUNE.heroPortrait : TUNE.heroLandscape;
    /* look from where the iris sits, not from the middle of the canvas */
    const offsetX = dx - (layout.x - 0.5) * box.width;
    const offsetY = dy - (layout.y - 0.5) * box.height;
    const reach = Math.max(box.width, box.height) * 0.55;
    targetX = Math.max(-1, Math.min(1, offsetX / reach));
    targetY = Math.max(-1, Math.min(1, offsetY / reach));
    pointerIdle = 0;
  };

  const pulse = () => {
    if (destroyed || reducedMotion || still) return;
    springVelocity -= 1.5;
    rippleAge = 0;
    wake();
  };

  /* a hidden page may be refused its context for a while: only count time on screen */
  const awaitRestore = () => {
    window.clearTimeout(lostTimer);
    if (!lost || document.hidden) return;
    lostTimer = window.setTimeout(() => options.onLost?.(), 3000);
  };

  const onVisibility = () => {
    if (document.hidden) {
      stop();
      window.clearTimeout(lostTimer);
      return;
    }
    if (lost) {
      awaitRestore();
      return;
    }
    retry();
    wake();
  };

  /** @param {Event} event */
  const onContextLost = (event) => {
    event.preventDefault();
    lost = true;
    stop();
    awaitRestore();
  };

  const onContextRestored = () => {
    window.clearTimeout(lostTimer);
    resources = createResources(gl, strandCount);
    lost = !resources;
    if (lost) {
      options.onLost?.();
      return;
    }
    holdDrawn = false;
    draw();
    wake();
  };

  const resizeObserver = new ResizeObserver(() => {
    resize();
    /* resizing clears the canvas, so repaint in the same frame */
    draw();
    wake();
  });

  const intersectionObserver = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    if (!onScreen) {
      stop();
      return;
    }
    holdDrawn = false;
    if (seen) retry();
    seen = true;
    wake();
  });

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  if (!isContact) canvas.addEventListener('click', pulse);
  resizeObserver.observe(canvas);
  intersectionObserver.observe(canvas);

  resize();
  draw();
  wake();
  if (still) retryTimer = window.setTimeout(retry, 10000);

  return {
    setProgress(value) {
      const next = clamp01(Number.isFinite(value) ? value : 0);
      if (next === progress) return;
      progress = next;
      holdDrawn = false;
      wake();
      if (progressTimer || reducedMotion || still) return;
      /* if the frame just asked for never comes, the scroll position is still honoured */
      progressTimer = window.setTimeout(() => {
        progressTimer = 0;
        if (performance.now() - lastFrameAt >= 250) draw();
      }, 250);
    },
    setExcite(amount) {
      exciteTarget = clamp01(Number.isFinite(amount) ? amount : 0);
      if (reducedMotion || still) return;
      wake();
    },
    pulse,
    destroy() {
      if (destroyed) return;
      stop();
      window.clearTimeout(lostTimer);
      window.clearTimeout(watchdog);
      window.clearTimeout(progressTimer);
      window.clearTimeout(stillTimer);
      window.clearTimeout(retryTimer);
      destroyed = true;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      canvas.removeEventListener('click', pulse);
      if (!resources) return;
      gl.deleteProgram(resources.ground);
      gl.deleteProgram(resources.strand);
      gl.deleteProgram(resources.cornea);
      gl.deleteVertexArray(resources.strandVao);
      gl.deleteVertexArray(resources.emptyVao);
      gl.deleteBuffer(resources.strandBuffer);
      gl.deleteTexture(resources.noise);
      resources = null;
    },
  };
}

window.ShivamIris = { createIris };
})();
