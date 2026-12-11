import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}

export function formatAuthError(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/configuration-not-found':
      return 'Firebase Authentication is not enabled yet. In Firebase Console (cse471-tripmate), go to Authentication → Get Started and enable Email/Password.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Email/password sign-up is disabled for this Firebase project. In Firebase Console, open Authentication → Sign-in method, enable Email/Password, and save.';
    case 'auth/api-key-not-valid':
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return 'Firebase rejected this app configuration. Check that the Web API key and Firebase project ID belong to the same project and that the key allows Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication.';
    default:
      if (code && error?.message && !error.message.includes(code)) {
        return `${error.message} (${code})`;
      }
      return error?.message || 'Authentication failed.';
  }
}
