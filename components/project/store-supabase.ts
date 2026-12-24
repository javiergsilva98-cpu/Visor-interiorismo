import type { SupabaseClient } from '@supabase/supabase-js';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';
import { PanelError } from '@/lib/panel';
import { normalize, type ProjectStore } from '@/lib/project';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
const COLS = 'id,slug,title,client_name,internal_notes,published,archived_at,updated_at,data';

export function supabaseProjectStore(cfg: PublicCfg, studio: { id: string; name: string }): ProjectStore {
  const sb = browserSupabase(cfg) as unknown as SupabaseClient;
  const nice = (e: { code?: string }) => (e.code === '23505' ? new PanelError('Ya tienes un proyecto con esa dirección. Prueba otra.') : e);

  return {
    demo: false,
    async create({ title, client, notes, slug, data }) {
      const r = await sb.from('projects').insert({ studio_id: studio.id, title, slug, client_name: client || null, internal_notes: notes || null, data }).select('id').single();
      if (r.error) throw nice(r.error);
      return r.data.id;
    },
    async get(id) {
      const { data: p, error } = await sb.from('projects').select(COLS).eq('id', id).eq('studio_id', studio.id).maybeSingle();
      if (error) throw error;
      return p && {
        id: p.id, slug: p.slug, title: p.title, client: p.client_name ?? '', notes: p.internal_notes ?? '', published: p.published,
        archived: !!p.archived_at, rev: p.updated_at, data: normalize(p.data, p.title, studio.name),
      };
    },
    async save(d) {
      const { data, error } = await sb.from('projects')
        .update({ title: d.title, slug: d.slug, client_name: d.client || null, internal_notes: d.notes || null, published: d.published, data: d.data })
        .eq('id', d.id).eq('updated_at', d.rev).select('updated_at');
      if (error) throw nice(error);
      return data[0]?.updated_at ?? null;
    },
    async upload(projectId, file) {
      const ext = EXT[file.type];
      if (!ext) throw new PanelError('Formato no admitido: usa JPG, PNG o WebP.');
      const path = `${studio.id}/${projectId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from('renders').upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
      if (error) throw new PanelError('No se pudo subir la imagen. Revisa la conexión y prueba otra vez.');
      return `a:${path}`;
    },
  };
}
