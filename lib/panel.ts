import type { SupabaseClient } from '@supabase/supabase-js';

// Modelo y lecturas del panel del estudio. Lo usan la página (servidor), el panel (navegador) y la demo.

/** 'link': cualquiera con el enlace. 'invite': solo los correos invitados. */
export type Access = 'link' | 'invite';
export type Client = { email: string; seenAt: string | null };
export type Project = {
  id: string; slug: string; title: string; client: string; published: boolean; archived: boolean;
  updatedAt: string; thumb: string | null; // null: todavía no tiene renders
  access: Access; clients: Client[];
};
export type Status = 'new' | 'ok' | 'changes';
export type Response = {
  key: string; kind: 'approval' | 'selection'; id: string; projectId: string; uid: string;
  name: string; version: number; total: number; note: string; text: string; status: Status; reply: string;
  at: string; seen: boolean; // seen: solo en las enviadas sin aprobar
  last: boolean; // false: el mismo cliente ha aprobado después
  email?: string; // solo si entró con un correo invitado
  visor?: string; // enlace para verla sobre los renders
};
export type PanelData = { projects: Project[]; responses: Response[] };

export type Item = { z: string; zone: string; opt: string; price: number; extra?: boolean };
export type Room = { room: string; total: number; items: Item[] };
export type Detail = { rows: Room[]; fixed: { name: string; price: number }[]; base: { name: string; rows: Room[] } | null; prev: { version: number; rows: Room[] } | null };
export type ProjectPatch = Partial<Pick<Project, 'title' | 'client' | 'slug' | 'published' | 'archived' | 'access'>>;

export interface PanelStore {
  demo: boolean;
  load(): Promise<PanelData>;
  createProject(p: { title: string; client: string; slug: string }): Promise<Project>;
  updateProject(id: string, patch: ProjectPatch): Promise<void>;
  addClient(projectId: string, email: string): Promise<void>;
  removeClient(projectId: string, email: string): Promise<void>;
  addRenders(p: Project, files: File[], onStep: (done: number) => void): Promise<void>;
  removeProject(p: Project): Promise<void>;
  detail(r: Response): Promise<Detail>;
  answer(r: Response, status: Status, reply: string): Promise<void>;
  markSeen(r: Response): Promise<void>;
  removeResponse(r: Response): Promise<void>;
}
/** Error con un texto que se puede enseñar tal cual. */
export class PanelError extends Error {}

export const projectPath = (studioSlug: string, projectSlug: string) => `/${studioSlug}/${projectSlug}`;
/** Enlace que se manda al cliente. Único sitio donde se construye. */
export const publicUrl = (origin: string, studioSlug: string, projectSlug: string) => origin + projectPath(studioSlug, projectSlug);

export const isPending = (r: Response) => r.last && (r.kind === 'approval' ? r.status === 'new' : !r.seen);

type Row = Record<string, any>; // filas de PostgREST con alias sobre jsonb: sin tipos generados

const thumbUrl = (src: unknown) => (typeof src === 'string' && src ? (src.startsWith('a:') ? `/_blob/${src.slice(2)}` : src) : null);

