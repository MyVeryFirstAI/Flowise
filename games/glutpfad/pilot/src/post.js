// The picture chain of the realistic look. installPost(renderer) lends its own chain to the game's renderer while that look is
// shown and gives the old one back untouched. Which parts run is read from FEATURES (tier.js):
//   scene (colour + "how much of this is ambient, sun, motion" + depth) → half-size depth → ambient occlusion and contact
//   shadows → haze and light shafts → everything laid together → temporal smoothing → depth of field (close-ups) → bloom →
//   tone curve and grading from a table computed here.
// post.depth: distance from the camera in metres (red channel, half size) of the last picture's solid things, for soft
// particles and the like; null while there is none. post.params: strengths that may be tuned.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { feature } from './tier.js';
import { createLight } from './light.js';
import { U as WORLD } from './worldMaterials.js';

const VERT = /* glsl */`
in vec3 position; out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const TOP = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
in vec2 vUv; layout(location = 0) out vec4 o;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
/** Distances are kept on a logarithmic scale in two bytes: fine nearby, coarse far away. */
const PACK = /* glsl */`
vec2 packZ(float z) { float v = clamp(log2(1.0 + z) / 9.3, 0.0, 0.99999) * 255.0; return vec2(floor(v) / 255.0, fract(v)); }
float openZ(vec2 p) { return exp2((p.x * 255.0 + p.y) / 255.0 * 9.3) - 1.0; }
`;
/** Place in the camera's space of a point on the screen at distance z. */
const PLACE = /* glsl */`
uniform vec4 uRay;
vec3 placeAt(vec2 uv, float z) { vec2 n = uv * 2.0 - 1.0; return vec3((n * uRay.xy + uRay.zw) * z, -z); }
`;

const FAR_FRAG = /* glsl */`${TOP}
uniform sampler2D tDepth; uniform vec3 uNF;
void main() { float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy) * 2, 0).r; o = vec4(d >= 0.99998 ? 500.0 : uNF.x / (uNF.y - d * uNF.z), 0.0, 0.0, 1.0); }`;

/** Ground-truth ambient occlusion (horizon search along two turned lines) and a short march towards the sun. */
const AO_FRAG = /* glsl */`${TOP}${PACK}${PLACE}
uniform sampler2D tFar; uniform vec2 uFull, uHalf; uniform vec4 uScale; uniform float uPhase; uniform vec3 uSun; uniform vec2 uOut;
float farAt(ivec2 p) { return texelFetch(tFar, clamp(p, ivec2(0), ivec2(uHalf) - 1), 0).r; }
vec3 spot(ivec2 p, float z) { return placeAt((vec2(p) * 2.0 + 0.5) / uFull, z); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float z = farAt(p);
  if (z > 160.0) { o = vec4(1.0, 1.0, packZ(z)); return; }
  vec3 P = spot(p, z);
  float zl = farAt(p + ivec2(-1, 0)), zr = farAt(p + ivec2(1, 0)), zd = farAt(p + ivec2(0, -1)), zu = farAt(p + ivec2(0, 1));
  vec3 dx = abs(zl - z) < abs(zr - z) ? P - spot(p + ivec2(-1, 0), zl) : spot(p + ivec2(1, 0), zr) - P;
  vec3 dy = abs(zd - z) < abs(zu - z) ? P - spot(p + ivec2(0, -1), zd) : spot(p + ivec2(0, 1), zu) - P;
  vec3 N = normalize(cross(dx, dy)), V = normalize(-P);
  float n1 = ign(gl_FragCoord.xy + uPhase * vec2(5.588238, 3.141)), n2 = fract(ign(gl_FragCoord.yx + 17.0) + uPhase * 0.618034);
  float R = uScale.y * (1.0 + z * 0.03), reach = clamp(R * uScale.x / z, 3.0, uScale.z), vis = 0.0;
  for (int s = 0; s < 2; s++) {
    float phi = (float(s) + n1) * 1.5707963;
    vec2 d = vec2(cos(phi), sin(phi));
    vec3 D = vec3(d, 0.0), O = D - dot(D, V) * V, axis = normalize(cross(D, V)), pn = N - axis * dot(N, axis);
    float len = length(pn) + 1e-5, cn = clamp(dot(pn, V) / len, -1.0, 1.0), n = sign(dot(O, pn)) * acos(cn);
    float sum = 0.0;
    for (int e = 0; e < 2; e++) {
      float side = e == 0 ? -1.0 : 1.0, low = cos(n + side * 1.5707963), c = low;
      for (int i = 0; i < 4; i++) {
        float t = (float(i) + n2) / 4.0; t = t * t * reach + 1.0 + float(i) * 0.35;
        ivec2 q = p + ivec2(round(d * side * t));
        vec3 v = spot(q, farAt(q)) - P;
        float l = length(v), w = clamp(1.0 - (l / R - 0.35) / 0.65, 0.0, 1.0);
        c = max(c, mix(low, dot(v, V) / max(l, 1e-4), w));
      }
      float h = n + clamp(side * acos(clamp(c, -1.0, 1.0)) - n, -1.5707963, 1.5707963);
      sum += (cn + 2.0 * h * sin(n) - cos(2.0 * h - n)) * 0.25;
    }
    vis += len * sum;
  }
  vis = clamp(vis * 0.5, 0.0, 1.0);
  // contact: a few steps towards the sun through what the picture shows
  float touch = 1.0;
  if (uOut.y > 0.0 && z < uOut.y && dot(N, uSun) > 0.0) {
    float len = min(0.42, 0.10 + z * 0.045), thick = 0.10 + z * 0.02;
    vec3 a = P + N * (0.004 + z * 0.0022);
    for (int i = 0; i < 8; i++) {
      vec3 q = a + uSun * len * (float(i) + n2 + 0.15) / 8.0;
      vec2 uv = ((q.xy / -q.z - uRay.zw) / uRay.xy) * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
      float zs = farAt(ivec2(uv * uHalf)), gap = -q.z - zs;
      if (gap > 0.006 + z * 0.0015 && gap < thick) { touch = (float(i) + n2) / 8.0 * 0.55; break; }
    }
    touch = mix(touch, 1.0, smoothstep(uOut.y * 0.7, uOut.y, z));
  }
  vis = mix(vis, 1.0, smoothstep(90.0, 150.0, z));
  o = vec4(pow(vis, uScale.w), touch, packZ(z));
}`;

/** Smooths over 5 × 5 without crossing edges in depth. */
const BLUR_FRAG = /* glsl */`${TOP}${PACK}
uniform sampler2D tSrc;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(tSrc, 0) - 1;
  vec4 c = texelFetch(tSrc, p, 0);
  float z = openZ(c.ba), W = 1.0; vec2 s = c.rg;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    if ((i == 0 && j == 0) || abs(i) + abs(j) > 3) continue;
    vec4 q = texelFetch(tSrc, clamp(p + ivec2(i, j), ivec2(0), top), 0);
    float w = exp(-float(i * i + j * j) * 0.22) * max(0.0, 1.0 - abs(openZ(q.ba) - z) / (0.03 + z * 0.035));
    s += q.rg * w; W += w;
  }
  o = vec4(s / W, c.ba);
}`;

/** Haze: marched through the sun's shadow maps at a quarter of the size, flames and windows by formula. */
const HAZE_FRAG = /* glsl */`${TOP}${PLACE}
uniform sampler2D tFar; uniform sampler2DShadow tSun; uniform mat4 uSunM[4]; uniform mat4 uCam; uniform vec3 uSunDir; uniform vec2 uFull; uniform float uPhase, uFloor, uShadowed;
uniform vec4 uAir; uniform vec4 uLamp[6]; uniform vec4 uLampC[6]; uniform int uLamps; uniform int uSteps;
float sunAt(vec3 w) {
  if (uShadowed < 0.5) return 1.0;
  for (int i = 1; i < 4; i++) {
    vec3 c = (uSunM[i] * vec4(w, 1.0)).xyz; vec2 e = abs(c.xy - 0.5);
    if (max(e.x, e.y) < 0.49) return textureLod(tSun, vec3((c.xy + vec2(float(i & 1), float(i >> 1))) * 0.5, c.z - 0.0008), 0.0);
  }
  return 1.0;
}
float air(float y) { return uAir.y * exp(-max(y - uFloor, 0.0) * uAir.z) + uAir.x; }
void main() {
  float z = texelFetch(tFar, ivec2(gl_FragCoord.xy) * 2, 0).r;
  vec3 v = placeAt((floor(gl_FragCoord.xy) * 4.0 + 0.5) / uFull, 1.0);
  float k = length(v), most = min(z, 95.0) * k;
  vec3 eye = uCam[3].xyz, dir = normalize(mat3(uCam) * v);
  float n = ign(gl_FragCoord.xy + uPhase * vec2(5.588238, 3.141)), sum = 0.0, thick = 0.0, from = 0.0;
  for (int i = 0; i < uSteps; i++) {
    float a = (float(i) + n) / float(uSteps), to = float(i + 1) / float(uSteps);
    float t = most * a * sqrt(a), end = most * to * sqrt(to), dt = end - from; from = end;
    vec3 w = eye + dir * t;
    float s = air(w.y) * dt;
    sum += s * sunAt(w) * exp(-thick); thick += s;
  }
  float cs = dot(dir, uSunDir), g = 0.62, phase = 0.045 + (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.0796;
  vec3 lamps = vec3(0.0);
  for (int i = 0; i < uLamps; i++) {
    vec3 q = uLamp[i].xyz - eye; float b = dot(q, dir), d2 = max(dot(q, q) - b * b, uLamp[i].w), d = sqrt(d2);
    float part = (atan((z * k - b) / d) + atan(b / d)) / d;
    lamps += uLampC[i].rgb * part * exp(-d2 * uLampC[i].w);
  }
  if (z > 400.0) { float own = mix(1.0, uAir.w, smoothstep(0.05, 0.20, dir.y)); sum *= own; thick *= own; }          // the sky was photographed through its own air, the painted hills below it were not
  o = vec4(sum * phase, min(thick, 4.0), luma(lamps), z);
}`;
const HAZE_BLUR = /* glsl */`${TOP}
uniform sampler2D tSrc;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(tSrc, 0) - 1; vec4 c = texelFetch(tSrc, p, 0); vec3 s = vec3(0.0); float W = 0.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec4 q = texelFetch(tSrc, clamp(p + ivec2(i, j), ivec2(0), top), 0);
    float w = exp(-float(i * i + j * j) * 0.16) * max(0.0, 1.0 - abs(q.a - c.a) / (0.5 + c.a * 0.12));
    s += q.rgb * w; W += w;
  }
  o = vec4(s / max(W, 1e-4), c.a);
}`;

/** Lays occlusion, contact shadows and haze over the scene; small pictures are brought up along the edges of the big depth. */
const LAY_FRAG = /* glsl */`${TOP}${PACK}
uniform sampler2D tScene, tExtra, tDepth, tAo, tHaze; uniform vec3 uNF, uSunCol, uLampCol, uSkyCol; uniform vec4 uMix, uFocus;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(tScene, p, 0).rgb;
  float d = texelFetch(tDepth, p, 0).r, z = d >= 0.99998 ? 500.0 : uNF.x / (uNF.y - d * uNF.z);
