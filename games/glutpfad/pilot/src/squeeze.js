// A quarter of the memory for pictures on phones: the graphics chip packs what lies uncompressed on it into ASTC 4×4 blocks (one
// byte per point instead of four), once, behind the curtain. The three.js texture stays the same object, only the WebGL
// texture inside is another one: no material, shader or format changes. A picture with holes (hair, torn cloth, leaves)
// takes a second way: colour and alpha on one line together.
//   const press = createSqueezer(renderer);  press.ready → can this device do it (tried out with a small picture)
//   press.squeeze([textures of one picture]) → bytes saved, 0 when it is left alone (odd size, not on the graphics card yet)
//   press.squeezeSoftly([…])                 the same in small pieces while somebody plays
//   press.gather(roots, more) → lists for squeeze(): every picture that materials below `roots` use, those of one source together
// No chip is trusted: every packed picture is drawn next to the original and compared at 4096 points per layer and step before it
// takes its place; if colours, brightness or alpha are off, the original stays and nobody notices.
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

/** The same for a picture with holes and soft edges: the line runs through colour and alpha at once, with four places on it. A block without any hole goes the way above. */
const FRAG_A = (array, srgb) => FRAG(array, srgb).replace('uvec4 bits;', `float alpha(ivec2 p) { return clamp(texelFetch(tSrc, ${array ? 'ivec3(min(p, uSize - 1), uLayer)' : 'min(p, uSize - 1)'}, uLevel).a, 0.0, 1.0); }
uvec4 bits;`).replace('void main() {', `void holes(ivec2 at) {
  vec4 c[16], mid = vec4(0.0);
  for (int i = 0; i < 16; i++) { ivec2 p = at + ivec2(i & 3, i >> 2); c[i] = vec4(point(p), alpha(p)); mid += c[i]; }
  mid /= 16.0;
  mat4 co = mat4(0.0);
  for (int i = 0; i < 16; i++) { vec4 d = c[i] - mid; co += outerProduct(d, d); }
  vec4 axis = co[0]; for (int k = 1; k < 4; k++) if (co[k][k] > dot(axis, axis) / max(length(axis), 1e-9)) axis = co[k];
  for (int i = 0; i < 8; i++) { float l = length(axis); axis = l > 1e-9 ? co * (axis / l) : vec4(0.5); }
  float l = length(axis); axis = l > 1e-12 ? axis / l : vec4(0.5);
  float lo = 9.0, hi = -9.0;
  for (int i = 0; i < 16; i++) { float t = dot(c[i] - mid, axis); lo = min(lo, t); hi = max(hi, t); }
  vec4 a = clamp(mid + axis * lo, 0.0, 1.0), b = clamp(mid + axis * hi, 0.0, 1.0);
  for (int round_ = 0; round_ < 2; round_++) {
    vec4 d = b - a; float dd = dot(d, d);
    if (dd < 1e-7) break;
    float aa = 0.0, ab = 0.0, bb = 0.0; vec4 ax = vec4(0.0), bx = vec4(0.0);
    for (int i = 0; i < 16; i++) {
      float w = floor(clamp(dot(c[i] - a, d) / dd, 0.0, 1.0) * 3.0 + 0.5) / 3.0, v = 1.0 - w;
      aa += v * v; ab += v * w; bb += w * w; ax += c[i] * v; bx += c[i] * w;
    }
    float det = aa * bb - ab * ab;
    if (abs(det) < 1e-5) break;
    a = clamp((ax * bb - bx * ab) / det, 0.0, 1.0); b = clamp((bx * aa - ax * ab) / det, 0.0, 1.0);
  }
  uvec4 ea = uvec4(a * 255.0 + 0.5), eb = uvec4(b * 255.0 + 0.5);
  if (ea.r + ea.g + ea.b > eb.r + eb.g + eb.b) { uvec4 t = ea; ea = eb; eb = t; }
  a = vec4(ea) / 255.0; b = vec4(eb) / 255.0;
  bits = uvec4(0u);
  put(0x42u, 0, 11);                                                              // 4 × 4 places of 2 bits, one plane
  put(12u, 13, 4);                                                                // one part; ends as plain RGBA
  put(ea.r, 17, 8); put(eb.r, 25, 8); put(ea.g, 33, 8); put(eb.g, 41, 8); put(ea.b, 49, 8); put(eb.b, 57, 8); put(ea.a, 65, 8); put(eb.a, 73, 8);
  vec4 d = b - a; float dd = max(dot(d, d), 1e-9);
  for (int i = 0; i < 16; i++) {
    uint w = uint(clamp(dot(c[i] - a, d) / dd, 0.0, 1.0) * 3.0 + 0.5);
    for (int k = 0; k < 2; k++) { int p = 127 - (i * 2 + k); bits[p >> 5] |= ((w >> k) & 1u) << (p & 31); }
  }
  o = bits;
}
void main() {`).replace('* 4;\n  vec3 c[16]', `* 4;
  float full = 1.0; for (int i = 0; i < 16; i++) full = min(full, alpha(at + ivec2(i & 3, i >> 2)));
  if (full < 0.998) { holes(at); return; }
  vec3 c[16]`);

