// Puente entre el visor (visor/index.html) y Supabase.
// El visor se escribió para el entorno de artefactos de Claude, que expone window.claude.use('db'|'assets'|'user'|'downloads').
// Aquí se implementa esa misma interfaz sobre Supabase, para no tocar el código ni la experiencia del visor.
import { createBrowserClient } from '@supabase/ssr';

type Cfg = { supabaseUrl: string; supabaseKey: string; studioSlug: string; projectSlug: string; projectId: string; studioId: string };
type Row = { id: string; studio_id: string; title: string; data: unknown; published: boolean; can_edit: boolean };

declare global {
  interface Window { __VISOR__?: Cfg; claude?: { use: (name: string) => Promise<unknown> } }
}

const C = window.__VISOR__;
if (C) {
  const sb = createBrowserClient(C.supabaseUrl, C.supabaseKey);
  const MAX_UPLOAD = 15 * 1024 * 1024;
  const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };

  const fetchProject = async (): Promise<Row | null> => {
    const { data, error } = await sb.rpc('get_project', { studio_slug: C.studioSlug, project_slug: C.projectSlug });
    if (error) throw error;
    return (data as Row[] | null)?.[0] ?? null;
  };
  // Versión que se está editando: si el proyecto se guarda desde otra pestaña (la página del proyecto), no se pisa ese trabajo.
  // Se pide antes que los datos; así, si cambia entre medias, se detecta. Solo la recibe el estudio (RLS).
  let rev: string | null = null;
  const revReady = sb.auth.getSession().then(async ({ data }) => {
    if (data.session && !data.session.user.is_anonymous) rev = (await sb.from('projects').select('updated_at').eq('id', C.projectId).maybeSingle()).data?.updated_at ?? null;
  }).catch(() => {});
  let first: Promise<Row | null> | null = fetchProject();
  const projectOnce = () => { const p = first ?? fetchProject(); first = null; return p; };
  const canEditP = first.then((r) => !!r?.can_edit).catch(() => false);

  const currentUserId = async () => (await sb.auth.getSession()).data.session?.user.id ?? null;
  // Quien entra solo con el enlace no tiene cuenta: al enviar su selección se crea una sesión anónima de Supabase.
  const ensureUserId = async () => {
    const id = await currentUserId();
    if (id) return id;
    const { data, error } = await sb.auth.signInAnonymously();
    if (error || !data.user) throw error ?? new Error('No se pudo iniciar la sesión anónima');
    return data.user.id;
  };

  const snap = (d: unknown) => ({ exists: d != null, data: () => d, metadata: { fromCache: false } });

  // Aprobaciones: copia cerrada de la selección. Versión, fecha y estado los pone la base de datos.
  type Approval = { id: string; user_id: string | null; version: number; name: string; data: Record<string, unknown>; total: number | null; status: string; reply: string | null; created_at: string };
  const AP_COLS = 'id,user_id,version,name,data,total,status,reply,created_at';
  const approval = (r: Approval) => ({
    ...r.data, id: r.id, uid: r.user_id ?? r.id, v: r.version, name: r.name, total: Number(r.total ?? 0),
    status: r.status, reply: r.reply ?? '', at: Date.parse(r.created_at),
  });

  const db = {
    doc(path: string) {
      if (path.startsWith('approvals/')) {
        return {
          async update({ status, reply }: { status: string; reply: string }) {
            const { data, error } = await sb.from('approvals').update({ status, reply }).eq('id', path.slice(10)).select('id');
            if (error) throw error;
            if (!data?.length) throw new Error('Sin permiso para responder');
          },
        };
      }
      if (path === 'project/main') {
        return {
          async set(obj: unknown) {
            await revReady;
            const q = sb.from('projects').update({ data: obj }).eq('id', C.projectId);
            const { data, error } = await (rev ? q.eq('updated_at', rev) : q).select('updated_at');
            if (error) throw error;
            if (!data?.length) throw Object.assign(new Error('No se ha guardado el proyecto'), { code: rev ? 'conflict' : 'denied' });
            rev = data[0].updated_at;
          },
          onSnapshot(cb: (s: ReturnType<typeof snap>) => void, onErr?: (e: unknown) => void) {
            projectOnce().then((r) => cb(snap(r?.data ?? null))).catch((e) => onErr?.(e));
            return () => {};
          },
        };
      }
      if (path.startsWith('selections/')) {
        return {
          async set(obj: { total?: number } & Record<string, unknown>) {
            const uid = await ensureUserId(); // siempre la propia sesión; RLS impide escribir en la de otro
            const total = Number.isFinite(+(obj.total ?? NaN)) ? +obj.total! : null;
            const { error } = await sb.from('selections')
              .upsert({ project_id: C.projectId, user_id: uid, data: obj, total }, { onConflict: 'project_id,user_id' });
            if (error) throw error;
          },
        };
      }
      throw new Error('Documento no soportado: ' + path);
    },
    collection(name: string) {
      if (name === 'approvals') {
        return {
          async get() {
            if (!(await currentUserId())) return { docs: [] }; // sin sesión no hay nada que leer
            const { data, error } = await sb.from('approvals').select(AP_COLS)
              .eq('project_id', C.projectId).order('created_at', { ascending: false }).limit(500);
            if (error) throw error;
            return { docs: ((data ?? []) as Approval[]).map((r) => ({ id: r.id, data: () => approval(r) })) };
          },
          async add({ name: who, total, ...data }: { name: string; total: number } & Record<string, unknown>) {
            const user_id = await ensureUserId();
            const { data: row, error } = await sb.from('approvals')
              .insert({ project_id: C.projectId, user_id, name: who, total, data }).select(AP_COLS).single();
            if (error) throw error;
            return approval(row as Approval);
          },
        };
      }
      if (name !== 'selections') throw new Error('Colección no soportada: ' + name);
      return {
        async get() {
          const { data, error } = await sb.from('selections').select('user_id,data,updated_at')
            .eq('project_id', C.projectId).order('updated_at', { ascending: false }).limit(500);
          if (error) throw error;
          return { docs: (data ?? []).map((r) => ({ id: r.user_id as string, data: () => r.data })) };
        },
      };
    },
  };

  const assets = {
    async upload(file: File) {
      const ext = EXT[file.type];
      if (!ext) throw new Error('Formato no admitido: usa JPG, PNG, WebP o AVIF');
      if (file.size > MAX_UPLOAD) throw new Error('La imagen supera 15 MB');
      const path = `${C.studioId}/${C.projectId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from('renders').upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
      if (error) throw new Error('No se pudo subir la imagen: ' + error.message);
      return { id: path }; // el visor la pinta desde /_blob/<id>, servido por /api/blob con control de acceso
    },
  };

  const user = {
    canEdit: () => canEditP,
    id: async () => (await currentUserId()) ?? 'me',
    hasAccount: async () => { const u = (await sb.auth.getSession()).data.session?.user; return !!u && !u.is_anonymous; },
    profiles: async () => ({}), // el visor muestra «Cliente»; el correo de los invitados se ve en el panel
  };

  const downloads = {
    async save({ filename, data }: { filename: string; data: Blob | string }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: filename.endsWith('.json') ? 'application/json' : 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  };

  const api: Record<string, unknown> = { db, assets, user, downloads };
  window.claude = { use: async (name: string) => { if (!(name in api)) throw new Error('No disponible: ' + name); return api[name]; } };
}
