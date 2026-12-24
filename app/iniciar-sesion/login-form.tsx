'use client';
import { useState } from 'react';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';

export default function LoginForm({ cfg, expired }: { cfg: PublicCfg; expired: boolean }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [err, setErr] = useState(expired ? 'Ese enlace ha caducado o ya se usó. Pide uno nuevo.' : '');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending'); setErr('');
    const { error } = await browserSupabase(cfg).auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${location.origin}/auth/callback?next=/iniciar-sesion` },
    });
    if (error) { setState('idle'); setErr(error.status === 429 ? 'Has pedido varios enlaces seguidos. Espera unos minutos y prueba otra vez.' : 'No se pudo enviar el enlace. Comprueba el correo y prueba otra vez.'); return; }
    setState('sent');
  }

  if (state === 'sent') return (
    <div role="status">
      <h1>Revisa tu correo</h1>
      <p className="lead">Hemos enviado un enlace a <b>{email.trim()}</b>. Ábrelo en este mismo navegador para entrar.</p>
      <p className="foot">¿No llega? Mira en spam o <button className="link" onClick={() => setState('idle')}>pide otro enlace</button>.</p>
    </div>
  );
  return (
    <>
      <h1>Entra en tu estudio</h1>
      <p className="lead">Escribe tu correo y te enviamos un enlace para entrar. Sin contraseñas.</p>
      <form onSubmit={submit}>
        <label htmlFor="email">Correo del estudio</label>
        <input id="email" type="email" autoComplete="email" required placeholder="nombre@tuestudio.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        {err && <p className="err" role="alert">{err}</p>}
        <button className="pri big" disabled={state === 'sending'}>{state === 'sending' ? 'Enviando…' : 'Enviar enlace'}</button>
      </form>
      <p className="foot">¿Aún no tienes acceso? <a href="/demoestudio/admin">Mira la demo del panel</a>.</p>
    </>
  );
}
