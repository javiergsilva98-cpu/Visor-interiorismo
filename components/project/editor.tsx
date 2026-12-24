'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PublicCfg } from '@/lib/supabase/browser';
import { PanelError, projectPath } from '@/lib/panel';
import { allZones, emptyData, review, rootId, type ProjectData, type ProjectDoc, type ProjectStore, type SectionId } from '@/lib/project';
import { projectSlug } from '@/lib/slugs';
import { supabaseProjectStore } from './store-supabase';
import { demoProjectStore } from '@/components/panel/store-demo';
import Brand from '@/components/ui/brand';
import Datos from './section-datos';
import Renders from './section-renders';
import Plano from './section-plano';
import Variaciones from './section-variaciones';
import Propuestas from './section-propuestas';
import Publicar from './section-publicar';
import Avances from './section-avances';
import type { SectionProps } from './ui';
import './project.css';

type Studio = { id: string; slug: string; name: string };
const SECTIONS: { id: SectionId; name: string; title: string; lead: string }[] = [
  { id: 'datos', name: 'Datos', title: 'Datos del proyecto', lead: 'Cómo se llama, qué le cuentas a tu cliente y lo que quieras apuntar para ti.' },
  { id: 'renders', name: 'Estancias y renders', title: 'Estancias y renders', lead: 'Una imagen por cada cámara. El orden de aquí es el orden en que se recorren.' },
  { id: 'plano', name: 'Plano', title: 'Plano', lead: 'El minimapa del visor: tu cliente ve en qué punto de la casa está y salta de una estancia a otra.' },
  { id: 'variaciones', name: 'Variaciones', title: 'Variaciones de muebles y acabados', lead: 'Lo que tu cliente podrá cambiar en cada estancia, con su precio.' },
  { id: 'propuestas', name: 'Propuestas', title: 'Propuestas y partidas fijas', lead: 'Combinaciones ya pensadas por ti. Es lo primero que ve el cliente, cada una con su importe.' },
  { id: 'publicar', name: 'Revisar y publicar', title: 'Revisar y publicar', lead: 'Un último repaso antes de mandar el enlace.' },
  { id: 'avances', name: 'Avances de obra', title: 'Avances de obra', lead: 'Para más adelante: fotos y novedades mientras se ejecuta el proyecto.' },
];

type Save = 'saved' | 'pending' | 'saving' | 'error' | 'conflict' | 'untitled';
const SAVE_TEXT: Record<Save, string> = { saved: 'Guardado', pending: 'Guardando…', saving: 'Guardando…', error: 'Sin guardar', conflict: 'Sin guardar', untitled: 'Falta el nombre' };

