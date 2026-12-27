import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash } from 'node:crypto';
import { bearer } from './_lib/auth.js';
import { getDb } from './_lib/db.js';
import { STUDY_ORIGIN, parseSummary, summaryFingerprint, type StudySummary } from '../src/integration/studyBridgeProtocol.js';

// Recebe o resumo enviado direto pelo Alta Performance, sem o General aberto.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', STUDY_ORIGIN);
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    return res.status(204).end();
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const chave = bearer(req);
  if (!/^[a-f0-9]{64}$/.test(chave)) return res.status(401).json({ error: 'Conexão inválida.' });
  let summary: StudySummary;
  try { summary = parseSummary(req.body); }
  catch { return res.status(400).json({ error: 'Resumo inválido.' }); }
  try {
    const db = getDb();
    const uid = (await db.doc(`study_links/${createHash('sha256').update(chave).digest('hex')}`).get()).data()?.uid;
    if (!uid) return res.status(401).json({ error: 'Conexão encerrada. Abra o estudo pelo General.' });
    const now = new Date().toISOString();
    // Mesmo id e formato gravados pelo app: um documento por resumo distinto, sem sobrescrever.
    await db.doc(`records/ap-sync-${uid}-${await summaryFingerprint(summary)}`).create({
      uid, area_id: 'leitura', type: 'gv_ap_sync', created_at: now, updated_at: now,
      data: { titulo: `Alta Performance · ciclo ${summary.cycleNumber}`, source: 'alta-performance', summary },
    }).catch((e) => { if (e?.code !== 6) throw e; });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Sincronização de estudo falhou:', e);
    return res.status(502).json({ error: 'Não foi possível salvar agora.' });
  }
}
