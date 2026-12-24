'use client';
import { useState } from 'react';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';
import { slugify, RESERVED, SLUG_RE } from '@/lib/slugs';

export default function CreateStudio({ cfg }: { cfg: PublicCfg }) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const s = touched ? slug : slugify(name);
  const valid = SLUG_RE.test(s) && !RESERVED.has(s);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true); setErr('');
    const { error } = await browserSupabase(cfg).rpc('create_my_studio', { studio_name: name.trim(), studio_slug: s });
    if (error) {
      setBusy(false);
      setErr(error.message.includes('invitación') ? 'Este correo no tiene invitación para crear un estudio.'
        : error.code === '23505' ? 'Esa dirección ya está cogida. Prueba otra.' : 'No se pudo crear el estudio.');
      return;
    }
    location.href = `/${s}/admin`;
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ marginTop: 0 }}>Crear tu estudio</h2>
      <label htmlFor="n">Nombre del estudio</label>
      <input id="n" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="s">Dirección web</label>
      <input id="s" value={s} maxLength={40} onChange={(e) => { setTouched(true); setSlug(slugify(e.target.value)); }} />
      <p className="mut">Tus proyectos quedarán en /{s || 'tu-estudio'}/nombre-del-proyecto</p>
      {!valid && s && <p className="err">Usa entre 3 y 40 letras, números o guiones.</p>}
      <div className="row" style={{ marginTop: '1rem' }}><button className="pri" disabled={busy || !valid || !name.trim()}>Crear estudio</button></div>
      {err && <p className="err">{err}</p>}
    </form>
  );
}
