import { useEffect, useMemo, useState } from 'react';

interface CachedRelease {
  fetchedAt: number;
  version: string;
  apkUrl: string;
  releaseUrl: string;
}

const CACHE_KEY = 'chianhanh_apk_release_cache_v2';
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

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleasePayload {
  tag_name?: string;
  html_url?: string;
  assets?: GitHubAsset[];
}

function extractRelease(
  data: GitHubReleasePayload | null,
  repo: string,
  currentVersion: string
): CachedRelease | null {
  if (!data || !Array.isArray(data.assets)) return null;
  const apkAssets = data.assets.filter(
    (asset) =>
      typeof asset?.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk') &&
      typeof asset?.browser_download_url === 'string'
  );
  if (apkAssets.length === 0) return null;

  const preferred =
    apkAssets.find((a) => (a.name || '').toLowerCase().includes('latest')) || apkAssets[0];

  if (!preferred?.browser_download_url) return null;

  return {
    fetchedAt: Date.now(),
    version: String(data.tag_name || '').replace(/^v/i, '') || currentVersion,
    apkUrl: preferred.browser_download_url,
    releaseUrl: String(data.html_url || `https://github.com/${repo}/releases/latest`),
  };
}

export function useApkRelease() {
  const repo = (import.meta.env.VITE_GITHUB_REPO as string | undefined)?.trim() || '';
  const currentVersion =
    (import.meta.env.VITE_APP_VERSION as string | undefined)?.trim() || '1.0.0';

  const fallbackDirectApkUrl = repo
    ? `https://github.com/${repo}/releases/latest/download/ChiaNhanh-latest.apk`
    : null;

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
    const headers = { Accept: 'application/vnd.github+json' };

    const fetchRelease = async () => {
      try {
        const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
          headers,
          signal: controller.signal,
        });
        let parsed: CachedRelease | null = null;
        if (res.ok) {
          const data = (await res.json()) as GitHubReleasePayload;
          parsed = extractRelease(data, repo, currentVersion);
        }
        if (!parsed) {
          const listRes = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=1`, {
            headers,
            signal: controller.signal,
          });
          if (listRes.ok) {
            const list = (await listRes.json()) as GitHubReleasePayload[];
            if (Array.isArray(list) && list.length > 0) {
              parsed = extractRelease(list[0], repo, currentVersion);
            }
          }
        }
        if (parsed) {
          setRelease(parsed);
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify(parsed));
          } catch {
            // ignore storage errors
          }
        }
      } catch {
        // Silent fallback: direct ChiaNhanh-latest.apk download URL still works immediately
      }
    };

    void fetchRelease();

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
    apkUrl: release?.apkUrl || fallbackDirectApkUrl,
    releaseUrl: release?.releaseUrl || (repo ? `https://github.com/${repo}/releases/latest` : null),
    hasUpdate,
    isAndroid,
    dismissUpdate,
  };
}
