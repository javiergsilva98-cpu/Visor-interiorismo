'use client';
import { useState } from 'react';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';

export default function LoginForm({ cfg }: { cfg: PublicCfg }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    const { error } = await browserSupabase(cfg).auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${location.origin}/auth/callback?next=/iniciar-sesion` },
    });
    if (error) { setState('error'); setMsg(error.status === 429 ? 'Demasiados intentos. Espera unos minutos.' : 'No se pudo enviar el enlace.'); return; }
    setState('sent');
  }

  if (state === 'sent') return <div className="card"><p><b>Revisa tu correo.</b> Abre el enlace desde este mismo navegador para entrar.</p></div>;
  return (
    <form className="card" onSubmit={submit}>
      <label htmlFor="email">Email del estudio</label>
      <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="row" style={{ marginTop: '1rem' }}>
        <button className="pri" disabled={state === 'sending'}>{state === 'sending' ? 'Enviando…' : 'Enviarme el enlace'}</button>
      </div>
      {state === 'error' && <p className="err">{msg}</p>}
    </form>
  );
}
