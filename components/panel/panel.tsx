'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PublicCfg } from '@/lib/supabase/browser';
import { isPending, PanelError, projectPath, publicUrl, type PanelData, type PanelStore, type Project, type Response } from '@/lib/panel';
import { supabaseStore } from './store-supabase';
import { demoStore } from './store-demo';
import { ago } from './format';
import Brand from '@/components/ui/brand';
import ProjectForm from './project-form';
import { AccessDialog } from './access';
import ResponseCard from './response-card';

type Studio = { id: string; slug: string; name: string };
type Tab = 'proyectos' | 'respuestas';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Panel del estudio. Sin cfg funciona como demo, con datos ficticios. */
export default function Panel({ cfg, studio, email, hasPassword = true, initial }: { cfg: PublicCfg | null; studio: Studio; email: string; hasPassword?: boolean; initial: PanelData | null }) {
  const [store] = useState<PanelStore>(() => (cfg ? supabaseStore(cfg, studio) : demoStore()));
  const [data, setData] = useState<PanelData | null>(initial);
  const [tab, setTab] = useState<Tab>('proyectos');
  const [wantArchived, setArchived] = useState(false);
  const [filter, setFilter] = useState<{ all: boolean; project: string }>({ all: false, project: '' });
  const [form, setForm] = useState<Project | 'new' | null>(null);
  const [accessId, setAccessId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // Las que se acaban de contestar siguen a la vista hasta cambiar de filtro: si no, desaparecerían al pulsar el botón.
  const [kept, setKept] = useState<Set<string>>(new Set());

  const reload = useCallback(async () => {
    try { setData(await store.load()); } catch { setMsg({ text: 'No se pudieron cargar los datos. Recarga la página.', err: true }); }
  }, [store]);

  useEffect(() => {
    const read = () => setTab(location.hash === '#respuestas' ? 'respuestas' : 'proyectos');
    const back = () => { if (document.visibilityState === 'visible') void reload(); };
    read();
    if (!initial) void reload();
    addEventListener('hashchange', read);
    document.addEventListener('visibilitychange', back); // al volver a la pestaña, entra lo que hayan enviado los clientes
    return () => { removeEventListener('hashchange', read); document.removeEventListener('visibilitychange', back); };
  }, [initial, reload]);

  /** Ejecuta una acción, refresca y avisa. Devuelve si ha ido bien. */
  const run = useCallback(async (action: () => Promise<void>, ok?: string) => {
    setMsg(null);
    try { await action(); await reload(); if (ok) setMsg({ text: ok }); return true; }
    catch (e) { setMsg({ text: e instanceof PanelError ? e.message : 'No se pudo guardar. Prueba otra vez.', err: true }); return false; }
  }, [reload]);

  const byProject = useMemo(() => {
    const m = new Map<string, Response[]>();
    for (const r of data?.responses ?? []) m.set(r.projectId, [...(m.get(r.projectId) ?? []), r]);
    return m;
  }, [data]);

  if (!data) return <main className="panel"><p className="mut" role="status">{msg?.text ?? 'Cargando el panel…'}</p></main>;

  const pending = data.responses.filter(isPending).length;
  const active = data.projects.filter((p) => !p.archived), old = data.projects.filter((p) => p.archived);
  const archived = wantArchived && old.length > 0; // sin archivados no hay pestaña a la que volver
  const shown = archived ? old : active;
  const responses = data.responses.filter((r) => (filter.all || isPending(r) || kept.has(r.key)) && (!filter.project || r.projectId === filter.project));

  const goResponses = (project: string, all: boolean) => { setFilter({ project, all }); setKept(new Set()); location.hash = 'respuestas'; };
  const changeFilter = (f: Partial<typeof filter>) => { setFilter({ ...filter, ...f }); setKept(new Set()); setOpen(null); };

  const accessProject = data.projects.find((p) => p.id === accessId);

  const passwordHref = `/contrasena?next=/${studio.slug}/admin`;
  return (
    <main className="panel">
      <div className="top"><Brand /></div>
      {store.demo && <p className="note"><b>Panel de demostración con datos ficticios.</b> Lo que apruebes como cliente en la <a href="/demoestudio/demo1">Vivienda Olivo</a> aparece aquí, solo en este navegador. El resto de cambios se pierde al recargar.</p>}
      <header className="proj">
        <div><h1>{studio.name}</h1>{email && <p className="mut">{email}</p>}</div>
        {!store.demo && <div className="row"><a className="btn" href={passwordHref}>{hasPassword ? 'Cambiar contraseña' : 'Crear contraseña'}</a><form action="/cerrar-sesion" method="post"><button>Cerrar sesión</button></form></div>}
      </header>
      {!store.demo && !hasPassword && <p className="note" style={{ margin: '1rem 0 0' }}><b>Crea una contraseña</b> y podrás entrar sin esperar un correo cada vez. <a href={passwordHref}>Crearla ahora</a></p>}
      <nav className="tabs" aria-label="Secciones del panel">
        <a href="#proyectos" aria-current={tab === 'proyectos' ? 'page' : undefined}>Proyectos</a>
        <a href="#respuestas" aria-current={tab === 'respuestas' ? 'page' : undefined}>Respuestas{pending > 0 && <span className="count" aria-label={`${pending} por revisar`}>{pending}</span>}</a>
      </nav>
      <p className={`flash${msg?.err ? ' err' : ''}`} role="status">{msg?.text}</p>

      {tab === 'proyectos' ? (
        <section aria-label="Proyectos">
          <div className="bar">
            {old.length > 0 ? (
              <div className="seg">
                <button aria-pressed={!archived} onClick={() => setArchived(false)}>Activos ({active.length})</button>
                <button aria-pressed={archived} onClick={() => setArchived(true)}>Archivados ({old.length})</button>
              </div>
            ) : <span className="mut">{plural(active.length, 'proyecto', 'proyectos')}</span>}
            <button className="pri" onClick={() => setForm('new')}>Nuevo proyecto</button>
          </div>
          {shown.length === 0 && <div className="card empty">{archived ? 'No hay proyectos archivados.' : 'Aún no tienes proyectos. Crea el primero con los renders que ya tengas.'}</div>}
          <div className="grid">
            {shown.map((p) => <ProjectCard key={p.id} p={p} demo={store.demo} studio={studio.slug} responses={byProject.get(p.id) ?? []}
              onEdit={() => setForm(p)} onAccess={() => setAccessId(p.id)} onResponses={(all) => goResponses(p.id, all)}
              onPatch={(patch, ok) => run(() => store.updateProject(p.id, patch), ok)}
              onDelete={() => {
                if (confirm(`¿Borrar «${p.title}», sus renders y las respuestas de sus clientes? No se puede deshacer.`)) void run(() => store.removeProject(p), 'Proyecto borrado.');
              }} />)}
          </div>
        </section>
      ) : (
        <section aria-label="Respuestas de clientes">
          <div className="bar">
            <div className="seg">
              <button aria-pressed={!filter.all} onClick={() => changeFilter({ all: false })}>Por revisar ({pending})</button>
              <button aria-pressed={filter.all} onClick={() => changeFilter({ all: true })}>Todas ({data.responses.length})</button>
            </div>
            <select aria-label="Filtrar por proyecto" value={filter.project} onChange={(e) => changeFilter({ project: e.target.value })}>
              <option value="">Todos los proyectos</option>
              {data.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          {responses.length === 0 && <div className="card empty">{filter.all ? 'Todavía no hay respuestas. Llegan aquí cuando un cliente aprueba o envía su selección.' : 'Nada por revisar.'}</div>}
          {responses.map((r) => <ResponseCard key={r.key} r={r} store={store} project={data.projects.find((p) => p.id === r.projectId)}
            open={open === r.key} onToggle={() => setOpen(open === r.key ? null : r.key)}
            run={async (action, ok) => { setKept((k) => new Set(k).add(r.key)); return run(action, ok); }} />)}
        </section>
      )}

      {accessProject && <AccessDialog key={accessProject.id} store={store} p={accessProject} studio={studio} url={publicUrl(location.origin, studio.slug, accessProject.slug)}
        onChange={reload} onClose={() => setAccessId(null)} />}
      {form && <ProjectForm store={store} studio={studio} project={form === 'new' ? null : form}
        onClose={() => setForm(null)} onDone={async (text, err) => { setForm(null); await reload(); setMsg({ text, err }); }} />}
    </main>
  );
}

function ProjectCard({ p, demo, studio, responses, onEdit, onAccess, onResponses, onPatch, onDelete }: {
  p: Project; demo: boolean; studio: string; responses: Response[];
  onEdit(): void; onAccess(): void; onResponses(all: boolean): void; onPatch(patch: Partial<Project>, ok: string): void; onDelete(): void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const pending = responses.filter(isPending).length;
  const last = responses.find((r) => r.kind === 'approval' && r.last);
  const state = p.archived ? 'Archivado' : !p.thumb ? 'Sin renders' : p.published ? 'Publicado' : 'Borrador';
  const href = projectPath(studio, p.slug);
  const openable = !!p.thumb && (!demo || p.slug === 'demo1');
  const act = (f: () => void) => () => { if (menu.current) menu.current.open = false; f(); };

  return (
    <article className="card pcard">
      <div className="thumb">{p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <span className="mut">Sin renders todavía</span>}</div>
      <div className="pbody">
        <h2>{p.title}</h2>
        <p className="mut small">{p.client || 'Sin cliente asignado'} · {ago(p.updatedAt)}</p>
        <p className="row small">
          <span className={`tag${p.published ? ' on' : ''}`}>{state}</span>
          {p.access === 'invite' && <span className="mut">Solo invitados ({p.clients.length})</span>}
          {!pending && last && <span className="mut">{last.status === 'ok' ? 'Última selección confirmada' : 'Esperando cambios del cliente'}</span>}
        </p>
        {pending > 0 && <button className="alert wide" onClick={() => onResponses(false)}>{plural(pending, 'respuesta', 'respuestas')} por revisar</button>}
        <div className="row acts">
          {p.archived ? <button onClick={() => onPatch({ archived: false }, `«${p.title}» vuelve a estar activo, como borrador.`)}>Recuperar</button>
            : !p.thumb ? <button className="pri" onClick={onEdit}>Añadir renders</button>
            : <>
              {openable ? <a className="btn pri" href={href}>{demo ? 'Abrir' : 'Abrir y editar'}</a> : <button className="pri" disabled title="En la demo solo se abre la Vivienda Olivo">Abrir</button>}
              {p.published ? <button onClick={onAccess}>Dar acceso</button> : <button onClick={() => onPatch({ published: true }, `«${p.title}» publicado. Pulsa «Dar acceso» para enviárselo a tu cliente.`)}>Publicar</button>}
            </>}
          <details className="menu" ref={menu} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
            onKeyDown={(e) => { if (e.key === 'Escape' && menu.current) menu.current.open = false; }}>
            <summary aria-label={`Más acciones de ${p.title}`}>⋯</summary>
            <div>
              <button onClick={act(onEdit)}>Editar datos</button>
              {responses.length > 0 && <button onClick={act(() => onResponses(true))}>Ver respuestas ({responses.length})</button>}
              {!p.published && !p.archived && p.thumb && <button onClick={act(onAccess)}>Dar acceso</button>}
              {p.published && <button onClick={act(() => onPatch({ published: false }, `«${p.title}» ya no se ve con el enlace.`))}>Despublicar</button>}
              {!p.archived && <button onClick={act(() => onPatch({ archived: true }, `«${p.title}» archivado. El enlace del cliente deja de funcionar.`))}>Archivar</button>}
              <button className="dan" onClick={act(onDelete)}>Borrar</button>
            </div>
          </details>
        </div>
      </div>
    </article>
  );
}
