import { useEffect, useMemo, useState } from 'react';

interface CachedRelease {
  fetchedAt: number;
  version: string;
  apkUrl: string;
  releaseUrl: string;
}

const CACHE_KEY = 'chianhanh_apk_release_cache_v1';
const DISMISS_KEY = 'chianhanh_apk_dismissed_version';
const CACHE_TTL_MS = 15 * 60 * 1000;

function normalizeVersion(raw: string): number[] {
  return raw
    .replace(/^v/i, '')
    .split('.')
    .map((part) => {
      const n = parseInt(part.replace(/[^0-9]/g, ''), 10);
      return Number.isFinite(n) ? n : 0;
    });
}

function isVersionNewer(latest: string, current: string): boolean {
  const a = normalizeVersion(latest);
  const b = normalizeVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

function detectAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

export function useApkRelease() {
  const repo = (import.meta.env.VITE_GITHUB_REPO as string | undefined)?.trim() || '';
  const currentVersion =
    (import.meta.env.VITE_APP_VERSION as string | undefined)?.trim() || '1.0.0';

  const [release, setRelease] = useState<CachedRelease | null>(() => {
    if (!repo || typeof sessionStorage === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CachedRelease;
      if (Date.now() - parsed.fetchedAt < CACHE_TTL_MS && parsed.apkUrl) {
        return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const [dismissedVersion, setDismissedVersion] = useState<string>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (!repo) return;
    if (release && Date.now() - release.fetchedAt < CACHE_TTL_MS) return;

    const controller = new AbortController();
    fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.assets)) return;
        const apkAssets = data.assets.filter(
          (asset: { name?: string; browser_download_url?: string }) =>
            typeof asset?.name === 'string' &&
            asset.name.toLowerCase().endsWith('.apk') &&
            typeof asset?.browser_download_url === 'string'
        );
        if (apkAssets.length === 0) return;

        const preferred =
          apkAssets.find((a: { name: string }) => a.name.toLowerCase().includes('latest')) ||
          apkAssets[0];

        const next: CachedRelease = {
          fetchedAt: Date.now(),
          version: String(data.tag_name || '').replace(/^v/i, '') || currentVersion,
          apkUrl: preferred.browser_download_url,
          releaseUrl: String(data.html_url || `https://github.com/${repo}/releases/latest`),
        };
        setRelease(next);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      })
      .catch(() => {
        // Silent fallback if offline or GitHub API rate-limited
      });

    return () => controller.abort();
  }, [repo, release, currentVersion]);

  const isAndroid = useMemo(() => detectAndroid(), []);

  const hasUpdate = Boolean(
    release &&
      release.apkUrl &&
      isVersionNewer(release.version, currentVersion) &&
      dismissedVersion !== release.version
  );

  const dismissUpdate = () => {
    if (!release) return;
    setDismissedVersion(release.version);
    try {
      localStorage.setItem(DISMISS_KEY, release.version);
    } catch {
      // ignore storage errors
    }
  };

  return {
    repo,
    currentVersion,
    latestVersion: release?.version || null,
    apkUrl: release?.apkUrl || null,
    releaseUrl: release?.releaseUrl || (repo ? `https://github.com/${repo}/releases/latest` : null),
    hasUpdate,
    isAndroid,
    dismissUpdate,
  };
}
