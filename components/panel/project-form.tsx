'use client';
import { useEffect, useRef, useState } from 'react';
import { PanelError, projectPath, type PanelStore, type Project } from '@/lib/panel';
import { projectSlug, slugify, validProjectSlug } from '@/lib/slugs';

/** Alta y edición de un proyecto. Si aún no tiene renders, se suben aquí y cada imagen pasa a ser una vista. */
export default function ProjectForm({ store, studio, project, onClose, onDone }: {
  store: PanelStore; studio: { slug: string }; project: Project | null; onClose(): void; onDone(msg: string, err?: boolean): void;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(project?.title ?? '');
  const [client, setClient] = useState(project?.client ?? '');
  const [suffix] = useState(() => projectSlug('x').slice(1)); // «-k7m2qp»
  const [custom, setCustom] = useState<string | null>(project?.slug ?? null); // null: sigue al nombre
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { dlg.current?.showModal(); }, []);

  const auto = (slugify(title, 50) || 'proyecto') + suffix;
  const slug = custom === null ? auto : slugify(custom, 80);
  const needsRenders = !project?.thumb;
  const moved = !!project?.published && slug !== project.slug;
  const guessable = !project && custom !== null && !slug.endsWith(suffix);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim(), c = client.trim();
    if (!t) return;
    if (!validProjectSlug(slug)) { setErr('Esa dirección no vale. Usa al menos 3 letras, números o guiones, y que no sea «admin».'); return; }
    setErr(''); setBusy('Guardando…');
    let saved = project;
    try {
      if (project) await store.updateProject(project.id, { title: t, client: c, slug });
      else saved = await store.createProject({ title: t, client: c, slug });
    } catch (x) { setBusy(''); setErr(x instanceof PanelError ? x.message : 'No se pudo guardar. Prueba otra vez.'); return; }
    if (files.length) {
      try {
        setBusy(`Subiendo 0 de ${files.length}…`);
        await store.addRenders({ ...saved!, title: t }, files, (n) => setBusy(`Subiendo ${n} de ${files.length}…`));
      } catch (x) {
        onDone(`«${t}» está guardado, pero sin renders. ${x instanceof PanelError ? x.message : 'No se pudieron subir.'} Vuelve a intentarlo con «Añadir renders».`, true);
        return;
      }
    }
    onDone(project ? 'Cambios guardados.' : files.length ? `«${t}» creado como borrador. Ábrelo para añadir opciones y publícalo cuando esté listo.` : `«${t}» creado. Añade los renders para poder abrirlo.`);
  }

  return (
    <dialog ref={dlg} aria-labelledby="pf" onClose={onClose} onCancel={(e) => { if (busy) e.preventDefault(); }}>
      <form onSubmit={submit}>
        <h2 id="pf">{project ? 'Editar proyecto' : 'Nuevo proyecto'}</h2>
        <label htmlFor="pf-t">Nombre del proyecto</label>
        <input id="pf-t" required maxLength={160} placeholder="Casa Pérez" value={title} onChange={(e) => setTitle(e.target.value)} />
        <label htmlFor="pf-c">Cliente <span className="mut">(opcional, solo lo ve el estudio)</span></label>
        <input id="pf-c" maxLength={120} value={client} onChange={(e) => setClient(e.target.value)} />
        {needsRenders && <>
          <label htmlFor="pf-f">Renders <span className="mut">(uno por vista, hasta 15 MB cada uno)</span></label>
          <input id="pf-f" type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
          <p className="mut small">Cada imagen será una vista. Las variantes de muebles y acabados se añaden después, en el editor.</p>
        </>}
        <label htmlFor="pf-s">Dirección</label>
        <input id="pf-s" maxLength={80} value={custom ?? auto} onChange={(e) => setCustom(e.target.value)} onBlur={() => { if (custom !== null) setCustom(slugify(custom, 80) || null); }} autoCapitalize="none" spellCheck={false} />
        <p className="mut small" style={{ overflowWrap: 'anywhere' }}>{projectPath(studio.slug, slug)}</p>
        {guessable && <p className="warn small">Sin las letras del final, alguien podría adivinar el enlace y ver el proyecto cuando lo publiques.</p>}
        {moved && <p className="warn small">El enlace que ya has enviado dejará de funcionar. Tendrás que mandar el nuevo.</p>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row end">
          <button type="button" disabled={!!busy} onClick={() => dlg.current?.close()}>Cancelar</button>
          <button className="pri" disabled={!!busy || !title.trim()}>{busy || (project ? 'Guardar' : 'Crear proyecto')}</button>
        </div>
      </form>
    </dialog>
  );
}
