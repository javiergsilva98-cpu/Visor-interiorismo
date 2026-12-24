import { normalize, type ProjectData, type ProjectDoc, type ProjectStore } from '@/lib/project';
import { linkResponses, PanelError, toDetail, type PanelStore, type Project, type Response, type Room } from '@/lib/panel';

// Panel de la demo (/demoestudio/admin): todo ficticio y en memoria, menos las aprobaciones que se hacen en /demoestudio/demo1,
// que el visor guarda en este navegador. Así se puede hacer de cliente y de estudio sin cuenta ni base de datos.
const APK = 'iv-sel-olivo-ap'; // misma clave que usa el visor
type LocalAp = Record<string, any>;
const readLocal = (): LocalAp[] => { try { const a = JSON.parse(localStorage.getItem(APK) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
const ago = (hours: number) => new Date(Date.now() - hours * 3600e3).toISOString();

const room = (name: string, items: [string, string, number][]): Room => ({
  room: name, total: items.reduce((t, i) => t + i[2], 0), items: items.map(([zone, opt, price]) => ({ z: `${name}/${zone}`, zone, opt, price })),
});
const fixed = [{ name: 'Montaje y transporte', price: 950 }];
const totalOf = (rows: Room[]) => rows.reduce((t, r) => t + r.total, 0) + fixed.reduce((t, f) => t + f.price, 0);

const baseSalon = [room('Salón', [['Sofá', 'Lino crudo', 2390], ['Mueble TV', 'Roble natural', 1950]]), room('Comedor', [['Mesa', 'Roble', 1480]])];
const martaV1 = [room('Salón', [['Sofá', 'Terracota suave', 2590], ['Mueble TV', 'Roble natural', 1950]]), room('Comedor', [['Mesa', 'Roble', 1480]])];
const martaV2 = [room('Salón', [['Sofá', 'Verde salvia', 2490], ['Mueble TV', 'Nogal', 2240]]), room('Comedor', [['Mesa', 'Roble', 1480]])];
const cocina = [room('Cocina', [['Frentes', 'Azul petróleo', 4200], ['Encimera', 'Terrazo', 1850], ['Taburetes', 'Negros', 420]])];

// Un solo almacén por pestaña: el panel y la página del proyecto son rutas distintas y comparten los cambios.
let shared: { panel: PanelStore; projects: ProjectStore } | null = null;
export const demoStore = () => (shared ??= build()).panel;
export const demoProjectStore = () => (shared ??= build()).projects;

function build(): { panel: PanelStore; projects: ProjectStore } {
  let projects: Project[] = [
    { id: 'olivo', slug: 'demo1', title: 'Vivienda Olivo · 95 m²', client: 'Clientes de la demo', published: true, archived: false, updatedAt: ago(5), thumb: '/r/olivo/base_salon.jpg', access: 'link', clients: [] },
    { id: 'cocina', slug: 'cocina-petroleo', title: 'Cocina Petróleo', client: 'Familia Robles (ficticia)', published: true, archived: false, updatedAt: ago(49), thumb: '/r/olivo/cocina-frentes-azul-petroleo.jpg', access: 'invite', clients: [{ email: 'robles@example.com', seenAt: ago(50) }, { email: 'lucia@example.com', seenAt: null }] },
    { id: 'suite', slug: 'suite-japandi', title: 'Suite Japandi', client: '', published: false, archived: false, updatedAt: ago(98), thumb: '/r/olivo/dormitorio-look-japandi.jpg', access: 'link', clients: [] },
  ];
  const details: Record<string, LocalAp> = {
    m1: { rows: martaV1, fixed, base: { name: 'Natural', rows: baseSalon } },
    m2: { rows: martaV2, fixed, base: { name: 'Natural', rows: baseSalon } },
    c1: { rows: cocina, fixed, base: null },
  };
  const ap = (id: string, projectId: string, uid: string, name: string, version: number, rows: Room[], at: string, extra: Partial<Response> = {}): Response =>
    ({ key: id, kind: 'approval', id, projectId, uid, name, version, total: totalOf(rows), note: '', text: '', status: 'new', reply: '', at, seen: true, last: true, ...extra });
  let samples: Response[] = [
    ap('m2', 'olivo', 'marta', 'Marta (ejemplo)', 2, martaV2, ago(3), { note: 'Al final preferimos el sofá verde. ¿El mueble de nogal llega a la vez?' }),
    ap('m1', 'olivo', 'marta', 'Marta (ejemplo)', 1, martaV1, ago(52), { status: 'changes', reply: 'El terracota está agotado hasta marzo. ¿Miráis otra tapicería?' }),
    ap('c1', 'cocina', 'robles', 'Familia Robles (ejemplo)', 1, cocina, ago(50), { status: 'ok', reply: 'Confirmado. Pedimos la encimera esta semana.' }),
    { ...ap('s1', 'olivo', 'pablo', '', 0, baseSalon, ago(26)), key: 'olivo|pablo', kind: 'selection', seen: false, note: 'Todavía dudamos con el sofá.', text: 'Salón · Sofá: Lino crudo (2390 €)\nSalón · Mueble TV: Roble natural (1950 €)\nComedor · Mesa: Roble (1480 €)' },
  ];
  const docs = new Map<string, { data: ProjectData; notes: string; rev: number }>();
  const sampleData = async (p: Project): Promise<unknown> => {
    if (p.id === 'olivo') return (await import('@/supabase/ejemplo/vivienda-olivo.json')).default.project;
    return p.thumb ? { views: [{ id: 'v1', name: p.title.split(' ')[0], short: p.title.split(' ')[0], base: p.thumb, plan: null, zones: [], hs: [] }] } : null;
  };
  const sameSlug = (id: string, slug?: string) => { if (slug && projects.some((p) => p.id !== id && p.slug === slug)) throw new PanelError('Ya tienes un proyecto con esa dirección. Prueba otra.'); };
  const isLocal = (r: Response) => !samples.some((s) => s.key === r.key);
  const edit = (id: string, patch: Partial<Project>) => { projects = projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)); };

  const panel: PanelStore = {
    demo: true,
    async load() {
      const own = projects.some((p) => p.id === 'olivo') ? readLocal().map((a): Response => ({
        key: String(a.id), kind: 'approval', id: String(a.id), projectId: 'olivo', uid: String(a.uid), name: String(a.name ?? ''), version: Number(a.v) || 1,
        total: Number(a.total) || 0, note: String(a.note ?? ''), text: String(a.text ?? ''), status: a.status === 'ok' || a.status === 'changes' ? a.status : 'new',
        reply: String(a.reply ?? ''), at: new Date(Number(a.at) || 0).toISOString(), seen: true, last: true, visor: `/demoestudio/demo1#aprobaciones-${a.id}`,
      })) : [];
      return { projects: [...projects].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)), responses: linkResponses([...own, ...samples]) };
    },
    async updateProject(id, patch) {
      sameSlug(id, patch.slug);
      edit(id, patch.archived ? { ...patch, published: false } : patch);
    },
    async addClient(id, email) {
      const p = projects.find((x) => x.id === id)!;
      if (p.clients.some((c) => c.email === email)) throw new PanelError('Ese correo ya tiene acceso.');
      edit(id, { clients: [...p.clients, { email, seenAt: null }] });
    },
    async removeClient(id, email) { edit(id, { clients: projects.find((x) => x.id === id)!.clients.filter((c) => c.email !== email) }); },
    async removeProject(p) { projects = projects.filter((x) => x.id !== p.id); samples = samples.filter((r) => r.projectId !== p.id); },
    async detail(r) {
      if (r.kind === 'selection') return toDetail({}, null);
      if (!isLocal(r)) return toDetail(details[r.id], r.id === 'm2' ? { version: 1, data: details.m1 } : null);
      const all = readLocal(), a = all.find((x) => String(x.id) === r.id);
      const prev = all.filter((x) => Number(x.v) < r.version).sort((x, y) => Number(y.v) - Number(x.v))[0];
      return toDetail(a ?? {}, prev ? { version: Number(prev.v), data: prev } : null);
    },
    async answer(r, status, reply) {
      if (isLocal(r)) localStorage.setItem(APK, JSON.stringify(readLocal().map((a) => (String(a.id) === r.id ? { ...a, status, reply } : a))));
      else samples = samples.map((s) => (s.key === r.key ? { ...s, status, reply } : s));
    },
    async markSeen(r) { samples = samples.map((s) => (s.key === r.key ? { ...s, seen: true } : s)); },
    async removeResponse(r) {
      if (isLocal(r)) localStorage.setItem(APK, JSON.stringify(readLocal().filter((a) => String(a.id) !== r.id)));
      else samples = samples.filter((s) => s.key !== r.key);
    },
  };

  const project: ProjectStore = {
    demo: true,
    async create({ title, client, notes, slug, data }) {
      sameSlug('', slug);
      const id = crypto.randomUUID();
      projects = [{ id, slug, title, client, published: false, archived: false, updatedAt: new Date().toISOString(), thumb: null, access: 'link', clients: [] }, ...projects];
      docs.set(id, { data, notes, rev: 1 });
      return id;
    },
    async get(id): Promise<ProjectDoc | null> {
      const p = projects.find((x) => x.id === id);
      if (!p) return null;
      let d = docs.get(id);
      if (!d) docs.set(id, d = { data: normalize(await sampleData(p), p.title, 'Demo Estudio'), notes: '', rev: 1 });
      return { id, slug: p.slug, title: p.title, client: p.client, published: p.published, archived: p.archived, notes: d.notes, data: { ...d.data, title: p.title }, rev: String(d.rev) };
    },
    async save(d) {
      const old = docs.get(d.id);
      if (!old || String(old.rev) !== d.rev) return null;
      sameSlug(d.id, d.slug);
      docs.set(d.id, { data: d.data, notes: d.notes, rev: old.rev + 1 });
      edit(d.id, { title: d.title, client: d.client, slug: d.slug, published: d.published, thumb: d.data.views[0]?.base ?? null });
      return String(old.rev + 1);
    },
    async upload(_id, file) { return URL.createObjectURL(file); },
  };
  return { panel, projects: project };
}
