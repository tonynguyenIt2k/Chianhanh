import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function resolveGithubRepo(): string {
  const fromEnv = (process.env.VITE_GITHUB_REPO || '').trim();
  if (fromEnv) return fromEnv;

  const vercelOwner = (process.env.VERCEL_GIT_REPO_OWNER || '').trim();
  const vercelSlug = (process.env.VERCEL_GIT_REPO_SLUG || '').trim();
  if (vercelOwner && vercelSlug) return `${vercelOwner}/${vercelSlug}`;

  const ghRepo = (process.env.GITHUB_REPOSITORY || '').trim();
  if (ghRepo) return ghRepo;

  try {
    const gitConfigPath = path.resolve(__dirname, '.git/config');
    if (fs.existsSync(gitConfigPath)) {
      const content = fs.readFileSync(gitConfigPath, 'utf8');
      const match = content.match(/github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/m);
      if (match?.[1]) return match[1].trim();
    }
  } catch {
    // ignore git config read errors
  }
  return '';
}

export default defineConfig(({ command }) => {
  const rawBase = (process.env.VITE_BASE_PATH || '/').trim();
  const base =
    rawBase === './' || rawBase === '.'
      ? './'
      : rawBase.endsWith('/')
        ? rawBase
        : `${rawBase}/`;
  const resolvedGithubRepo = resolveGithubRepo();

  return {
    base,
    define: {
      'import.meta.env.VITE_GITHUB_REPO': JSON.stringify(resolvedGithubRepo),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(command === 'build'
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'favicon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: base,
                name: 'ChiaNhanh — Chia tiền & Sổ nợ',
                short_name: 'ChiaNhanh',
                description:
                  'Chia tiền nhóm tự động bù trừ, giữ sổ nợ cá nhân và tạo mã VietQR nhanh gọn.',
                theme_color: '#F43F5E',
                background_color: '#FFF9F5',
                display: 'standalone',
                orientation: 'portrait-primary',
                start_url: base,
                scope: base,
                lang: 'vi',
                categories: ['finance', 'utilities'],
                shortcuts: [
                  {
                    name: 'Thêm khoản chi mới',
                    short_name: '+ Chi mới',
                    url: `${base}?mode=group&action=add-expense`,
                    icons: [{ src: `${base}pwa-192x192.png`, sizes: '192x192', type: 'image/png' }],
                  },
                  {
                    name: 'Ghi sổ nợ cá nhân',
                    short_name: 'Sổ nợ',
                    url: `${base}?mode=personal&action=add-debt`,
                    icons: [{ src: `${base}pwa-192x192.png`, sizes: '192x192', type: 'image/png' }],
                  },
                ],
                icons: [
                  {
                    src: `${base}pwa-192x192.png`,
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: `${base}pwa-512x512.png`,
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: `${base}pwa-maskable-512x512.png`,
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
                navigateFallbackDenylist: [/^\/__\/auth/, /^\/api\//],
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
                globIgnores: ['**/assets/aistudio/**'],
                runtimeCaching: [
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'gstatic-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                ],
              },
              devOptions: {
                enabled: false,
              },
            }),
          ]
        : [
            {
              name: 'pwa-register-dev-noop',
              resolveId(id: string) {
                if (id === 'virtual:pwa-register') return '\0virtual:pwa-register';
              },
              load(id: string) {
                if (id === '\0virtual:pwa-register') {
                  return 'export function registerSW() { return () => Promise.resolve(); }';
                }
              },
            },
          ]),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
