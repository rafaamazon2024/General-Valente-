import { getMessaging } from 'firebase-admin/messaging';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminApp } from './admin.js';
import { getDb } from './db.js';

export interface PushPayload {
  title: string;
  body: string;
  /** Avisos com a mesma tag se substituem em vez de empilhar. */
  tag?: string;
}

/**
 * Envia para todos os aparelhos do usuário e devolve quantos receberam. Só "data", sem "notification":
 * com os dois, o navegador mostra um aviso e o service worker mostra outro igual.
 */
export async function sendPushToUser(uid: string, tokens: string[], payload: PushPayload): Promise<number> {
  if (!tokens.length) return 0;
  const response = await getMessaging(getAdminApp()).sendEachForMulticast({
    tokens,
    data: { title: payload.title, body: payload.body, tag: payload.tag || 'general-valente' },
    webpush: { headers: { Urgency: 'high', TTL: '1800' } },
  });
  const vencidos = tokens.filter((_, i) => response.responses[i].error?.code === 'messaging/registration-token-not-registered');
  if (vencidos.length) await getDb().collection('users').doc(uid).update({ fcmTokens: FieldValue.arrayRemove(...vencidos) });
  return response.successCount;
}
