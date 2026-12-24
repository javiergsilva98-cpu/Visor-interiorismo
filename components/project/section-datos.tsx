'use client';
import type { ProjectDoc } from '@/lib/project';
import { Field } from './ui';

type Info = Pick<ProjectDoc, 'title' | 'client' | 'notes'>;
/** Primer apartado. Al crear el proyecto se usa suelto, antes de que exista. */
export default function Datos({ info, desc, contact, onInfo, onDesc, onContact }: {
  info: Info; desc: string; contact: { whatsapp?: string; email?: string };
  onInfo(p: Partial<Info>): void; onDesc(v: string): void; onContact(p: { whatsapp?: string; email?: string }): void;
}) {
  return <>
    <div className="card">
      <h3>Lo que verá tu cliente</h3>
      <Field label="Nombre del proyecto">{(id) => <input id={id} required maxLength={160} placeholder="Vivienda Olivo · 95 m²" value={info.title} onChange={(e) => onInfo({ title: e.target.value })} />}</Field>
      <Field label="Descripción" hint="(opcional)">{(id) => <textarea id={id} rows={4} maxLength={1200} placeholder="Reforma integral de un piso de 95 m². Buscamos luz, materiales naturales y mucho almacenaje." value={desc} onChange={(e) => onDesc(e.target.value)} />}</Field>
      <p className="mut small">Sale al principio, encima de las propuestas.</p>
      <div className="cols">
        <Field label="WhatsApp del estudio" hint="(opcional)">{(id) => <input id={id} type="tel" maxLength={20} placeholder="34600000000" value={contact.whatsapp ?? ''} onChange={(e) => onContact({ whatsapp: e.target.value })} />}</Field>
        <Field label="Email del estudio" hint="(opcional)">{(id) => <input id={id} type="email" maxLength={200} placeholder="hola@tuestudio.com" value={contact.email ?? ''} onChange={(e) => onContact({ email: e.target.value })} />}</Field>
      </div>
      <p className="mut small">Para que el cliente pueda mandarte también su selección por ahí. Lo verá cualquiera que tenga el enlace.</p>
    </div>
    <div className="card priv">
      <h3>Solo para tu estudio</h3>
      <Field label="Cliente" hint="(opcional)">{(id) => <input id={id} maxLength={120} placeholder="Familia Pérez" value={info.client} onChange={(e) => onInfo({ client: e.target.value })} />}</Field>
      <Field label="Notas internas" hint="(opcional)">{(id) => <textarea id={id} rows={4} maxLength={10000} placeholder="Presupuesto máximo, gustos, plazos, proveedores…" value={info.notes} onChange={(e) => onInfo({ notes: e.target.value })} />}</Field>
      <p className="mut small">El cliente no recibe nunca estos datos.</p>
    </div>
  </>;
}
