import { notFound, redirect } from 'next/navigation';
import { RESERVED, SLUG_RE } from '@/lib/slugs';

export const dynamic = 'force-dynamic';

// /<estudio> a secas no enseña nada: lleva al panel, que pide sesión. Responde igual exista o no el estudio.
export default async function Page({ params }: { params: Promise<{ studio: string }> }) {
  const { studio } = await params;
  if (RESERVED.has(studio) || !SLUG_RE.test(studio)) notFound();
  redirect(`/${studio}/admin`);
}
