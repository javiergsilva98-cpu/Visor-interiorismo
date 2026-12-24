'use client';
import { useState } from 'react';
import { browserSupabase, type PublicCfg } from '@/lib/supabase/browser';
import { rememberPassword } from './sign-in';

const MIN = 8;

/** Crea o cambia la contraseña de quien ya ha entrado. La guarda Supabase Auth (cifrada); esta web no la ve ni la almacena. */
export default function NewPassword({ cfg, email, next, change }: { cfg: PublicCfg; email: string; next: string; change: boolean }) {
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < MIN) { setErr(`Usa al menos ${MIN} caracteres.`); return; }
    setBusy(true); setErr('');
    const { error } = await browserSupabase(cfg).auth.updateUser({ password, data: { has_password: true } });
    if (!error || error.code === 'same_password') { rememberPassword(); location.assign(next); return; }
    setBusy(false);
    setErr(error.code === 'weak_password' ? 'Es demasiado fácil de adivinar. Prueba con una más larga.'
      : error.code === 'reauthentication_needed' ? 'Por seguridad, cierra sesión y pide un enlace por correo para cambiarla.'
      : 'No se pudo guardar. Prueba otra vez.');
  }

  return (
    <>
      <h1>{change ? 'Cambia tu contraseña' : 'Crea tu contraseña'}</h1>
      <p className="lead">La próxima vez entrarás con <b>{email}</b> y esta contraseña, sin esperar ningún correo.</p>
      <form onSubmit={submit}>
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <label htmlFor="np">Nueva contraseña <span className="mut">(mínimo {MIN} caracteres)</span></label>
        <input id="np" name="password" type={show ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
        <p><button type="button" className="link" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Mostrar'} contraseña</button></p>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="pri big" disabled={busy}>{busy ? 'Guardando…' : 'Guardar y continuar'}</button>
      </form>
      <p className="foot"><a href={next}>{change ? 'Dejarla como está' : 'Ahora no'}</a></p>
    </>
  );
}
