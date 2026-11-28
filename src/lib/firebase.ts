import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfigData from '../../firebase-applet-config.json';

const envAuthDomain =
  typeof import.meta !== 'undefined' &&
  typeof (import.meta as any).env?.VITE_FIREBASE_AUTH_DOMAIN === 'string' &&
  (import.meta as any).env.VITE_FIREBASE_AUTH_DOMAIN.trim()
    ? (import.meta as any).env.VITE_FIREBASE_AUTH_DOMAIN.trim()
    : '';

const firebaseConfig = {
  apiKey: firebaseConfigData.apiKey,
  authDomain: envAuthDomain || firebaseConfigData.authDomain,
  projectId: firebaseConfigData.projectId,
  storageBucket: firebaseConfigData.storageBucket,
  messagingSenderId: firebaseConfigData.messagingSenderId,
  appId: firebaseConfigData.appId,
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfigData.firestoreDatabaseId || '(default)');

// Connection check
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
if (import.meta.env.DEV) {
  void testConnection();
}
