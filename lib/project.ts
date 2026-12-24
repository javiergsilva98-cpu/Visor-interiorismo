import { slugify } from './slugs';
import { fillPolygon, type Pt } from './detect-change';

// Datos de un proyecto (projects.data): el mismo JSON que lee el visor. Aquí se crean y editan desde la página del proyecto.
// Los campos que esta página no conoce se conservan siempre: el editor del visor también escribe en este objeto.

export type Opt = { id: string; name: string; mat?: string; price?: number; lead?: string; link?: string; src: string | null; mask?: string };
/** full: la opción cambia la vista entera. same: id de la zona de otra vista donde sale el mismo elemento. */
export type Zone = { id: string; name: string; pts: Pt[]; more?: Pt[][]; f?: number; full?: boolean; same?: string; opts: Opt[] };
export type View = { id: string; name: string; short?: string; base: string; pano?: boolean; room?: string; plan: { x: number; y: number; a: number } | null; zones: Zone[]; hs: unknown[] };
export type Sel = Record<string, string>;
export type Look = { id: string; name: string; desc?: string; sel: Sel };
export type Update = { id: string; date: string; title: string; text?: string; imgs?: string[] };
export type PlanRoom = { id: string; name: string; x: number; y: number; w: number; h: number };
export type ProjectData = {
  v: 2; title: string; studio: string; desc?: string; contact?: { whatsapp?: string; email?: string };
  rooms: { id: string; name: string }[]; views: View[]; plan: string | null; planRooms?: PlanRoom[];
  looks: Look[]; fixed: { id: string; name: string; price?: number }[]; updates: Update[];
};
/** Lo que se edita en la página. client y notes son del estudio: no van en data, que es lo que recibe el cliente. */
export type ProjectDoc = { id: string; slug: string; title: string; client: string; notes: string; published: boolean; archived: boolean; data: ProjectData; rev: string };

export interface ProjectStore {
  demo: boolean;
  create(p: { title: string; client: string; notes: string; slug: string; data: ProjectData }): Promise<string>;
  get(id: string): Promise<ProjectDoc | null>;
  /** Guarda si nadie lo ha cambiado desde doc.rev. Devuelve la nueva rev, o null si hay otra versión más reciente. */
  save(doc: ProjectDoc): Promise<string | null>;
  /** Sube una imagen ya preparada y devuelve la referencia que se guarda en data. */
  upload(projectId: string, file: Blob): Promise<string>;
}

export const uid = () => crypto.randomUUID().slice(0, 8);
export const emptyData = (title: string, studio: string): ProjectData => ({ v: 2, title, studio, rooms: [], views: [], plan: null, looks: [], fixed: [], updates: [] });

const baseRoom = (s: string) => s.replace(/\s*\d+$/, '').trim() || s;

/** Completa lo que falte sin perder nada. Las vistas creadas en el visor no tienen estancia: se deduce de su nombre corto. */
export function normalize(raw: unknown, title: string, studio: string): ProjectData {
  const d = { ...emptyData(title, studio), ...(raw && typeof raw === 'object' ? structuredClone(raw) : {}) } as ProjectData;
  for (const k of ['rooms', 'views', 'looks', 'fixed', 'updates'] as const) if (!Array.isArray(d[k])) (d as Record<string, unknown>)[k] = [];
  d.title = title;
  for (const v of d.views) {
    v.zones = Array.isArray(v.zones) ? v.zones : []; v.hs ??= []; v.plan ??= null;
    if (d.rooms.some((r) => r.id === v.room)) continue;
    const name = baseRoom(v.short || v.name || 'Vista');
    let r = d.rooms.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!r) d.rooms.push(r = { id: uid(), name });
    v.room = r.id;
  }
  return d;
}

/* ---------- estancias y vistas ---------- */
export const viewsOf = (d: ProjectData, room: string) => d.views.filter((v) => v.room === room);
/** Orden de las vistas = orden de las estancias. Las que conservan el nombre automático («Salón», «Salón 2») se renumeran. */
export function relabel(d: ProjectData, room?: string, oldName?: string) {
  d.views = d.rooms.flatMap((r) => viewsOf(d, r.id));
  for (const r of d.rooms) {
    const names = [r.name, ...(r.id === room && oldName ? [oldName] : [])];
    const auto = (s?: string) => !s || names.some((n) => s === n || (s.startsWith(n + ' ') && /^\d+$/.test(s.slice(n.length + 1))));
    viewsOf(d, r.id).forEach((v, i) => {
      const label = i ? `${r.name} ${i + 1}` : r.name;
      if (auto(v.short)) v.short = label;
      if (auto(v.name)) v.name = label;
    });
  }
}
export function dropView(d: ProjectData, id: string) {
  const gone = d.views.find((v) => v.id === id)?.zones ?? [];
  d.views = d.views.filter((v) => v.id !== id);
  for (const z of gone) dropZoneRefs(d, z.id);
  relabel(d);
}

