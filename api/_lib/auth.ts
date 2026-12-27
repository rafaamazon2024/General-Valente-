import type { VercelRequest } from '@vercel/node';
import { timingSafeEqual } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { getAdminApp } from './admin.js';

export function bearer(req: VercelRequest): string {
  return req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || '';
}

/** UID da sessão, ou null. Nunca confie num uid vindo do corpo da requisição. */
export async function uidDaSessao(req: VercelRequest): Promise<string | null> {
  const token = bearer(req);
  if (!token) return null;
  try { return (await getAuth(getAdminApp()).verifyIdToken(token, true)).uid; }
  catch { return null; }
}

/** Sem CRON_SECRET configurado ninguém passa (evita aceitar "Bearer undefined"). */
export function ehAgendador(req: VercelRequest): boolean {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return false;
  const a = Buffer.from(bearer(req)), b = Buffer.from(segredo);
  return a.length === b.length && timingSafeEqual(a, b);
}
