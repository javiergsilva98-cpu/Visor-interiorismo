'use client';
import { useState } from 'react';

// El producto en pequeño: se cambia el sofá sobre el mismo render (Vivienda Olivo, ficticia).
const SOFAS = [
  { id: 'base', name: 'Lino crudo', color: '#d8cdbb' },
  { id: 'salvia', name: 'Verde salvia', color: '#93a084' },
  { id: 'terracota', name: 'Terracota', color: '#c0785a' },
  { id: 'piedra', name: 'Gris piedra', color: '#8f8d88' },
];

export default function Showcase() {
  const [on, setOn] = useState('salvia');
  return (
    <aside className="show" aria-label="Ejemplo del visor">
      {SOFAS.map((s) => <img key={s.id} src={`/landing/img/salon-${s.id}.webp`} alt={s.id === on ? `Salón con el sofá en ${s.name.toLowerCase()}` : ''} className={s.id === on ? 'on' : ''} />)}
      <fieldset>
        <legend>Sofá</legend>
        {SOFAS.map((s) => (
          <label key={s.id} title={s.name}>
            <input type="radio" name="sofa" checked={s.id === on} onChange={() => setOn(s.id)} aria-label={s.name} />
            <span style={{ background: s.color }} />
          </label>
        ))}
        <output>{SOFAS.find((s) => s.id === on)!.name}</output>
      </fieldset>
    </aside>
  );
}