const ROOMS: [string, RegExp][] = [
  ['Salón', /sal[oó]n|living|estar|tv|alzado/i], ['Comedor', /comedor|dining/i], ['Cocina', /cocina|kitchen/i],
  ['Dormitorio', /dormi|habitaci|suite|bed/i], ['Baño', /ba[nñ]o|aseo|bath/i], ['Recibidor', /recibidor|entrada|hall/i],
  ['Despacho', /despacho|estudio|office/i], ['Terraza', /terraza|balc|jard|patio/i], ['Pasillo', /pasillo|distribuidor/i],
];
export const COMMON_ROOMS = ROOMS.map((r) => r[0]);
export const guessRoom = (file: string) => ROOMS.find(([, re]) => re.test(file.normalize('NFC')))?.[0] ?? 'Sin clasificar';
/** «sofa-verde_salvia.jpg» → «Sofa verde salvia» */
export const nameFromFile = (file: string) => {
  const s = file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return s ? s[0].toUpperCase() + s.slice(1) : '';
};

/* ---------- variaciones ---------- */
export const UNNAMED = 'Elemento sin nombre';
export const FULL: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
export const allZones = (d: ProjectData) => d.views.flatMap((v) => v.zones.map((z) => [v, z] as const));
export const rootId = (d: ProjectData, z: Zone) => (z.same && allZones(d).some(([, q]) => q.id === z.same) ? z.same : z.id);
const twins = (d: ProjectData, z: Zone) => { const r = rootId(d, z); return allZones(d).filter(([, q]) => rootId(d, q) === r).sort((a, b) => +(b[1].id === r) - +(a[1].id === r)); };
export const optIn = (z: Zone, sel: Sel) => z.opts.find((o) => o.id === sel[z.id]) ?? z.opts[0];

function dropZoneRefs(d: ProjectData, id: string) {
  // Si era la zona de referencia, la primera gemela ocupa su lugar para que el elemento se siga contando una sola vez.
  const orphans = allZones(d).map(([, z]) => z).filter((z) => z.same === id);
  orphans.forEach((z, i) => { if (i) z.same = orphans[0].id; else delete z.same; });
  for (const l of d.looks) delete l.sel[id];
}
export function dropZone(d: ProjectData, id: string) {
  for (const v of d.views) v.zones = v.zones.filter((z) => z.id !== id);
  dropZoneRefs(d, id);
}
export function dropOpt(d: ProjectData, zoneId: string, optId: string) {
  const z = allZones(d).find(([, q]) => q.id === zoneId)?.[1];
  if (!z) return;
  z.opts = z.opts.filter((o) => o.id !== optId);
  if (z.opts.length < 2) dropZone(d, zoneId); // solo queda el original: ya no hay nada que elegir
  else for (const l of d.looks) if (l.sel[zoneId] === optId) delete l.sel[zoneId];
}

/** Parecido (0-1) entre dos áreas; con inside, qué parte de la primera queda dentro de la segunda. Sirve para saber si una variante nueva es otra opción de un elemento que ya existe. */
export function overlap(a: Pt[][], b: Pt[][], inside = false) {
  const S = 128, fill = (rings: Pt[][]) => { const m = new Uint8Array(S * S); for (const r of rings) fillPolygon(r, S, S).forEach((v, i) => { if (v) m[i] = 1; }); return m; };
  const A = fill(a), B = fill(b);
  let both = 0, any = 0;
  for (let i = 0; i < A.length; i++) { if (A[i] && B[i]) both++; if (A[i] || (!inside && B[i])) any++; }
  return any ? both / any : 0;
}
export const ringsOf = (z: Zone) => [z.pts, ...(z.more ?? [])];

/* ---------- importes: mismas reglas que el visor (items() en visor/index.html) ---------- */
export type Line = { view: View; zone: Zone; opt: Opt; price: number; extra: boolean };
const styleOf = (v: View, sel: Sel) => { for (const z of v.zones) if (z.full) { const o = optIn(z, sel); if (o !== z.opts[0]) return o; } return null; };
export function lines(d: ProjectData, sel: Sel): Line[] {
  const out: Line[] = [];
  for (const [view, zone] of allZones(d)) {
    if (rootId(d, zone) !== zone.id) continue;
    let q = zone, opt = optIn(zone, sel);
    if (opt === zone.opts[0]) for (const [, t] of twins(d, zone)) { const p = optIn(t, sel); if (p !== t.opts[0]) { q = t; opt = p; break; } }
    const std = opt === q.opts[0], pack = !zone.full && (styleOf(view, sel)?.price ?? 0) > 0;
    if (std && (zone.full || pack)) continue;
    const price = Number(opt.price) || 0;
    out.push({ view, zone, opt, extra: pack, price: pack ? Math.max(0, price - (Number(zone.opts[0].price) || 0)) : price });
  }
  return out;
}
export const fixedTotal = (d: ProjectData) => d.fixed.reduce((t, f) => t + (Number(f.price) || 0), 0);
export const total = (d: ProjectData, sel: Sel) => lines(d, sel).reduce((t, l) => t + l.price, 0) + fixedTotal(d);

