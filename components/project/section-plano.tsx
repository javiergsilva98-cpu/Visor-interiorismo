'use client';
import { useRef, useState } from 'react';
import { CELL, PLAN_H, PLAN_W, planSvg, uid, viewsOf, type PlanRoom, type ProjectData } from '@/lib/project';
import { imgUrl, prepareImage } from '@/lib/images';
import { Drop, Shot, type SectionProps } from './ui';

export default function Plano({ data, edit, upload, work }: SectionProps) {
  const [drawing, setDrawing] = useState(false);
  const drawn = !!data.planRooms?.length;
  const setPlan = (f: File) => work('Subiendo el plano', async () => {
    const p = await prepareImage(f), ref = await upload(p.blob);
    edit((d) => { d.plan = ref; delete d.planRooms; });
  });
  const remove = () => { if (confirm('¿Quitar el plano y la posición de las vistas?')) edit((d) => { d.plan = null; delete d.planRooms; for (const v of d.views) v.plan = null; }); };

  if (drawing) return <Draw data={data} edit={edit} onDone={() => setDrawing(false)} />;
  if (!data.plan) return (
    <div className="two">
      <Drop big onFiles={(f) => setPlan(f[0])}><b>Subir el plano</b><span>Una imagen JPG o PNG. Si lo tienes en PDF, vale una captura de pantalla.</span></Drop>
      <button className="drop bigdrop" onClick={() => setDrawing(true)}><b>Dibujarlo aquí</b><span>Un rectángulo por estancia, a ojo. Es suficiente para que tu cliente se sitúe.</span></button>
    </div>
  );
  return <>
    <Place data={data} edit={edit} />
    <div className="row">
      {drawn ? <button onClick={() => setDrawing(true)}>Editar el dibujo</button>
        : <label className="btn"><input type="file" accept="image/*" className="hid" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void setPlan(f); }} />Cambiar plano</label>}
      <button className="dan" onClick={remove}>Quitar plano</button>
    </div>
  </>;
}

