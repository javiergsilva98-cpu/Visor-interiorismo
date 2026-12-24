'use client';
import { useEffect, useRef, useState } from 'react';
import { analyse, imgUrl, maskCanvas } from '@/lib/images';
import type { Opt, View } from '@/lib/project';
import type { Pt } from '@/lib/detect-change';

type Found = Awaited<ReturnType<typeof analyse>>;
type Mode = 'auto' | 'inside' | 'exact';
/** Corregir a mano qué parte de la imagen cambia una opción. */
export default function AreaDialog({ view, opt, draw, onSave, onClose }: { view: View; opt: Opt; draw: boolean; onSave(c: Found): Promise<void>; onClose(): void }) {
  const dlg = useRef<HTMLDialogElement>(null), cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>(draw ? 'inside' : 'auto');
  const [ring, setRing] = useState<Pt[]>([]);
  const [found, setFound] = useState<Found | null>(null);
  const [state, setState] = useState<'busy' | 'idle' | 'saving'>('idle');
  const [original, setOriginal] = useState(false);
  const live = useRef<Pt[] | null>(null);
  useEffect(() => { dlg.current?.showModal(); }, []);

  const ready = mode === 'auto' || ring.length > 2;
  useEffect(() => {
    if (!ready) { setFound(null); return; }
    let off = false;
    setState('busy');
    // Un respiro para que se pinte «Buscando…» antes de ocupar el hilo.
    const t = setTimeout(async () => {
      try { const c = await analyse(view.base, opt.src!, mode === 'auto' ? null : ring, mode === 'exact'); if (!off) setFound(c); } catch { if (!off) setFound(null); }
      if (!off) setState('idle');
    }, 30);
    return () => { off = true; clearTimeout(t); };
  }, [mode, ring, ready, view.base, opt.src]);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    c.width = found?.width ?? 960; c.height = found?.height ?? 540;
    if (found) c.getContext('2d')!.drawImage(maskCanvas(found, [47, 99, 166], 0.5), 0, 0);
  }, [found]);

  const at = (e: React.PointerEvent): Pt => { const r = box.current!.getBoundingClientRect(), k = (n: number) => +Math.min(100, Math.max(0, n * 100)).toFixed(2); return [k((e.clientX - r.left) / r.width), k((e.clientY - r.top) / r.height)]; };
  const down = (e: React.PointerEvent) => { if (mode === 'auto') return; e.preventDefault(); box.current!.setPointerCapture(e.pointerId); live.current = [at(e)]; setRing(live.current); };
  const move = (e: React.PointerEvent) => {
    if (!live.current) return;
    const p = at(e), q = live.current.at(-1)!;
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.6) { live.current = [...live.current, p]; setRing(live.current); }
  };
  const up = () => { if (live.current && live.current.length < 3) setRing([]); live.current = null; };
  const nothing = ready && state === 'idle' && found && !found.rings.length;

  return (
    <dialog ref={dlg} className="wide" aria-labelledby="ar" onClose={onClose}>
      <h2 id="ar">Qué cambia con «{opt.name}»</h2>
      <p className="mut">{mode === 'auto' ? 'En azul, lo que se sustituye del render original.' : 'Rodea el elemento con el dedo o el ratón, sin levantar.'}</p>
      <div className="seg" role="group" aria-label="Forma de elegir la zona">
        <button aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>Automática</button>
        <button aria-pressed={mode === 'inside'} onClick={() => setMode('inside')}>Buscar solo donde dibujo</button>
        <button aria-pressed={mode === 'exact'} onClick={() => setMode('exact')}>Exactamente lo que dibujo</button>
      </div>
      <div className={`areabox${mode === 'auto' ? '' : ' pen'}`} ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <img src={imgUrl(original ? view.base : opt.src!)} alt="" draggable={false} />
        <canvas ref={cv} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">{mode !== 'auto' && ring.length > 1 && <polygon points={ring.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />}</svg>
        {state === 'busy' && <span className="badge">Buscando…</span>}
      </div>
      {nothing && <p className="warn small">No se aprecia ningún cambio aquí. Rodea el elemento y elige «Exactamente lo que dibujo».</p>}
      {mode === 'auto' && found && found.area > 0.6 && <p className="warn small">Cambia casi toda la imagen. Comprueba que las dos tienen la misma cámara y la misma luz.</p>}
      <div className="row end">
        <button onClick={() => setOriginal(!original)}>{original ? 'Ver la variante' : 'Ver el original'}</button>
        <button onClick={() => dlg.current?.close()}>Cancelar</button>
        <button className="pri" disabled={state !== 'idle' || !found?.rings.length} onClick={async () => { setState('saving'); await onSave(found!); setState('idle'); }}>Usar esta zona</button>
      </div>
    </dialog>
  );
}