/** Same places of both pictures side by side: how far apart, 128 = equal (sRGB pictures are compared as the eye sees them). */
const LOOK = 64;                       // points per side that are compared, per layer and step
const JUDGE = (array, srgb) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform ${array ? 'sampler2DArray' : 'sampler2D'} tSrc, tNew; uniform int uLayer, uLevel; uniform ivec2 uSize, uFrom;
out vec4 o;
vec3 eye(vec3 c) { c = clamp(c, 0.0, 1.0); return ${srgb ? 'mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c))' : 'c'}; }
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy) - uFrom, p = min((q * uSize) / ${LOOK} + ((q.yx * 5) & 3), uSize - 1);
  o = vec4((eye(texelFetch(tNew, ${array ? 'ivec3(p, uLayer)' : 'p'}, uLevel).rgb) - eye(texelFetch(tSrc, ${array ? 'ivec3(p, uLayer)' : 'p'}, uLevel).rgb)) * 0.5 + 0.50196, texelFetch(tNew, ${array ? 'ivec3(p, uLayer)' : 'p'}, uLevel).a);
}`;
/** With holes: a colour nobody sees counts half (in tables of numbers all count), and the holes themselves are compared (alpha of the result: 128 = equal). */
const JUDGE_A = (array, srgb) => JUDGE(array, srgb).replace(/o = vec4\([^;]*;/, `vec4 a = texelFetch(tNew, ${array ? 'ivec3(p, uLayer)' : 'p'}, uLevel), b = texelFetch(tSrc, ${array ? 'ivec3(p, uLayer)' : 'p'}, uLevel);
  o = vec4((eye(a.rgb) - eye(b.rgb)) * ${srgb ? '(0.5 + 0.5 * b.a)' : '1.0'}, a.a - b.a) * 0.5 + 0.50196;`);
/** What a block of four by four points may cost: mean of all differences, shift of one channel, share of points that are far off (out of 255). */
const FINE = { mean: 7, shift: 2.5, far: 44, share: 0.03 };
/** The smallest steps (up to 16 points wide) are a handful of blocks that mix everything; nobody sees them, only gross mistakes count. */
const TINY = { mean: 40, shift: 40, far: 44, share: 1 };

export function createSqueezer(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_compressed_texture_astc'), programs = new Map();
  const left = new WeakSet(), RGBA = 1023, BYTES = 1009;
  let frame = null, vao = null, checked = null;

  function program(kind, array, srgb) {
    const key = `${kind}${array}${srgb}`;
    if (programs.has(key)) return programs.get(key);
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, ({ judge: JUDGE, judgeA: JUDGE_A, packA: FRAG_A }[kind] ?? FRAG)(array, srgb)]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`squeeze: ${gl.getProgramInfoLog(p)}`);
    const u = Object.fromEntries(['tSrc', 'tNew', 'uLayer', 'uLevel', 'uSize', 'uFrom'].map((n) => [n, gl.getUniformLocation(p, n)]));
    const e = { p, u }; programs.set(key, e);
    return e;
  }
  /** A page to draw on and read back. */
  function sheet(format, w, h) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    return t;
  }
  function onto(t) {
    frame ??= gl.createFramebuffer(); vao ??= gl.createVertexArray();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('squeeze: no target');
    for (const cap of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(cap);
    gl.colorMask(true, true, true, true); gl.bindVertexArray(vao); for (const i of [1, 0]) { gl.bindSampler(i, null); gl.activeTexture(gl.TEXTURE0 + i); }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
  }
  /** What was drawn, as numbers: at once, or (soft) as soon as the graphics chip has got that far. */
  function* read(soft, w, h, format, type, out) {
    if (!soft) { gl.readPixels(0, 0, w, h, format, type, out); return; }
    const buffer = gl.createBuffer();
    try {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, out.byteLength, gl.STREAM_READ);
      gl.readPixels(0, 0, w, h, format, type, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      yield sync;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out);
    } finally { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(buffer); }
  }

  /** WebGL texture with all its smaller steps → a packed one that was looked at again and found equal; throws when it is not. Every `yield` is a place to stop for a while. */
  function* pack(from, { width, height, depth, levels, array, srgb }, soft = false, holes = false) {
    const target = array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, format = srgb ? ext.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR : ext.COMPRESSED_RGBA_ASTC_4x4_KHR;
    const bw = Math.ceil(width / 4), bh = Math.ceil(height / 4);
    // all steps of one picture on one page: the first below, the smaller ones side by side above it; so it is read back once
    const steps = [], high = bh + (levels > 1 ? Math.ceil(bh / 2) : 0);
    for (let level = 0, x = 0; level < levels; level++) { const w = Math.max(1, width >> level), h = Math.max(1, height >> level), nx = Math.ceil(w / 4), ny = Math.ceil(h / 4); steps.push({ level, w, h, nx, ny, x: level ? x : 0, y: level ? bh : 0 }); if (level) x += nx; }
    const wide = Math.max(bw, ...steps.map((e) => e.x + e.nx)), data = new Uint32Array(wide * high * 4);
    let page = null, seen = null, to = null, good = false;
    try {
      while (gl.getError()) { /* not ours */ }
      page = sheet(gl.RGBA32UI, wide, high);
      to = gl.createTexture(); gl.bindTexture(target, to);
      if (array) gl.texStorage3D(target, levels, format, width, height, depth); else gl.texStorage2D(target, levels, format, width, height);
      for (let z = 0; z < depth; z++) {
        const { p, u } = program(holes ? 'packA' : 'pack', array, srgb);
        onto(page); gl.useProgram(p); gl.uniform1i(u.tSrc, 0);
        gl.bindTexture(target, from); gl.uniform1i(u.uLayer, z);
        for (const e of steps) { gl.viewport(e.x, e.y, e.nx, e.ny); gl.uniform1i(u.uLevel, e.level); gl.uniform2i(u.uSize, e.w, e.h); gl.uniform2i(u.uFrom, e.x, e.y); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        yield* read(soft, wide, high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, data);
        gl.activeTexture(gl.TEXTURE0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.bindTexture(target, to);
        for (const e of steps) {
          const part = new Uint32Array(e.nx * e.ny * 4);
          for (let y = 0; y < e.ny; y++) part.set(data.subarray(((e.y + y) * wide + e.x) * 4, ((e.y + y) * wide + e.x + e.nx) * 4), y * e.nx * 4);
          const bytes = new Uint8Array(part.buffer);
          if (array) gl.compressedTexSubImage3D(target, e.level, 0, 0, z, e.w, e.h, 1, format, bytes); else gl.compressedTexSubImage2D(target, e.level, 0, 0, e.w, e.h, format, bytes);
        }
        if (soft) yield null;
      }
      // Trust nobody: every layer and every step, compared with what it was (of many layers each step on some of them).
      const looks = []; for (let z = 0; z < depth; z++) for (let level = 0; level < levels; level++) if (!level || depth < 4 || (level + z) % 4 === 0) looks.push([z, level]);
      const cols = Math.min(16, looks.length), rows = Math.ceil(looks.length / cols), across = LOOK * cols * 4, part = new Uint8Array(LOOK * LOOK * 4);
      const back = new Uint8Array(across * LOOK * rows), { p, u } = program(holes ? 'judgeA' : 'judge', array, srgb);
      seen = sheet(gl.RGBA8, LOOK * cols, LOOK * rows); onto(seen); gl.useProgram(p); gl.uniform1i(u.tSrc, 0); gl.uniform1i(u.tNew, 1);
      gl.bindTexture(target, from); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(target, to);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      looks.forEach(([z, level], i) => { const x = (i % cols) * LOOK, y = Math.floor(i / cols) * LOOK; gl.viewport(x, y, LOOK, LOOK); gl.uniform1i(u.uLayer, z); gl.uniform1i(u.uLevel, level); gl.uniform2i(u.uSize, Math.max(1, width >> level), Math.max(1, height >> level)); gl.uniform2i(u.uFrom, x, y); gl.drawArrays(gl.TRIANGLES, 0, 3); });
      yield* read(soft, LOOK * cols, LOOK * rows, gl.RGBA, gl.UNSIGNED_BYTE, back);
      for (let i = 0; i < looks.length; i++) {
        const from = Math.floor(i / cols) * LOOK * across + (i % cols) * LOOK * 4;
        for (let y = 0; y < LOOK; y++) part.set(back.subarray(from + y * across, from + y * across + LOOK * 4), y * LOOK * 4);
        judge(part, looks[i], Math.max(width, height) >> looks[i][1] <= 16 ? TINY : FINE, Math.max(width, height) >> looks[i][1] <= 4, holes);
      }
      const e = gl.getError(); if (e) throw new Error(`squeeze: WebGL error ${e}`);
      good = true;
      return to;
    } finally { gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const t of [page, seen, good ? null : to]) if (t) gl.deleteTexture(t); }
  }
  function judge(d, where, most, single = false, holes = false) {                  // single: all of a costume in one block, loud colours side by side; no fault of the chip
    const n = d.length / 4, shift = [0, 0, 0], K = holes ? 4 : 3; let sum = 0, far = 0; if (holes) shift.push(0);
    for (let i = 0; i < d.length; i += 4) {
      let worst = 0;
      for (let k = 0; k < K; k++) { const e = (d[i + k] - 128) * 2; shift[k] += e; sum += Math.abs(e); worst = Math.max(worst, Math.abs(e)); }
      if (worst > most.far) far++;
      if (!holes && d[i + 3] < 254) throw new Error(`squeeze: holes at ${where}`);
    }
    const mean = sum / n / K, off = Math.max(...shift.map((x) => Math.abs(x) / n));
    if (mean > most.mean || off > most.shift || far / n > most.share) throw Object.assign(new Error(`squeeze: not the same picture (${mean.toFixed(1)}, ${off.toFixed(1)}, ${(far / n).toFixed(3)}) at ${where}`), { mild: single || mean < 24 && off < 8 });
    if (most === FINE) press.worst = { mean: Math.max(press.worst.mean, mean), shift: Math.max(press.worst.shift, off), share: Math.max(press.worst.share, far / n) };
  }
  const atOnce = (work) => { for (;;) { const r = work.next(); if (r.done) return r.value; } };
  /** The picture was put away or changed meanwhile. */
  const gone = ({ list, from }) => list.some((t) => { const now = renderer.properties.get(t).__webglTexture; return now !== undefined && now !== from; }) || !list.some((t) => renderer.properties.get(t).__webglTexture === from);
  /** In small pieces between the pictures of the game; its state is put back at every stop. */
  async function between(work, job) {
    for (;;) {
      let r;
      try { r = work.next(); } finally { renderer.resetState(); }
      if (r.done) return r.value;
      const sync = r.value;
      for (let i = 0; ; i++) {
        await new Promise((done) => { setTimeout(done, 12); });
        if (gl.isContextLost() || gone(job)) { if (sync) gl.deleteSync(sync); try { work.return(); } finally { renderer.resetState(); } return null; }
        if (!sync || i > 250 || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) break;
      }
      if (sync) gl.deleteSync(sync);
    }
  }

  /** Holes in a picture show in its small steps, too. */
  function* solid(from, { width, height, depth, levels, array }, soft) {
    const level = Math.max(0, Math.min(levels - 1, Math.floor(Math.log2(Math.max(width, height))) - 4)), w = Math.max(1, width >> level), h = Math.max(1, height >> level), data = new Uint8Array(w * h * 4);
    frame ??= gl.createFramebuffer();
    try {
      for (let z = 0; z < depth; z++) {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        if (array) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, from, level, z); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, from, level);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
        yield* read(soft, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
        for (let i = 3; i < data.length; i += 4) if (data[i] < 254) return false;
      }
      return true;
    } finally { gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  }

  /** A small picture of every kind (hard edges, loud colours, soft slopes; sRGB, layers, small steps) goes through the whole way first. */
  function tryOut() {
    if (!ext || !ext.getSupportedProfiles?.().includes('ldr')) return false;
    const n = 256, tests = [];
    try {
      while (gl.getError()) { /* not ours */ }
      const data = new Uint8Array(n * n * 4), loud = [[230, 40, 30], [30, 200, 60], [40, 60, 220], [240, 230, 40], [250, 250, 250], [6, 5, 8], [128, 128, 255], [200, 30, 190]];
      for (let i = 0; i < n * n; i++) {
        const x = i % n, y = (i / n) | 0, c = loud[(x >> 6) + 4 * ((y >> 6) & 1)];
        data.set(y < 128 ? [...c, 255] : [40 + x * 0.75, 200 - x / 2 + ((y >> 2) & 15), 30 + x / 2 + y / 4, 255], i * 4);
      }
      for (const [array, srgb, holes] of [[false, true], [false, false], [true, true], [false, true, true], [true, false, true]]) {
        if (holes) for (let i = 0; i < n * n; i++) { const x = i % n, y = (i / n) | 0; data[i * 4 + 3] = y < 128 ? ((x >> 5) + (y >> 5)) % 2 ? 255 : 0 : Math.max(0, Math.min(255, (x - 40) * 2)); }
        const target = array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, src = gl.createTexture(), format = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, levels = 5;                   // down to one block per colour
        tests.push(src);
        gl.activeTexture(gl.TEXTURE0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES, gl.UNPACK_IMAGE_HEIGHT]) gl.pixelStorei(k, 0);
        gl.bindTexture(target, src);
        if (array) { gl.texStorage3D(target, levels, format, n, n, 2); for (const z of [0, 1]) gl.texSubImage3D(target, 0, 0, 0, z, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, data); } else { gl.texStorage2D(target, levels, format, n, n); gl.texSubImage2D(target, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, data); }
        gl.generateMipmap(target); gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        tests.push(atOnce(pack(src, { width: n, height: n, depth: array ? 2 : 1, levels, array, srgb }, false, holes)));
      }
      return gl.getError() === 0;
    } catch (err) { console.info(`[kapitel1] pictures stay as they are: ${err?.message ?? err}`); return false; } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      for (const t of tests) if (t) gl.deleteTexture(t);
      renderer.resetState();
    }
  }

  /** Is this a picture that can be packed? → what pack() needs to know, or null. */
  function plan(list, upload) {
    if (gl.isContextLost() || !press.ready) return null;
    if (upload && list.every((t) => t.version > 0 && t.format === RGBA && t.type === BYTES && t.image?.width >= 256)) for (const t of list) renderer.initTexture(t);
    if (!list.some((t) => renderer.properties.get(t).__webglTexture)) return null;
    for (const t of list) if (!renderer.properties.get(t).__webglTexture) renderer.initTexture(t);      // three.js would hand the old storage to whoever comes later
    const [texture] = list, props = list.map((t) => renderer.properties.get(t)).filter((q) => q.__webglTexture), from = props[0]?.__webglTexture, { width, height, depth = 1 } = texture.image ?? {};
    if (!from || left.has(from) || texture.format !== RGBA || texture.type !== BYTES || !width || width % 4 || height % 4 || width < 256 || texture.mipmaps?.length > 1) return null;
    if (props.some((q) => q.__webglTexture !== from)) { left.add(from); return null; }                  // the same picture lies there twice in two ways
    const array = !!texture.isDataArrayTexture, what = { width, height, depth: array ? depth : 1, array, srgb: texture.colorSpace === 'srgb', levels: texture.generateMipmaps ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1 };
    return { list, from, what };
  }
  /** The packed picture takes the place of the old one. @returns {number} bytes saved */
  function swap({ list, from, what }, to) {
    const target = what.array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    if (gone({ list, from })) { gl.deleteTexture(to); return 0; }
    const props = list.map((t) => renderer.properties.get(t)).filter((q) => q.__webglTexture === from);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, from);
    const keep = [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER, gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].map((k) => [k, gl.getTexParameter(target, k)]), any = gl.getExtension('EXT_texture_filter_anisotropic');
    const sharp = any ? gl.getTexParameter(target, any.TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    gl.bindTexture(target, to);
    for (const [k, v] of keep) gl.texParameteri(target, k, v);
    if (any && sharp > 1) gl.texParameterf(target, any.TEXTURE_MAX_ANISOTROPY_EXT, sharp);
    renderer.resetState();
    gl.deleteTexture(from);
    for (const q of props) q.__webglTexture = to;
    left.add(to);
    const saved = what.width * what.height * what.depth * 3 * (what.levels > 1 ? 1.333 : 1);
    press.saved += saved; press.count++;
    return saved;
  }
  /** This picture stays as it is (mild: it is only too busy for blocks); when the chip itself got it wrong, nothing more is packed on this device. */
  function refuse({ from, list }, err) {
    left.add(from); press.refused++;
    console.info(`[kapitel1] ${list[0].name || 'a picture'} ${list[0].image?.width} stays as it is: ${err?.message ?? err}`);
    if (!err?.mild || press.refused > 8 && press.refused > press.count / 2) checked = false;
    return 0;
  }

  let busy = false;
  const press = {
    /** Largest differences found so far in pictures that were looked at (out of 255; share of points far off). */
    worst: { mean: 0, shift: 0, share: 0 }, saved: 0, count: 0, refused: 0,
    get ready() { return (checked ??= tryOut()); },
    get busy() { return busy; },
    /** @param {import('three').Texture[]} list textures that share one picture (three.js keeps one WebGL texture for them), already uploaded with all mip steps */
    squeeze(list, upload = false) {
      const job = plan(list, upload);
      if (!job) return 0;
      let to;
      try { to = atOnce(pack(job.from, job.what, false, !atOnce(solid(job.from, job.what, false)))); } catch (err) { return refuse(job, err); } finally { renderer.resetState(); }
      return swap(job, to);
    },
    /** The same while somebody plays: a little per picture of the game. */
    async squeezeSoftly(list) {
      if (busy) return 0;
      const job = plan(list, false);
      if (!job) return 0;
      busy = true;
      try {
        const whole = await between(solid(job.from, job.what, true), job);
        if (whole === null) return 0;
        const to = await between(pack(job.from, job.what, true, !whole), job); return to ? swap(job, to) : 0;
      } catch (err) { return refuse(job, err); } finally { busy = false; }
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

/** Can this device do it? Tried out on a small canvas of its own before anything is loaded; phones that cannot are given smaller pictures. */
export function canSqueeze() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (!gl) return false;
    const good = createSqueezer({ getContext: () => gl, resetState() {} }).ready;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return good;
  } catch { return false; }
}

/** When to pack. root(): what is being drawn; more: tables of uniforms with further pictures. */
export function createPress({ renderer, root, more = [], on = true }) {
  let press = null, due = false, at = 0, waiting = false;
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
    /** One picture that has just been uploaded while somebody plays. */
    async now(list) { if (!press || !ready()) return; for (let i = 0; press.busy && i < 100; i++) await new Promise((done) => { setTimeout(done, 30); }); await press.squeezeSoftly(list); },
    /** Finer pictures came while somebody plays: one() then takes one of them now and then. */
    later() { due = true; },
    one() {
      const now = performance.now();
      if (!due || now < at || !ready()) return;
      at = now + 250;
      if (press.busy || waiting) return;
      waiting = true;
      (async () => { for (const list of lists()) if (await press.squeezeSoftly(list)) return; due = false; })().finally(() => { waiting = false; });
    },
  };
}