/* ---------- colocar las vistas ---------- */
type Drag = { kind: 'new' | 'move' | 'turn'; id: string };
function Place({ data, edit }: Pick<SectionProps, 'data' | 'edit'>) {
  const next = (after?: string) => data.views.find((v) => !v.plan && v.id !== after)?.id;
  const [sel, setSel] = useState(() => next() ?? data.views[0]?.id ?? '');
  const [size, setSize] = useState({ w: 3, h: 2 });
  const box = useRef<HTMLDivElement>(null), drag = useRef<Drag | null>(null);
  const cur = data.views.find((v) => v.id === sel), left = data.views.filter((v) => !v.plan).length;

  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(), k = (n: number) => +Math.min(1, Math.max(0, n)).toFixed(3); return { x: k((e.clientX - r.left) / r.width), y: k((e.clientY - r.top) / r.height), W: r.width, H: r.height }; };
  const put = (id: string, f: (p: { x: number; y: number; a: number } | null) => { x: number; y: number; a: number }) => edit((d) => { const v = d.views.find((q) => q.id === id); if (v) v.plan = f(v.plan); });
  const start = (e: React.PointerEvent, d: Drag) => {
    e.preventDefault(); e.stopPropagation();
    box.current!.setPointerCapture(e.pointerId); drag.current = d; setSel(d.id);
    if (d.kind === 'new') { const p = at(e); put(d.id, (q) => ({ x: p.x, y: p.y, a: q?.a ?? -90 })); }
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    put(d.id, (q) => {
      if (!q) return { x: p.x, y: p.y, a: -90 };
      if (d.kind === 'move') return { ...q, x: p.x, y: p.y };
      const dx = (p.x - q.x) * p.W, dy = (p.y - q.y) * p.H;
      return Math.hypot(dx, dy) < 14 ? q : { ...q, a: Math.round((Math.atan2(dy, dx) * 180) / Math.PI) };
    });
  };
  const end = () => { const d = drag.current; drag.current = null; if (d?.kind === 'new') { const n = next(d.id); if (n) setSel(n); } };

  const M = Math.min(size.w, size.h), R = M * 0.2;
  return (
    <div className="place">
      <div>
        <p className="tip" role="status">{cur && !cur.plan ? <>Pulsa donde está la cámara de <b>«{cur.name}»</b> y arrastra hacia donde mira.</> : left ? <>Elige otra vista de la lista para colocarla.</> : <>Todas las vistas están colocadas. Arrastra un número para moverlo o su punta para girarlo.</>}</p>
        <div className="plan" ref={box} style={{ aspectRatio: `${size.w}/${size.h}`, maxWidth: `calc(66vh * ${size.w / size.h})` }}
          onPointerDown={(e) => { if (cur && !cur.plan) start(e, { kind: 'new', id: cur.id }); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
          <img src={imgUrl(data.plan!)} alt="Plano" draggable={false} onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth || 1200, h: e.currentTarget.naturalHeight || 800 })} />
          <svg viewBox={`0 0 ${size.w} ${size.h}`}>
            {data.views.map((v, i) => {
              if (!v.plan) return null;
              const x = v.plan.x * size.w, y = v.plan.y * size.h, a = (v.plan.a * Math.PI) / 180, on = v.id === sel;
              const tip = (t: number, r: number) => `${x + r * Math.cos(a + t)} ${y + r * Math.sin(a + t)}`;
              return (
                <g key={v.id} className="cam">
                  <path d={`M${x} ${y}L${tip(-0.5, R)}A${R} ${R} 0 0 1 ${tip(0.5, R)}Z`} fill={on ? 'rgb(47 99 166/.35)' : 'rgb(47 99 166/.14)'} />
                  {on && <circle className="turn" cx={x + R * Math.cos(a)} cy={y + R * Math.sin(a)} r={M * 0.028} fill="#fff" stroke="#2f63a6" strokeWidth={M * 0.008} onPointerDown={(e) => start(e, { kind: 'turn', id: v.id })} />}
                  <g onPointerDown={(e) => start(e, { kind: 'move', id: v.id })}><title>{v.name}</title>
                    <circle cx={x} cy={y} r={M * 0.042} fill={on ? '#2f63a6' : '#fff'} stroke="#2f63a6" strokeWidth={M * 0.008} />
                    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={M * 0.045} fontWeight="700" fill={on ? '#fff' : '#2f63a6'}>{i + 1}</text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
        {cur?.plan && <label className="turnbar">Dirección de «{cur.name}»<input type="range" min={-180} max={180} value={cur.plan.a} onChange={(e) => { const a = +e.target.value; put(cur.id, (q) => ({ ...q!, a })); }} /></label>}
      </div>
      <ol className="camlist">
        {data.views.map((v, i) => (
          <li key={v.id}><button aria-pressed={v.id === sel} onClick={() => setSel(v.id)}>
            <Shot view={v} width={160} /><span><b>{i + 1}. {v.name}</b><small className={v.plan ? 'mut' : 'todo'}>{v.plan ? 'Colocada' : 'Sin colocar'}</small></span>
          </button></li>
        ))}
      </ol>
    </div>
  );
}

/* ---------- dibujar las estancias ---------- */
function Draw({ data, edit, onDone }: { data: ProjectData; edit: SectionProps['edit']; onDone(): void }) {
  const list = data.planRooms ?? [];
  const [sel, setSel] = useState('');
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ kind: 'new' | 'move' | 'size'; id: string; x: number; y: number; from: PlanRoom } | null>(null);
  const cur = list.find((r) => r.id === sel);
  const pending = data.rooms.filter((r) => viewsOf(data, r.id).length && !list.some((p) => p.name === r.name)).map((r) => r.name);

  const save = (f: (l: PlanRoom[]) => PlanRoom[]) => edit((d) => { d.planRooms = f(d.planRooms ?? []); d.plan = planSvg(d.planRooms); if (!d.plan) delete d.planRooms; });
  const at = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * PLAN_W, y: ((e.clientY - r.top) / r.height) * PLAN_H }; };
  const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
  const start = (e: React.PointerEvent, kind: 'new' | 'move' | 'size', r?: PlanRoom) => {
    e.preventDefault(); e.stopPropagation(); svg.current!.setPointerCapture(e.pointerId);
    const p = at(e);
    if (r) { setSel(r.id); drag.current = { kind, id: r.id, ...p, from: r }; return; }
    const n: PlanRoom = { id: uid(), name: pending[0] ?? 'Estancia', x: clamp(Math.floor(p.x), 0, PLAN_W - 1), y: clamp(Math.floor(p.y), 0, PLAN_H - 1), w: 1, h: 1 };
    drag.current = { kind, id: n.id, ...p, from: n };
    save((l) => [...l, n]); setSel(n.id);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e), f = d.from;
    save((l) => l.map((r) => {
      if (r.id !== d.id) return r;
      if (d.kind === 'move') return { ...r, x: clamp(f.x + Math.round(p.x - d.x), 0, PLAN_W - f.w), y: clamp(f.y + Math.round(p.y - d.y), 0, PLAN_H - f.h) };
      if (d.kind === 'size') return { ...r, w: clamp(Math.round(p.x - f.x), 2, PLAN_W - f.x), h: clamp(Math.round(p.y - f.y), 2, PLAN_H - f.y) };
      const x = clamp(Math.floor(p.x), 0, PLAN_W - 1), y = clamp(Math.floor(p.y), 0, PLAN_H - 1);
      return { ...r, x: Math.min(x, f.x), y: Math.min(y, f.y), w: Math.abs(x - f.x) + 1, h: Math.abs(y - f.y) + 1 };
    }));
  };
  const end = () => {
    const d = drag.current; drag.current = null;
    if (d?.kind === 'new') save((l) => l.filter((r) => r.id !== d.id || (r.w > 1 && r.h > 1))); // un toque suelto no crea nada
  };
  return <>
    <p className="tip">{pending.length ? <>Arrastra sobre la cuadrícula para dibujar <b>«{pending[0]}»</b>.</> : <>Arrastra para añadir otra estancia, o toca una para moverla, cambiarla de tamaño o de nombre.</>}</p>
    <svg ref={svg} className="draw" viewBox={`0 0 ${PLAN_W * CELL} ${PLAN_H * CELL}`} role="application" aria-label="Dibujo del plano" onPointerDown={(e) => start(e, 'new')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <defs><pattern id="grid" width={CELL} height={CELL} patternUnits="userSpaceOnUse"><path d={`M${CELL} 0H0V${CELL}`} fill="none" stroke="#dcd7cf" strokeWidth="1.5" /></pattern></defs>
      <rect width="100%" height="100%" fill="url(#grid)" />
      {[...list].sort((a, b) => +(a.id === sel) - +(b.id === sel)).map((r) => {
        const x = r.x * CELL, y = r.y * CELL, w = r.w * CELL, h = r.h * CELL, on = r.id === sel;
        return (
          <g key={r.id}>
            <rect className="rm" x={x} y={y} width={w} height={h} fill={on ? '#eaf0f8' : '#fff'} fillOpacity=".9" stroke={on ? '#2f63a6' : '#1c1b19'} strokeWidth="7" onPointerDown={(e) => start(e, 'move', r)} />
            <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(34, (w * 1.5) / Math.max(4, r.name.length))} fontWeight="600">{r.name}</text>
            {on && <circle className="sz" cx={x + w} cy={y + h} r="17" fill="#2f63a6" stroke="#fff" strokeWidth="4" onPointerDown={(e) => start(e, 'size', r)} />}
          </g>
        );
      })}
    </svg>
    <div className="row">
      {cur && <>
        <input className="short" aria-label="Nombre de la estancia en el plano" list="plan-names" maxLength={30} value={cur.name} onChange={(e) => { const name = e.target.value; save((l) => l.map((r) => (r.id === cur.id ? { ...r, name } : r))); }} />
        <datalist id="plan-names">{data.rooms.map((r) => <option key={r.id} value={r.name} />)}</datalist>
        <button className="dan" onClick={() => { save((l) => l.filter((r) => r.id !== cur.id)); setSel(''); }}>Quitar</button>
      </>}
      <button className="pri" onClick={onDone}>{list.length ? 'Listo, colocar las vistas' : 'Volver'}</button>
    </div>
  </>;
}
