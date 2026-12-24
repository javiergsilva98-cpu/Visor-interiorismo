'use client';
import { useState } from 'react';
import { COMMON_ROOMS, dropView, guessRoom, relabel, uid, viewsOf, type View } from '@/lib/project';
import { prepareImage, sameFrame } from '@/lib/images';
import { PanelError } from '@/lib/panel';
import { Drop, Shot, type SectionProps } from './ui';

export default function Renders({ data, edit, upload, work, published }: SectionProps & { published: boolean }) {
  const [custom, setCustom] = useState('');
  const missing = COMMON_ROOMS.filter((n) => !data.rooms.some((r) => r.name.toLowerCase() === n.toLowerCase()));

  const addRoom = (name: string) => { const id = uid(); edit((d) => { if (!d.rooms.some((r) => r.name.toLowerCase() === name.toLowerCase())) d.rooms.push({ id, name }); }); };
  /** Sin estancia, cada render va a la que diga su nombre de archivo. */
  const add = (files: File[], room?: string) => work('Subiendo renders', async (step) => {
    const failed: string[] = [];
    for (const [i, f] of files.entries()) {
      step(`${i + 1} de ${files.length}`);
      try {
        const p = await prepareImage(f), base = await upload(p.blob), id = uid(), rid = uid();
        edit((d) => {
          let r = d.rooms.find((x) => x.id === room);
          if (!r) {
            const name = guessRoom(f.name);
            r = d.rooms.find((x) => x.name.toLowerCase() === name.toLowerCase());
            if (!r) d.rooms.push(r = { id: rid, name });
          }
          d.views.push({ id, name: '', short: '', base, pano: p.pano, room: r.id, plan: null, zones: [], hs: [] });
          relabel(d);
        });
      } catch (e) { failed.push(e instanceof PanelError ? e.message : `«${f.name}» no se pudo subir.`); }
    }
    if (failed.length) throw new PanelError(failed.join(' '));
  });
  const replace = (v: View, f: File) => work('Cambiando el render', async () => {
    const p = await prepareImage(f), base = await upload(p.blob);
    if (v.zones.length && !(await sameFrame(v.base, base))) throw new PanelError('El render nuevo no tiene las mismas proporciones que el anterior y las variaciones quedarían descolocadas. Súbelo como una vista nueva.');
    edit((d) => { const q = d.views.find((x) => x.id === v.id); if (q) { q.base = base; q.pano = p.pano; } });
  });

  return <>
    <Drop multiple big onFiles={(f) => add(f)}>
      <b>Suelta aquí todos los renders del proyecto</b>
      <span>o pulsa para elegirlos. Uno por cada cámara, sin las variantes: esas van en el apartado 4. Si el archivo se llama «cocina.jpg», irá solo a la cocina.</span>
    </Drop>

    <div className="row chipsrow">
      <span className="mut small">Añadir estancia:</span>
      {missing.map((n) => <button key={n} className="chip" onClick={() => addRoom(n)}>+ {n}</button>)}
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) { addRoom(custom.trim()); setCustom(''); } }}>
        <input aria-label="Nombre de otra estancia" placeholder="Otra…" maxLength={40} value={custom} onChange={(e) => setCustom(e.target.value)} />
        {custom.trim() && <button className="chip">Añadir</button>}
      </form>
    </div>

    {data.rooms.map((r, ri) => {
      const views = viewsOf(data, r.id);
      const move = (by: number) => edit((d) => { const i = d.rooms.findIndex((x) => x.id === r.id), [x] = d.rooms.splice(i, 1); d.rooms.splice(i + by, 0, x); relabel(d); });
      return (
        <section className="card room" key={r.id} aria-label={r.name}>
          <header>
            <input className="ghost" aria-label="Nombre de la estancia" maxLength={40} value={r.name}
              onChange={(e) => { const name = e.target.value; edit((d) => { const x = d.rooms.find((q) => q.id === r.id)!, old = x.name; x.name = name; relabel(d, r.id, old); }); }}
              onBlur={() => { if (!r.name.trim()) edit((d) => { d.rooms.find((q) => q.id === r.id)!.name = 'Estancia'; relabel(d); }); }} />
            <span className="tools">
              <button className="ic" disabled={!ri} onClick={() => move(-1)} aria-label={`Subir ${r.name}`}>↑</button>
              <button className="ic" disabled={ri === data.rooms.length - 1} onClick={() => move(1)} aria-label={`Bajar ${r.name}`}>↓</button>
              {!views.length && <button className="ic" onClick={() => edit((d) => { d.rooms = d.rooms.filter((x) => x.id !== r.id); })} aria-label={`Quitar ${r.name}`}>✕</button>}
            </span>
          </header>
          <div className="views">
            {views.map((v, i) => (
              <figure key={v.id}>
                <Shot view={v} alt={v.name} />
                {data.views[0]?.id === v.id && <span className="badge">Portada</span>}
                {v.pano && <span className="badge right">360°</span>}
                <figcaption>
                  <input aria-label="Nombre de la vista" maxLength={60} value={v.name} onChange={(e) => { const name = e.target.value; edit((d) => { d.views.find((x) => x.id === v.id)!.name = name; }); }} />
                  <div className="row">
                    <select aria-label={`Estancia de ${v.name}`} value={r.id} onChange={(e) => { const to = e.target.value; edit((d) => { const q = d.views.find((x) => x.id === v.id)!; relabel(d); q.room = to; q.short = ''; if (q.name === v.short) q.name = ''; relabel(d); }); }}>
                      {data.rooms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                    <span className="tools">
                      {views.length > 1 && <button className="ic" disabled={!i} aria-label={`Adelantar ${v.name}`} onClick={() => edit((d) => { const a = d.views.findIndex((x) => x.id === v.id), [x] = d.views.splice(a, 1); d.views.splice(a - 1, 0, x); relabel(d); })}>←</button>}
                      <label className="ic" title="Cambiar imagen"><input type="file" accept="image/*" aria-label={`Cambiar la imagen de ${v.name}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void replace(v, f); }} />⟳</label>
                      <button className="ic" aria-label={`Quitar ${v.name}`} disabled={published && data.views.length === 1} title={published && data.views.length === 1 ? 'Un proyecto publicado necesita al menos un render' : 'Quitar'}
                        onClick={() => { if (!v.zones.length || confirm(`¿Quitar «${v.name}» y sus ${v.zones.length} variaciones?`)) edit((d) => dropView(d, v.id)); }}>✕</button>
                    </span>
                  </div>
                </figcaption>
              </figure>
            ))}
            <Drop multiple onFiles={(f) => add(f, r.id)}><b>+ Render</b><span>{views.length ? 'Otra cámara' : `de ${r.name.toLowerCase()}`}</span></Drop>
          </div>
        </section>
      );
    })}
  </>;
}
