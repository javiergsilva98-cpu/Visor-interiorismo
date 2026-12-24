import { visorResponse } from '@/lib/visor-response';

// "/" muestra la demo mientras no exista la landing (public/landing/index.html); next.config la reescribe aquí si existe.
export const dynamic = 'force-dynamic';
export function GET() { return visorResponse(null); }
