// Detecta qué cambia entre el render base y una variante hecha con la misma cámara.
// Devuelve la máscara (alfa 0-255) y el contorno en % de la imagen, que es lo que usa el visor para recortar y señalar la zona.

export type Pt = [number, number];
export type Change = { mask: Uint8ClampedArray; rings: Pt[][]; area: number }; // area: fracción de la imagen que cambia (0-1)
type Pixels = { data: Uint8ClampedArray; width: number; height: number };

const WEAK = 2.6, STRONG = 2.1; // diferencia de color (Lab) a partir de la que hay cambio, y cuántas veces más para que sea seguro
const MIN_BLOB = 0.0012, MIN_REL = 0.03; // manchas más pequeñas que esto (de la imagen / de la mayor) son ruido del render

/** region: polígono en %. Limita la búsqueda; con exact, se toma tal cual sin mirar qué cambia. */
export function detectChange(a: Pixels, b: Pixels, region?: Pt[] | null, exact = false): Change {
  const w = a.width, h = a.height, n = w * h;
  const inside = region && region.length > 2 ? fillPolygon(region, w, h) : null;
  let on: Uint8Array;
  if (exact && inside) on = inside;
  else {
    const d = blur(distance(a, b, w, h), w, h, 1);
    // El grano y la compresión suben la diferencia en toda la imagen; se mide en la parte que menos cambia.
    const weak = Math.min(Math.max(WEAK, percentile(d, 0.2) * 5), 14), strong = weak * STRONG;
    on = new Uint8Array(n);
    for (let i = 0; i < n; i++) on[i] = d[i] >= weak && (!inside || inside[i]) ? (d[i] >= strong ? 2 : 1) : 0;
    on = keepBlobs(on, w, h);
    on = erode(dilate(on, w, h, 4), w, h, 4); // une huecos finos
    fillHoles(on, w, h, n * 0.004);
    on = dilate(on, w, h, 1); // un píxel de margen para que no asome el borde del mueble original
  }
  let count = 0;
  for (let i = 0; i < n; i++) count += on[i];
  const soft = blur(Float32Array.from(on, (v) => v * 255), w, h, exact ? 3 : 1);
  return { mask: Uint8ClampedArray.from(soft), rings: outline(on, w, h), area: count / n };
}

function distance(a: Pixels, b: Pixels, w: number, h: number) {
  const n = w * h, out = new Float32Array(n);
  const A = lab(a.data, w, h), B = lab(b.data, w, h);
  for (let i = 0; i < n; i++) out[i] = Math.hypot((A[0][i] - B[0][i]) * 0.8, A[1][i] - B[1][i], A[2][i] - B[2][i]);
  return out;
}

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
function lab(d: Uint8ClampedArray, w: number, h: number) {
  const n = w * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = LIN[d[p]], g = LIN[d[p + 1]], b = LIN[d[p + 2]];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
    L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
  }
  return [blur(L, w, h, 1), blur(A, w, h, 2), blur(B, w, h, 2)];
}

/** Desenfoque de caja separable. */
function blur(src: Float32Array, w: number, h: number, r: number) {
  const pass = (s: Float32Array, len: number, lines: number, step: number, jump: number) => {
    const o = new Float32Array(s.length), k = 2 * r + 1;
    for (let l = 0; l < lines; l++) {
      const at = (i: number) => s[l * jump + Math.min(len - 1, Math.max(0, i)) * step];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < len; i++) { o[l * jump + i * step] = sum / k; sum += at(i + r + 1) - at(i - r); }
    }
    return o;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

function percentile(d: Float32Array, q: number) {
  const hist = new Uint32Array(512);
  for (const v of d) hist[Math.min(511, (v * 8) | 0)]++;
  let acc = 0;
  for (let i = 0; i < 512; i++) { acc += hist[i]; if (acc >= d.length * q) return i / 8; }
  return 0;
}

function dilate(m: Uint8Array, w: number, h: number, r: number) { return morph(m, w, h, r, 1); }
function erode(m: Uint8Array, w: number, h: number, r: number) { return morph(m, w, h, r, 0); }
function morph(m: Uint8Array, w: number, h: number, r: number, hit: 0 | 1) {
  const pass = (s: Uint8Array, len: number, lines: number, step: number, jump: number) => {
    const o = new Uint8Array(s.length);
    for (let l = 0; l < lines; l++) {
      let last = -Infinity; // distancia al último píxel que manda
      const near = new Uint8Array(len);
      for (let i = 0; i < len; i++) { if ((s[l * jump + i * step] ? 1 : 0) === hit) last = i; if (i - last <= r) near[i] = 1; }
      last = Infinity;
      for (let i = len - 1; i >= 0; i--) { if ((s[l * jump + i * step] ? 1 : 0) === hit) last = i; if (last - i <= r) near[i] = 1; }
      for (let i = 0; i < len; i++) o[l * jump + i * step] = near[i] ? hit : 1 - hit;
    }
    return o;
  };
  return pass(pass(m, w, h, 1, w), h, w, w, 1);
}

/** Recorre manchas conectadas de píxeles que cumplen test. */
function blobs(w: number, h: number, test: (i: number) => boolean, visit: (pixels: Int32Array, edge: boolean) => void) {
  const n = w * h, seen = new Uint8Array(n), stack = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s] || !test(s)) continue;
    let top = 0, read = 0, edge = false;
    stack[top++] = s; seen[s] = 1;
    while (read < top) {
      const i = stack[read++], x = i % w, y = (i / w) | 0;
      if (!x || !y || x === w - 1 || y === h - 1) edge = true;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !seen[j] && test(j)) { seen[j] = 1; stack[top++] = j; }
    }
    visit(stack.slice(0, top), edge);
  }
}

