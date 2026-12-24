'use client';
import { useEffect, useState } from 'react';
import { diffRows, type Detail, type PanelStore, type Project, type Response, type Status } from '@/lib/panel';
import { eur, signed, when } from './format';

const LABEL: Record<Status, string> = { new: 'Por revisar', ok: 'Confirmada', changes: 'Cambios pedidos' };

export default function ResponseCard({ r, project, store, open, onToggle, run }: {
  r: Response; project?: Project; store: PanelStore; open: boolean; onToggle(): void; run(action: () => Promise<void>, ok?: string): Promise<boolean>;
}) {
  const sent = r.kind === 'selection';
  const [tag, cls] = sent ? (r.seen ? ['Vista', ''] : r.last ? ['Nueva', 'new'] : ['Ya aprobó después', '']) : r.last || r.status !== 'new' ? [LABEL[r.status], r.status] : ['Sustituida', ''];

  return (
    <article className="card resp">
      <button className="rhead" aria-expanded={open} onClick={() => { onToggle(); if (sent && !r.seen && !open) void run(() => store.markSeen(r)); }}>
        <span className="rwho"><b>{r.name}</b>{r.email && r.email !== r.name && <span className="mut small">{r.email}</span>}<span className="mut small">{project?.title} · {sent ? 'enviada sin aprobar' : `versión ${r.version}`}</span><span className="mut small">{when(r.at)}</span></span>
        <span className="rsum"><b>{eur(r.total)}</b><span className={`tag ${cls}`}>{tag}</span></span>
      </button>
      {open && (sent ? <Sent r={r} store={store} run={run} /> : <Approval r={r} store={store} run={run} canView={!!project} />)}
    </article>
  );
}

type Run = (action: () => Promise<void>, ok?: string) => Promise<boolean>;

function Remove({ r, store, run }: { r: Response; store: PanelStore; run: Run }) {
  return <button className="dan" onClick={() => { if (confirm(`¿Borrar esta respuesta de ${r.name}? No se puede deshacer.`)) void run(() => store.removeResponse(r), 'Respuesta borrada.'); }}>Borrar</button>;
}

function Sent({ r, store, run }: { r: Response; store: PanelStore; run: Run }) {
  return (
    <div className="rbody">
      {r.note && <><h3>Comentario del cliente</h3><blockquote>{r.note}</blockquote></>}
      <h3>Qué ha elegido</h3><pre>{r.text || 'Sin resumen.'}</pre>
      <p className="mut small">Aún no la ha aprobado, así que puede cambiarla. Contéstale por tu canal habitual: aquí solo se responde a las aprobadas.</p>
      <div className="row"><Remove r={r} store={store} run={run} /></div>
    </div>
  );
}

function Approval({ r, store, run, canView }: { r: Response; store: PanelStore; run: Run; canView: boolean }) {
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  const [reply, setReply] = useState(r.reply);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    store.detail(r).then((x) => { if (live) setD(x); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una aprobación no cambia: basta con leerla una vez
  }, [r.key, store]);

  async function answer(status: Status) {
    const text = reply.trim();
    if (status === 'changes' && !text) { setErr('Escribe qué cambios necesitas para que el cliente lo sepa.'); return; }
    setErr(''); setBusy(true);
    await run(() => store.answer(r, status, text), `${status === 'ok' ? 'Selección confirmada' : 'Cambios pedidos'}. ${r.name} verá tu respuesta en el paso Presupuesto.`);
    setBusy(false);
  }

  const from = d?.prev?.rows ?? d?.base?.rows;
  const diffs = d && from ? diffRows(from, d.rows) : null;
  return (
    <div className="rbody">
      {!r.last && <p className="warn">Este cliente ha aprobado después una versión más nueva. Trabaja con la última.</p>}
      {r.note && <><h3>Comentario del cliente</h3><blockquote>{r.note}</blockquote></>}
      {failed && <p className="err">No se pudo cargar el detalle. Cierra y vuelve a abrir la respuesta.</p>}
      {!d && !failed && <p className="mut">Cargando el detalle…</p>}
      {d && diffs && <>
        <h3>{d.prev ? `Qué ha cambiado desde la versión ${d.prev.version}` : `Qué ha cambiado sobre la propuesta «${d.base!.name}»`}</h3>
        {diffs.length === 0 ? <p className="mut">Nada: es igual.</p> : (
          <ul className="lines">{diffs.map((x) => <li key={`${x.room}${x.zone}`}><span>{x.room} · {x.zone}<br /><s>{x.from}</s> → {x.to}</span><b>{x.delta ? signed(x.delta) : ''}</b></li>)}</ul>)}
      </>}
      {d && (
        <details className="more" open={!diffs}>
          <summary>Desglose completo</summary>
          {d.rows.map((x) => <div key={x.room}><h4><span>{x.room}</span><span>{eur(x.total)}</span></h4>
            <ul className="lines">{x.items.map((i) => <li key={i.z}><span>{i.zone}<br /><span className="mut">{i.opt}</span></span><b>{i.price ? (i.extra ? '+' : '') + eur(i.price) : 'Incluido'}</b></li>)}</ul></div>)}
          {d.fixed.length > 0 && <div><h4><span>Partidas fijas</span></h4><ul className="lines">{d.fixed.map((f, i) => <li key={i}><span>{f.name}</span><b>{eur(f.price)}</b></li>)}</ul></div>}
        </details>
      )}
      <label htmlFor={`rp-${r.key}`}>Tu respuesta</label>
      <textarea id={`rp-${r.key}`} maxLength={2000} rows={3} placeholder="Por ejemplo: confirmado, pedimos el sofá esta semana." value={reply} onChange={(e) => setReply(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row">
        <button className="pri" disabled={busy} onClick={() => answer('ok')}>Confirmar selección</button>
        <button disabled={busy} onClick={() => answer('changes')}>Pedir cambios</button>
        {r.visor && canView && <a className="btn" href={r.visor}>Ver sobre los renders</a>}
        <Remove r={r} store={store} run={run} />
      </div>
    </div>
  );
}
