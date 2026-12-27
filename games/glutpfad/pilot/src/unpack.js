// Files may lie on the server packed with gzip under their usual names (tools/pack.mjs): models are geometry, and geometry shrinks
// by half. Whoever loads bytes calls unpack(); files that are not packed come back untouched.
//   const bytes = await unpack(buffer)
const isPacked = (b) => b.byteLength > 18 && b[0] === 0x1f && b[1] === 0x8b && b[2] === 8;

/** @param {ArrayBuffer} buffer @returns {Promise<ArrayBuffer>} */
export async function unpack(buffer) {
  const bytes = new Uint8Array(buffer);
  if (!isPacked(bytes)) return buffer;
  if (typeof DecompressionStream === 'function') return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return inflate(bytes);
}

const LENGTH = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const FAR = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Code lengths → table of 32768 entries (symbol << 4 | length), indexed by the next 15 bits as they come from the stream. */
function table(lengths) {
  const out = new Uint16Array(32768), next = new Uint16Array(16), count = new Uint16Array(16);
  for (const l of lengths) count[l]++;
  count[0] = 0;
  for (let l = 1, code = 0; l < 16; l++) { code = (code + count[l - 1]) << 1; next[l] = code; }
  lengths.forEach((l, symbol) => {
    if (!l) return;
    let code = next[l]++, turned = 0;
    for (let i = 0; i < l; i++) { turned = (turned << 1) | (code & 1); code >>= 1; }
    for (let i = turned; i < 32768; i += 1 << l) out[i] = (symbol << 4) | l;
  });
  return out;
}
let fixed = null;

/** RFC 1951 and 1952 for browsers without DecompressionStream (Safari before 16.4). */
export function inflate(src) {
  let at = 10, bits = 0, held = 0, to = 0;
  const flags = src[3];
  if (flags & 4) at += 2 + src[at] + (src[at + 1] << 8);
  for (const f of [8, 16]) if (flags & f) { while (src[at++]); }
  if (flags & 2) at += 2;
  const n = src.length, size = new DataView(src.buffer, src.byteOffset).getUint32(n - 4, true), out = new Uint8Array(size);
  const need = (k) => { while (held < k) { bits |= (src[at++] ?? 0) << held; held += 8; } };
  const take = (k) => { if (!k) return 0; need(k); const v = bits & ((1 << k) - 1); bits >>>= k; held -= k; return v; };
  const symbol = (t) => { need(15); const e = t[bits & 32767], l = e & 15; if (!l) throw new Error('packed file is damaged'); bits >>>= l; held -= l; return e >> 4; };
  for (let last = 0; !last;) {
    last = take(1);
    const kind = take(2);
    if (kind === 3) throw new Error('packed file is damaged');
    if (kind === 0) {
      at -= held >> 3; bits = held = 0;                      // back to whole bytes
      const length = src[at] | (src[at + 1] << 8); at += 4;
      out.set(src.subarray(at, at + length), to); at += length; to += length;
      continue;
    }
    let codes, ways;
    if (kind === 1) [codes, ways] = fixed ??= [table(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))), table(new Array(30).fill(5))];
    else {
      const nCodes = take(5) + 257, nWays = take(5) + 1, nOrder = take(4) + 4, small = new Array(19).fill(0), all = [];
      for (let i = 0; i < nOrder; i++) small[ORDER[i]] = take(3);
      const first = table(small);
      while (all.length < nCodes + nWays) {
        const s = symbol(first);
        if (s < 16) all.push(s);
        else { const v = s === 16 ? all[all.length - 1] : 0; for (let k = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7); k > 0; k--) all.push(v); }
      }
      codes = table(all.slice(0, nCodes)); ways = table(all.slice(nCodes));
    }
    for (;;) {
      const s = symbol(codes);
      if (s < 256) { out[to++] = s; continue; }
      if (s === 256) break;
      const length = LENGTH[s - 257] + take(LENGTH_BITS[s - 257]), w = symbol(ways), back = FAR[w] + take(w < 4 ? 0 : (w >> 1) - 1);
      if (back > to || to + length > size) throw new Error('packed file is damaged');
      for (let i = 0; i < length; i++, to++) out[to] = out[to - back];
    }
  }
  if (to !== size) throw new Error('packed file is damaged');
  return out.buffer;
}
