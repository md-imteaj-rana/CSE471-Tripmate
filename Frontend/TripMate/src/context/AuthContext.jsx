import { useCallback, useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../../firebase.config.js';
import { getCurrentUser, syncUserProfile } from '../api/tripApi';
import { AuthContext } from './authHelpers';

function formatAuthError(err, fallbackMessage) {
  const code = err?.code || '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'This email is already registered. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Email/password sign-up is disabled for this Firebase project. In Firebase Console, open Authentication → Sign-in method, enable Email/Password, and save.';
    case 'auth/api-key-not-valid':
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return 'Firebase rejected this app configuration. Check that the Web API key and Firebase project ID in firebase.config.js belong to the same project, and that the key allows Firebase Authentication.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase. Check your connection.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password.';
    default:
      return err?.message || fallbackMessage;
  }
}

export default function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const authFlowActiveRef = useRef(false);

  const hydrateMongoUser = useCallback(async (fbUser, extraProfile = {}) => {
    const idToken = await fbUser.getIdToken();
    try {
      const dbUser = await getCurrentUser(idToken);
      setUser(dbUser);
      return dbUser;
    } catch (err) {
      if (err?.code === 'USER_NOT_SYNCED') {
        const synced = await syncUserProfile(idToken, extraProfile);
        setUser(synced);
        return synced;
      }
      throw err;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    let unsubscribe = () => {};

    setPersistence(auth, browserLocalPersistence)
      .catch(() => {})
      .finally(() => {
        if (!isMounted) return;

        unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
          if (!isMounted) return;

          setFirebaseUser(fbUser);
          setAuthError('');

          if (!fbUser) {
            setUser(null);
            setAuthLoading(false);
            return;
          }

          // Skip background sync while login() or signup() is actively handling MongoDB sync
          if (authFlowActiveRef.current) {
            setAuthLoading(false);
            return;
          }

          try {
            await hydrateMongoUser(fbUser);
          } catch (err) {
            if (!isMounted) return;
            setAuthError(formatAuthError(err, 'Could not load user profile.'));
            setUser(null);
          } finally {
            if (isMounted) {
              setAuthLoading(false);
            }
          }
        });
      });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [hydrateMongoUser]);

  async function login(email, password) {
    setAuthError('');
    authFlowActiveRef.current = true;
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await credential.user.getIdToken();
      const dbUser = await syncUserProfile(idToken);
      setFirebaseUser(credential.user);
      setUser(dbUser);
      return dbUser;
    } catch (err) {
      const message = formatAuthError(err, 'Failed to sign in.');
      setAuthError(message);
      throw err;
    } finally {
      authFlowActiveRef.current = false;
    }
  }

  async function signup({ displayName, username, email, password, department }) {
    setAuthError('');
    authFlowActiveRef.current = true;
    try {
      const cleanEmail = email?.trim() || '';
      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);

      if (displayName?.trim()) {
        await updateProfile(credential.user, { displayName: displayName.trim() });
      }
      sendEmailVerification(credential.user).catch(() => {});

      const idToken = await credential.user.getIdToken(true);
      const dbUser = await syncUserProfile(idToken, {
        displayName: displayName?.trim(),
        username: username?.trim(),
        department: department?.trim(),
      });
      setFirebaseUser(credential.user);
      setUser(dbUser);
      return dbUser;
    } catch (err) {
      const message = formatAuthError(err, 'Failed to create account.');
      setAuthError(message);
      throw err;
    } finally {
      authFlowActiveRef.current = false;
    }
  }

  async function logout() {
    setAuthError('');
    await signOut(auth);
    setFirebaseUser(null);
    setUser(null);
  }

  async function refreshProfile() {
    if (!auth.currentUser) return null;
    const dbUser = await hydrateMongoUser(auth.currentUser);
    return dbUser;
  }

  const getToken = useCallback(async () => {
    if (!auth.currentUser) return '';
    return auth.currentUser.getIdToken();
  }, []);

  const value = {
    firebaseUser,
    user,
    authLoading,
    authError,
    isAuthenticated: Boolean(firebaseUser && user),
    login,
    signup,
    logout,
    refreshProfile,
    getToken,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