function keepBlobs(on: Uint8Array, w: number, h: number) {
  const list: { px: Int32Array; strong: number }[] = [];
  blobs(w, h, (i) => on[i] > 0, (px) => { let strong = 0; for (const i of px) if (on[i] === 2) strong++; if (strong) list.push({ px, strong }); });
  const max = Math.max(0, ...list.map((b) => b.px.length)), out = new Uint8Array(w * h);
  for (const b of list) if (b.px.length >= Math.max(w * h * MIN_BLOB, max * MIN_REL) && b.strong / b.px.length > 0.12) for (const i of b.px) out[i] = 1;
  return out;
}
function fillHoles(on: Uint8Array, w: number, h: number, max: number) {
  blobs(w, h, (i) => !on[i], (px, edge) => { if (!edge && px.length <= max) for (const i of px) on[i] = 1; });
}

export function fillPolygon(ring: Pt[], w: number, h: number) {
  const out = new Uint8Array(w * h), p = ring.map(([x, y]) => [(x / 100) * w, (y / 100) * h]);
  for (let y = 0; y < h; y++) {
    const xs: number[] = [], cy = y + 0.5;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > cy !== p[j][1] > cy) xs.push(p[i][0] + ((cy - p[i][1]) / (p[j][1] - p[i][1])) * (p[j][0] - p[i][0]));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(w, Math.round(xs[k + 1])); x++) out[y * w + x] = 1;
  }
  return out;
}

/** Contornos exteriores de las manchas mayores, simplificados y en %. El primero es el más grande. */
function outline(on: Uint8Array, w: number, h: number): Pt[][] {
  const list: Int32Array[] = [];
  blobs(w, h, (i) => on[i] > 0, (px) => list.push(px));
  list.sort((a, b) => b.length - a.length);
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  return list.slice(0, 5).filter((b) => b.length > w * h * MIN_BLOB / 2).map((px) => {
    const own = new Uint8Array(w * h);
    let start = px[0];
    for (const i of px) { own[i] = 1; if (i < start) start = i; }
    const is = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && own[y * w + x] === 1;
    // Camina por las aristas dejando la mancha a la derecha.
    const pts: Pt[] = [], sx = start % w, sy = (start / w) | 0;
    let x = sx, y = sy, d = 0;
    do {
      pts.push([x, y]);
      x += DIRS[d][0]; y += DIRS[d][1];
      const right = d === 0 ? is(x, y) : d === 1 ? is(x - 1, y) : d === 2 ? is(x - 1, y - 1) : is(x, y - 1);
      const left = d === 0 ? is(x, y - 1) : d === 1 ? is(x, y) : d === 2 ? is(x - 1, y) : is(x - 1, y - 1);
      if (left) d = (d + 3) % 4; else if (!right) d = (d + 1) % 4;
    } while ((x !== sx || y !== sy) && pts.length < 4 * w * h);
    return simplify(pts, 1.6).map(([a, b]): Pt => [+((a / w) * 100).toFixed(2), +((b / h) * 100).toFixed(2)]);
  }).filter((r) => r.length > 2);
}

function simplify(p: Pt[], tol: number): Pt[] {
  if (p.length < 4) return p;
  const keep = new Uint8Array(p.length), mid = p.length >> 1, stack: [number, number][] = [[0, mid], [mid, p.length - 1]];
  keep[0] = keep[mid] = keep[p.length - 1] = 1;
  while (stack.length) {
    const [s, e] = stack.pop()!, [ax, ay] = p[s], [bx, by] = p[e], len = Math.hypot(bx - ax, by - ay) || 1;
    let far = 0, at = -1;
    for (let i = s + 1; i < e; i++) { const q = Math.abs((bx - ax) * (ay - p[i][1]) - (ax - p[i][0]) * (by - ay)) / len; if (q > far) { far = q; at = i; } }
    if (at > 0 && far > tol) { keep[at] = 1; stack.push([s, at], [at, e]); }
  }
  return p.filter((_, i) => keep[i]);
}
