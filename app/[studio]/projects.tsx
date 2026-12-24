'use client';
import { useState } from 'react';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';
import { projectSlug } from '@/lib/slugs';

type P = { id: string; slug: string; title: string; published: boolean; updated_at: string };

export default function Projects({ cfg, studio, initial, pending }: { cfg: PublicCfg; studio: { id: string; slug: string }; initial: P[]; pending: Record<string, number> }) {
  const sb = browserSupabase(cfg);
  const [list, setList] = useState<P[]>(initial);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const url = (p: P) => `/${studio.slug}/${p.slug}`;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim(); if (!t) return;
    setBusy(true); setMsg('');
    const { data, error } = await sb.from('projects')
      .insert({ studio_id: studio.id, title: t, slug: projectSlug(t) })
      .select('id,slug,title,published,updated_at').single();
    setBusy(false);
    if (error || !data) { setMsg('No se pudo crear el proyecto.'); return; }
    setList([data as P, ...list]); setTitle('');
  }

  async function togglePublish(p: P) {
    const { error } = await sb.from('projects').update({ published: !p.published }).eq('id', p.id);
    if (error) { setMsg('No se pudo cambiar la publicación.'); return; }
    setList(list.map((x) => (x.id === p.id ? { ...x, published: !p.published } : x)));
  }

  async function copy(p: P) {
    try { await navigator.clipboard.writeText(location.origin + url(p)); setMsg(`Enlace de «${p.title}» copiado.`); }
    catch { setMsg(location.origin + url(p)); }
  }

  async function remove(p: P) {
    if (!confirm(`¿Borrar «${p.title}», las selecciones y las aprobaciones de sus clientes? No se puede deshacer.`)) return;
    const { error } = await sb.from('projects').delete().eq('id', p.id);
    if (error) { setMsg('No se pudo borrar.'); return; }
    setList(list.filter((x) => x.id !== p.id));
  }

  return (
    <>
      <h2>Proyectos</h2>
      <form className="card row" onSubmit={create}>
        <input aria-label="Nombre del proyecto" placeholder="Nombre del proyecto (p. ej. Casa Pérez · salón)" maxLength={160}
          value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: '1 1 16rem' }} />
        <button className="pri" disabled={busy || !title.trim()}>Nuevo proyecto</button>
      </form>
      {msg && <p className="mut" role="status">{msg}</p>}
      {list.length === 0 && <p className="mut">Aún no tienes proyectos. Crea uno, ábrelo y pulsa «Editar» para subir tus renders.</p>}
      {list.map((p) => (
        <div className="card" key={p.id}>
          <div className="proj">
            <div>
              <b>{p.title}</b> <span className={`tag${p.published ? ' on' : ''}`}>{p.published ? 'Publicado' : 'Borrador'}</span>
              <p className="mut" style={{ fontSize: '.85rem' }}>{url(p)} · {new Date(p.updated_at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</p>
            </div>
            <div className="row">
              {pending[p.id] > 0 && <a className="btn alert" href={`${url(p)}#aprobaciones`}>{pending[p.id]} {pending[p.id] === 1 ? 'aprobada' : 'aprobadas'} por revisar</a>}
              <a className="btn pri" href={url(p)}>Abrir y editar</a>
              <button onClick={() => togglePublish(p)}>{p.published ? 'Despublicar' : 'Publicar'}</button>
              <button onClick={() => copy(p)} disabled={!p.published} title={p.published ? '' : 'Publica el proyecto para compartirlo'}>Copiar enlace</button>
              <button onClick={() => remove(p)}>Borrar</button>
            </div>
          </div>
        </div>
      ))}
      <p className="mut" style={{ marginTop: '2rem', fontSize: '.85rem' }}>
        Solo los proyectos publicados se ven con el enlace. Los borradores solo los ve tu estudio. Cuando un cliente aprueba su selección, verás el aviso junto al proyecto.
      </p>
    </>
  );
}
