import type { SupabaseClient } from '@supabase/supabase-js';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';
import { loadPanel, PanelError, toDetail, type PanelStore, type ProjectPatch } from '@/lib/panel';

export function supabaseStore(cfg: PublicCfg, studio: { id: string; slug: string; name: string }): PanelStore {
  const sb = browserSupabase(cfg) as unknown as SupabaseClient;
  const slugError = (e: { code?: string }) => (e.code === '23505' ? new PanelError('Ya tienes un proyecto con esa dirección. Prueba otra.') : e);
  // Con RLS, una fila ajena no da error: simplemente no se modifica. Por eso se comprueba que vuelva algo.
  const must = (r: { data: unknown[] | null; error: unknown }) => { if (r.error) throw r.error; if (!r.data?.length) throw new PanelError('No tienes permiso o ya no existe. Recarga la página.'); };

  return {
    demo: false,
    load: () => loadPanel(sb, studio),

    async updateProject(id, patch: ProjectPatch) {
      const row: Record<string, unknown> = {};
      if (patch.title !== undefined) row.title = patch.title;
      if (patch.client !== undefined) row.client_name = patch.client || null;
      if (patch.slug !== undefined) row.slug = patch.slug;
      if (patch.published !== undefined) row.published = patch.published;
      if (patch.access !== undefined) row.access = patch.access;
      if (patch.archived !== undefined) { row.archived_at = patch.archived ? new Date().toISOString() : null; if (patch.archived) row.published = false; }
      const r = await sb.from('projects').update(row).eq('id', id).select('id');
      if (r.error) throw slugError(r.error);
      must(r);
    },

    async addClient(projectId, email) {
      const { error } = await sb.from('project_clients').insert({ project_id: projectId, email });
      if (error) throw error.code === '23505' ? new PanelError('Ese correo ya tiene acceso.') : error.code === '23514' ? new PanelError('Ese correo no parece válido.') : error;
    },

    async removeClient(projectId, email) { must(await sb.from('project_clients').delete().eq('project_id', projectId).eq('email', email).select('email')); },

    async removeProject(p) {
      // Los renders no se borran en cascada con la fila; hay que quitarlos antes, mientras aún hay permiso sobre la carpeta.
      const dir = `${studio.id}/${p.id}`, bucket = sb.storage.from('renders');
      for (;;) {
        const { data, error } = await bucket.list(dir, { limit: 100 });
        if (error) throw error;
        if (!data.length) break;
        const gone = await bucket.remove(data.map((f) => `${dir}/${f.name}`));
        if (gone.error) throw gone.error;
        if (!gone.data.length) throw new PanelError('No se pudieron borrar las imágenes del proyecto.');
      }
      must(await sb.from('projects').delete().eq('id', p.id).select('id'));
    },

    async detail(r) {
      if (r.kind === 'selection') return toDetail({}, null);
      const { data, error } = await sb.from('approvals').select('data').eq('id', r.id).single();
      if (error) throw error;
      let prev = null;
      if (r.version > 1) {
        const q = await sb.from('approvals').select('version,data').eq('project_id', r.projectId).eq('user_id', r.uid)
          .lt('version', r.version).order('version', { ascending: false }).limit(1).maybeSingle();
        if (q.error) throw q.error;
        prev = q.data;
      }
      return toDetail(data.data, prev);
    },

    async answer(r, status, reply) { must(await sb.from('approvals').update({ status, reply }).eq('id', r.id).select('id')); },

    async markSeen(r) {
      // seen_at es la fecha de lo que se ha visto, no la de ahora: si el cliente reenvía mientras tanto, vuelve a salir como nueva.
      const { error } = await sb.from('selection_reviews').upsert({ project_id: r.projectId, user_id: r.uid, seen_at: r.at }, { onConflict: 'project_id,user_id' });
      if (error) throw error;
    },

    async removeResponse(r) {
      must(r.kind === 'approval'
        ? await sb.from('approvals').delete().eq('id', r.id).select('id')
        : await sb.from('selections').delete().eq('project_id', r.projectId).eq('user_id', r.uid).select('user_id'));
    },
  };
}
