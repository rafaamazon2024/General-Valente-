import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ROTINA, type BlocoRotina } from '../src/config/rotinaSeed.js';
import { ehAgendador, uidDaSessao } from './_lib/auth.js';
import { getDb } from './_lib/db.js';
import { agoraEmManaus, blocosParaAvisar } from './_lib/lembretes.js';
import { sendPushToUser } from './_lib/notifications.js';

export const config = { maxDuration: 60 };

// Dois usos:
//  - agendador (Authorization: Bearer CRON_SECRET), a cada 5 minutos: avisa o começo de cada bloco da agenda.
//  - usuário logado (Bearer do Firebase): manda um aviso de teste para os próprios aparelhos.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' && req.method !== 'GET') return res.status(405).json({ error: 'Método não aceito.' });

  if (!ehAgendador(req)) {
    if (!req.headers.authorization) return res.status(401).json({ error: 'Entre na sua conta.' });
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) return res.status(503).json({ error: 'O envio de avisos ainda não está configurado na Vercel.' });
    const uid = await uidDaSessao(req);
    if (!uid) return res.status(401).json({ error: 'Sua sessão expirou. Entre novamente.' });
    try {
      const tokens: string[] = (await getDb().doc(`users/${uid}`).get()).data()?.fcmTokens || [];
      if (!tokens.length) return res.status(409).json({ error: 'Nenhum aparelho com avisos ativos nesta conta.' });
      const enviados = await sendPushToUser(uid, tokens, { title: 'General Valente', body: 'Avisos funcionando neste aparelho.', tag: 'teste' });
      if (!enviados) return res.status(502).json({ error: 'O Firebase recusou o envio. Desative e ative os avisos neste aparelho.' });
      return res.status(200).json({ enviados });
    } catch (e) {
      console.error('Aviso de teste falhou:', e);
      return res.status(502).json({ error: 'Não foi possível enviar o aviso agora.' });
    }
  }

  const db = getDb();
  const { data, dia, minuto } = agoraEmManaus();
  const usuarios = await db.collection('users').where('alerts_enabled', '==', true).get();
  let enviados = 0, falhas = 0;
  for (const u of usuarios.docs) {
    const tokens: string[] = u.data().fcmTokens || [];
    if (!tokens.length) continue;
    try {
      const salvos = (await db.doc(`rotina_config/${u.id}`).get()).data()?.blocos;
      const blocos: BlocoRotina[] = Array.isArray(salvos) ? salvos : ROTINA;
      if (!blocosParaAvisar(blocos, dia, minuto).length) continue;
      const feitos: string[] = (await db.doc(`rotina_logs/${u.id}_${data}`).get()).data()?.blocos_feitos || [];
      for (const b of blocosParaAvisar(blocos, dia, minuto, feitos)) {
        // create() falha se já existe: o mesmo bloco nunca avisa duas vezes no dia.
        const novo = await db.doc(`lembrete_logs/${u.id}_${data}_${b.id}`).create({ uid: u.id, date: data, bloco: b.id }).then(() => true, (e) => { if (e?.code === 6) return false; throw e; });
        if (novo) enviados += await sendPushToUser(u.id, tokens, { title: `${b.inicio} · ${b.titulo}`, body: b.nota || 'Hora de começar.', tag: b.id });
      }
    } catch (e) { falhas++; console.error('Lembrete falhou:', e); }
  }
  return res.status(falhas ? 500 : 200).json({ enviados, falhas });
}
