import React, { useId } from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
}

/**
 * Geometric precision app mark for ChiaNhanh:
 * Two interlocking split-coin arcs divided by a crisp diagonal instant-split cut
 * with a centered diamond core, housed in a beveled rose-coral-amber squircle.
 */
export function CuteBrandMark({ size = 'md', animated = false, className = '' }: BrandMarkProps) {
  const uid = useId().replace(/:/g, '');

  const dims =
    size === 'sm'
      ? 'w-7 h-7 rounded-[10px]'
      : size === 'lg'
      ? 'w-12 h-12 rounded-[16px]'
      : size === 'xl'
      ? 'w-20 h-20 rounded-[24px]'
      : 'w-8 h-8 rounded-[11px]';

  const shadow =
    size === 'xl'
      ? 'shadow-[0_18px_40px_-8px_rgba(225,29,72,0.52),0_4px_14px_-2px_rgba(245,158,11,0.3)]'
      : size === 'lg'
      ? 'shadow-[0_10px_24px_-6px_rgba(225,29,72,0.45)]'
      : 'shadow-[0_4px_12px_-2px_rgba(225,29,72,0.42)]';

  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 select-none ${dims} ${shadow} ${
        animated ? 'brand-mark-animated' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full block">
        <defs>
          <linearGradient id={`cn-bg-${uid}`} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="52%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={`cn-sheen-${uid}`} x1="32" y1="2" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.44" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`cn-top-${uid}`} x1="15" y1="16" x2="44" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#FFE4E6" />
          </linearGradient>
          <linearGradient id={`cn-bot-${uid}`} x1="20" y1="30" x2="49" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
        </defs>

        {/* Rich gradient tile base */}
        <rect width="64" height="64" fill={`url(#cn-bg-${uid})`} />

        {/* Subtle inner glass bevel & top meniscus highlight */}
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="16.5"
          stroke="#FFFFFF"
          strokeOpacity="0.34"
          strokeWidth="1.5"
        />
        <rect x="5" y="3" width="54" height="26" rx="13" fill={`url(#cn-sheen-${uid})`} />

        {/* Upper interlocking split arc */}
        <path
          className={animated ? 'brand-arc-top' : undefined}
          d="M44.5 22.8C41.3 18.6 36.4 16 30.8 16C21.6 16 14.5 23.1 14.5 32.1C14.5 34.4 15 36.6 15.9 38.6L25.4 29.1C26.7 27.8 28.6 27 30.8 27C33.1 27 35.1 28 36.5 29.6L44.5 22.8Z"
          fill={`url(#cn-top-${uid})`}
        />

        {/* Lower interlocking split arc */}
        <path
          className={animated ? 'brand-arc-bottom' : undefined}
          d="M19.5 41.2C22.7 45.4 27.6 48 33.2 48C42.4 48 49.5 40.9 49.5 31.9C49.5 29.6 49 27.4 48.1 25.4L38.6 34.9C37.3 36.2 35.4 37 33.2 37C30.9 37 28.9 36 27.5 34.4L19.5 41.2Z"
          fill={`url(#cn-bot-${uid})`}
        />

        {/* Center geometric split diamond */}
        <path
          className={animated ? 'brand-core-diamond' : undefined}
          d="M32 28.6L35.4 32L32 35.4L28.6 32L32 28.6Z"
          fill="#FFFFFF"
        />
      </svg>

      {/* Diagonal glossy shimmer sweep when animated */}
      {animated && <span className="brand-mark-glint" />}
    </span>
  );
}

const PASTEL_AVATAR_STYLES = [
  'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  'bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-200',
];

export function getPastelAvatarClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PASTEL_AVATAR_STYLES[hash % PASTEL_AVATAR_STYLES.length];
}

export function getAvatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
