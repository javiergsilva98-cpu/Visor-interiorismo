'use client';
import { useState } from 'react';
import { analyse, maskBlob, prepareImage, sameFrame } from '@/lib/images';
import { PanelError } from '@/lib/panel';
import { allZones, autoTwin, dropOpt, dropZone, FULL, guessVariant, overlap, renameOpt, ringsOf, rootId, syncTwins, uid, UNNAMED, type Opt, type View, type Zone } from '@/lib/project';
import { cropOf, Drop, Price, Shot, type SectionProps } from './ui';
import AreaDialog from './area-dialog';

const FULL_AREA = 0.6; // si cambia más de esto, es otro estilo de la estancia y no un mueble

export default function Variaciones({ data, edit: rawEdit, upload, work, go }: SectionProps & { go(s: 'renders' | 'propuestas'): void }) {
  const edit: SectionProps['edit'] = (f) => rawEdit((d) => { f(d); syncTwins(d); });
  const [viewId, setView] = useState(() => (data.views.find((v) => v.zones.length) ?? data.views[0])?.id ?? '');
  const [area, setArea] = useState<{ zone: string; opt: string; draw?: boolean } | null>(null);
  const view = data.views.find((v) => v.id === viewId) ?? data.views[0];
  if (!view) return <div className="card empty"><p>Primero sube los renders de las estancias.</p><button className="pri" onClick={() => go('renders')}>Ir a renders</button></div>;

  /** Sube variantes de la vista. Compara cada una con el render base para saber qué cambia y a qué elemento pertenece. */
  const add = (files: File[], into?: Zone) => work('Comparando con el render original', async (step) => {
    const failed: string[] = [], made: Zone[] = view.zones.map((z) => ({ ...z }));
    let ask: { zone: string; opt: string } | null = null;
    for (const [i, f] of files.entries()) {
      step(`${i + 1} de ${files.length}`);
      let url = '';
      try {
        const p = await prepareImage(f);
        url = URL.createObjectURL(p.blob);
        if (!(await sameFrame(view.base, url))) throw new PanelError(`«${f.name}» no tiene el mismo encuadre que el render original.`);
        const box = into && !into.full ? cropRegion(into) : null;
        const c = into?.full ? null : await analyse(view.base, url, box);
        const seen = !!c && c.rings.length > 0, g = guessVariant(f.name);
        // Un estilo completo se reconoce porque cambia casi todo, varios elementos a la vez o porque lo dice el archivo.
        const full = into ? !!into.full : seen && (g.style || c.area > FULL_AREA || made.filter((z) => !z.full && overlap(ringsOf(z), c.rings, true) > 0.6).length > 2);
        const src = await upload(p.blob);
        const mask = seen && !full ? await upload(await maskBlob(c)) : undefined;
        const opt: Opt = { id: uid(), name: g.opt, src, ...(mask ? { mask } : {}) };
        const target = into ?? made.find((z) => (full ? z.full : !z.full && seen && (overlap(ringsOf(z), c.rings) > 0.5 || (z.name === g.zone && overlap(ringsOf(z), c.rings) > 0.2))));
        const zone: Zone = target ?? {
          id: uid(), name: full ? 'Estilo completo' : g.zone || UNNAMED, pts: full || !seen ? FULL : c.rings[0], f: full || !seen ? 0 : 4,
          ...(full ? { full: true } : {}), ...(!full && seen && c.rings.length > 1 ? { more: c.rings.slice(1) } : {}),
          opts: [{ id: uid(), name: full ? 'Como en el render' : 'El del render', src: null }],
        };
        if (!target) made.push(zone);
        const fresh = structuredClone(target ? opt : { ...zone, opts: [...zone.opts, opt] });
        edit((d) => {
          const v = d.views.find((x) => x.id === view.id);
          if (!v) return;
          if (target) v.zones.find((x) => x.id === zone.id)?.opts.push(structuredClone(fresh as Opt)); else { const q = structuredClone(fresh as Zone); autoTwin(d, v, q); v.zones.push(q); }
        });
        if (!seen && !full && !target) ask ??= { zone: zone.id, opt: opt.id };
      } catch (e) { failed.push(e instanceof PanelError ? e.message : `«${f.name}» no se pudo procesar.`); } finally { if (url) URL.revokeObjectURL(url); }
    }
    if (ask) setArea({ ...ask, draw: true });
    if (failed.length) throw new PanelError(failed.join(' '));
  });

  const open = area && allZones(data).find(([, z]) => z.id === area.zone), opened = open?.[1].opts.find((o) => o.id === area?.opt);
  return <>
    <div className="pick" role="group" aria-label="Vistas">
      {data.views.map((v) => (
        <button key={v.id} aria-pressed={v.id === view.id} onClick={() => setView(v.id)}><Shot view={v} width={200} /><span>{v.name}</span>{v.zones.length > 0 && <i>{v.zones.length}</i>}</button>
      ))}
    </div>

    <Drop multiple big onFiles={(f) => add(f)}>
      <b>Suelta aquí las variantes de «{view.name}»</b>
      <span>El mismo render, con la misma cámara, cambiando un mueble o un acabado en cada uno. Se compara con el original y se detecta qué cambia. Puedes subirlas todas a la vez.</span>
    </Drop>

    {view.zones.map((z) => <ZoneCard key={z.id} view={view} zone={z} data={data} edit={edit} onAdd={(f) => add(f, z)} onArea={(o) => setArea({ zone: z.id, opt: o.id })} work={work} />)}

    {open && opened && <AreaDialog key={opened.id} view={open[0]} opt={opened} draw={!!area.draw} onClose={() => setArea(null)} onSave={(c) => work('Guardando la zona', async () => {
      const mask = await upload(await maskBlob(c));
      edit((d) => {
        const z = d.views.find((x) => x.id === open[0].id)?.zones.find((x) => x.id === area.zone), o = z?.opts.find((x) => x.id === area.opt);
        if (!z || !o) return;
        o.mask = mask;
        if (z.opts[1]?.id === o.id) { z.pts = c.rings[0]; z.f = 4; if (c.rings.length > 1) z.more = c.rings.slice(1); else delete z.more; } // la primera variante marca dónde sale el botón en el visor
      });
      setArea(null);
    })} />}
  </>;
}

