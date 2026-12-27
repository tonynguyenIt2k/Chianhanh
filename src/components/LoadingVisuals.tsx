import React from 'react';
import { CuteBrandMark } from './CuteBrandMark';

interface SplashProps {
  /** Render as full-viewport fixed splash overlay vs inline centered card */
  fullScreen?: boolean;
  /** Smoothly dissolve out when app finishes booting */
  exiting?: boolean;
  /** Compact optional caption below wordmark */
  caption?: string;
}

/**
 * Branded high-craft page loading splash with animated ChiaNhanh geometric mark,
 * orbital specular halo, and fluid progress rail.
 */
export function AppSplashLoader({
  fullScreen = true,
  exiting = false,
  caption,
}: SplashProps) {
  const wrapperClass = fullScreen
    ? `fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#FFF9F5] dark:bg-[#16121C] transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`
    : 'py-10 flex flex-col items-center justify-center';

  return (
    <div className={wrapperClass} role="status" aria-live="polite" aria-label="Đang tải ChiaNhanh">
      {/* Ambient soft radial aura */}
      {fullScreen && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute w-72 h-72 rounded-full bg-gradient-to-tr from-rose-400/20 via-pink-400/12 to-amber-300/20 dark:from-rose-500/18 dark:via-pink-500/10 dark:to-amber-400/12 blur-3xl"
        />
      )}

      <div className="relative flex flex-col items-center gap-4">
        {/* Orbital ring + animated geometric icon */}
        <div className="relative flex items-center justify-center p-2.5">
          {/* Outer delicate rotating specular arc */}
          <svg
            viewBox="0 0 108 108"
            fill="none"
            className="brand-orbit-ring absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="cn-orbit-grad" x1="0" y1="0" x2="108" y2="108" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB7185" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle
              cx="54"
              cy="54"
              r="50"
              stroke="url(#cn-orbit-grad)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray="110 210"
            />
          </svg>

          {/* Subtle frosted inner cradle */}
          <div className="rounded-[28px] p-1.5 bg-white/75 dark:bg-[#241C30]/80 border border-rose-200/70 dark:border-white/10 shadow-[0_12px_30px_-10px_rgba(244,63,94,0.22)]">
            <CuteBrandMark size={fullScreen ? 'xl' : 'lg'} animated />
          </div>
        </div>

        {/* Crisp Brand Wordmark */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="font-display text-xl font-extrabold tracking-tight text-[#2D2235] dark:text-[#FFF8FB] whitespace-nowrap">
            ChiaNhanh
          </div>

          {/* Sleek indeterminate progress rail */}
          <div className="w-36 h-1.5 rounded-full bg-rose-100/90 dark:bg-[#2A2236] overflow-hidden">
            <div className="brand-progress-bar h-full rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-amber-400" />
          </div>

          {caption && (
            <div className="text-xs font-medium text-[#8C7B9B] dark:text-[#A495B5] whitespace-nowrap">
              {caption}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type SkeletonVariant =
  | 'groups'
  | 'personal'
  | 'entries'
  | 'group-detail'
  | 'public-slip'
  | 'sidebar';

interface ListSkeletonProps {
  variant: SkeletonVariant;
  count?: number;
}

/**
 * High-craft shimmer-wave skeleton loaders matched to every list layout in ChiaNhanh.
 */
export function ListLoadingSkeleton({ variant, count }: ListSkeletonProps) {
  if (variant === 'sidebar') {
    const rows = Array.from({ length: count ?? 4 });
    return (
      <div className="space-y-1.5 px-1" aria-hidden="true">
        {rows.map((_, i) => (
          <div
            key={i}
            style={{ animationDelay: `${i * 55}ms` }}
            className="list-item-enter flex items-center gap-2.5 px-2.5 py-2 rounded-2xl bg-rose-50/55 dark:bg-[#261E33]/80"
          >
            <div className="shimmer-bone w-7 h-7 rounded-full shrink-0" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="shimmer-bone h-3 w-3/4 rounded-full" />
              <div className="shimmer-bone h-2.5 w-1/2 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'groups') {
    const rows = Array.from({ length: count ?? 4 });
    return (
      <div className="space-y-2.5" role="status" aria-label="Đang tải danh sách nhóm">
        {rows.map((_, i) => (
          <div
            key={i}
            style={{ animationDelay: `${i * 60}ms` }}
            className="list-item-enter rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card px-4 py-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="shimmer-bone w-10 h-10 rounded-full shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  className="shimmer-bone h-3.5 rounded-full"
                  style={{ width: `${56 + ((i * 17) % 28)}%` }}
                />
                <div
                  className="shimmer-bone h-2.5 rounded-full"
                  style={{ width: `${34 + ((i * 13) % 20)}%` }}
                />
              </div>
            </div>
            <div className="shimmer-bone w-4 h-4 rounded-full shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'personal') {
    const rows = Array.from({ length: count ?? 4 });
    return (
      <div className="space-y-2.5" role="status" aria-label="Đang tải sổ cá nhân">
        {rows.map((_, i) => (
          <div
            key={i}
            style={{ animationDelay: `${i * 60}ms` }}
            className="list-item-enter rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card px-4 py-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="shimmer-bone w-10 h-10 rounded-full shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  className="shimmer-bone h-3.5 rounded-full"
                  style={{ width: `${52 + ((i * 19) % 30)}%` }}
                />
                <div
                  className="shimmer-bone h-2.5 rounded-full"
                  style={{ width: `${32 + ((i * 11) % 18)}%` }}
                />
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <div className="shimmer-bone h-4 w-20 rounded-full" />
              <div className="shimmer-bone h-2.5 w-12 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'entries') {
    const rows = Array.from({ length: count ?? 4 });
    return (
      <div
        className="rounded-2xl border border-rose-100/80 dark:border-[#332842] divide-y divide-rose-100/70 dark:divide-[#332842] overflow-hidden"
        role="status"
        aria-label="Đang tải lịch sử"
      >
        {rows.map((_, i) => (
          <div
            key={i}
            style={{ animationDelay: `${i * 55}ms` }}
            className="list-item-enter px-3.5 py-3 flex items-center justify-between gap-3 bg-white dark:bg-[#201A29]"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="shimmer-bone w-8 h-8 rounded-xl shrink-0" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div
                  className="shimmer-bone h-3.5 rounded-full"
                  style={{ width: `${46 + ((i * 15) % 28)}%` }}
                />
                <div
                  className="shimmer-bone h-2.5 rounded-full"
                  style={{ width: `${30 + ((i * 11) % 20)}%` }}
                />
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="shimmer-bone h-2.5 w-8 rounded-full" />
              <div className="shimmer-bone h-3.5 w-16 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'public-slip') {
    return (
      <div
        className="rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card overflow-hidden"
        role="status"
        aria-label="Đang tải phiếu sổ nợ"
      >
        <div className="h-2 bg-gradient-to-r from-rose-500 via-pink-500 to-amber-400" />
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="shimmer-bone w-12 h-12 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="shimmer-bone h-3 w-28 rounded-full" />
              <div className="shimmer-bone h-6 w-44 rounded-full" />
            </div>
          </div>
          <div className="rounded-3xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] p-4 space-y-2.5">
            <div className="shimmer-bone h-3 w-24 rounded-full" />
            <div className="shimmer-bone h-8 w-44 rounded-full" />
          </div>
          <div className="rounded-3xl border border-rose-100/90 dark:border-[#332842] p-5 flex flex-col items-center gap-3">
            <div className="shimmer-bone h-3.5 w-32 rounded-full" />
            <div className="shimmer-bone w-44 h-44 rounded-3xl" />
            <div className="grid grid-cols-2 gap-2 w-full pt-1">
              <div className="shimmer-bone h-9 rounded-2xl" />
              <div className="shimmer-bone h-9 rounded-2xl" />
            </div>
          </div>
          <ListLoadingSkeleton variant="entries" count={3} />
        </div>
      </div>
    );
  }

  // variant === 'group-detail'
  return (
    <div className="space-y-4" role="status" aria-label="Đang tải nhóm">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{ animationDelay: `${i * 50}ms` }}
            className="list-item-enter rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-3.5 sm:p-4 space-y-2.5"
          >
            <div className="shimmer-bone h-3 w-16 rounded-full" />
            <div className="shimmer-bone h-6 w-24 rounded-full" />
            <div className="shimmer-bone h-2.5 w-20 rounded-full" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0, 1].map((col) => (
          <div
            key={col}
            style={{ animationDelay: `${140 + col * 70}ms` }}
            className="list-item-enter rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="shimmer-bone h-4 w-28 rounded-full" />
              <div className="shimmer-bone h-3 w-14 rounded-full" />
            </div>
            <div className="space-y-2.5">
              {[0, 1, 2].map((r) => (
                <div key={r} className="flex items-center justify-between gap-3 py-1.5">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <div className="shimmer-bone w-9 h-9 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="shimmer-bone h-3.5 w-3/4 rounded-full" />
                      <div className="shimmer-bone h-2.5 w-1/2 rounded-full" />
                    </div>
                  </div>
                  <div className="shimmer-bone h-4 w-16 rounded-full shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
