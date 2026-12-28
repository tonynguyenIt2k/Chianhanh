import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { ensureUserProfile } from '../lib/firestoreService';
import type { UserProfile } from '../types/models';

interface ChiaNhanhAndroidBridge {
  isNativeApp?: () => boolean;
  getPublicBaseUrl?: () => string;
  startGoogleAuth?: (authUrl: string) => void;
  consumePendingAuth?: () => string;
  setSystemBars?: (isDark: boolean) => void;
  shareText?: (title: string, text: string) => void;
  hasNotificationPermission?: () => boolean;
  requestNotificationPermission?: () => void;
  showNativeNotification?: (title: string, body: string, queryParams: string) => void;
}

declare global {
  interface Window {
    ChiaNhanhAndroid?: ChiaNhanhAndroidBridge;
    __onChiaNhanhNativeAuth?: (idToken: string, accessToken: string) => void;
    __onChiaNhanhNotifPermission?: (granted: boolean) => void;
  }
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: 'info' | 'success' | 'warning';
}

interface AppContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: (next: UserProfile) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const getSystemTheme = (): 'light' | 'dark' => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  };

  const [themeOverride, setThemeOverride] = useState<'light' | 'dark' | null>(() => {
    try {
      const saved = localStorage.getItem('chianhanh_theme_override');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);
  const theme: 'light' | 'dark' = themeOverride ?? systemTheme;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    setSystemTheme(media.matches ? 'dark' : 'light');
    if (media.addEventListener) {
      media.addEventListener('change', handleChange);
      return () => media.removeEventListener('change', handleChange);
    }
    media.addListener(handleChange);
    return () => media.removeListener(handleChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#16121C' : '#FFF9F5');
    }
    try {
      window.ChiaNhanhAndroid?.setSystemBars?.(theme === 'dark');
    } catch {
      // ignore bridge errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const currentSystem = getSystemTheme();
    const next: 'light' | 'dark' = theme === 'light' ? 'dark' : 'light';
    if (next === currentSystem) {
      setThemeOverride(null);
      try {
        localStorage.removeItem('chianhanh_theme_override');
      } catch {
        // ignore storage errors
      }
    } else {
      setThemeOverride(next);
      try {
        localStorage.setItem('chianhanh_theme_override', next);
      } catch {
        // ignore storage errors
      }
    }
  }, [theme]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    let active = true;
    const syncProfile = async (targetUser: User) => {
      try {
        const prof = await ensureUserProfile(targetUser);
        if (active) setProfile(prof);
      } catch (err) {
        console.warn('Tạm thời chưa đồng bộ được hồ sơ (sẽ tự thử lại khi có mạng):', err);
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setProfile((prev) =>
          prev && prev.uid === nextUser.uid
            ? prev
            : {
                uid: nextUser.uid,
                displayName:
                  nextUser.displayName || nextUser.email?.split('@')[0] || 'Người dùng',
                email: nextUser.email || '',
                bankCode: '',
                bankAccount: '',
                bankAccountName: '',
              }
        );
        void syncProfile(nextUser);
      } else {
        setProfile(null);
      }
    });

    const handleOnline = () => {
      if (auth.currentUser) {
        void syncProfile(auth.currentUser);
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handleNativeAuth = async (idToken: string, accessToken: string) => {
      if (!idToken && !accessToken) return;
      setSigningIn(true);
      try {
        const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
        await signInWithCredential(auth, credential);
      } catch (err) {
        console.error('Native Google auth credential sign-in failed:', err);
        pushToast({
          title: 'Đăng nhập chưa hoàn tất',
          description: 'Không thể đồng bộ phiên Google vào ứng dụng. Vui lòng thử lại.',
          tone: 'warning',
        });
      } finally {
        setSigningIn(false);
      }
    };
    window.__onChiaNhanhNativeAuth = handleNativeAuth;

    try {
      const pendingRaw = window.ChiaNhanhAndroid?.consumePendingAuth?.();
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw) as { idToken?: string; accessToken?: string };
        if (parsed.idToken || parsed.accessToken) {
          void handleNativeAuth(parsed.idToken || '', parsed.accessToken || '');
        }
      }
    } catch {
      // ignore bridge parse errors
    }

    return () => {
      delete window.__onChiaNhanhNativeAuth;
    };
  }, [pushToast]);

  const signInWithGoogle = useCallback(async () => {
    if (window.ChiaNhanhAndroid?.startGoogleAuth) {
      try {
        const publicBase = window.ChiaNhanhAndroid.getPublicBaseUrl?.() || '';
        const baseForAuth =
          publicBase && /^https?:\/\//i.test(publicBase) ? publicBase : window.location.href;
        const authUrl = new URL(baseForAuth);
        authUrl.search = '';
        authUrl.hash = '';
        authUrl.searchParams.set('native_auth', '1');
        window.ChiaNhanhAndroid.startGoogleAuth(authUrl.toString());
        return;
      } catch {
        // fall through to standard popup
      }
    }

    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đăng nhập Google';
      if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        pushToast({
          title: 'Tên miền chưa được cấp quyền đăng nhập',
          description: `Hãy thêm "${host}" vào Firebase Console → Authentication → Settings → Authorized domains.`,
          tone: 'warning',
        });
      } else if (!msg.includes('popup-closed-by-user')) {
        pushToast({
          title: 'Đăng nhập chưa hoàn tất',
          description: 'Vui lòng cho phép cửa sổ bật lên và thử lại.',
          tone: 'warning',
        });
      }
    } finally {
      setSigningIn(false);
    }
  }, [pushToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback((next: UserProfile) => {
    setProfile(next);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        authReady,
        signingIn,
        signInWithGoogle,
        logout,
        refreshProfile,
        theme,
        toggleTheme,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
