import React, { useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingScreen } from './components/LandingScreen';
import { GroupWorkspace } from './components/GroupWorkspace';
import { ShareJoinScreen, type GuestSessionTarget } from './components/ShareJoinScreen';
import { PublicPersonalDebtView } from './components/PublicPersonalDebtView';
import { ToastStack } from './components/ToastStack';
import { AppSplashLoader } from './components/LoadingVisuals';
import { ApkUpdateBanner, OfflineIndicator } from './components/PWAControls';
import { NativeAuthBridge } from './components/NativeAuthBridge';

function isNativeAuthBridgeUrl(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('native_auth') === '1';
  } catch {
    return false;
  }
}

function getShareTokenFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('share');
    return token && token.trim().length >= 12 ? token.trim() : null;
  } catch {
    return null;
  }
}

function getDebtIdFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const debtId = params.get('debt');
    return debtId && debtId.trim().length >= 4 ? debtId.trim() : null;
  } catch {
    return null;
  }
}

function getPersonalDebtTokenFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('pdebt');
    return token && token.trim().length >= 16 ? token.trim() : null;
  } catch {
    return null;
  }
}

function clearShareParamsFromUrl() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('share');
    url.searchParams.delete('debt');
    url.searchParams.delete('pdebt');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore history errors
  }
}

function AppRouter() {
  const { user, authReady } = useApp();
  const [minSplashDone, setMinSplashDone] = useState(false);
  const [splashState, setSplashState] = useState<'visible' | 'exiting' | 'gone'>('visible');
  const [personalDebtToken, setPersonalDebtToken] = useState<string | null>(() =>
    getPersonalDebtTokenFromUrl()
  );
  const [shareToken, setShareToken] = useState<string | null>(() => getShareTokenFromUrl());
  const [pendingDebtId, setPendingDebtId] = useState<string | null>(() => getDebtIdFromUrl());
  const [guestSession, setGuestSession] = useState<GuestSessionTarget | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setMinSplashDone(true), 520);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (authReady && minSplashDone && splashState === 'visible') {
      setSplashState('exiting');
      const t = window.setTimeout(() => setSplashState('gone'), 320);
      return () => window.clearTimeout(t);
    }
  }, [authReady, minSplashDone, splashState]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('chianhanh_active_group');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (activeGroupId) {
        localStorage.setItem('chianhanh_active_group', activeGroupId);
      } else {
        localStorage.removeItem('chianhanh_active_group');
      }
    } catch {
      // ignore storage errors
    }
  }, [activeGroupId]);

  // If a guest signs in while tracking via a share link, hand off to ShareJoinScreen to save membership
  useEffect(() => {
    if (user && guestSession) {
      setShareToken(guestSession.tokenId);
      setGuestSession(null);
    }
  }, [user, guestSession]);

  const handleGuestAccess = useCallback((session: GuestSessionTarget) => {
    setGuestSession(session);
    setShareToken(null);
  }, []);

  const handleExitGuest = useCallback(() => {
    clearShareParamsFromUrl();
    setGuestSession(null);
    setShareToken(null);
    setPendingDebtId(null);
  }, []);

  const handleConsumeDebt = useCallback(() => {
    setPendingDebtId(null);
  }, []);

  if (isNativeAuthBridgeUrl()) {
    return <NativeAuthBridge />;
  }

  if (!authReady) {
    return <AppSplashLoader fullScreen />;
  }

  let content: React.ReactNode;

  // Public no-login Personal Debt Slip view (?pdebt=<tokenId>)
  if (personalDebtToken) {
    content = (
      <PublicPersonalDebtView
        tokenId={personalDebtToken}
        onExit={() => {
          clearShareParamsFromUrl();
          setPersonalDebtToken(null);
        }}
      />
    );
  } else if (!user && guestSession) {
    // No-login live guest workspace for view & track share links (and direct debt slip links)
    content = (
      <GroupWorkspace
        activeGroupId={guestSession.groupId}
        guestAccess={{ mode: guestSession.mode, tokenId: guestSession.tokenId }}
        initialDebtId={pendingDebtId}
        onConsumeInitialDebt={handleConsumeDebt}
        onSelectGroup={() => {}}
        onExitGuest={handleExitGuest}
      />
    );
  } else if (shareToken) {
    content = (
      <ShareJoinScreen
        tokenId={shareToken}
        onJoined={(groupId) => {
          clearShareParamsFromUrl();
          setShareToken(null);
          setGuestSession(null);
          setActiveGroupId(groupId);
        }}
        onGuestAccess={handleGuestAccess}
        onDismiss={() => {
          clearShareParamsFromUrl();
          setShareToken(null);
          setPendingDebtId(null);
        }}
      />
    );
  } else if (!user) {
    content = <LandingScreen />;
  } else {
    content = (
      <GroupWorkspace
        activeGroupId={activeGroupId}
        initialDebtId={pendingDebtId}
        onConsumeInitialDebt={handleConsumeDebt}
        onSelectGroup={setActiveGroupId}
      />
    );
  }

  return (
    <>
      {content}
      {splashState !== 'gone' && (
        <AppSplashLoader fullScreen exiting={splashState === 'exiting'} />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
        <ToastStack />
        <ApkUpdateBanner />
        <OfflineIndicator />
      </AppProvider>
    </ErrorBoundary>
  );
}
