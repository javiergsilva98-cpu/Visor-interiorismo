import { visorResponse } from '@/lib/visor-response';

// Demo oficial «Vivienda Olivo»: el visor detecta la ruta /demo y carga olivoProject(). Sin base de datos.
export const dynamic = 'force-dynamic';
export function GET() { return visorResponse(null); }
