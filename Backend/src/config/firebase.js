import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function getFirebaseApp() {
  if (getApps().length > 0) {
    return getApp();
  }

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const serviceAccount = serviceAccountJson ? JSON.parse(serviceAccountJson) : null;
  const projectId =
    process.env.FIREBASE_PROJECT_ID || serviceAccount?.project_id || 'cse471-tripmate';

  return initializeApp({
    projectId,
    ...(serviceAccount ? { credential: cert(serviceAccount) } : {}),
  });
}

export async function verifyFirebaseToken(idToken) {
  const app = getFirebaseApp();
  return getAuth(app).verifyIdToken(idToken);
}