/** Elegir una opción arrastra al mismo elemento en las demás vistas; un estilo completo limpia los elementos sueltos de su vista. */
export function choose(d: ProjectData, sel: Sel, zone: Zone, opt: Opt): Sel {
  const n = { ...sel, [zone.id]: opt.id }, std = opt === zone.opts[0];
  for (const [v, t] of twins(d, zone)) {
    if (t.id !== zone.id) { const p = std ? undefined : t.opts.find((o) => o.name === opt.name); if (p) n[t.id] = p.id; else delete n[t.id]; }
    if (zone.full) for (const q of v.zones) if (!q.full) delete n[q.id];
  }
  return n;
}

/* ---------- plano dibujado ---------- */
export const PLAN_W = 24, PLAN_H = 16, CELL = 50; // cuadrícula del dibujo
/** Se guarda como SVG dentro del propio proyecto: no ocupa almacenamiento y se ve nítido a cualquier tamaño. */
export function planSvg(rooms: PlanRoom[]): string | null {
  if (!rooms.length) return null;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), W = PLAN_W * CELL, H = PLAN_H * CELL;
  const body = rooms.map((r) => {
    const x = r.x * CELL, y = r.y * CELL, w = r.w * CELL, h = r.h * CELL, size = Math.min(30, (w * 1.5) / Math.max(4, r.name.length));
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#1c1b19" stroke-width="7"/><text x="${x + w / 2}" y="${y + h - 18}" text-anchor="middle" font-family="sans-serif" font-size="${size.toFixed(1)}" fill="#625d56">${esc(r.name)}</text>`;
  }).join('');
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#f7f6f3"/>${body}</svg>`);
}

/* ---------- repaso antes de publicar ---------- */
export type SectionId = 'datos' | 'renders' | 'plano' | 'variaciones' | 'propuestas' | 'publicar' | 'avances';
export type Check = { ok: boolean; must?: boolean; text: string; go: SectionId };
export function review(d: ProjectData): Check[] {
  const zones = allZones(d).map(([, z]) => z), roots = zones.filter((z) => rootId(d, z) === z.id);
  const unpriced = roots.flatMap((z) => z.opts.slice(z.full ? 1 : 0)).filter((o) => o.price == null).length;
  const unplaced = d.views.filter((v) => !v.plan).length, unsorted = d.rooms.filter((r) => r.name === 'Sin clasificar' && viewsOf(d, r.id).length).length;
  const lonely = zones.filter((z) => rootId(d, z) !== z.id).flatMap((z) => {
    const root = zones.find((q) => q.id === z.same)!;
    return z.opts.slice(1).filter((o) => !root.opts.some((q) => q.name === o.name));
  }).length;
  const n = (k: number, one: string, many: string) => (k === 1 ? `1 ${one}` : `${k} ${many}`);
  return [
    { ok: d.views.length > 0, must: true, go: 'renders', text: d.views.length ? `${n(d.views.length, 'render', 'renders')} en ${n(d.rooms.filter((r) => viewsOf(d, r.id).length).length, 'estancia', 'estancias')}` : 'Sube al menos un render' },
    ...(unsorted ? [{ ok: false, go: 'renders' as const, text: 'Hay renders sin clasificar: ponles su estancia' }] : []),
    { ok: !!d.desc?.trim(), go: 'datos', text: d.desc?.trim() ? 'Descripción para el cliente' : 'Sin descripción: el cliente no verá ninguna introducción' },
    { ok: !!d.plan && !unplaced, go: 'plano', text: !d.plan ? 'Sin plano: el cliente no podrá situarse en la vivienda' : unplaced ? `${n(unplaced, 'vista', 'vistas')} sin colocar en el plano` : 'Plano con todas las vistas colocadas' },
    { ok: zones.length > 0, go: 'variaciones', text: zones.length ? `${n(roots.length, 'elemento', 'elementos')} para elegir, con ${n(roots.reduce((t, z) => t + z.opts.length, 0), 'opción', 'opciones')}` : 'Sin variaciones: el cliente solo podrá mirar' },
    ...(roots.some((z) => z.name === UNNAMED || !z.name.trim()) ? [{ ok: false, go: 'variaciones' as const, text: 'Hay elementos sin nombre: el cliente no sabrá qué está cambiando' }] : []),
    ...(unpriced ? [{ ok: false, go: 'variaciones' as const, text: `${n(unpriced, 'opción', 'opciones')} sin precio: contarán como 0 €` }] : []),
    ...(lonely ? [{ ok: false, go: 'variaciones' as const, text: `${n(lonely, 'opción', 'opciones')} sin su pareja en la otra vista: revisa que se llamen igual` }] : []),
    { ok: d.looks.length > 0, go: 'propuestas', text: d.looks.length ? n(d.looks.length, 'propuesta', 'propuestas') : 'Sin propuestas: el cliente empezará directamente personalizando' },
  ];
}
export const draftSlug = (title: string, suffix: string) => `${slugify(title, 50) || 'proyecto'}-${suffix}`;

