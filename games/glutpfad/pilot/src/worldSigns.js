// The game's signs in the realistic look: warnings on the ground as scorched earth with a rim of embers, rings as a wave of heat;
// the marker of the goal as a small flame, the ring around the chosen foe as thin brushed gold.
//   const undo = restyleWarnings();   undo() puts the old ones back
import { G } from '../../src/core/ctx.js';

/** Same values as the game's own (particles.js): shape 0 circle, 1 cone, 2 line, 3 ring; the ground it lies on goes on showing through. */
const PATCH_FRAG = /* glsl */`
uniform float uShape, uProgress, uFlash, uOpacity;
uniform vec4 uDim;
uniform vec3 uColor, uFogColor;
varying vec2 vLocal;
varying float vFog;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.0), f.x), f.y); }
float veins(vec2 p) { return 1.0 - smoothstep(0.0, 0.075, abs(n2(p) - 0.5)); }
void main() {
  float d = length(vLocal), wob = (n2(vLocal * 2.3) - 0.5) * 0.16 + (n2(vLocal * 7.0) - 0.5) * 0.07;
  if (uShape > 2.5) {                                      // a ring that runs outward: light in the dust, torn at the edges
    float rr = mix(uDim.y, uDim.x, uProgress), w = max(0.14, uDim.x * 0.11), e = rr - d + wob * 1.6;
    float band = smoothstep(0.0, w * 0.35, e) * exp(-max(e, 0.0) / w * 1.7), torn = 0.35 + 0.65 * smoothstep(0.25, 0.75, n2(vec2(atan(vLocal.y, vLocal.x) * 5.0, d * 1.2)));
    gl_FragColor = vec4(uColor * (0.7 + band), band * torn * uOpacity * 0.8 * (1.0 - vFog));
    return;
  }
  float edge, fill;
  if (uShape < 0.5) { edge = uDim.x - d; fill = uProgress * uDim.x - d; }
  else if (uShape < 1.5) { float ang = abs(atan(vLocal.x, vLocal.y)); edge = min(uDim.x - d, (uDim.y - ang) * max(d, 0.05)); fill = uProgress * uDim.x - d; }
  else { edge = min(uDim.x - abs(vLocal.x), min(vLocal.y, uDim.y - vLocal.y)); fill = uProgress * uDim.y - vLocal.y; }
  float px = fwidth(edge) + 1e-4, rough = edge + wob * smoothstep(0.0, 0.6, d);
  float inside = smoothstep(-0.02, 0.05 + px, rough), wide = uShape < 0.5 ? smoothstep(10.0, 24.0, uDim.x) : 0.0;
  float rim = inside * (1.0 - smoothstep(0.05, 0.13 + px, rough)), glow = inside * exp(-max(rough, 0.0) * 3.2);
  float burnt = smoothstep(-0.05, 0.25, fill + wob * 2.0), front = burnt * exp(-max(fill + wob * 2.0, 0.0) * 3.4);
  float crack = max(veins(vLocal * 1.9 + 3.1), 0.65 * veins(vLocal * 4.3)) * inside;
  // the ground darkens where the blow will fall; what glows says when: the front has reached the rim when it does
  float hot = rim * 0.95 + glow * 0.20 + crack * (0.08 + 0.85 * front + 0.36 * burnt) + front * 0.30 * inside;
  hot *= 0.86 + 0.28 * n2(vLocal * 3.0 + uProgress * 4.0);
  float dark = inside * (0.24 + 0.34 * burnt) * (1.0 - 0.7 * wide);
  vec3 hue = uColor / max(max(uColor.r, uColor.g), max(uColor.b, 0.2)), ember = hue + vec3(0.0, 0.13, 0.0) * hue.r, core = mix(ember, mix(ember, vec3(1.0, 0.62, 0.22), 0.8), smoothstep(0.55, 1.3, hot));
  float flash = uFlash * inside * (1.0 - 0.6 * wide);
  vec3 light = core * (hot * (1.0 - 0.45 * wide) * 1.05 + flash * (0.55 + 0.8 * crack));
  float a = clamp(max(dark, min(0.92, hot * 0.72 + flash * 0.4)), 0.0, 0.94) * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(light * uOpacity / max(a, 0.02), uFogColor, vFog * 0.4), a * (1.0 - vFog * 0.5));
}`;

const CSS = `
.gp-marker__gem { transform: none; width: 0.86em; height: 1.24em; left: -0.43em; top: -0.8em; border: 0; border-radius: 52% 48% 50% 50% / 68% 66% 34% 34%; background: radial-gradient(ellipse 52% 46% at 50% 72%, #fff3cf 0 26%, #ffc061 52%, rgba(240, 110, 24, 0.86) 78%, rgba(200, 60, 8, 0) 100%); box-shadow: 0 0 0.9em 0.12em rgba(255, 128, 34, 0.42), 0 0.25em 0.5em rgba(0, 0, 0, 0.55); transform-origin: 50% 90%; animation: real-flame 1.9s ease-in-out infinite; }
.gp-marker__gem::before { content: ''; position: absolute; left: 32%; top: -34%; width: 36%; height: 62%; border-radius: 60% 40% 40% 60% / 90% 80% 30% 30%; background: linear-gradient(rgba(255, 150, 50, 0), rgba(255, 172, 74, 0.85)); }
.gp-marker.is-off .gp-marker__gem { width: 0.7em; height: 1em; left: -0.35em; top: -0.62em; }
.gp-marker__arrow { color: #f0c989; opacity: 0.9; }
.gp-marker__dist { color: #f1e6cf; letter-spacing: 0.02em; opacity: 0.88; }
@keyframes real-flame { 0%, 100% { transform: scale(1, 1) skewX(0deg); } 27% { transform: scale(0.95, 1.07) skewX(-3deg); } 58% { transform: scale(1.03, 0.95) skewX(2.5deg); } 80% { transform: scale(0.97, 1.04) skewX(-1deg); } }
.gp-reticle { stroke: #e9c98f; stroke-width: 1.35; filter: drop-shadow(0 0 1.5px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 5px rgba(255, 140, 50, 0.35)); }
.gp-reticle circle { fill: #ffb25a; }
@media (prefers-reduced-motion: reduce) { .gp-marker__gem { animation: none; } }`;

export function restyleWarnings() {
  const changed = [];
  G.fx?.root?.traverse((o) => {
    const m = o.material; if (!m?.uniforms?.uShape || !m.uniforms.uProgress) return;
    changed.push([m, m.fragmentShader]); m.fragmentShader = PATCH_FRAG; m.needsUpdate = true;
  });
  let sheet = null;
  try { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } catch { sheet = null; }        // an old browser keeps the old marker
  return () => {
    for (const [m, f] of changed) { m.fragmentShader = f; m.needsUpdate = true; }
    if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
  };
}
