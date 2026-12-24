'use client';
import { useState } from 'react';
import { allZones, choose, fixedTotal, optIn, ringsOf, rootId, total, uid, type Look, type ProjectData } from '@/lib/project';
import { eur } from '@/components/panel/format';
import { cropOf, Field, Price, Shot, type SectionProps } from './ui';

export default function Propuestas({ data, edit, go }: SectionProps & { go(s: 'variaciones'): void }) {
  const [open, setOpen] = useState(data.looks[0]?.id ?? '');
  const zones = allZones(data);
  const add = (from?: Look) => {
    const id = uid();
    edit((d) => { d.looks.push({ id, name: from ? `${from.name} (copia)` : d.looks.length ? `Propuesta ${d.looks.length + 1}` : 'Propuesta base', desc: from?.desc ?? '', sel: { ...(from?.sel ?? {}) } }); });
    setOpen(id);
  };
  return <>
    {!zones.length && <div className="note">Una propuesta es una combinación de variaciones. <button className="link" onClick={() => go('variaciones')}>Añade antes alguna variación</button> para poder combinarlas.</div>}
    {data.looks.map((l, i) => <LookCard key={l.id} l={l} i={i} data={data} edit={edit} open={open === l.id} onToggle={() => setOpen(open === l.id ? '' : l.id)} onCopy={() => add(l)} />)}
    <button className={data.looks.length ? '' : 'pri'} disabled={!zones.length} onClick={() => add()}>+ {data.looks.length ? 'Otra propuesta' : 'Crear la primera propuesta'}</button>

    <div className="card fixed">
      <h3>Partidas fijas{data.fixed.length > 0 && <span className="mut"> · {eur(fixedTotal(data))}</span>}</h3>
      <p className="mut small">Lo que no depende de lo que elija el cliente: obra, pintura, iluminación, honorarios… Se suma a todas las propuestas.</p>
      {data.fixed.map((f) => (
        <div className="oline" key={f.id}>
          <input aria-label="Concepto" placeholder="Concepto" maxLength={120} value={f.name} onChange={(e) => { const name = e.target.value; edit((d) => { d.fixed.find((x) => x.id === f.id)!.name = name; }); }} />
          <Price label={`Importe de ${f.name}`} value={f.price} onChange={(price) => edit((d) => { d.fixed.find((x) => x.id === f.id)!.price = price; })} />
          <button className="ic" aria-label={`Quitar ${f.name}`} onClick={() => edit((d) => { d.fixed = d.fixed.filter((x) => x.id !== f.id); })}>✕</button>
        </div>
      ))}
      <button onClick={() => { const id = uid(); edit((d) => { d.fixed.push({ id, name: '' }); }); }}>+ Partida</button>
    </div>
  </>;
}

function LookCard({ l, i, data, edit, open, onToggle, onCopy }: { l: Look; i: number; data: ProjectData; edit: SectionProps['edit']; open: boolean; onToggle(): void; onCopy(): void }) {
  const upd = (f: (q: Look, d: ProjectData) => void) => edit((d) => { const q = d.looks.find((x) => x.id === l.id); if (q) f(q, d); });
  // El mismo elemento en dos vistas se elige una sola vez.
  const roots = allZones(data).filter(([, z]) => rootId(data, z) === z.id), shown = data.views.filter((v) => v.zones.length);
  const rooms = data.rooms.map((r) => ({ r, list: roots.filter(([v]) => v.room === r.id).sort((a, b) => +!!b[1].full - +!!a[1].full) })).filter((x) => x.list.length);
  const move = (by: number) => edit((d) => { const [x] = d.looks.splice(i, 1); d.looks.splice(i + by, 0, x); });
  return (
    <section className="card look" aria-label={l.name}>
      <button className="lookhead" aria-expanded={open} onClick={onToggle}>
        {shown[0] && <Shot view={shown[0]} sel={l.sel} width={240} />}
        <span><b>{l.name || 'Sin nombre'}</b><span className="mut small">{!i && 'La que se abre primero · '}{open ? 'Cerrar' : 'Editar'}</span></span>
        <strong>{eur(total(data, l.sel))}</strong>
      </button>
      {open && <div className="lookbody">
        <div className="shots">{shown.map((v) => <figure key={v.id}><Shot view={v} sel={l.sel} width={640} alt={v.name} /><figcaption className="small mut">{v.name}</figcaption></figure>)}</div>
        <Field label="Nombre">{(id) => <input id={id} maxLength={60} value={l.name} onChange={(e) => { const name = e.target.value; upd((q) => { q.name = name; }); }} />}</Field>
        <Field label="Descripción" hint="(opcional)">{(id) => <textarea id={id} rows={2} maxLength={300} placeholder="Maderas claras, grises perla y blancos. Luminoso y sereno." value={l.desc ?? ''} onChange={(e) => { const desc = e.target.value; upd((q) => { q.desc = desc; }); }} />}</Field>
        {rooms.map(({ r, list }) => <div key={r.id}><h4>{r.name}</h4>
          {list.map(([v, z]) => {
            const cur = optIn(z, l.sel);
            return <fieldset key={z.id} className="choose"><legend>{z.name}</legend><div>
              {z.opts.map((o) => <button key={o.id} type="button" aria-pressed={o.id === cur.id} onClick={() => upd((q, d) => { q.sel = choose(d, q.sel, z, o); })}>
                <Shot view={v} sel={{ [z.id]: o.id }} crop={z.full ? undefined : cropOf(ringsOf(z))} width={160} /><span>{o.name}<small className="mut">{o.price ? eur(o.price) : ''}</small></span>
              </button>)}
            </div></fieldset>;
          })}
        </div>)}
        <div className="row">
          <button onClick={onCopy}>Duplicar</button>
          {i > 0 && <button onClick={() => move(-1)}>Subir</button>}
          {i < data.looks.length - 1 && <button onClick={() => move(1)}>Bajar</button>}
          <button className="dan" onClick={() => { if (confirm(`¿Quitar la propuesta «${l.name}»?`)) edit((d) => { d.looks = d.looks.filter((x) => x.id !== l.id); }); }}>Quitar</button>
        </div>
      </div>}
    </section>
  );
}
