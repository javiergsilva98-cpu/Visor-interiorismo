import { visorResponse } from '@/lib/visor-response';

// Demo pública: visor sin base de datos (favoritos y notas en el navegador).
export const dynamic = 'force-dynamic';
export function GET() { return visorResponse(null); }
