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
  let first: Promise<Row | null> | null = fetchProject();
  const projectOnce = () => { const p = first ?? fetchProject(); first = null; return p; };
  const canEditP = first.then((r) => !!r?.can_edit).catch(() => false);

  const currentUserId = async () => (await sb.auth.getSession()).data.session?.user.id ?? null;
  // Los clientes no tienen cuenta: al enviar su selección se crea una sesión anónima de Supabase.
  const ensureUserId = async () => {
    const id = await currentUserId();
    if (id) return id;
    const { data, error } = await sb.auth.signInAnonymously();
    if (error || !data.user) throw error ?? new Error('No se pudo iniciar la sesión anónima');
    return data.user.id;
  };

  const snap = (d: unknown) => ({ exists: d != null, data: () => d, metadata: { fromCache: false } });

  const db = {
    doc(path: string) {
      if (path === 'project/main') {
        return {
          async set(obj: unknown) {
            const { data, error } = await sb.from('projects').update({ data: obj }).eq('id', C.projectId).select('id');
            if (error) throw error;
            if (!data?.length) throw new Error('Sin permiso para guardar este proyecto');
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
    profiles: async () => ({}), // los clientes son anónimos: el visor muestra «Cliente»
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