/** Área del elemento con un margen: una opción nueva puede ser algo mayor que la original. */
function cropRegion(z: Zone): [number, number][] {
  const p = ringsOf(z).flat(), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), m = 7;
  const [a, b, c, d] = [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m];
  return [[a, b], [c, b], [c, d], [a, d]];
}

function ZoneCard({ view, zone: z, data, edit, onAdd, onArea, work }: {
  view: View; zone: Zone; data: SectionProps['data']; edit: SectionProps['edit']; work: SectionProps['work']; onAdd(f: File[]): void; onArea(o: Opt): void;
}) {
  const [more, setMore] = useState('');
  const upd = (f: (q: Zone) => void) => edit((d) => { const q = d.views.find((v) => v.id === view.id)?.zones.find((x) => x.id === z.id); if (q) f(q); });
  const updOpt = (id: string, patch: Partial<Opt>) => upd((q) => { const o = q.opts.find((x) => x.id === id); if (o) Object.assign(o, patch); });
  const root = rootId(data, z) === z.id ? null : allZones(data).find(([, q]) => q.id === z.same)!;
  const hasTwins = allZones(data).some(([, q]) => q.same === z.id);
  const others = allZones(data).filter(([v, q]) => v.id !== view.id && !!q.full === !!z.full && rootId(data, q) === q.id);
  const crop = z.full ? undefined : cropOf(ringsOf(z));

  const setFull = (full: boolean) => work('Actualizando', async () => {
    if (!full) {
      const o = z.opts[1], c = o?.src ? await analyse(view.base, o.src) : null;
      upd((q) => { delete q.full; if (c?.rings.length) { q.pts = c.rings[0]; q.f = 4; if (c.rings.length > 1) q.more = c.rings.slice(1); } });
    } else upd((q) => { q.full = true; q.pts = FULL; q.f = 0; delete q.more; for (const o of q.opts) delete o.mask; });
  });
  const link = (id: string) => upd((q) => { if (id) q.same = id; else delete q.same; });

  return (
    <section className="card zone" aria-label={z.name}>
      <header>
        {root ? <b className="zname">{z.name}</b> : <input className="ghost" aria-label="Nombre del elemento" maxLength={60} value={z.name} onFocus={(e) => { if (z.name === UNNAMED) e.target.select(); }} onChange={(e) => { const name = e.target.value; upd((q) => { q.name = name; }); }} />}
        <button className="ic" aria-label={`Quitar ${z.name}`} onClick={() => { if (confirm(`¿Quitar «${z.name}» y sus opciones?`)) edit((d) => dropZone(d, z.id)); }}>✕</button>
      </header>
      {z.name === UNNAMED && <p className="warn small">Ponle nombre arriba: es lo que leerá tu cliente («Sofá», «Suelo»…).</p>}
      {root && <p className="mut small">Es el mismo elemento que en «{root[0].name}». Se elige a la vez, se cobra una vez, y el nombre y el precio se editan allí.</p>}
      <ul className="opts">
        {z.opts.map((o, i) => (
          <li key={o.id}>
            <Shot view={view} sel={{ [z.id]: o.id }} crop={crop} width={320} alt={o.name} />
            <div className="ofields">
              {root ? (i ? (
                <select aria-label="Opción equivalente" value={root[1].opts.slice(1).some((q) => q.name === o.name) ? o.name : ''} onChange={(e) => { if (e.target.value) updOpt(o.id, { name: e.target.value }); }}>
                  <option value="" disabled>¿Cuál es de «{root[0].name}»?</option>
                  {root[1].opts.slice(1).map((q) => <option key={q.id} value={q.name}>{q.name}</option>)}
                </select>
              ) : <b>{o.name}</b>) : <>
                <div className="oline">
                  <input aria-label="Nombre de la opción" placeholder="Nombre" maxLength={80} value={o.name} onChange={(e) => { const name = e.target.value; edit((d) => renameOpt(d, z.id, o.id, name)); }} />
                  {!(z.full && !i) && <Price label={`Precio de ${o.name}`} value={o.price} onChange={(price) => updOpt(o.id, { price })} />}
                </div>
                <input aria-label="Material o descripción" placeholder="Material, medidas, marca…" maxLength={160} value={o.mat ?? ''} onChange={(e) => updOpt(o.id, { mat: e.target.value })} />
                {more === o.id && <div className="oline">
                  <input aria-label="Plazo de entrega" placeholder="Plazo de entrega" maxLength={60} value={o.lead ?? ''} onChange={(e) => updOpt(o.id, { lead: e.target.value })} />
                  <input aria-label="Enlace a la ficha" type="url" placeholder="https://… ficha del producto" maxLength={500} value={o.link ?? ''} onChange={(e) => updOpt(o.id, { link: e.target.value })} />
                </div>}
              </>}
              <div className="row olinks">
                {!i && <span className="tag">Original</span>}
                {!root && more !== o.id && <button className="link" onClick={() => setMore(o.id)}>{o.lead || o.link ? 'Plazo y enlace' : '+ Plazo y enlace'}</button>}
                {i > 0 && !z.full && <button className="link" onClick={() => onArea(o)}>Ajustar zona</button>}
                {i > 0 && <button className="link" onClick={() => { if (z.opts.length > 2 || confirm(`Es la única variante de «${z.name}». ¿Quitar el elemento?`)) edit((d) => dropOpt(d, z.id, o.id)); }}>Quitar</button>}
              </div>
            </div>
          </li>
        ))}
        <li className="addopt"><Drop multiple onFiles={onAdd}><b>+ Otra opción</b><span>de {z.name.toLowerCase()}</span></Drop></li>
      </ul>
      <footer className="row">
        {!hasTwins && others.length > 0 && <label className="inl">¿Sale también en otra vista?
          <select value={root ? z.same : ''} onChange={(e) => link(e.target.value)}><option value="">No</option>{others.map(([v, q]) => <option key={q.id} value={q.id}>Es «{q.name}» de {v.name}</option>)}</select>
        </label>}
        <label className="inl"><input type="checkbox" checked={!!z.full} onChange={(e) => setFull(e.target.checked)} /> Cambia toda la estancia (estilo completo)</label>
      </footer>
      {z.full && <p className="mut small">El precio de cada estilo incluye todo lo de la estancia. Si el cliente cambia después un elemento suelto, solo se suma la diferencia.</p>}
    </section>
  );
}
