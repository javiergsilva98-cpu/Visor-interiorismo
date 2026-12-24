'use client';
import { useState } from 'react';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';
import { normalizeDomain } from '@/lib/domains';

type Row = { domain: string; active: boolean };

export default function DomainForm({ cfg, studioId, initial, isOwner, cnameTarget }: { cfg: PublicCfg; studioId: string; initial: Row | null; isOwner: boolean; cnameTarget: string }) {
  const [row, setRow] = useState<Row | null>(initial);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const domain = normalizeDomain(value);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!domain) { setErr('Escribe un subdominio completo, por ejemplo proyectos.tuestudio.com.'); return; }
    setBusy(true); setErr('');
    const { error } = await browserSupabase(cfg).from('studio_domains').insert({ studio_id: studioId, domain });
    setBusy(false);
    if (error) { setErr(error.code === '23505' ? 'Ese dominio ya está en uso, o tu estudio ya tiene uno.' : 'No se pudo guardar el dominio.'); return; }
    setRow({ domain, active: false }); setValue('');
  }

  async function remove() {
    if (!row || !confirm(`¿Quitar ${row.domain}? Los enlaces que ya hayas enviado con ese dominio dejarán de funcionar.`)) return;
    setBusy(true); setErr('');
    const { error } = await browserSupabase(cfg).from('studio_domains').delete().eq('studio_id', studioId);
    setBusy(false);
    if (error) { setErr('No se pudo quitar el dominio.'); return; }
    setRow(null);
  }

  if (!row) {
    if (!isOwner) return <p className="mut">Tu estudio no tiene dominio propio. Lo puede añadir el propietario de la cuenta.</p>;
    return (
      <form className="card" onSubmit={save}>
        <p>Enseña tus proyectos en una dirección tuya. Tu web y tu correo no cambian.</p>
        <label htmlFor="d">Subdominio</label>
        <input id="d" value={value} onChange={(e) => setValue(e.target.value)} placeholder="proyectos.tuestudio.com"
          inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={253} />
        <div className="row" style={{ marginTop: '1rem' }}><button className="pri" disabled={busy || !value.trim()}>Guardar</button></div>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    );
  }

  return (
    <div className="card">
      <div className="proj">
        <div><b>{row.domain}</b> <span className={`tag${row.active ? ' on' : ''}`}>{row.active ? 'Activo' : 'Pendiente'}</span></div>
        {isOwner && <button onClick={remove} disabled={busy}>Quitar</button>}
      </div>
      {row.active ? <p className="mut">Tus clientes pueden abrir los proyectos en https://{row.domain}/nombre-del-proyecto.</p> : (
        <>
          <p>Entra donde compraste tu dominio, abre la zona DNS y añade este registro:</p>
          <p><b>Tipo:</b> CNAME</p>
          <p><b>Nombre:</b> {row.domain.split('.')[0]} <span className="mut">(si te pide el nombre completo, {row.domain})</span></p>
          <p><b>Valor:</b> {cnameTarget ? <code>{cnameTarget}</code> : 'te lo enviamos nosotros en cuanto preparemos tu dominio.'}</p>
          <p className="mut">Puede tardar hasta 48 horas en notarse. Lo activamos nosotros cuando esté listo; hasta entonces, usa los enlaces de siempre.</p>
        </>
      )}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
