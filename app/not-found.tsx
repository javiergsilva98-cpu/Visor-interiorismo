import Brand from '@/components/ui/brand';

export const metadata = { title: 'Página no encontrada · Visor de interiorismo' };

export default function NotFound() {
  return (
    <div className="plain">
      <header><Brand /></header>
      <main>
        <h1>Esta página no existe</h1>
        <p className="lead">Puede que la dirección esté mal escrita o que no tengas acceso con esta cuenta.</p>
        <div className="row"><a className="btn pri" href="/iniciar-sesion">Ir a mi estudio</a><a className="btn" href="/">Volver al inicio</a></div>
      </main>
    </div>
  );
}