#ifdef WITH_AO
  vec4 x = texelFetch(tExtra, p, 0);
  if (x.z + x.w > 0.0) {
    ivec2 top = textureSize(tAo, 0) - 1; vec2 h = vec2(p) * 0.5; ivec2 b = p / 2; vec2 f = h - vec2(b); vec2 s = vec2(0.0); float W = 0.0;
    for (int i = 0; i < 4; i++) {
      ivec2 q = ivec2(i & 1, i >> 1); vec4 a = texelFetch(tAo, min(b + q, top), 0);
      float w = ((i & 1) == 1 ? f.x : 1.0 - f.x) * ((i >> 1) == 1 ? f.y : 1.0 - f.y);
      w = (w + 0.02) / (0.002 + abs(openZ(a.ba) - z) / z);
      s += a.rg * w; W += w;
    }
    s /= W;
    float l = max(luma(c), 1e-4), amb = min(x.z, l), sun = min(x.w, l - amb), a = mix(1.0, s.x, uMix.x);
    // light that bounces within a dark corner takes on the colour of the surface
    vec3 tint = c / l, dark = pow(vec3(a), 1.0 / (0.55 + 0.45 * clamp(tint, 0.4, 2.2)));
    c *= max(vec3(0.0), 1.0 - ((1.0 - dark) * amb + (1.0 - mix(1.0, s.y, uMix.y)) * sun) / l);
  }
#endif
#ifdef WITH_HAZE
  {
    ivec2 top = textureSize(tHaze, 0) - 1; vec2 h = vec2(p) * 0.25; ivec2 b = p / 4; vec2 f = h - vec2(b); vec3 s = vec3(0.0); float W = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 a = texelFetch(tHaze, min(b + ivec2(i & 1, i >> 1), top), 0);
      float w = ((i & 1) == 1 ? f.x : 1.0 - f.x) * ((i >> 1) == 1 ? f.y : 1.0 - f.y);
      w = (w + 0.01) / (0.02 + abs(a.a - z) / max(z, 1.0));
      s += a.rgb * w; W += w;
    }
    s /= W;
    float clear = exp(-s.y);
    c = c * clear + uSunCol * s.x + uSkyCol * (1.0 - clear) + uLampCol * s.z;
  }
