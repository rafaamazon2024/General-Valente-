import { useCallback, useEffect, useState } from 'react';
import { arrayRemove, arrayUnion, db, doc, onSnapshot, updateDoc, getMessagingIfSupported, getFcmToken, onMessage, VAPID_KEY } from '../firebase';
import { useAuth } from '../components/AuthContext';

const CHAVE = 'gv_fcm_token';
const lerToken = () => { try { return localStorage.getItem(CHAVE) || ''; } catch { return ''; } };
const guardarToken = (t: string) => { try { if (t) localStorage.setItem(CHAVE, t); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } };

/** Avisos push deste aparelho. "Ativo" só quando o token daqui está salvo na conta. */
export function useFcm() {
  const { user } = useAuth();
  const [suportado, setSuportado] = useState<boolean | null>(null);
  const [tokens, setTokens] = useState<string[]>([]);
  const [local, setLocal] = useState(lerToken);

  useEffect(() => { getMessagingIfSupported().then((m) => setSuportado(Boolean(m)), () => setSuportado(false)); }, []);
  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, 'users', user.uid), (s) => setTokens(s.data()?.fcmTokens || []), () => setTokens([]));
  }, [user]);

  const permitido = typeof Notification !== 'undefined' && Notification.permission === 'granted';
  const ativo = Boolean(permitido && local && tokens.includes(local));

  // Com o app aberto o navegador não mostra o aviso sozinho.
  useEffect(() => {
    if (!ativo) return;
    let parar: (() => void) | undefined, vivo = true;
    getMessagingIfSupported().then((m) => {
      if (!m || !vivo) return;
      parar = onMessage(m, async ({ data }) => {
        const reg = await navigator.serviceWorker.getRegistration('/firebase-cloud-messaging-push-scope');
        void reg?.showNotification(data?.title || 'General Valente', { body: data?.body || '', icon: '/img/icone-192.png', badge: '/img/badge.png', tag: data?.tag });
      });
    }).catch(() => undefined);
    return () => { vivo = false; parar?.(); };
  }, [ativo]);

  const ativar = useCallback(async () => {
    if (!user) return;
    const messaging = await getMessagingIfSupported();
    if (!messaging) throw new Error('Este navegador não aceita avisos. No celular, abra pelo Chrome.');
    if (await Notification.requestPermission() !== 'granted') throw new Error('O navegador bloqueou os avisos. Libere as notificações deste site nas permissões do Chrome.');
    const token = await getFcmToken(messaging, { vapidKey: VAPID_KEY });
    if (!token) throw new Error('O Firebase não liberou este aparelho. Tente de novo.');
    await updateDoc(doc(db, 'users', user.uid), { fcmTokens: arrayUnion(token), alerts_enabled: true });
    guardarToken(token); setLocal(token);
  }, [user]);

  const desativar = useCallback(async () => {
    if (!user || !local) return;
    await updateDoc(doc(db, 'users', user.uid), { fcmTokens: arrayRemove(local) });
    guardarToken(''); setLocal('');
  }, [user, local]);

  return { suportado, ativo, ativar, desativar };
}
