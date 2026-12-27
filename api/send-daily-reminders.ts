import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ROTINA, type BlocoRotina } from '../src/config/rotinaSeed.js';
import { ehAgendador } from './_lib/auth.js';
import { getDb } from './_lib/db.js';
import { agoraEmManaus, fechamentoDoDia } from './_lib/lembretes.js';
import { sendPushToUser } from './_lib/notifications.js';

// Fechamento do dia. Vercel Cron às 22:00 America/Manaus (02:00 UTC). Só avisa: não altera nenhum registro.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!ehAgendador(req)) return res.status(401).json({ error: 'unauthorized' });
  const db = getDb();
  const { data, dia } = agoraEmManaus();
  const usuarios = await db.collection('users').where('alerts_enabled', '==', true).get();
  let enviados = 0, falhas = 0;
  for (const u of usuarios.docs) {
    const tokens: string[] = u.data().fcmTokens || [];
    if (!tokens.length) continue;
    try {
      const salvos = (await db.doc(`rotina_config/${u.id}`).get()).data()?.blocos;
      const blocos: BlocoRotina[] = Array.isArray(salvos) ? salvos : ROTINA;
      const feitos: string[] = (await db.doc(`rotina_logs/${u.id}_${data}`).get()).data()?.blocos_feitos || [];
      const { total, feitas, faltam } = fechamentoDoDia(blocos, dia, feitos);
      const body = faltam.length
        ? `Falta: ${faltam.slice(0, 3).join(', ')}${faltam.length > 3 ? ` e mais ${faltam.length - 3}` : ''}.`
        : 'Todas as missões do dia foram concluídas.';
      enviados += await sendPushToUser(u.id, tokens, { title: `Fechamento do dia: ${feitas} de ${total}`, body, tag: 'fechamento' });
    } catch (e) { falhas++; console.error('Fechamento falhou:', e); }
  }
  return res.status(falhas ? 500 : 200).json({ enviados, falhas });
}
