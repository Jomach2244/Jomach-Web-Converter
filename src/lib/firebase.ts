import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

export const isFirebaseConfigured = Boolean(
  firebaseConfig &&
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== 'remixed-project-id' &&
    firebaseConfig.firestoreDatabaseId &&
    firebaseConfig.firestoreDatabaseId !== 'remixed-firestore-database-id'
);

export const firebaseProjectSummary = {
  projectId: firebaseConfig?.projectId || '',
  firestoreDatabaseId: firebaseConfig?.firestoreDatabaseId || '',
  storageBucket: firebaseConfig?.storageBucket || '',
  authDomain: firebaseConfig?.authDomain || '',
};

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  storageInstance = getStorage(app);
}

export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;
export const storage = storageInstance as FirebaseStorage;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function testConnection(): Promise<{ connected: boolean; message: string }> {
  if (!isFirebaseConfigured || !dbInstance) {
    return {
      connected: false,
      message: 'Firebase configuration is missing or contains placeholders.',
    };
  }
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
    return { connected: true, message: 'Firestore connection verified.' };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return {
        connected: false,
        message: 'Firestore client is offline. Verify Firebase configuration and network connectivity.',
      };
    }
    return { connected: true, message: 'Firestore endpoint reachable.' };
  }
}

testConnection();
