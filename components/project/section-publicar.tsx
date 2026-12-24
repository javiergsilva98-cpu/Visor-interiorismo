'use client';
import { useState } from 'react';
import { publicUrl } from '@/lib/panel';
import { review, type ProjectDoc, type SectionId } from '@/lib/project';
import { slugify, validProjectSlug } from '@/lib/slugs';

export default function Publicar({ doc, studio, demo, commit, go, onPreview, say }: {
  doc: ProjectDoc; studio: string; demo: boolean; go(s: SectionId): void; onPreview: React.ReactNode; say(text: string, err?: boolean): void;
  commit(patch: Partial<Pick<ProjectDoc, 'slug' | 'published'>>): Promise<boolean>;
}) {
  const [slug, setSlug] = useState<string | null>(null); // null: no se está cambiando
  const [busy, setBusy] = useState(false);
  const checks = review(doc.data), blocked = checks.some((c) => c.must && !c.ok), url = publicUrl(location.origin, studio, doc.slug);
  const run = async (patch: Parameters<typeof commit>[0], ok: string) => { setBusy(true); if (await commit(patch)) { say(ok); setSlug(null); } setBusy(false); };
  const copy = async () => { try { await navigator.clipboard.writeText(url); say('Enlace copiado.'); } catch { say(url); } };
  const clean = slug === null ? '' : slugify(slug, 80);

  return <>
    <div className="card">
      <h3>Repaso</h3>
      <ul className="checks">
        {checks.map((c) => <li key={c.text} className={c.ok ? 'ok' : c.must ? 'must' : ''}><i aria-hidden>{c.ok ? '✓' : '!'}</i><span>{c.text}</span>{!c.ok && <button className="link" onClick={() => go(c.go)}>{c.must ? 'Subir' : 'Completar'}</button>}</li>)}
      </ul>
      <p className="mut small">Puedes publicar aunque falten cosas y seguir añadiéndolas: el cliente ve siempre la última versión.</p>
      <div className="row">{onPreview}</div>
    </div>
    <div className="card">
      <h3>{doc.published ? 'Publicado' : 'Publicar'}</h3>
      {doc.archived ? <p>Este proyecto está archivado. Recupéralo desde el panel para poder publicarlo.</p> : doc.published ? <>
        <p>Quien tenga este enlace puede ver el proyecto:</p>
        <p className="link-box">{url}</p>
        <div className="row">
          <button className="pri" onClick={copy}>Copiar enlace</button>
          <a className="btn" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(`${doc.title}: aquí puedes ver tu proyecto y elegir las opciones que más te gusten. ${url}`)}`}>Enviar por WhatsApp</a>
          <button disabled={busy} onClick={() => run({ published: false }, 'Ya no se ve con el enlace.')}>Despublicar</button>
        </div>
      </> : <>
        <p>Mientras sea un borrador, solo lo ves tú. Al publicarlo tendrás un enlace para tu cliente.</p>
        <button className="pri" disabled={blocked || busy} onClick={() => run({ published: true }, 'Publicado. Ya puedes mandar el enlace.')}>Publicar proyecto</button>
        {demo && <p className="mut small">En la demo no se publica de verdad.</p>}
      </>}
      <div className="slug">
        <label htmlFor="slug">Dirección</label>
        {slug === null ? <p className="row"><span className="mut wrap">/{studio}/{doc.slug}</span><button className="link" onClick={() => setSlug(doc.slug)}>Cambiar</button></p> : <>
          <input id="slug" maxLength={80} value={slug} autoCapitalize="none" spellCheck={false} onChange={(e) => setSlug(e.target.value)} />
          <p className="mut small wrap">/{studio}/{clean}</p>
          {doc.published && clean !== doc.slug && <p className="warn small">El enlace que ya has enviado dejará de funcionar. Tendrás que mandar el nuevo.</p>}
          {!/-[a-z2-9]{6}$/.test(clean) && <p className="warn small">Sin las letras del final, alguien podría adivinar el enlace y ver el proyecto cuando esté publicado.</p>}
          <div className="row"><button disabled={busy || !validProjectSlug(clean) || clean === doc.slug} onClick={() => run({ slug: clean }, 'Dirección cambiada.')}>Guardar dirección</button><button onClick={() => setSlug(null)}>Cancelar</button></div>
        </>}
      </div>
    </div>
  </>;
}
