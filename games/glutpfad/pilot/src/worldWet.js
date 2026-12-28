// What a country does to everything built in it, a piece of shader for the materials of houses (worldVillage.js) and things (worldObjects.js):
//   weather(at, wn) → GLSL that changes `diffuseColor` (needs tMask, uWater, sT); '' where the country does nothing · KEY() for the name of the program
// Fen: water marks. Everything that stands in or near the water is black and slimy up to a foot over it, paler above, with moss.
import { STYLE } from './worldMaterials.js';

export const landKey = () => STYLE.land ?? '';
export const weather = (at, wn) => STYLE.land !== 'marsh' ? '' : /* glsl */`
      { float wl = ${at}.y - uWater.x; vec2 wx = vec2(${at}.x + ${at}.z, ${at}.x - ${at}.z); vec4 wa = texture2D(tMask, wx * 0.17 + ${at}.y * vec2(0.13, 0.21)), wb = texture2D(tMask, vec2(wx.x * 0.62 + wx.y * 0.21, ${at}.y * 0.045));
        float lumW = dot(sT.rgb, vec3(0.333)), steep = 1.0 - smoothstep(0.55, 0.9, abs(normalize(${wn}).y));
        diffuseColor.rgb *= 1.0 - 0.34 * steep * smoothstep(0.47, 0.70, wb.r) * smoothstep(0.1, 1.6, wl);                    // what the rain has drawn down
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.22 + 0.006, steep * smoothstep(0.16, 0.0, abs(wl - 0.66 + (wa.b - 0.5) * 0.12)) * 0.55);      // how high it once stood
        float band = smoothstep(0.52, 0.04, wl + (wa.r - 0.5) * 0.42), slime = smoothstep(0.62, 0.02, abs(wl - 0.10) + (wa.g - 0.5) * 0.45) * smoothstep(0.02, 0.22, lumW + 0.10);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.33, 0.29), band);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.016, 0.022, 0.006), vec3(0.052, 0.066, 0.018), wa.g) * (0.5 + 2.6 * lumW), slime * 0.72);
        if (wl < 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.017, 0.018, 0.009), smoothstep(0.0, -0.8, wl) * 0.85); }`;
