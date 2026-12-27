// A quarter of the memory for pictures on phones: the graphics chip packs what lies uncompressed on it into ASTC 4×4 blocks (one
// byte per point instead of four), once, behind the curtain. The three.js texture stays the same object, only the WebGL
// texture inside is another one: no material, shader or format changes. Pictures without alpha only.
//   const press = createSqueezer(renderer);  press.ready → can this device do it (tried out with a small picture)
//   press.squeeze([textures of one picture]) → bytes saved, 0 when it is left alone (alpha, odd size, not on the graphics card yet)
//   press.gather(roots, more) → lists for squeeze(): every picture that materials below `roots` use, those of one source together
// A block: one line through colour space, ends with 8 bits per channel, sixteen places on it with 3 bits. The ends come from the main
// axis of the sixteen colours and one round of least squares.

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAG = (array, srgb) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform ${array ? 'sampler2DArray' : 'sampler2D'} tSrc; uniform int uLayer, uLevel; uniform ivec2 uSize, uFrom;
out uvec4 o;
vec3 point(ivec2 p) {
  p = min(p, uSize - 1);
  vec3 c = clamp(texelFetch(tSrc, ${array ? 'ivec3(p, uLayer)' : 'p'}, uLevel).rgb, 0.0, 1.0);
  ${srgb ? 'c = mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));' : ''}
  return c;
}
uvec4 bits;
void put(uint v, int at, int n) {
  int w = at >> 5, s = at & 31;
  bits[w] |= v << s;
  if (s + n > 32) bits[w + 1] |= v >> (32 - s);
}
void main() {
  ivec2 at = (ivec2(gl_FragCoord.xy) - uFrom) * 4;
  vec3 c[16], mid = vec3(0.0);
  for (int i = 0; i < 16; i++) { c[i] = point(at + ivec2(i & 3, i >> 2)); mid += c[i]; }
  mid /= 16.0;
  mat3 co = mat3(0.0);
  for (int i = 0; i < 16; i++) { vec3 d = c[i] - mid; co += outerProduct(d, d); }
  vec3 axis = vec3(0.577);
  float big = max(co[0][0], max(co[1][1], co[2][2]));
  axis = big == co[0][0] ? co[0] : big == co[1][1] ? co[1] : co[2];                  // never at a right angle to the longest way
  for (int i = 0; i < 6; i++) { float l = length(axis); axis = l > 1e-9 ? co * (axis / l) : vec3(0.577); }
  float l = length(axis); axis = l > 1e-12 ? axis / l : vec3(0.57735);
  float lo = 9.0, hi = -9.0;
  for (int i = 0; i < 16; i++) { float t = dot(c[i] - mid, axis); lo = min(lo, t); hi = max(hi, t); }
  vec3 a = clamp(mid + axis * lo, 0.0, 1.0), b = clamp(mid + axis * hi, 0.0, 1.0);
  // places on the line, then the line that fits these places best
  for (int round_ = 0; round_ < 2; round_++) {
    vec3 d = b - a; float dd = dot(d, d);
    if (dd < 1e-7) break;
    float aa = 0.0, ab = 0.0, bb = 0.0; vec3 ax = vec3(0.0), bx = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      float w = floor(clamp(dot(c[i] - a, d) / dd, 0.0, 1.0) * 7.0 + 0.5) / 7.0, v = 1.0 - w;
      aa += v * v; ab += v * w; bb += w * w; ax += c[i] * v; bx += c[i] * w;
    }
    float det = aa * bb - ab * ab;
    if (abs(det) < 1e-5) break;
    a = clamp((ax * bb - bx * ab) / det, 0.0, 1.0); b = clamp((bx * aa - ax * ab) / det, 0.0, 1.0);
  }
  uvec3 ea = uvec3(a * 255.0 + 0.5), eb = uvec3(b * 255.0 + 0.5);
  if (ea.r + ea.g + ea.b > eb.r + eb.g + eb.b) { uvec3 t = ea; ea = eb; eb = t; }    // the other way round would mean another way of writing colours
  a = vec3(ea) / 255.0; b = vec3(eb) / 255.0;
  bits = uvec4(0u);
  put(0x53u, 0, 11);                                                              // 4 × 4 places of 3 bits, one plane
  put(8u, 13, 4);                                                                 // one part; ends as plain RGB
  put(ea.r, 17, 8); put(eb.r, 25, 8); put(ea.g, 33, 8); put(eb.g, 41, 8); put(ea.b, 49, 8); put(eb.b, 57, 8);
  vec3 d = b - a; float dd = max(dot(d, d), 1e-9);
  for (int i = 0; i < 16; i++) {
    uint w = uint(clamp(dot(c[i] - a, d) / dd, 0.0, 1.0) * 7.0 + 0.5);
    for (int k = 0; k < 3; k++) { int p = 127 - (i * 3 + k); bits[p >> 5] |= ((w >> k) & 1u) << (p & 31); }      // from the far end, turned round
  }
  o = bits;
}`;

export function createSqueezer(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_compressed_texture_astc'), programs = new Map();
  const left = new WeakSet(), RGBA = 1023, BYTES = 1009;
  let frame = null, page = null, vao = null, checked = null;

  function program(array, srgb) {
    const key = `${array}${srgb}`;
    if (programs.has(key)) return programs.get(key);
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG(array, srgb)]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`squeeze: ${gl.getProgramInfoLog(p)}`);
    const u = Object.fromEntries(['tSrc', 'uLayer', 'uLevel', 'uSize', 'uFrom'].map((n) => [n, gl.getUniformLocation(p, n)]));
    const e = { p, u }; programs.set(key, e);
    return e;
  }

  /** WebGL texture with all its smaller steps → a packed one. */
  function pack(from, { width, height, depth, levels, array, srgb }) {
    const target = array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, format = srgb ? ext.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR : ext.COMPRESSED_RGBA_ASTC_4x4_KHR;
    const { p, u } = program(array, srgb), bw = Math.ceil(width / 4), bh = Math.ceil(height / 4);
    frame ??= gl.createFramebuffer(); vao ??= gl.createVertexArray();
    // all steps of one picture on one page: the first below, the smaller ones side by side above it; so it is read back once
    const steps = [], high = bh + (levels > 1 ? Math.ceil(bh / 2) : 0);
    for (let level = 0, x = 0; level < levels; level++) { const w = Math.max(1, width >> level), h = Math.max(1, height >> level), nx = Math.ceil(w / 4), ny = Math.ceil(h / 4); steps.push({ level, w, h, nx, ny, x: level ? x : 0, y: level ? bh : 0 }); if (level) x += nx; }
    const wide = Math.max(bw, ...steps.map((e) => e.x + e.nx)), data = new Uint32Array(wide * high * 4);
    page = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, page); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, wide, high);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, page, 0);
    const to = gl.createTexture();
    try {
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('squeeze: no target');
      gl.bindTexture(target, to);
      if (array) gl.texStorage3D(target, levels, format, width, height, depth); else gl.texStorage2D(target, levels, format, width, height);
      for (const cap of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(cap);
      gl.colorMask(true, true, true, true); gl.bindVertexArray(vao); gl.useProgram(p); gl.uniform1i(u.tSrc, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
      for (let z = 0; z < depth; z++) {
        gl.bindTexture(target, from); gl.uniform1i(u.uLayer, z);
        for (const e of steps) { gl.viewport(e.x, e.y, e.nx, e.ny); gl.uniform1i(u.uLevel, e.level); gl.uniform2i(u.uSize, e.w, e.h); gl.uniform2i(u.uFrom, e.x, e.y); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        gl.readPixels(0, 0, wide, high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, data);
        gl.bindTexture(target, to);
        for (const e of steps) {
          const part = new Uint32Array(e.nx * e.ny * 4);
          for (let y = 0; y < e.ny; y++) part.set(data.subarray(((e.y + y) * wide + e.x) * 4, ((e.y + y) * wide + e.x + e.nx) * 4), y * e.nx * 4);
          const bytes = new Uint8Array(part.buffer);
          if (array) gl.compressedTexSubImage3D(target, e.level, 0, 0, z, e.w, e.h, 1, format, bytes); else gl.compressedTexSubImage2D(target, e.level, 0, 0, e.w, e.h, format, bytes);
        }
      }
      return to;
    } catch (err) { gl.deleteTexture(to); throw err; } finally { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(page); page = null; }
  }

  /** Holes in a picture show in its small steps, too. */
  function solid(from, { width, height, depth, levels, array }) {
    const level = Math.max(0, Math.min(levels - 1, Math.floor(Math.log2(Math.max(width, height))) - 4)), w = Math.max(1, width >> level), h = Math.max(1, height >> level), data = new Uint8Array(w * h * 4);
    frame ??= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    try {
      for (let z = 0; z < depth; z++) {
        if (array) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, from, level, z); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, from, level);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
        for (let i = 3; i < data.length; i += 4) if (data[i] < 254) return false;
      }
      return true;
    } finally { gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  }

  /** Pack a small picture, look at it again and compare: only a device that gives back what went in is trusted. */
  function tryOut() {
    if (!ext || !ext.getSupportedProfiles?.().includes('ldr')) return false;
    const n = 16, data = new Uint8Array(n * n * 4), src = gl.createTexture();
    for (let i = 0; i < n * n; i++) { const x = i % n, y = (i / n) | 0; data.set([40 + x * 11, 60 + x * 8 + y, 30 + x * 6 + y * 2, 255], i * 4); }
    let packed = null, seen = null, view = null;
    try {
      while (gl.getError());
      gl.activeTexture(gl.TEXTURE0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      gl.bindTexture(gl.TEXTURE_2D, src); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      packed = pack(src, { width: n, height: n, depth: 1, levels: 1, array: false, srgb: false });
      // draw it plainly into a small target and read that
      view = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform sampler2D t; out vec4 o; void main() { o = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }']]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(view, s); gl.deleteShader(s); }
      gl.linkProgram(view); gl.useProgram(view);
      seen = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, seen); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, seen, 0);
      gl.bindTexture(gl.TEXTURE_2D, packed); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.viewport(0, 0, n, n); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const back = new Uint8Array(n * n * 4); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, back);
      let worst = 0; for (let i = 0; i < back.length; i++) worst = Math.max(worst, Math.abs(back[i] - data[i]));
      press.worst = worst;
      return worst <= 12 && gl.getError() === 0;
    } catch (err) { console.warn(`[kapitel1] ${err?.message ?? err}`); return false; } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      for (const t of [src, packed, seen]) if (t) gl.deleteTexture(t);
      if (view) gl.deleteProgram(view);
      renderer.resetState();
    }
  }

  const press = {
    worst: -1, saved: 0, count: 0,
    get ready() { return (checked ??= tryOut()); },
    /** @param {import('three').Texture[]} list textures that share one picture (three.js keeps one WebGL texture for them), already uploaded with all mip steps */
    squeeze(list, upload = false) {
      if (gl.isContextLost() || !press.ready) return 0;
      if (upload && list.every((t) => t.version > 0 && t.format === RGBA && t.type === BYTES && t.image?.width >= 256)) for (const t of list) renderer.initTexture(t);
      if (!list.some((t) => renderer.properties.get(t).__webglTexture)) return 0;
      for (const t of list) if (!renderer.properties.get(t).__webglTexture) renderer.initTexture(t);      // three.js would hand the old storage to whoever comes later
      const [texture] = list, props = list.map((t) => renderer.properties.get(t)).filter((q) => q.__webglTexture), from = props[0]?.__webglTexture, { width, height, depth = 1 } = texture.image ?? {};
      if (!from || left.has(from) || texture.format !== RGBA || texture.type !== BYTES || !width || width % 4 || height % 4 || width < 256) return 0;
      if (props.some((q) => q.__webglTexture !== from)) { left.add(from); return 0; }                  // the same picture lies there twice in two ways
      const array = !!texture.isDataArrayTexture, what = { width, height, depth: array ? depth : 1, array, srgb: texture.colorSpace === 'srgb', levels: texture.generateMipmaps ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1 }, target = array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
      let to;
      try {
        if (!solid(from, what)) { left.add(from); return 0; }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, from);
        const keep = [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER, gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].map((k) => [k, gl.getTexParameter(target, k)]), any = gl.getExtension('EXT_texture_filter_anisotropic');
        const sharp = any ? gl.getTexParameter(target, any.TEXTURE_MAX_ANISOTROPY_EXT) : 1;
        to = pack(from, what);
        gl.bindTexture(target, to);
        for (const [k, v] of keep) gl.texParameteri(target, k, v);
        if (any && sharp > 1) gl.texParameterf(target, any.TEXTURE_MAX_ANISOTROPY_EXT, sharp);
      } catch (err) { console.warn(`[kapitel1] ${err?.message ?? err}`); checked = false; return 0; } finally { renderer.resetState(); }
      gl.deleteTexture(from);
      for (const q of props) q.__webglTexture = to;
      left.add(to);
      const saved = width * height * what.depth * 3 * (what.levels > 1 ? 1.333 : 1);
      press.saved += saved; press.count++;
      return saved;
    },
    gather(roots, more = []) {
      const by = new Map(), add = (t) => { if (!t?.isTexture || t.isRenderTargetTexture) return; if (!by.has(t.source)) by.set(t.source, new Set()); by.get(t.source).add(t); };
      const table = (u) => { for (const k in u) { const v = u[k]?.value; if (v?.isTexture) add(v); else if (Array.isArray(v)) v.forEach(add); } };
      for (const root of roots) root.traverse((o) => { if (o.layers.mask >>> 0 === 0x80000000) return;                    /* the old look, never drawn */ for (const m of [o.material ?? []].flat()) { for (const k in m) add(m[k]); table(m.uniforms); table(m.userData?.uniforms); } });
      for (const u of more) table(u);
      return [...by.values()].map((set) => [...set]);
    },
  };
  return press;
}

/** When to pack. root(): what is being drawn; more: tables of uniforms with further pictures. */
export function createPress({ renderer, root, more = [], on = true }) {
  let press = null, due = false, at = 0;
  const ready = () => on && (press ??= createSqueezer(renderer())).ready, lists = () => press.gather([root()], more);
  return {
    get stats() { return press; },
    /** Behind the curtain: everything. upload: also what has not been on the graphics card yet, one after the other, so that memory never peaks. */
    async all(upload = false) {
      if (!ready()) return;
      let n = 0;
      for (const list of lists()) if (press.squeeze(list, upload) && ++n % 4 === 0) await new Promise((done) => { setTimeout(done); });
      due = false;
    },
    /** One picture that has just been uploaded. */
    now(list) { if (press && ready()) press.squeeze(list); },
    /** Finer pictures came while somebody plays: one() then takes one of them now and then. */
    later() { due = true; },
    one() {
      const now = performance.now();
      if (!due || now < at || !ready()) return;
      at = now + 250;
      for (const list of lists()) if (press.squeeze(list)) return;
      due = false;
    },
  };
}