#endif
  float blur = uFocus.x > 0.0 ? clamp(abs(z - uFocus.x) - uFocus.y, 0.0, 1e4) / z * uFocus.z : 0.0;
  o = vec4(min(c, vec3(60.0)), min(blur, 1.0));
}`;

/** Many pictures become one: each is shifted by a part of a pixel, the last ones are carried to where things are now. */
const TAA_FRAG = /* glsl */`${TOP}
uniform sampler2D tNow, tHist, tDepth, tExtra, tWas; uniform mat4 uBack, uNowVP, uPrevVP; uniform vec2 uSize, uJit; uniform float uShare;
vec3 squeeze(vec3 c) { return c / (1.0 + luma(c)); }
vec3 stretch(vec3 c) { return c / max(1.0 - luma(c), 1e-3); }
vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromY(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
/** Catmull-Rom in five reads: keeps the carried picture crisp. */
vec4 history(vec2 uv) {
  vec2 s = uv * uSize, c = floor(s - 0.5) + 0.5, f = s - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.0) / uSize, t3 = (c + 2.0) / uSize, t12 = (c + w2 / w12) / uSize;
  float a = w12.x * w0.y, b = w0.x * w12.y, m = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
  vec4 r = texture(tHist, vec2(t12.x, t0.y)) * a + texture(tHist, vec2(t0.x, t12.y)) * b + texture(tHist, t12) * m + texture(tHist, vec2(t3.x, t12.y)) * d + texture(tHist, vec2(t12.x, t3.y)) * e;
  return max(r / (a + b + m + d + e), 0.0);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), top = ivec2(uSize) - 1;
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(9.0), hi = vec3(-9.0); vec4 now = vec4(0.0); float W = 0.0, zn = 2.0; ivec2 near = p;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 q = clamp(p + ivec2(i, j), ivec2(0), top);
    vec4 t = texelFetch(tNow, q, 0); vec3 y = toY(squeeze(t.rgb));
    vec2 d = vec2(i, j) + uJit; float w = exp(-2.9 * dot(d, d));
    now += vec4(y, t.a) * w; W += w;
    m1 += y; m2 += y * y;
    lo = min(lo, y); hi = max(hi, y);
    if (i == 0 || j == 0) { float z = texelFetch(tDepth, q, 0).r; if (z < zn) { zn = z; near = q; } }
  }
  now /= W; m1 /= 9.0;
  vec3 dev = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  // where was this point in the last picture? (the nearest neighbour decides, so edges of moving things stay clean)
  vec2 uv = vUv; vec4 at = vec4(((vec2(near) + 0.5) / uSize) * 2.0 - 1.0, zn * 2.0 - 1.0, 1.0), w = uBack * at; w /= w.w;
  vec4 a = uNowVP * w, b = uPrevVP * w;
  vec2 own = texelFetch(tExtra, near, 0).xy, move = (b.xy / b.w - a.xy / a.w) * 0.5 + own, was = uv + move;
  float share = uShare, px = length(move * uSize);
  if (b.w <= 0.0 || was.x < 0.0 || was.y < 0.0 || was.x > 1.0 || was.y > 1.0) share = 1.0;
  if (share >= 1.0) { o = vec4(stretch(fromY(now.xyz)), now.a); return; }
  vec4 h = history(was); vec3 old = toY(squeeze(h.rgb));
  float wide = mix(1.75, 0.9, clamp(px / 12.0 + length(own * uSize) * 0.2, 0.0, 1.0));
  vec3 a0 = max(m1 - dev * wide, lo), a1 = min(m1 + dev * wide, hi), mid = (a0 + a1) * 0.5, ext = (a1 - a0) * 0.5 + 1e-4, off = old - mid, rel = abs(off / ext);
  float outside = max(rel.x, max(rel.y, rel.z));
  if (outside > 1.0) old = mid + off / outside;
  share = mix(share, 0.28, clamp(px / 30.0, 0.0, 1.0) * 0.6 + clamp((outside - 1.0) * 0.25, 0.0, 0.5));
  share = mix(share, 0.4, smoothstep(3.0, 18.0, length(own * uSize)));                 // a body in a blow: light and folds change too fast for old pictures
  // something nearer stood here a picture ago (a blade, an arm) and is gone: its trace must not linger
  ivec2 old2 = ivec2(was * uSize * 0.5), end2 = textureSize(tWas, 0) - 1; float zw = 1e4;
  for (int i = 0; i < 5; i++) zw = min(zw, texelFetch(tWas, clamp(old2 + (i == 4 ? ivec2(0) : ivec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1)), ivec2(0), end2), 0).r);
  share = mix(share, 0.7, smoothstep(0.0, 0.5, b.w * 0.96 - 0.25 - zw));
  o = vec4(stretch(fromY(mix(old, now.xyz, share))), mix(h.a, now.a, max(share, 0.12)));
}`;

/** Close-ups: what lies behind the face melts away. Blur (share of the largest circle) comes in alpha. */
const LENS_FRAG = /* glsl */`${TOP}
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uMost;
void main() {
  vec4 c = texture(tSrc, vUv); float r = max(c.a, texture(tSrc, vUv + uTexel * vec2(6.0, 4.0)).a * 0.6) * uMost; vec4 s = vec4(c.rgb, 1.0) * 0.6;
  float n = ign(gl_FragCoord.xy) * 6.2831853;
  if (r < 0.6) { o = vec4(c.rgb, c.a); return; }
  for (int i = 0; i < 26; i++) {
    float q = sqrt((float(i) + 0.5) / 26.0) * r, a = float(i) * 2.3999632 + n;
    vec4 t = texture(tSrc, vUv + vec2(cos(a), sin(a)) * q * uTexel);
    float w = smoothstep(q - 1.5, q + 1.5, t.a * uMost + 0.5) * (1.0 + min(luma(t.rgb), 6.0) * 0.35);          // sharp things in front do not smear, small lights open into discs
    s += vec4(t.rgb * w, w);
  }
  o = vec4(s.rgb / s.a, c.a);
}`;

const BRIGHT_FRAG = /* glsl */`${TOP}
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold, uKnee;
void main() {
  vec3 s = vec3(0.0); float W = 0.0;
  for (int i = 0; i < 4; i++) { vec3 c = texture(tSrc, vUv + uTexel * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb; float w = 1.0 / (1.0 + luma(c)); s += c * w; W += w; }
  s /= W;
  float b = max(s.r, max(s.g, s.b)), soft = clamp(b - uThreshold + uKnee, 0.0, 2.0 * uKnee); soft = soft * soft / (4.0 * uKnee + 1e-4);
  o = vec4(min(s * max(soft, b - uThreshold) / max(b, 1e-4), vec3(24.0)), 1.0);
}`;
const DOWN_FRAG = /* glsl */`${TOP}
uniform sampler2D tSrc; uniform vec2 uTexel;
void main() { vec3 c = texture(tSrc, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture(tSrc, vUv + uTexel * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb; o = vec4(c * 0.125, 1.0); }`;
const UP_FRAG = /* glsl */`${TOP}
uniform sampler2D tSrc, tBase; uniform vec2 uTexel; uniform float uMix;
void main() { vec3 w = vec3(0.0); for (int i = 0; i < 4; i++) w += texture(tSrc, vUv + uTexel * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb; o = vec4(mix(texture(tBase, vUv).rgb, w * 0.25, uMix), 1.0); }`;

const LAST_FRAG = /* glsl */`${TOP}
uniform sampler2D tScene, tBloom, tLens; uniform sampler3D tGrade; uniform vec2 uTexel; uniform float uExposure, uVignette, uBloom, uGrain, uSharpen, uTime, uAspect, uLens;
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float edgeLuma(vec3 c) { float l = luma(c) * uExposure * 2.0; return l / (1.0 + l); }
vec3 smoothEdges(vec3 m) {
  float nw = edgeLuma(texture(tScene, vUv + uTexel * vec2(-0.75, 0.75)).rgb), ne = edgeLuma(texture(tScene, vUv + uTexel * vec2(0.75, 0.75)).rgb);
  float sw = edgeLuma(texture(tScene, vUv + uTexel * vec2(-0.75, -0.75)).rgb), se = edgeLuma(texture(tScene, vUv + uTexel * vec2(0.75, -0.75)).rgb);
  float lm = edgeLuma(m), lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.035, hi * 0.13)) return m;
  vec2 dir = vec2((sw + se) - (nw + ne), (ne + se) - (nw + sw));
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03, 0.008)), -6.0, 6.0) * uTexel;
  vec3 a = texture(tScene, vUv + dir * -0.1667).rgb, b = texture(tScene, vUv + dir * 0.1667).rgb, c = texture(tScene, vUv + dir * -0.5).rgb, d = texture(tScene, vUv + dir * 0.5).rgb;
  float wa = 1.0 - edgeLuma(a) * 0.9, wb = 1.0 - edgeLuma(b) * 0.9, wc = 1.0 - edgeLuma(c) * 0.9, wd = 1.0 - edgeLuma(d) * 0.9;
  vec3 near = (a * wa + b * wb) / (wa + wb), wide = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd); float lw = edgeLuma(wide);
  return lw < lo || lw > hi ? near : wide;
}
void main() {
  vec4 t = texture(tScene, vUv); vec3 c = t.rgb;
#ifdef WITH_EDGES
  c = smoothEdges(c);
#endif
#ifdef WITH_SHARPEN
  {                                                         // contrast-adaptive: soft where there is contrast already, so no halos
    vec3 a = texture(tScene, vUv + vec2(uTexel.x, 0.0)).rgb, b = texture(tScene, vUv - vec2(uTexel.x, 0.0)).rgb, d = texture(tScene, vUv + vec2(0.0, uTexel.y)).rgb, e = texture(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
    float la = edgeLuma(a), lb = edgeLuma(b), ld = edgeLuma(d), le = edgeLuma(e), lc = edgeLuma(c), lo = min(lc, min(min(la, lb), min(ld, le))), hi = max(lc, max(max(la, lb), max(ld, le)));
    float k = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0)) * uSharpen;
    c = max(c + (c - (a + b + d + e) * 0.25) * k, 0.0);
  }
