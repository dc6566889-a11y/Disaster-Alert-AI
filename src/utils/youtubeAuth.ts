import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  onIdTokenChanged,
  setPersistence,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
] as const;

const AUTH_SYNC_CHANNEL = 'iconic_ai_auth_sync_v1';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Access token must remain strictly in memory — never in localStorage or sessionStorage.
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let autoCaptureEnabled = true;
let lastAccountEmail: string | null = null;
let persistenceReady: Promise<void> = setPersistence(auth, browserLocalPersistence).catch(
  () => undefined,
);

function buildGoogleProvider(options?: {
  forceAccountSelect?: boolean;
  loginHint?: string | null;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of YOUTUBE_SCOPES) {
    provider.addScope(scope);
  }
  if (options?.forceAccountSelect || !options?.loginHint) {
    provider.setCustomParameters({
      prompt: 'select_account',
    });
  } else {
    provider.setCustomParameters({
      login_hint: options.loginHint,
    });
  }
  return provider;
}

function broadcastAuthChange(event: 'signed-in' | 'signed-out'): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
    ch.postMessage({ event, at: Date.now() });
    ch.close();
  } catch {
    // Ignore unsupported BroadcastChannel environments
  }
}

export async function setAutoCaptureEnabled(enabled: boolean): Promise<void> {
  autoCaptureEnabled = enabled;
  persistenceReady = setPersistence(
    auth,
    enabled ? browserLocalPersistence : browserSessionPersistence,
  ).catch(() => undefined);
  await persistenceReady;
}

export function getAutoCaptureEnabled(): boolean {
  return autoCaptureEnabled;
}

export interface AuthInitMeta {
  autoCaptured: boolean;
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string, meta?: AuthInitMeta) => void,
  onAuthFailure?: (user: User | null) => void,
) => {
  let disposed = false;

  const unsubscribe = onIdTokenChanged(auth, async (user: User | null) => {
    if (disposed) return;

    if (user) {
      if (user.email) {
        lastAccountEmail = user.email;
      }

      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken, { autoCaptured: false });
        return;
      }

      if (isSigningIn) {
        return;
      }

      if (autoCaptureEnabled) {
        try {
          const idToken = await user.getIdToken();
          if (disposed) return;
          if (idToken) {
            onAuthSuccess?.(user, idToken, { autoCaptured: true });
            return;
          }
        } catch {
          // Fall back to failure handler if persisted token refresh fails
        }
      }

      cachedAccessToken = null;
      onAuthFailure?.(user);
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });

  let channel: BroadcastChannel | null = null;
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      channel.onmessage = async (ev: MessageEvent<{ event?: string }>) => {
        if (disposed) return;
        const kind = ev.data?.event;
        if (kind === 'signed-out') {
          cachedAccessToken = null;
          if (auth.currentUser) {
            await auth.signOut().catch(() => undefined);
          }
          onAuthFailure?.(null);
        } else if (kind === 'signed-in' && autoCaptureEnabled) {
          try {
            await auth.authStateReady();
            const current = auth.currentUser;
            if (current && !disposed) {
              const idToken = await current.getIdToken(true);
              if (idToken && !disposed) {
                onAuthSuccess?.(current, idToken, { autoCaptured: true });
              }
            }
          } catch {
            // Ignore background sync failure
          }
        }
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    disposed = true;
    unsubscribe();
    channel?.close();
  };
};

export function formatGoogleSignInError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');

  if (code === 'auth/popup-blocked' || /popup[-_ ]?blocked/i.test(rawMessage)) {
    return 'Browser ne Google Sign-In popup block kar diya hai. Popup allow karein aur dobara "Sign in with Google" par click karein.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    /popup[-_ ]?closed/i.test(rawMessage)
  ) {
    return 'Google Sign-In popup band ho gaya tha — account connect karne ke liye "Sign in with Google" par click karke sign in poora karein.';
  }
  if (code === 'auth/unauthorized-domain' || /unauthorized[-_ ]?domain/i.test(rawMessage)) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'current domain';
    return `Domain (${host}) Firebase Authorized Domains mein nahi hai. Official preview URL par open karke "Sign in with Google" karein.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error ki wajah se Google Sign-In nahi ho paya. Internet check karke dobara try karein.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Console mein Google Sign-In provider enable hona zaroori hai.';
  }
  return rawMessage || 'Google Sign-In complete nahi ho paya. Dobara "Sign in with Google" par click karein.';
}

export const googleSignIn = async (options?: {
  forceAccountSelect?: boolean;
}): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    await persistenceReady;

    // If auto-capture is enabled, a persisted user is already signed in, and the user did not ask to switch IDs,
    // immediately capture the active Firebase session without opening another popup.
    if (!options?.forceAccountSelect && autoCaptureEnabled && auth.currentUser) {
      if (cachedAccessToken) {
        return { user: auth.currentUser, accessToken: cachedAccessToken };
      }
      try {
        const idToken = await auth.currentUser.getIdToken(true);
        if (idToken) {
          if (auth.currentUser.email) {
            lastAccountEmail = auth.currentUser.email;
          }
          broadcastAuthChange('signed-in');
          return { user: auth.currentUser, accessToken: idToken };
        }
      } catch {
        // Fall through to popup sign-in if silent token refresh fails
      }
    }

    const provider = buildGoogleProvider({
      forceAccountSelect: options?.forceAccountSelect,
      loginHint: lastAccountEmail,
    });
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const oauthToken = credential?.accessToken ?? null;
    if (result.user.email) {
      lastAccountEmail = result.user.email;
    }

    if (oauthToken) {
      cachedAccessToken = oauthToken;
      broadcastAuthChange('signed-in');
      return { user: result.user, accessToken: oauthToken };
    }

    const fallbackIdToken = await result.user.getIdToken();
    if (!fallbackIdToken) {
      throw new Error(
        'Google Sign-In se YouTube access token nahi mila. Dobara try karein aur YouTube permission Allow karein.',
      );
    }
    broadcastAuthChange('signed-in');
    return { user: result.user, accessToken: fallbackIdToken };
  } catch (err) {
    throw new Error(formatGoogleSignInError(err));
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const getAuthToken = async (forceRefresh = false): Promise<string | null> => {
  if (!forceRefresh && cachedAccessToken) {
    return cachedAccessToken;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  if (forceRefresh) {
    cachedAccessToken = null;
  }
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
};

export const refreshAuthToken = async (): Promise<string | null> => {
  cachedAccessToken = null;
  return getAuthToken(true);
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  lastAccountEmail = null;
  await auth.signOut();
  broadcastAuthChange('signed-out');
};
