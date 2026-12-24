'use client';
import { useEffect, useState } from 'react';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';

const FLAG = 'iv-con-clave'; // en este navegador ya se ha entrado con contraseña
export const rememberPassword = () => { try { localStorage.setItem(FLAG, '1'); } catch { /* sin almacenamiento: se enseña la vista por defecto */ } };

/** Entrada con correo y contraseña. El enlace por correo es solo para la primera vez o si se olvida. */
export default function SignIn({ cfg, next, title, lead, expired, firstTime, foot }: {
  cfg: PublicCfg; next: string; title: string; lead: string; expired: boolean; firstTime: boolean; foot?: React.ReactNode;
}) {
  const [mode, setMode] = useState<'password' | 'link' | 'sent'>(firstTime || expired ? 'link' : 'password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(expired ? 'Ese enlace ha caducado o ya se usó. Pide uno nuevo.' : '');
  useEffect(() => { if (firstTime && !expired && localStorage.getItem(FLAG)) setMode('password'); }, [firstTime, expired]);

  const mail = email.trim().toLowerCase();
  const go = (m: typeof mode) => { setMode(m); setErr(''); };
  const auth = () => browserSupabase(cfg).auth;

  async function enter(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await auth().signInWithPassword({ email: mail, password });
    if (!error) { rememberPassword(); location.assign(next); return; }
    setBusy(false);
    setErr(error.status === 429 ? 'Demasiados intentos seguidos. Espera unos minutos y prueba otra vez.'
      : error.code === 'invalid_credentials' ? 'El correo y la contraseña no coinciden. Si aún no tienes contraseña, créala con el enlace de abajo.'
      : 'No se pudo entrar. Prueba otra vez.');
  }
  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await auth().signInWithOtp({ email: mail, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    if (!error) { setCode(''); go('sent'); return; }
    setErr(error.status === 429 ? 'Se han pedido varios enlaces seguidos. Espera unos minutos y prueba otra vez.'
      : error.code === 'email_address_not_authorized' ? 'Todavía no podemos enviar correos a esta dirección. Avisa al estudio.'
      : 'No se pudo enviar el enlace. Comprueba el correo y prueba otra vez.');
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await auth().verifyOtp({ email: mail, token: code.replace(/\D/g, ''), type: 'email' });
    if (!error) { location.assign(`/contrasena?next=${encodeURIComponent(next)}`); return; }
    setBusy(false); setErr('Ese código no es correcto o ha caducado.');
  }

  const alert = err && <p className="err" role="alert">{err}</p>;
  const emailField = <><label htmlFor="email">Correo</label>
    <input id="email" name="email" type="email" autoComplete="username" required placeholder="nombre@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} /></>;

  if (mode === 'sent') return (
    <>
      <h1>Revisa tu correo</h1>
      <p className="lead" role="status">Hemos enviado un enlace a <b>{mail}</b>. Ábrelo en este mismo navegador para crear tu contraseña.</p>
      <form onSubmit={verify}>
        <label htmlFor="code">¿El correo trae un código? Escríbelo aquí</label>
        <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required value={code} onChange={(e) => setCode(e.target.value)} />
        {alert}
        <button className="big" disabled={busy || code.replace(/\D/g, '').length < 6}>{busy ? 'Comprobando…' : 'Continuar con el código'}</button>
      </form>
      <p className="foot">¿No llega? Mira en spam o <button className="link" onClick={() => go('link')}>pide otro enlace</button>.</p>
    </>
  );
  return (
    <>
      <h1>{title}</h1>
      {mode === 'password' ? <>
        <p className="lead">{lead}</p>
        <form onSubmit={enter}>
          {emailField}
          <label htmlFor="password">Contraseña</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {alert}
          <button className="pri big" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        </form>
        <p className="foot">¿Es tu primera vez o has olvidado la contraseña? <button className="link" onClick={() => go('link')}>Créala con un enlace por correo</button>.</p>
      </> : <>
        <p className="lead">Escribe tu correo y te enviamos un enlace para crear tu contraseña. Solo hace falta la primera vez.</p>
        <form onSubmit={send}>
          {emailField}
          {alert}
          <button className="pri big" disabled={busy}>{busy ? 'Enviando…' : 'Enviar enlace'}</button>
        </form>
        <p className="foot">¿Ya tienes contraseña? <button className="link" onClick={() => go('password')}>Entra con ella</button>.</p>
      </>}
      {foot && <p className="foot">{foot}</p>}
    </>
  );
}