/** Página de un proyecto, de principio a fin. Sin id es un proyecto nuevo. Sin cfg funciona como demo, en memoria. */
export default function ProjectEditor({ cfg, studio, id }: { cfg: PublicCfg | null; studio: Studio; id: string | null }) {
  const router = useRouter(), admin = `/${studio.slug}/admin`;
  const [store] = useState<ProjectStore>(() => (cfg ? supabaseProjectStore(cfg, studio) : demoProjectStore()));
  const [doc, setDoc] = useState<ProjectDoc | null>(() => (id ? null : { id: '', slug: '', title: '', client: '', notes: '', published: false, archived: false, rev: '', data: emptyData('', studio.name) }));
  const [section, setSection] = useState<SectionId>('datos');
  const [save, setSave] = useState<Save>('saved');
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [job, setJob] = useState('');
  const [creating, setCreating] = useState(false);

  // El documento vivo va en una ref: las subidas terminan tarde y siempre deben aplicarse sobre lo último.
  const live = useRef(doc), version = useRef(0), saved = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined), running = useRef<Promise<boolean> | null>(null), jobs = useRef(0), stuck = useRef(false);
  const put = useCallback((d: ProjectDoc) => { live.current = d; setDoc(d); }, []);

  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    return (running.current ??= (async () => {
      try {
        while (saved.current !== version.current) {
          const d = live.current!, v = version.current;
          if (stuck.current) return false;
          if (!d.title.trim()) { setSave('untitled'); return false; }
          setSave('saving');
          const rev = await store.save({ ...d, title: d.title.trim(), client: d.client.trim(), data: { ...d.data, title: d.title.trim() } });
          if (!rev) { stuck.current = true; setSave('conflict'); return false; }
          saved.current = v;
          put({ ...live.current!, rev });
        }
        setSave('saved');
        return true;
      } catch (e) { setSave('error'); if (e instanceof PanelError) setMsg({ text: e.message, err: true }); return false; } finally { running.current = null; }
    })());
  }, [put, store]);

  const change = useCallback((patch: (d: ProjectDoc) => ProjectDoc) => {
    if (!live.current) return;
    put(patch(live.current));
    if (!live.current.id) return; // todavía no existe: se guarda al crearlo
    version.current++;
    if (!stuck.current) setSave('pending');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  }, [flush, put]);
  const edit = useCallback((f: (d: ProjectData) => void) => change((d) => { const data = structuredClone(d.data); f(data); return { ...d, data }; }), [change]);

  const reload = useCallback(async () => {
    try {
      const d = await store.get(id!);
      if (!d) { setMsg({ text: 'Este proyecto ya no existe.', err: true }); return; }
      stuck.current = false; saved.current = version.current; put(d); setSave('saved');
    } catch { setMsg({ text: 'No se pudo cargar el proyecto. Recarga la página.', err: true }); }
  }, [id, put, store]);

  useEffect(() => {
    if (id && !live.current) void reload();
    const read = () => { const h = location.hash.slice(1); setSection(live.current?.id || id ? SECTIONS.find((s) => s.id === h)?.id ?? 'datos' : 'datos'); };
    const leave = (e: BeforeUnloadEvent) => { if (jobs.current || saved.current !== version.current) e.preventDefault(); };
    const back = async () => {
      if (document.visibilityState === 'hidden') { if (saved.current !== version.current) void flush(); return; }
      // Al volver del visor puede haber cambios hechos allí.
      if (!id || jobs.current || running.current || saved.current !== version.current) return;
      const v = version.current, d = await store.get(id).catch(() => null);
      if (d && d.rev !== live.current?.rev && v === version.current && !running.current) put(d);
    };
    read();
    addEventListener('hashchange', read); addEventListener('beforeunload', leave); document.addEventListener('visibilitychange', back);
    return () => { removeEventListener('hashchange', read); removeEventListener('beforeunload', leave); document.removeEventListener('visibilitychange', back); if (saved.current !== version.current) void flush(); };
  }, [flush, id, put, reload, store]);

  const nav = useRef<HTMLElement>(null);
  // En el móvil los apartados van en una fila que se desplaza: el actual, siempre a la vista.
  useEffect(() => { const n = nav.current, a = n?.querySelector<HTMLElement>('[aria-current]'); if (n && a) n.scrollLeft = a.offsetLeft - n.offsetLeft - 20; }, [section, doc?.id]);

  const work: SectionProps['work'] = useCallback(async (label, run) => {
    setMsg(null); jobs.current++; setJob(label + '…');
    try { await run((t) => setJob(`${label}: ${t}`)); }
    catch (e) { setMsg({ text: e instanceof PanelError ? e.message : 'Algo ha fallado. Prueba otra vez.', err: true }); }
    finally { if (!--jobs.current) setJob(''); }
  }, []);
  const upload = useCallback((f: Blob) => store.upload(live.current!.id, f), [store]);

  if (!doc) return <main className="panel"><p className="mut" role="status">{msg?.text ?? 'Cargando el proyecto…'}</p></main>;

  const isNew = !doc.id, data = doc.data, at = SECTIONS.findIndex((s) => s.id === section), next = SECTIONS[at + 1];
  const go = (s: SectionId) => { setMsg(null); location.hash = s; scrollTo({ top: 0 }); };
  const say = (text: string, err?: boolean) => setMsg({ text, err });

  /** Cambios que se aplican al momento, no con el guardado automático: publicar y cambiar la dirección. */
  const commit = async (patch: Partial<Pick<ProjectDoc, 'slug' | 'published'>>) => {
    setMsg(null);
    if (!(await flush())) { say('Antes hay que poder guardar los cambios pendientes.', true); return false; }
    try {
      const rev = await store.save({ ...live.current!, ...patch });
      if (!rev) { stuck.current = true; setSave('conflict'); return false; }
      put({ ...live.current!, ...patch, rev });
      return true;
    } catch (e) { say(e instanceof PanelError ? e.message : 'No se pudo guardar. Prueba otra vez.', true); return false; }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = doc.title.trim();
    if (!title) return;
    setCreating(true); setMsg(null);
    try {
      const pid = await store.create({ title, client: doc.client.trim(), notes: doc.notes, slug: projectSlug(title), data: { ...data, title } });
      router.replace(`${admin}/proyecto/${pid}#renders`);
    } catch (x) { setCreating(false); say(x instanceof PanelError ? x.message : 'No se pudo crear. Prueba otra vez.', true); }
  };

  const path = projectPath(studio.slug, doc.slug), canOpen = data.views.length > 0 && (!store.demo || doc.slug === 'demo1');
  const preview = canOpen
    ? <a className="btn" href={path} target="_blank" rel="noopener" onClick={(e) => { if (saved.current === version.current) return; e.preventDefault(); const w = open('', '_blank'); void flush().then((ok) => { if (!w) return; if (ok) w.location.href = path; else w.close(); }); }}>Ver en el visor</a>
    : <button disabled title={store.demo ? 'En la demo solo se abre la Vivienda Olivo' : 'Sube antes un render'}>Ver en el visor</button>;

  const checks = isNew ? [] : review(data);
  const count: Partial<Record<SectionId, number>> = { renders: data.views.length, variaciones: allZones(data).filter(([, z]) => rootId(data, z) === z.id).length, propuestas: data.looks.length, avances: data.updates.length };
  const state = (s: SectionId) => s === 'publicar' ? doc.published : s === 'avances' ? false : !isNew && checks.filter((c) => c.go === s).every((c) => c.ok);
  const s = SECTIONS[at], p: SectionProps = { data, edit, upload, work };

  const datos = <Datos info={doc} desc={data.desc ?? ''} contact={data.contact ?? {}}
    onInfo={(x) => change((d) => ({ ...d, ...x }))} onDesc={(v) => edit((d) => { d.desc = v; })} onContact={(c) => edit((d) => { d.contact = { ...d.contact, ...c }; })} />;

  return (
    <main className="panel project" onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
      <div className="top"><Brand /></div>
      <header className="phead">
        <div>
          <Link href={admin} className="back" onClick={(e) => { if (saved.current === version.current) return; e.preventDefault(); void flush().then((ok) => { if (ok || confirm('Hay cambios sin guardar. ¿Salir igualmente?')) router.push(admin); }); }}>‹ Proyectos</Link>
          <h1>{isNew ? 'Nuevo proyecto' : doc.title || 'Sin nombre'}</h1>
        </div>
        {!isNew && <div className="row">
          <span className={`save ${save}`} role="status">{SAVE_TEXT[save]}</span>
          {save === 'error' && <button onClick={() => void flush()}>Reintentar</button>}
          <span className={`tag${doc.published ? ' on' : ''}`}>{doc.archived ? 'Archivado' : doc.published ? 'Publicado' : 'Borrador'}</span>
          {preview}
        </div>}
      </header>
      {store.demo && <p className="note"><b>Demo.</b> Puedes probarlo todo: las imágenes no salen de tu ordenador y los cambios se pierden al recargar.</p>}
      {save === 'conflict' && <div className="warn conflict" role="alert"><p><b>Este proyecto se ha cambiado en otra pestaña</b> (por ejemplo, en el editor del visor). Tus últimos cambios de aquí no están guardados.</p>
        <div className="row"><button onClick={() => void reload()}>Cargar la otra versión</button>
          <button onClick={async () => { const d = await store.get(doc.id).catch(() => null); if (!d) return say('No se pudo comprobar. Prueba otra vez.', true); stuck.current = false; put({ ...live.current!, rev: d.rev }); void flush(); }}>Guardar la mía y descartar la otra</button></div></div>}

      <div className="pgrid">
        <nav className="psteps" ref={nav} aria-label="Apartados del proyecto">
          <ol>{SECTIONS.map((x, i) => (
            <li key={x.id} className={state(x.id) ? 'done' : ''}>
              {isNew && i ? <span aria-disabled="true"><i>{i + 1}</i>{x.name}</span>
                : <a href={`#${x.id}`} aria-current={x.id === section ? 'step' : undefined} onClick={() => { setMsg(null); scrollTo({ top: 0 }); }}><i>{state(x.id) ? '✓' : i + 1}</i>{x.name}{!!count[x.id] && <small>{count[x.id]}</small>}</a>}
            </li>
          ))}</ol>
        </nav>
        <section className="pmain" aria-labelledby="sec">
          <h2 id="sec">{s.title}</h2>
          <p className="mut">{s.lead}</p>
          {(job || msg) && <p className={`flash${msg?.err && !job ? ' err' : ''}`} role="status">{job || msg?.text}</p>}
          {isNew ? <form onSubmit={create}>{datos}<button className="pri" disabled={creating || !doc.title.trim()}>{creating ? 'Creando…' : 'Crear y subir los renders'}</button></form> : <>
            {section === 'datos' && datos}
            {section === 'renders' && <Renders {...p} published={doc.published} />}
            {section === 'plano' && (data.views.length ? <Plano {...p} /> : <div className="card empty"><p>Primero sube los renders: después colocarás cada uno en el plano.</p><button className="pri" onClick={() => go('renders')}>Ir a renders</button></div>)}
            {section === 'variaciones' && <Variaciones {...p} go={go} />}
            {section === 'propuestas' && <Propuestas {...p} go={go} />}
            {section === 'publicar' && <Publicar doc={doc} studio={studio.slug} demo={store.demo} commit={commit} go={go} say={say} onPreview={preview} />}
            {section === 'avances' && <Avances {...p} />}
            {next && section !== 'publicar' && <div className="nextrow"><button className="pri" onClick={() => go(next.id)}>Siguiente: {next.name}</button></div>}
          </>}
        </section>
      </div>
    </main>
  );
}