/* ---------- el mismo elemento en varias vistas ---------- */
/** Las gemelas repiten nombre, precio y ficha de la zona de referencia: el visor los empareja por nombre y los enseña en las dos vistas. */
export function syncTwins(d: ProjectData) {
  const zones = allZones(d).map(([, z]) => z);
  for (const z of zones) {
    const root = z.same ? zones.find((q) => q.id === z.same) : undefined;
    if (!root) continue;
    z.name = root.name;
    z.opts.forEach((o, i) => { const r = i ? root.opts.find((q, k) => k > 0 && q.name === o.name) : root.opts[0]; if (r) for (const k of ['name', 'mat', 'price', 'lead', 'link'] as const) if (r[k] === undefined) delete o[k]; else (o as Record<string, unknown>)[k] = r[k]; });
  }
}
/** Dos vistas de la misma estancia con un elemento que se llama igual: casi siempre es el mismo. Se enlaza solo y se puede deshacer. */
export function autoTwin(d: ProjectData, view: View, zone: Zone) {
  if (zone.name === UNNAMED || zone.same) return;
  const root = allZones(d).find(([v, z]) => v.id !== view.id && v.room === view.room && !z.same && z.name === zone.name && !!z.full === !!zone.full)?.[1];
  if (root) zone.same = root.id;
}
export function renameOpt(d: ProjectData, zoneId: string, optId: string, name: string) {
  const all = allZones(d).map(([, z]) => z), z = all.find((q) => q.id === zoneId), o = z?.opts.find((q) => q.id === optId);
  if (!z || !o) return;
  if (o !== z.opts[0]) for (const t of all) if (t.same === z.id) for (const q of t.opts.slice(1)) if (q.name === o.name) q.name = name;
  o.name = name;
}

const ELEMENTS: [string, RegExp][] = [
  ['Sofá', /sof[aá]/i], ['Butaca', /butaca|sill[oó]n/i], ['Alfombra', /alfombra/i], ['Suelo', /suelo|tarima|parquet/i], ['Cortinas', /cortinas?|visillo|estor/i],
  ['Lámpara', /l[aá]mparas?/i], ['Mesillas', /mesillas?/i], ['Mesa', /mesa/i], ['Sillas', /sillas?/i], ['Taburetes', /taburetes?/i], ['Encimera', /encimera/i],
  ['Frentes', /frentes?|puertas/i], ['Salpicadero', /salpicadero|frontal/i], ['Cabecero', /cabecero/i], ['Ropa de cama', /ropa|cama|cojines/i], ['Alicatado', /azulejo|alicatado/i],
  ['Grifería', /grifer[ií]a|grifo/i], ['Mueble', /mueble/i], ['Cuadro', /cuadro/i], ['Paredes', /pared(es)?|pintura/i],
];
/** Del nombre del archivo: qué elemento es y cómo se llama la opción. «salon-sofa-verde.jpg» → Sofá, Verde. style: es un estilo de la estancia entera. */
export function guessVariant(file: string) {
  const full = nameFromFile(file.normalize('NFC')), hit = ELEMENTS.find(([, re]) => re.test(full)), style = /\b(look|estilo|style)\b/i.test(full);
  const noise = (w: string) => /^(tv|v?\d+|look|estilo|style|render|variante|opci[oó]n|final)$/i.test(w) || ROOMS.some(([, re]) => new RegExp(`^(${re.source})\\w*$`, 'i').test(w)) || (!style && !!hit?.[1].test(w));
  const rest = full.split(' ').filter((w) => !noise(w)).join(' ');
  return { zone: hit?.[0] ?? '', opt: nameFromFile(rest) || full, style };
}
