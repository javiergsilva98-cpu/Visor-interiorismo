'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { composeView, viewKey } from '@/lib/images';
import type { ProjectData, Sel, View } from '@/lib/project';

/** Lo que recibe cada apartado. edit aplica un cambio sobre una copia y lo guarda solo. */
export type SectionProps = {
  data: ProjectData;
  edit(change: (d: ProjectData) => void): void;
  upload(file: Blob): Promise<string>;
  /** Ejecuta una subida larga: enseña el progreso arriba, avisa de los errores y evita cerrar la página a medias. */
  work(label: string, job: (step: (text: string) => void) => Promise<void>): Promise<void>;
};

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children(id: string): ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}{hint && <span className="mut"> {hint}</span>}</label>{children(id)}</div>;
}

const IMG = 'image/*,.jpg,.jpeg,.png,.webp,.avif';
/** Zona para soltar o elegir imágenes. */
export function Drop({ multiple, big, children, onFiles }: { multiple?: boolean; big?: boolean; children: ReactNode; onFiles(files: File[]): void }) {
  const [over, setOver] = useState(false);
  const take = (l: FileList | null) => { const f = [...(l ?? [])].filter((x) => x.type.startsWith('image/') || /\.(jpe?g|png|webp|avif)$/i.test(x.name)); if (f.length) onFiles(multiple ? f : f.slice(0, 1)); };
  return (
    <label className={`drop${big ? ' bigdrop' : ''}${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); take(e.dataTransfer.files); }}>
      <input type="file" accept={IMG} multiple={multiple} onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
      {children}
    </label>
  );
}

/** Importe en euros. Vacío no es lo mismo que 0: vacío es «falta el precio». */
export function Price({ value, onChange, label, id }: { value: number | undefined; onChange(v: number | undefined): void; label: string; id?: string }) {
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','));
  const last = useRef(value);
  useEffect(() => { if (value !== last.current) { last.current = value; setText(value == null ? '' : String(value).replace('.', ',')); } }, [value]);
  return (
    <span className="price">
      <input id={id} aria-label={id ? undefined : label} inputMode="decimal" placeholder="Precio" value={text} onChange={(e) => {
        const t = e.target.value.replace(/[^\d.,]/g, '');
        setText(t);
        // «1.250,50» y «1250.50» valen igual: el punto solo es decimal si no va seguido de tres cifras.
        const n = parseFloat(t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
        last.current = Number.isFinite(n) ? Math.min(n, 9_999_999) : undefined;
        onChange(last.current);
      }} /><i>€</i>
    </span>
  );
}

const shots = new Map<string, string>();
/** Imagen de una vista con unas opciones puestas. crop: solo el trozo que interesa, en %. */
export function Shot({ view, sel = {}, crop, width = 480, alt = '' }: { view: View; sel?: Sel; crop?: { x: number; y: number; w: number; h: number }; width?: number; alt?: string }) {
  const key = `${width}|${crop ? JSON.stringify(crop) : ''}|${viewKey(view, sel)}`;
  const [src, setSrc] = useState(shots.get(key) ?? '');
  const [bad, setBad] = useState(false);
  const box = useRef<HTMLSpanElement>(null), latest = useRef({ view, sel, crop });
  latest.current = { view, sel, crop };
  useEffect(() => {
    let off = false;
    const hit = shots.get(key);
    if (hit) { setSrc(hit); return; }
    const draw = async () => {
      try {
        const { view: v, sel: s, crop: r } = latest.current;
        let c = await composeView(v, s, r ? Math.min(1920, (width / r.w) * 100) : width);
        if (r) {
          const o = document.createElement('canvas'), sw = (r.w / 100) * c.width, sh = (r.h / 100) * c.height;
          o.width = width; o.height = Math.round((width * sh) / sw);
          o.getContext('2d')!.drawImage(c, (r.x / 100) * c.width, (r.y / 100) * c.height, sw, sh, 0, 0, o.width, o.height);
          c = o;
        }
        const url = c.toDataURL('image/jpeg', 0.82);
        if (shots.size > 300) shots.delete(shots.keys().next().value!);
        shots.set(key, url);
        if (!off) { setSrc(url); setBad(false); }
      } catch { if (!off) setBad(true); }
    };
    // Solo se compone lo que se ve: en un proyecto grande hay decenas de miniaturas.
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); void draw(); } }, { rootMargin: '200px' });
    if (box.current) io.observe(box.current);
    return () => { off = true; io.disconnect(); };
  }, [key, width]);
  return <span className="shot" ref={box}>{bad ? <span className="mut small">No se pudo cargar</span> : src ? <img src={src} alt={alt} /> : null}</span>;
}

/** Recorte alrededor de una zona, con aire y en formato 4:3. ratio: ancho/alto de la imagen. */
export function cropOf(rings: [number, number][][], ratio = 16 / 9) {
  const xs = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let w = Math.min(100, Math.max(14, (x1 - x0) * 1.2)), h = Math.min(100, Math.max(14, (y1 - y0) * 1.2));
  const want = 4 / 3 / ratio; // w/h en % para que el recorte salga 4:3
  if (w / h < want) w = Math.min(100, h * want); else h = Math.min(100, w / want);
  if (w / h > want) w = h * want; else h = w / want;
  const at = (c: number, s: number) => Math.min(100 - s, Math.max(0, c - s / 2));
  return { x: +at((x0 + x1) / 2, w).toFixed(2), y: +at((y0 + y1) / 2, h).toFixed(2), w: +w.toFixed(2), h: +h.toFixed(2) };
}
