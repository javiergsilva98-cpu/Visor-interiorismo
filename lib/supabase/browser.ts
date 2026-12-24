'use client';
import { createBrowserClient } from '@supabase/ssr';

export type PublicCfg = { url: string; key: string };
let client: ReturnType<typeof createBrowserClient> | null = null;
export function browserSupabase(cfg: PublicCfg) {
  return (client ??= createBrowserClient(cfg.url, cfg.key));
}
