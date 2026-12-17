import { visorResponse } from '@/lib/visor-response';

// Visor del proyecto real de ejemplo, sin base de datos (favoritos y notas en el navegador; envío por WhatsApp o email).
export const dynamic = 'force-dynamic';
export function GET() { return visorResponse(null); }