/** Lee el panel con la sesión de quien llama: RLS limita las filas a su estudio. */
export async function loadPanel(sb: SupabaseClient, studio: { id: string; slug: string }): Promise<PanelData> {
  const [ps, as, ss, rs, cs] = await Promise.all([
    sb.from('projects').select('id,slug,title,client_name,published,access,archived_at,updated_at,thumb:data->views->0->>base')
      .eq('studio_id', studio.id).order('updated_at', { ascending: false }),
    sb.from('approvals').select('id,project_id,user_id,version,name,total,status,reply,created_at,note:data->>note,text:data->>text,projects!inner(studio_id)')
      .eq('projects.studio_id', studio.id).order('created_at', { ascending: false }).limit(500),
    sb.from('selections').select('project_id,user_id,total,updated_at,note:data->>note,text:data->>text,projects!inner(studio_id)')
      .eq('projects.studio_id', studio.id).order('updated_at', { ascending: false }).limit(500),
    sb.from('selection_reviews').select('project_id,user_id,seen_at').order('seen_at', { ascending: false }).limit(1000),
    sb.from('project_clients').select('project_id,email,user_id,last_seen_at,projects!inner(studio_id)')
      .eq('projects.studio_id', studio.id).order('created_at').limit(1000),
  ]);
  const error = ps.error ?? as.error ?? ss.error ?? rs.error ?? cs.error;
  if (error) throw error;

  const projects = (ps.data as Row[]).map((p): Project => ({
    id: p.id, slug: p.slug, title: p.title, client: p.client_name ?? '', published: p.published,
    archived: !!p.archived_at, updatedAt: p.updated_at, thumb: thumbUrl(p.thumb),
    access: p.access, clients: (cs.data as Row[]).filter((c) => c.project_id === p.id).map((c) => ({ email: c.email, seenAt: c.last_seen_at })),
  }));
  const slugOf = new Map(projects.map((p) => [p.id, p.slug]));
  const seen = new Map((rs.data as Row[]).map((r) => [`${r.project_id}|${r.user_id}`, Date.parse(r.seen_at)]));

  const emails = new Map((cs.data as Row[]).filter((c) => c.user_id).map((c) => [`${c.project_id}|${c.user_id}`, c.email as string]));
  const emailOf = (r: Row) => emails.get(`${r.project_id}|${r.user_id}`);

  const responses: Response[] = [
    ...(as.data as Row[]).map((a): Response => ({
      key: a.id, kind: 'approval', id: a.id, projectId: a.project_id, uid: a.user_id ?? a.id, name: a.name, version: a.version,
      total: Number(a.total ?? 0), note: a.note ?? '', text: a.text ?? '', status: a.status, reply: a.reply ?? '',
      at: a.created_at, seen: true, last: true, email: emailOf(a), visor: `${projectPath(studio.slug, slugOf.get(a.project_id) ?? '')}#aprobaciones-${a.id}`,
    })),
    ...(ss.data as Row[]).map((s): Response => ({
      key: `${s.project_id}|${s.user_id}`, kind: 'selection', id: s.user_id, projectId: s.project_id, uid: s.user_id, name: '', version: 0,
      total: Number(s.total ?? 0), note: s.note ?? '', text: s.text ?? '', status: 'new', reply: '',
      at: s.updated_at, seen: (seen.get(`${s.project_id}|${s.user_id}`) ?? 0) >= Date.parse(s.updated_at), last: true, email: emailOf(s),
    })),
  ];
  return { projects, responses: linkResponses(responses) };
}

/** Ordena por fecha, marca las sustituidas y pone nombre a las enviadas sin aprobar si ese cliente ya aprobó alguna vez. */
export function linkResponses(list: Response[]): Response[] {
  const approvals = list.filter((r) => r.kind === 'approval');
  const same = (a: Response, b: Response) => a.projectId === b.projectId && a.uid === b.uid;
  return list.map((r) => {
    const mine = approvals.filter((a) => same(a, r));
    const last = r.kind === 'approval'
      ? !mine.some((a) => a.version > r.version)
      : !mine.some((a) => Date.parse(a.at) >= Date.parse(r.at));
    return { ...r, last, name: r.name || mine[0]?.name || r.email || 'Cliente sin nombre' };
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export type Diff = { room: string; zone: string; from: string; to: string; delta: number };
/** Diferencias entre dos copias. Un elemento que falta es el que trae de serie el estilo de la estancia (igual que en el visor). */
export function diffRows(a: Room[], b: Room[]): Diff[] {
  const index = (rooms: Room[]) => new Map(rooms.flatMap((r) => r.items.map((i) => [i.z, { ...i, room: r.room }] as const)));
  const A = index(a), B = index(b);
  const out: Diff[] = [];
  for (const k of new Set([...A.keys(), ...B.keys()])) {
    const x = A.get(k), y = B.get(k);
    if (x?.opt === y?.opt) continue;
    const r = (y ?? x)!;
    out.push({ room: r.room, zone: r.zone, from: x?.opt ?? 'Como en el estilo', to: y?.opt ?? 'Como en el estilo', delta: (y?.price ?? 0) - (x?.price ?? 0) });
  }
  return out;
}

/** El detalle llega del navegador del cliente: se normaliza antes de pintarlo. */
export function toDetail(data: Row, prev: { version: number; data: Row } | null): Detail {
  const num = (n: unknown) => (Number.isFinite(Number(n)) ? Number(n) : 0);
  const arr = (x: unknown): Row[] => (Array.isArray(x) ? x.filter((i) => i && typeof i === 'object') : []);
  const rooms = (x: unknown): Room[] => arr(x).map((r) => ({
    room: String(r.room ?? ''), total: num(r.total),
    items: arr(r.items).map((i) => ({ z: String(i.z ?? ''), zone: String(i.zone ?? ''), opt: String(i.opt ?? ''), price: num(i.price), extra: !!i.extra })),
  }));
  return {
    rows: rooms(data.rows),
    fixed: arr(data.fixed).map((f) => ({ name: String(f.name ?? ''), price: num(f.price) })),
    base: data.base && typeof data.base === 'object' ? { name: String(data.base.name ?? ''), rows: rooms(data.base.rows) } : null,
    prev: prev ? { version: prev.version, rows: rooms(prev.data.rows) } : null,
  };
}
