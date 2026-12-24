'use client';
import { uid, type Update } from '@/lib/project';
import { imgUrl, prepareImage } from '@/lib/images';
import { Drop, Field, type SectionProps } from './ui';

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 10);

export default function Avances({ data, edit, upload, work }: SectionProps) {
  const upd = (id: string, f: (u: Update) => void) => edit((d) => { const u = d.updates.find((x) => x.id === id); if (u) f(u); });
  const photos = (u: Update, files: File[]) => work('Subiendo fotos', async (step) => {
    for (const [i, f] of files.entries()) { step(`${i + 1} de ${files.length}`); const ref = await upload((await prepareImage(f)).blob); upd(u.id, (x) => { x.imgs = [...(x.imgs ?? []), ref]; }); }
  });
  const list = [...data.updates].reverse(); // el último añadido, arriba; el visor los ordena por fecha
  return <>
    <button className="pri" onClick={() => { const id = uid(), date = today(); edit((d) => { d.updates.push({ id, date, title: '', text: '', imgs: [] }); }); }}>+ Nuevo avance</button>
    {!list.length && <div className="card empty">Cuando empiece la obra, cuelga aquí fotos y novedades. El cliente las verá con el mismo enlace. Si no hay ninguna, el apartado no aparece.</div>}
    {list.map((u) => (
      <section className="card" key={u.id} aria-label={u.title || 'Avance'}>
        <div className="cols date">
          <Field label="Fecha">{(id) => <input id={id} type="date" value={u.date} onChange={(e) => { const v = e.target.value; if (v) upd(u.id, (x) => { x.date = v; }); }} />}</Field>
          <Field label="Título">{(id) => <input id={id} maxLength={120} placeholder="Paredes terminadas" value={u.title} onChange={(e) => { const v = e.target.value; upd(u.id, (x) => { x.title = v; }); }} />}</Field>
        </div>
        <Field label="Texto" hint="(opcional)">{(id) => <textarea id={id} rows={3} maxLength={2000} value={u.text ?? ''} onChange={(e) => { const v = e.target.value; upd(u.id, (x) => { x.text = v; }); }} />}</Field>
        <div className="photos">
          {(u.imgs ?? []).map((s) => <span key={s}><img src={imgUrl(s)} alt="" loading="lazy" /><button className="ic" aria-label="Quitar foto" onClick={() => upd(u.id, (x) => { x.imgs = x.imgs?.filter((q) => q !== s); })}>✕</button></span>)}
          <Drop multiple onFiles={(f) => photos(u, f)}><b>+ Fotos</b></Drop>
        </div>
        <button className="dan" onClick={() => { if (confirm('¿Quitar este avance?')) edit((d) => { d.updates = d.updates.filter((x) => x.id !== u.id); }); }}>Quitar avance</button>
      </section>
    ))}
  </>;
}
