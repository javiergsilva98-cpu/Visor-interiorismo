import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Visor de interiorismo', robots: { index: false }, icons: '/landing/favicon.svg' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head><link rel="stylesheet" href="/fonts/fonts.css" /></head>
      <body>{children}</body>
    </html>
  );
}
