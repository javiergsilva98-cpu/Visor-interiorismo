import type { Opt, Sel, View, Zone } from './project';
import { optIn } from './project';
import { detectChange, type Change, type Pt } from './detect-change';
import { PanelError } from './panel';

// Imágenes en el navegador: preparar lo que se sube, componer variantes y crear máscaras.

export const imgUrl = (ref: string) => (ref.startsWith('a:') ? `/_blob/${ref.slice(2)}` : ref);
const cache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(ref: string) {
  let p = cache.get(ref);
  if (!p) {
    const im = new Image();
    im.src = imgUrl(ref);
    p = im.decode().then(() => im);
    p.catch(() => cache.delete(ref)); // un fallo de red no debe quedarse para siempre
    if (cache.size > 80) cache.delete(cache.keys().next().value!);
    cache.set(ref, p);
  }
  return p;
}

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('canvas'))), type, q));

const DIRECT = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_SIDE = 3840, MAX_SIDE_PANO = 8192, MAX_BYTES = 6 * 1024 * 1024;
export type Prepared = { blob: Blob; width: number; height: number; pano: boolean };
/** Los renders salen del programa en 4K o más y a menudo en PNG: se reducen aquí para que suban y se abran rápido. */
export async function prepareImage(file: File): Promise<Prepared> {
  let b: ImageBitmap;
  try { b = await createImageBitmap(file); } catch { throw new PanelError(`No se puede abrir «${file.name}». Expórtalo como JPG, PNG o WebP.`); }
  const pano = Math.abs(b.width / b.height - 2) < 0.03; // equirectangular 2:1, mismo criterio que el visor
  const k = Math.min(1, (pano ? MAX_SIDE_PANO : MAX_SIDE) / Math.max(b.width, b.height));
  const out = { width: Math.round(b.width * k), height: Math.round(b.height * k), pano };
  if (k === 1 && DIRECT.has(file.type) && file.size <= MAX_BYTES) { b.close(); return { blob: file, ...out }; }
  const c = canvas(out.width, out.height), x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return { blob: await toBlob(c, 'image/jpeg', 0.92), ...out };
}

/* ---------- componer una vista con sus opciones: misma lógica que prepare() en visor/index.html ---------- */
const layers = (v: View, sel: Sel) => [...v.zones].sort((a, b) => +!!b.full - +!!a.full).map((z) => [z, optIn(z, sel)] as const).filter(([, o]) => o?.src);
/** Clave para saber si dos selecciones dejan la vista igual. */
export const viewKey = (v: View, sel: Sel) => [v.base, ...layers(v, sel).map(([z, o]) => `${o.src}|${o.mask ?? JSON.stringify([z.pts, z.more, z.f])}`)].join('\n');

export async function composeView(v: View, sel: Sel, width: number): Promise<HTMLCanvasElement> {
  const base = await loadImage(v.base), W = Math.min(width, base.naturalWidth), H = Math.round((W * base.naturalHeight) / base.naturalWidth);
  const out = canvas(W, H), x = out.getContext('2d')!;
  x.drawImage(base, 0, 0, W, H);
  for (const [z, o] of layers(v, sel)) x.drawImage(await cutout(z, o, W, H), 0, 0);
  return out;
}
async function cutout(z: Zone, o: Opt, W: number, H: number) {
  const [im, mask] = await Promise.all([loadImage(o.src!), o.mask ? loadImage(o.mask) : null]);
  const m = canvas(W, H), mx = m.getContext('2d')!;
  if (mask) mx.drawImage(mask, 0, 0, W, H);
  else {
    const f = ((z.f ?? 12) * W) / 1400, path = new Path2D();
    for (const ring of [z.pts, ...(z.more ?? [])]) { ring.forEach(([a, b], i) => (i ? path.lineTo((a / 100) * W, (b / 100) * H) : path.moveTo((a / 100) * W, (b / 100) * H))); path.closePath(); }
    if (f > 0.5) { mx.shadowColor = '#000'; mx.shadowBlur = f; mx.shadowOffsetX = W * 4; mx.translate(-W * 4, 0); }
    mx.fill(path);
  }
  const t = canvas(W, H), tx = t.getContext('2d')!;
  tx.drawImage(im, 0, 0, W, H); tx.globalCompositeOperation = 'destination-in'; tx.drawImage(m, 0, 0);
  return t;
}

/* ---------- detección ---------- */
const DETECT_W = 960;
export async function sameFrame(base: string, src: string) {
  const [a, b] = await Promise.all([loadImage(base), loadImage(src)]);
  return Math.abs(a.naturalWidth / a.naturalHeight / (b.naturalWidth / b.naturalHeight) - 1) < 0.015;
}
export async function analyse(base: string, src: string, region?: Pt[] | null, exact = false): Promise<Change & { width: number; height: number }> {
  const [a, b] = await Promise.all([loadImage(base), loadImage(src)]);
  const w = Math.min(DETECT_W, a.naturalWidth), h = Math.round((w * a.naturalHeight) / a.naturalWidth);
  const px = (im: HTMLImageElement) => { const x = canvas(w, h).getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h); };
  return { ...detectChange(px(a), px(b), region, exact), width: w, height: h };
}
export function maskCanvas(c: Change & { width: number; height: number }, rgb: [number, number, number] = [255, 255, 255], strength = 1) {
  const out = canvas(c.width, c.height), x = out.getContext('2d')!, d = x.createImageData(c.width, c.height);
  for (let i = 0; i < c.mask.length; i++) { d.data.set(rgb, i * 4); d.data[i * 4 + 3] = c.mask[i] * strength; }
  x.putImageData(d, 0, 0);
  return out;
}
/** WebP con transparencia. Safari no sabe crearlo y devuelve PNG, que también vale. */
export const maskBlob = (c: Change & { width: number; height: number }) => toBlob(maskCanvas(c), 'image/webp', 0.9);