#endif
  if (uLens > 0.0) c = mix(c, texture(tLens, vUv).rgb, smoothstep(0.03, 0.16, t.a));
#ifdef WITH_BLOOM
  c += texture(tBloom, vUv).rgb * uBloom;
#endif
  vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.5), 1.0);
  c *= uExposure * mix(1.0, 1.0 - smoothstep(0.35, 1.1, length(q)), uVignette);
  vec3 s = clamp((log2(max(c, 1e-6)) + 10.0) / 16.0, 0.0, 1.0);
  c = texture(tGrade, s * (${(32 / 33).toFixed(6)}) + ${(0.5 / 33).toFixed(6)}).rgb;
  float g = hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 311.0) + hash12(gl_FragCoord.yx + fract(uTime * 3.17) * 173.0) - 1.0;
  o = vec4(c + g * (uGrain * (1.0 - 0.6 * dot(c, vec3(0.333))) + 1.0 / 255.0), 1.0);
}`;

// ───────────────────────────── grading ─────────────────────────────
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/**
 * Colour table: scene light (log2, 16 stops) → screen. A film-like curve on the brightest channel keeps the hue; strong light
 * runs towards white; shadows get a breath of blue-green, lights of amber; greens a little less loud. Pauses after every layer.
 */
const GRADE = 33;
let screenTable = null;                                   // linear light → what the screen wants, by the root of the light
function* gradeTable(look, data) {
  const N = GRADE, half = THREE.DataUtils.toHalfFloat, one = half(1), { pow, max, min } = Math;
  // tone(x) = x^a / (x^(a d) b + c): slope a in the middle, meets grey and white where asked
  const a = 1.30 * look.contrast, d = 0.955, ad = a * d, white = 11, mi = 0.18, mo = 0.178;
  const b = (-(mi ** a) + white ** a * mo) / ((white ** ad - mi ** ad) * mo), c = (white ** ad * mi ** a - white ** a * mi ** ad * mo) / ((white ** ad - mi ** ad) * mo);
  const tone = (x) => (x <= 0 ? 0 : min(1, pow(x, a) / (pow(x, ad) * b + c)));
  screenTable ??= Uint16Array.from({ length: 4097 }, (_, i) => { const x = (i / 4096) ** 2; return half(x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055); });
  const screen = (x) => screenTable[(Math.sqrt(clamp01(x + look.lift * (1 - x))) * 4096 + 0.5) | 0];
  const axis = Float64Array.from({ length: N }, (_, i) => 2 ** (i / (N - 1) * 16 - 10) * look.gain), sat = look.saturation, [t0, t1, t2] = look.tint;
  for (let k = 0, n = 0; k < N; k++) {
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, n += 4) {
    let r = axis[i], g = axis[j], u = axis[k], l = lum(r, g, u);
    r = max(0, l + (r - l) * sat); g = max(0, l + (g - l) * sat); u = max(0, l + (u - l) * sat);
    const peak = max(r, g, u, 1e-7), t = tone(peak);
    // hue is kept; near white the colour lets go
    const near = smooth(0.45, 1.0, t), toWhite = near > 0 ? pow(near, 2.2) * 0.92 : 0, or = tone(r), og = tone(g), ou = tone(u);
    r /= peak; g /= peak; u /= peak;
    r = (r + (1 - r) * toWhite) * t * 0.62 + or * 0.38; g = (g + (1 - g) * toWhite) * t * 0.62 + og * 0.38; u = (u + (1 - u) * toWhite) * t * 0.62 + ou * 0.38;
    l = lum(r, g, u);
    const cool = look.split * (1 - smooth(0.0, 0.28, l)), warm = look.split * smooth(0.22, 0.85, l), green = max(0, g - max(r, u)) / (g + 1e-4);
    r *= 1 - 0.16 * cool + 0.034 * warm + 0.10 * green; g *= 1 + 0.005 * cool + 0.012 * warm - 0.05 * green; u *= 1 + 0.17 * cool - 0.085 * warm - 0.10 * green;
    data[n] = screen(r * t0); data[n + 1] = screen(g * t1); data[n + 2] = screen(u * t2); data[n + 3] = one;
  }
  yield k;
  }
}
function gradeTexture() {
  const N = GRADE, tex = new THREE.Data3DTexture(new Uint16Array(N * N * N * 4), N, N, N);
  tex.format = THREE.RGBAFormat; tex.type = THREE.HalfFloatType; tex.minFilter = tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** The old look lies in no layer that is ever drawn: its shaders need not be built. @returns {() => void} undo */
function skipHidden(scene) {
  const list = [];
  scene.traverse((o) => { if (o.isMesh && (o.layers.mask === 0 || o.layers.mask >>> 0 === 0x80000000)) { o.isMesh = false; list.push(o); } });
  return () => { for (const o of list) o.isMesh = true; };
}

/** Halton points: eight even places within a pixel. */
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
const LOBES = 5;

/** GPU time per picture where the browser has a clock for it (0: none). */
function createClock(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), waiting = [], free = [];
  let open = null;
  const clock = {
    ms: 0,
    begin() { if (!ext || open || waiting.length > 4) return; open = free.pop() ?? gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); },
    end() {
      if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(open); open = null; }
      while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = waiting.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT) && ms > 0 && ms < 500) clock.ms += (ms - clock.ms) * (clock.ms ? 0.06 : 1);
        free.push(q);
      }
    },
    forget() { waiting.length = free.length = 0; open = null; clock.ms = 0; },
  };
  return clock;
}

/** @param {object} R the game's renderer (G.renderer) */
export function installPost(R) {
  const three = R.three, gl = three.getContext(), game = R.postfx, look = game.params;
  const own = { render: game.render, setSize: game.setSize, setOptions: game.setOptions, compile: game.compile };
  /** Everything ultra needs: float targets (also 32 bit for depth) and two outputs at once. */
  let canUltra = game.hdr && three.extensions.has('EXT_color_buffer_float') && gl.getParameter(gl.MAX_DRAW_BUFFERS) >= 2;
  const light = createLight(R), clock = createClock(gl);
  canUltra &&= light.ok;

  const params = {
    ao: 1, aoRadius: 1.25, aoPower: 1.5, contact: 0.85, contactTo: 34,
    haze: 0.00036, hazeSky: 0.35, ground: 0.00062, hazeFall: 0.30, shafts: 1.5, lamps: 1,
    dusk: [1.15, 0.93],                                    // gain and contrast on top where all sun shadows are drawn: there half of the place lies in shade
    lens: 6.5, sharpen: 0.8, split: 0.8, gain: 1.3, contrast: 1.18, saturation: 0.98, wideBloom: 0.62,
  };

  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(geometry, null), quadScene = new THREE.Scene(), quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; quadScene.add(quad); quadScene.matrixWorldAutoUpdate = false;
  const pass = (fragmentShader, names, defines = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms: Object.fromEntries(Object.entries(names).map(([k, v]) => [k, { value: v }])), defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  const v2 = () => new THREE.Vector2(), v3 = () => new THREE.Vector3(), v4 = () => new THREE.Vector4(), m4 = () => new THREE.Matrix4();
  const far = pass(FAR_FRAG, { tDepth: null, uNF: v3() });
  const ao = pass(AO_FRAG, { tFar: null, uFull: v2(), uHalf: v2(), uScale: v4(), uPhase: 0, uSun: v3(), uOut: v2(), uRay: v4() });
  const blur = pass(BLUR_FRAG, { tSrc: null });
  const haze = pass(HAZE_FRAG, { tFar: null, tSun: null, uSunM: light.uniforms.gSunM.value, uCam: m4(), uSunDir: v3(), uFull: v2(), uPhase: 0, uFloor: 0, uShadowed: 1, uAir: v4(), uLamp: Array.from({ length: 6 }, v4), uLampC: Array.from({ length: 6 }, v4), uLamps: 0, uSteps: 14, uRay: v4() });
  const hazeDark = pass(HAZE_FRAG.replace(/return textureLod\(tSun[^;]*;/, 'return 1.0;'), {}); hazeDark.uniforms = haze.uniforms;          // where no sun shadows are drawn (a mine): that atlas is empty, and a chip refuses to draw with it
  const hazeBlur = pass(HAZE_BLUR, { tSrc: null });
  let lay = null, last = null;
  const layU = { tScene: { value: null }, tExtra: { value: null }, tDepth: { value: null }, tAo: { value: null }, tHaze: { value: null }, uNF: { value: v3() }, uSunCol: { value: new THREE.Color() }, uLampCol: { value: new THREE.Color(1.0, 0.45, 0.14) }, uSkyCol: { value: new THREE.Color() }, uMix: { value: v4() }, uFocus: { value: v4() } };
  const taa = pass(TAA_FRAG, { tNow: null, tHist: null, tDepth: null, tExtra: null, tWas: null, uBack: m4(), uNowVP: m4(), uPrevVP: m4(), uSize: v2(), uJit: v2(), uShare: 1 });
  const lens = pass(LENS_FRAG, { tSrc: null, uTexel: v2(), uMost: 1 });
  const bright = pass(BRIGHT_FRAG, { tSrc: null, uTexel: v2(), uThreshold: 1, uKnee: 0.5 }), down = pass(DOWN_FRAG, { tSrc: null, uTexel: v2() }), up = pass(UP_FRAG, { tSrc: null, tBase: null, uTexel: v2(), uMix: 0.6 });
  const lastU = Object.fromEntries(Object.entries({ tScene: null, tBloom: null, tLens: null, tGrade: null, uTexel: v2(), uExposure: 1, uVignette: 0, uBloom: 0, uGrain: 0, uSharpen: 0, uTime: 0, uAspect: 1, uLens: 0 }).map(([k, v]) => [k, { value: v }]));

  const T = {};                                            // targets by name
  const want = { bloom: true, bloomDiv: 4, samples: 0, sharpen: true };
  let active = false, mine = false, width = 2, height = 2, built = '', deep = false, frame = 0, still = 0, rush = 0, table = null, tableKey = '', tableJob = null, graded = false; const tables = new Map();       // the last few colour tables: cuts go back and forth between the same lights
  const prevVP = m4(), nowVP = m4(), jitVP = m4(), eye = new THREE.Vector3(1e9, 0, 0), turn = new THREE.Quaternion(), black = new THREE.Color(0, 0, 0), grey = new THREE.Color(), clear = new THREE.Color(), d = new THREE.Vector3();

  const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false, ...o });
  function drop() { for (const k in T) { T[k].dispose(); delete T[k]; } post.depth = null; built = ''; WORLD.tLast.value = WORLD.tLastZ.value = null; WORLD.uLast.value.z = 0; }

  function build() {
    const f = feature(), taaOn = f.taa && canUltra, extra = canUltra && (f.ao || f.taa), samples = taaOn || extra ? 0 : Math.min(want.samples || (f.taa ? 4 : 0), three.capabilities.maxSamples ?? 0);
    const key = [width, height, samples, extra, taaOn, f.ao, f.shafts, want.bloom, want.bloomDiv, want.sharpen].join();
    if (key === built) return;
    drop();
    built = key; deep = extra; still = 0;
    light.extra = extra;
    T.scene = target(width, height, { depthBuffer: true, samples, count: extra ? 2 : 1 });
    if (extra) {
      T.scene.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
      T.scene.textures[1].minFilter = T.scene.textures[1].magFilter = THREE.NearestFilter;
      three.setRenderTarget(T.scene);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) {       // promised, but not kept by the driver
        console.warn('[pilot] this device cannot draw into the targets of "ultra"');
        three.setRenderTarget(null); canUltra = false; light.setLive(false); build(); return;
      }
      const hw = Math.ceil(width / 2), hh = Math.ceil(height / 2), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      for (const k of taaOn ? ['far', 'farB'] : ['far']) T[k] = target(hw, hh, { ...near, format: THREE.RedFormat, type: THREE.FloatType });          // now and one picture ago
      if (f.ao) { T.ao = target(hw, hh, { ...near, type: THREE.UnsignedByteType }); T.ao2 = target(hw, hh, { ...near, type: THREE.UnsignedByteType }); }
      if (f.shafts) { T.haze = target(Math.ceil(hw / 2), Math.ceil(hh / 2), near); T.haze2 = target(Math.ceil(hw / 2), Math.ceil(hh / 2), near); }
      T.laid = target(width, height);
      if (taaOn) { T.a = target(width, height); T.b = target(width, height); }
      post.depth = T.far.texture;
    }
    if (want.bloom) {
      let w = Math.round(width / (extra ? 4 : want.bloomDiv)), h = Math.round(height / (extra ? 4 : want.bloomDiv));
      for (let i = 0; i < LOBES; i++) { T[`d${i}`] = target(w, h); if (i < LOBES - 1) T[`u${i}`] = target(w, h); w >>= 1; h >>= 1; }
    }
    lay?.dispose(); last?.dispose();
    lay = extra ? pass(LAY_FRAG, {}, { ...(f.ao ? { WITH_AO: 1 } : {}), ...(f.shafts ? { WITH_HAZE: 1 } : {}) }) : null;
    if (lay) lay.uniforms = layU;
    last = pass(LAST_FRAG, {}, { ...(want.bloom ? { WITH_BLOOM: 1 } : {}), ...(want.sharpen ? { WITH_SHARPEN: 1 } : {}), ...(samples < 2 && !taaOn ? { WITH_EDGES: 1 } : {}) });
    last.uniforms = lastU;
  }

  function draw(material, to) { quad.material = material; three.setRenderTarget(to); three.render(quadScene, quadCamera); }

  /** Table for the present grading of the scene. About ten milliseconds of work: at once for the first picture and at a cut, else (the light fades) in small portions over eleven pictures. */
  function grade() {
    const [more, flat] = light.live ? params.dusk : [1, 1], gain = params.gain * more, contrast = look.contrast / 1.08 * params.contrast * flat;
    const key = [contrast, look.saturation, look.lift, look.tint.x, look.tint.y, look.tint.z, params.split, gain, params.saturation].map((x) => x.toFixed(3)).join();
    if (!table) { table = gradeTexture(); lastU.tGrade.value = table; tableKey = ''; }
    if (!tableJob) {
      if (key === tableKey) return;
      tableKey = key;
      const old = tables.get(key);
      if (old) { table.image.data.set(old); tables.delete(key); tables.set(key, old); graded = true; table.needsUpdate = true; return; }
      tableJob = gradeTable({ contrast, saturation: look.saturation * params.saturation, lift: look.lift * 0.4, tint: [look.tint.x, look.tint.y, look.tint.z], split: params.split, gain }, table.image.data);
    }
    const now = still === 0 || !graded;
    if (now && key !== tableKey) { tableJob = null; grade(); return; }           // a cut in the middle of a fade: only the new values count
    for (let i = 0; now || i < 3; i++) if (tableJob.next().done) { tableJob = null; graded = true; table.needsUpdate = true; if (now) { tables.set(tableKey, table.image.data.slice()); if (tables.size > 8) tables.delete(tables.keys().next().value); } return; }
  }

  /** Flames, lantern and lit windows that make the haze glow. */
  const lampList = [], glowing = new WeakMap();                 // flame → how far it shines (one that is lit just now grows)
  function lamps(U, camera, time) {
    lampList.length = 0;
    const add = (x, y, z, c, power, soft) => { const dist = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z); if (power > 0 && dist < 60) lampList.push({ x, y, z, c, power, soft, score: power / (4 + dist * dist * 0.05) }); };
    const flick = WORLD.uFlick.value;
    const many = post.flames;
    if (many?.length) for (let i = 0; i < many.length; i++) {
      const s = many[i];
      if (Math.abs(s.x - camera.position.x) > 60 || Math.abs(s.z - camera.position.z) > 60) continue;
      const lit = s.lit ? Number(s.lit()) : 1, old = glowing.get(s) ?? lit, now = still ? old + (lit - old) * 0.04 : lit;
      glowing.set(s, now);
      if (now > 0.01) add(s.x, s.y + 0.25, s.z, WORLD.uWarm.value, Math.min(3.2, s.strength ?? 1) * now * 13 * (0.93 + 0.07 * Math.sin(time * 9 + i * 2.4)) * flick, (s.strength ?? 1) > 1 ? 0.30 : 0.16);
    } else for (const s of WORLD.uFires.value) if (s.w > 0) add(s.x, s.y + 0.25, s.z, WORLD.uWarm.value, s.w * 13 * flick, s.w > 1 ? 0.30 : 0.16);        // the fire and the lit windows
    const l = G.halfling?.light;
    if (l?.visible && l.intensity > 0) { d.setFromMatrixPosition(l.matrixWorld); add(d.x, d.y, d.z, l.color, l.intensity * 0.35, 0.12); }
    lampList.sort((a, b) => b.score - a.score);
    const n = Math.min(6, lampList.length);
    for (let i = 0; i < n; i++) { const s = lampList[i], k = s.power * 0.00042 * params.lamps; U.uLamp.value[i].set(s.x, s.y, s.z, s.soft); U.uLampC.value[i].set(s.c.r * k, s.c.g * k, s.c.b * k, 0.035); }
    U.uLamps.value = n;
  }

  function render(scene, camera, time) {
    const f = feature();
    build();
    grade();
    frame++;
    clock.begin();
    const jumped = camera.position.distanceToSquared(eye) > 9 || Math.abs(camera.quaternion.dot(turn)) < 0.9;
    if (jumped) { still = 0; light.renew(); }
    // carried pictures lose some detail with every step: the faster the view goes, the more is given back
    rush += (Math.min(1, camera.position.distanceTo(eye) * 9 + (1 - Math.abs(camera.quaternion.dot(turn))) * 4e3) * (jumped ? 0 : 1) - rush) * 0.2;
    eye.copy(camera.position); turn.copy(camera.quaternion);
    camera.updateMatrixWorld();
    const P = camera.projectionMatrix, e8 = P.elements[8], e9 = P.elements[9];
    const close = G.cam?.mode === 'closeup', focus = close || post.focus?.free || G.cam?.mode === 'cinematic' ? post.focus : null, U = light.uniforms;
    let jx = 0, jy = 0;
    if (light.live) light.before(camera, { subject: focus?.subject, close: close && (focus?.near ?? true) });
    if (deep) {
      nowVP.multiplyMatrices(P, camera.matrixWorldInverse);
      if (still === 0) prevVP.copy(nowVP);
      U.gCurVP.value.copy(nowVP); U.gPrevVP.value.copy(prevVP);
      if (f.taa) {
        [jx, jy] = JITTER[frame % JITTER.length];
        P.elements[8] += 2 * jx / width; P.elements[9] += 2 * jy / height;
        U.gShift.value.set((frame % 32) * 5.588238, (frame % 32) * 3.141);
      }
      three.getClearColor(clear); three.setClearColor(black, 0);
      const last = f.taa && still > 0 ? (frame & 1 ? T.b : T.a) : null;                              // puddles mirror the picture before this one
      WORLD.tLast.value = last?.texture ?? null; WORLD.tLastZ.value = last ? post.depth : null; WORLD.uLastVP.value.copy(prevVP); WORLD.uLast.value.set(width, height, last ? 1 : 0, 0);
    }
    three.setRenderTarget(T.scene);
    three.render(scene, camera);
    light.after();
    let picture = T.scene.texture;
    if (deep) {
      three.setClearColor(clear, 1);
      picture = compose(camera, f, jx, jy, focus, time);
      P.elements[8] = e8; P.elements[9] = e9;
      prevVP.copy(nowVP);
    }
    still++;
    const lensOn = deep && f.dof && focus;
    if (lensOn) {
      T.lens ??= target(Math.ceil(width / 2), Math.ceil(height / 2));
      lens.uniforms.tSrc.value = picture; lens.uniforms.uTexel.value.set(1 / width, 1 / height); lens.uniforms.uMost.value = params.lens * height / 390;
      draw(lens, T.lens);
    }
    const u = lastU, p = look;
    u.tScene.value = picture; u.tBloom.value = want.bloom ? glow(picture) : null; u.tLens.value = lensOn ? T.lens.texture : T.scene.texture; u.uLens.value = lensOn ? 1 : 0;
    u.uTexel.value.set(1 / width, 1 / height); u.uExposure.value = p.exposure; u.uVignette.value = p.vignette; u.uBloom.value = p.bloom;
    u.uGrain.value = p.grain; u.uSharpen.value = deep && f.taa ? params.sharpen * (1 + 0.6 * rush) : p.sharpen; u.uTime.value = time % 64; u.uAspect.value = width / height;
    draw(last, null);
    clock.end();
  }

  /** Depth, occlusion, haze and time. @returns {THREE.Texture} the finished picture in scene light */
  function compose(camera, f, jx, jy, focus, time) {
    const n = camera.near, fr = camera.far, P = camera.projectionMatrix.elements, phase = f.taa ? frame % 32 : 0, U = light.uniforms;
    const nf = [n * fr, fr, fr - n], ray = [1 / P[0], 1 / P[5], P[8] / P[0], P[9] / P[5]], depth = T.scene.depthTexture;
    far.uniforms.tDepth.value = depth; far.uniforms.uNF.value.set(...nf);
    const away = T.farB && frame & 1 ? T.farB : T.far, before = away === T.far ? T.farB : T.far;
    draw(far, away); post.depth = away.texture;
    const toSun = light.cascaded ? U.gSunZ.value : G.sky.sunDirection;
    if (f.ao) {
      const u = ao.uniforms;
      u.tFar.value = away.texture; u.uFull.value.set(width, height); u.uHalf.value.set(T.far.width, T.far.height); u.uRay.value.set(...ray); u.uPhase.value = phase;
      u.uScale.value.set(0.25 * height * P[5], params.aoRadius, T.far.height * 0.20, params.aoPower);
      u.uSun.value.copy(toSun).transformDirection(camera.matrixWorldInverse); u.uOut.value.set(0, f.contactShadows ? params.contactTo : 0);
      draw(ao, T.ao);
      blur.uniforms.tSrc.value = T.ao.texture;
      draw(blur, T.ao2);
    }
    if (f.shafts) {
      const u = haze.uniforms, s = G.sky.state, y = G.player?.pos.y ?? camera.position.y - 2;
      u.tFar.value = away.texture; u.tSun.value = light.atlas.depthTexture; u.uShadowed.value = light.cascaded ? 1 : 0; u.uCam.value.copy(camera.matrixWorld);
      u.uSunDir.value.copy(toSun); u.uFull.value.set(width, height); u.uRay.value.set(...ray); u.uPhase.value = phase; u.uFloor.value += (y - u.uFloor.value) * (still ? 0.03 : 1);
      u.uAir.value.set(params.haze, params.ground, params.hazeFall, params.hazeSky);
      lamps(u, camera, time);
      draw(light.cascaded ? haze : hazeDark, T.haze);
      hazeBlur.uniforms.tSrc.value = T.haze.texture;
      draw(hazeBlur, T.haze2);
      grey.setScalar(s.sunColor.r * 0.3 + s.sunColor.g * 0.5 + s.sunColor.b * 0.2);
      layU.uSunCol.value.copy(s.sunColor).lerp(grey, 0.3).multiplyScalar(s.sunIntensity * Math.PI * params.shafts);
      layU.uSkyCol.value.copy(s.ambientSky).multiplyScalar(s.ambientIntensity * 0.42);
    }
    const u = layU;
    u.tScene.value = T.scene.textures[0]; u.tExtra.value = T.scene.textures[1]; u.tDepth.value = depth; u.tAo.value = T.ao2?.texture ?? null; u.tHaze.value = T.haze2?.texture ?? null;
    u.uNF.value.set(...nf); u.uMix.value.set(params.ao, params.contact, 0, 0);
    u.uFocus.value.set(f.dof && focus ? focus.dist : 0, focus?.deep ?? 0.3, focus?.open ?? 1, 0);
    draw(lay, T.laid);
    if (!f.taa) return T.laid.texture;
    const t = taa.uniforms, to = frame & 1 ? T.a : T.b, from = frame & 1 ? T.b : T.a;
    t.tNow.value = T.laid.texture; t.tHist.value = from.texture; t.tDepth.value = depth; t.tExtra.value = T.scene.textures[1]; t.tWas.value = before.texture;
    t.uBack.value.copy(jitVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).invert();
    t.uNowVP.value.copy(nowVP); t.uPrevVP.value.copy(prevVP); t.uSize.value.set(width, height); t.uJit.value.set(jx, jy);
    t.uShare.value = Math.max(1 / (still + 1), 0.075);
    draw(taa, to);
    return to.texture;
  }

  function glow(picture) {
    bright.uniforms.tSrc.value = picture; bright.uniforms.uTexel.value.set(1 / width, 1 / height).multiplyScalar(width / T.d0.width * 0.25);
    bright.uniforms.uThreshold.value = look.bloomThreshold; bright.uniforms.uKnee.value = look.bloomKnee;
    draw(bright, T.d0);
    for (let i = 1; i < LOBES; i++) { const src = T[`d${i - 1}`]; down.uniforms.tSrc.value = src.texture; down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); draw(down, T[`d${i}`]); }
    let wide = T[`d${LOBES - 1}`];
    for (let i = LOBES - 2; i >= 0; i--) {
      up.uniforms.tSrc.value = wide.texture; up.uniforms.tBase.value = T[`d${i}`].texture; up.uniforms.uTexel.value.set(0.5 / wide.width, 0.5 / wide.height); up.uniforms.uMix.value = params.wideBloom;
      draw(up, T[`u${i}`]); wide = T[`u${i}`];
    }
    return wide.texture;
  }

  /** Our chain or the game's, whichever the running tier asks for. */
  function hand() {
    const on = active && game.hdr && (feature('grade') || (canUltra && (feature('taa') || feature('ao'))));
    if (on !== mine) {
      mine = on;
      if (on) {
        own.setSize(2, 2);                                 // the game's targets shrink to nothing meanwhile
        Object.assign(game, { render,
          setSize(w, h) { width = Math.max(2, Math.floor(w)); height = Math.max(2, Math.floor(h)); },
          setOptions({ bloom = want.bloom, bloomDiv = want.bloomDiv, samples = want.samples, sharpen = want.sharpen }) { Object.assign(want, { bloom, bloomDiv, samples, sharpen }); },
          compile(scene, camera) { build(); light.prepare(); three.setRenderTarget(T.scene); const back = skipHidden(scene), linked = three.compileAsync(scene, camera); back(); three.setRenderTarget(null); return linked; } });
        game.setSize(three.domElement.width, three.domElement.height);
      } else { Object.assign(game, own); drop(); }
    }
    light.setLive(on && canUltra && (feature('cascades') > 1 || feature('ao') || feature('taa') || feature('bounce')));
    if (on) { game.setOptions({ ...R.tier, sharpen: true }); still = 0; } else { game.setOptions({ ...R.tier, sharpen: active || R.tier.sharpen }); game.setSize(three.domElement.width, three.domElement.height); }
  }

  let lost = false;                        // the device took the graphics away once; the page asks to be loaded anew
  const post = {
    /** Half-size picture of distances in metres (red), one picture old; null without ultra. */
    depth: null,
    params, light,
    get canUltra() { return canUltra; },
    /** What the lens is set to: {subject, dist, deep, open, near}; by closeup.js in a close-up, by director.js in cutscenes and talks (`free`: also outside of them). */
    focus: null,
    get active() { return active; },
    get gpuMs() { return clock.ms; },
    /** Every flame of the place, [{x, y, z, strength, lit()}] (world.flames); without it the four fires of the ground's shader glow. */
    flames: null,
    /** So many pictures more until a still view is finished. */
    get settle() { return mine && feature('taa') && canUltra ? 10 : 0; },
    setActive(on) { if (on === active) return; active = on; clock.ms = 0; hand(); },
    /** After every change of tier or of the game's options. */
    tier() { clock.ms = 0; hand(); },
    /** Somebody new will appear later: link his shaders now without holding up the picture, then hand over his pictures one per frame. */
    async warm(object, uploaded = null) {
      if (!active) return;
      build(); light.prepare(object);
      const before = three.getRenderTarget();
      three.setRenderTarget(T.scene);
      const linked = three.compileAsync(object, G.camera, G.scene);
      three.setRenderTarget(before);
      await linked;
      const gone = () => lost || three.getContext().isContextLost();   // the copies in main memory are given away, nothing can be handed over a second time
      const pictures = new Map();                            // those of one source together: uploaded(list) hears when all of them are there
      object.traverse((o) => { for (const m of [o.material ?? []].flat()) for (const key in m) if (m[key]?.isTexture) { const t = m[key]; if (!pictures.has(t.source)) pictures.set(t.source, new Set()); pictures.get(t.source).add(t); } });
      for (const set of pictures.values()) { if (!object.parent || gone()) return; for (const t of set) three.initTexture(t); await uploaded?.([...set]); await new Promise((done) => { setTimeout(done, 40); }); }
    },
    /** The next picture has nothing to do with the last one. */
    cut() { still = 0; light.renew(); },
    targets: T,
  };
  three.domElement.addEventListener('webglcontextlost', () => { lost = true; });
  G.events?.on('graphics:restored', () => { clock.forget(); still = 0; });
  G.events?.on('quality:changed', () => { if (active) hand(); });
  return post;
}
