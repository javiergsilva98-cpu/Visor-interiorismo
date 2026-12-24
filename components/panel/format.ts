export const eur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' } as Intl.NumberFormatOptions).format(n || 0);
export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + eur(Math.abs(n));
export const when = (iso: string) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
export function ago(iso: string) {
  const h = (Date.now() - Date.parse(iso)) / 3600e3;
  if (h < 1) return 'hace un momento';
  if (h < 24) return `hace ${Math.floor(h)} h`;
  if (h < 24 * 14) return `hace ${Math.floor(h / 24)} ${h < 48 ? 'día' : 'días'}`;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });
}
