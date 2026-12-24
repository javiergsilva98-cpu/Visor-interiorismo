'use client';
import { useEffect, useRef, useState } from 'react';
import { PanelError, type Access as Mode, type PanelStore, type Project } from '@/lib/panel';
import { ago } from './format';

const MODES: [Mode, string, string][] = [
  ['link', 'Cualquiera con el enlace', 'Sin registro. Quien reciba el enlace puede verlo.'],
  ['invite', 'Solo los correos que invites', 'Cada persona entra con su correo y su contraseña.'],
];

type Props = { store: PanelStore; p: Project; studio: { name: string }; url: string; onChange(): Promise<void> };

/** El mismo contenido en una ventana, para abrirlo desde la tarjeta del proyecto. */
export function AccessDialog({ onClose, ...props }: Props & { onClose(): void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { dlg.current?.showModal(); }, []);
  return (
    <dialog ref={dlg} aria-labelledby="ac" onClose={onClose}>
      <h2 id="ac">Acceso a «{props.p.title}»</h2>
      <Access {...props} actions={<button type="button" className="pri" onClick={() => dlg.current?.close()}>Listo</button>} />
    </dialog>
  );
}

/** Quién puede abrir el proyecto: con el enlace o solo los correos invitados. */
export default function Access({ store, p, studio, url, onChange, actions }: Props & { actions?: React.ReactNode }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

  async function run(action: () => Promise<void>, ok: string) {
    setBusy(true); setMsg(null);
    try { await action(); await onChange(); setMsg({ text: ok }); return true; }
    catch (e) { setMsg({ text: e instanceof PanelError ? e.message : 'No se pudo guardar. Prueba otra vez.', err: true }); return false; }
    finally { setBusy(false); }
  }
  async function invite(e: React.FormEvent) {
    e.preventDefault();
    const mail = email.trim().toLowerCase();
    if (await run(() => store.addClient(p.id, mail), `${mail} ya puede entrar. Falta enviarle la invitación.`)) setEmail('');
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMsg({ text: 'Enlace copiado.' }); } catch { setMsg({ text: url }); }
  }
  const mailto = (to: string) => `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(`Tu proyecto: ${p.title}`)}&body=${encodeURIComponent(
    `Hola:\n\nYa puedes ver tu proyecto y elegir entre las opciones que te hemos preparado:\n${url}\n\nEntra con este correo (${to}). La primera vez te llegará un enlace para crear tu contraseña.\n\n${studio.name}`)}`;

  return (
    <>
      {!p.published && <p className="warn small">Está en borrador. Nadie podrá abrirlo hasta que lo publiques.</p>}
      <fieldset className="modes" disabled={busy}>
        <legend>Quién puede verlo</legend>
        {MODES.map(([v, name, desc]) => (
          <label key={v}>
            <input type="radio" name="access" checked={p.access === v} onChange={() => run(() => store.updateProject(p.id, { access: v }), v === 'invite' ? 'Ahora solo entran los correos invitados.' : 'Ahora entra cualquiera que tenga el enlace.')} />
            <span>{name}<small>{desc}</small></span>
          </label>))}
      </fieldset>

      {p.access === 'invite' && <>
        <form onSubmit={invite}>
          <label htmlFor="ac-e">Correo del cliente</label>
          <div className="inline">
            <input id="ac-e" type="email" required maxLength={254} autoComplete="off" placeholder="cliente@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="pri" disabled={busy || !email.trim()}>Dar acceso</button>
          </div>
        </form>
        {p.clients.length === 0 ? <p className="mut small">Todavía no has invitado a nadie, así que nadie de fuera del estudio puede abrirlo.</p> : (
          <ul className="people">{p.clients.map((c) => (
            <li key={c.email}>
              <span>{c.email}<small>{c.seenAt ? `Última visita ${ago(c.seenAt)}` : 'Aún no ha entrado'}</small></span>
              <span className="row">
                {!store.demo && p.published && !c.seenAt && <a className="btn" href={mailto(c.email)}>Enviar invitación</a>}
                <button className="dan" disabled={busy} aria-label={`Quitar acceso a ${c.email}`} onClick={() => { if (confirm(`¿Quitar el acceso a ${c.email}? Sus respuestas se conservan.`)) void run(() => store.removeClient(p.id, c.email), `${c.email} ya no puede entrar.`); }}>Quitar</button>
              </span>
            </li>))}
          </ul>)}
        <p className="mut small">«Enviar invitación» abre tu correo con el mensaje escrito.</p>
      </>}
      <p className={`flash${msg?.err ? ' err' : ''}`} role="status">{msg?.text}</p>
      <div className="row end"><button type="button" onClick={copy}>Copiar enlace</button>{actions}</div>
    </>
  );
}
