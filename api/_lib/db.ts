import { getFirestore } from 'firebase-admin/firestore';
import { getAdminApp } from './admin.js';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

/** O app grava num banco nomeado, não no "(default)". Toda função do servidor deve usar este. */
export const getDb = () => getFirestore(getAdminApp(), firebaseConfig.firestoreDatabaseId);
