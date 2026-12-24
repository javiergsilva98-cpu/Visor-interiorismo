'use client';
import Brand from '@/components/ui/brand';

export default function ErrorPage() {
  return (
    <div className="plain">
      <header><Brand /></header>
      <main>
        <h1>No se ha podido cargar</h1>
        <p className="lead">El fallo es nuestro y tus datos siguen guardados. Prueba otra vez en unos minutos.</p>
        <div className="row"><button className="pri" onClick={() => location.reload()}>Reintentar</button><a className="btn" href="/">Volver al inicio</a></div>
      </main>
    </div>
  );
}
