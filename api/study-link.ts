import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash, randomBytes } from 'node:crypto';
import { uidDaSessao } from './_lib/auth.js';
import { getDb } from './_lib/db.js';

const MAX_APARELHOS = 5;

// Gera a chave que o Alta Performance guarda no aparelho para enviar o progresso sozinho.
// Só o hash fica no banco, e a chave só permite gravar resumos de estudo.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) return res.status(503).json({ error: 'Sincronização automática ainda não configurada.' });
  const uid = await uidDaSessao(req);
  if (!uid) return res.status(401).json({ error: 'Sua sessão expirou.' });
  try {
    const links = getDb().collection('study_links');
    const atuais = (await links.where('uid', '==', uid).get()).docs.sort((a, b) => String(b.data().created_at).localeCompare(String(a.data().created_at)));
    await Promise.all(atuais.slice(MAX_APARELHOS - 1).map((d) => d.ref.delete()));
    const chave = randomBytes(32).toString('hex');
    await links.doc(createHash('sha256').update(chave).digest('hex')).set({ uid, created_at: new Date().toISOString() });
    return res.status(200).json({ chave });
  } catch (e) {
    console.error('Vínculo de estudo falhou:', e);
    return res.status(502).json({ error: 'Não foi possível conectar agora.' });
  }
}
