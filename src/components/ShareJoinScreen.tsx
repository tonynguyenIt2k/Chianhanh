import React, { useEffect, useState } from 'react';
import { ArrowRight, Link2, ShieldCheck, XCircle } from 'lucide-react';
import { fetchShareLinkByToken, joinGroupViaShareLink } from '../lib/firestoreService';
import {
  GROUP_CATEGORY_LABELS,
  SHARE_MODE_LABELS,
  type ShareLink,
} from '../types/models';
import { useApp } from '../contexts/AppContext';
import { AppSplashLoader } from './LoadingVisuals';

export interface GuestSessionTarget {
  groupId: string;
  mode: 'view' | 'track' | 'edit';
  tokenId: string;
}

interface Props {
  tokenId: string;
  onJoined: (groupId: string) => void;
  onGuestAccess: (session: GuestSessionTarget) => void;
  onDismiss: () => void;
}

export function ShareJoinScreen({ tokenId, onJoined, onGuestAccess, onDismiss }: Props) {
  const { user, profile, signingIn, signInWithGoogle, pushToast } = useApp();
  const [link, setLink] = useState<ShareLink | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [notFound, setNotFound] = useState(false);

  // Resolve the share link immediately — no login required for view/track links
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchShareLinkByToken(tokenId)
      .then((data) => {
        if (!mounted) return;
        if (!data || !data.active) {
          setNotFound(true);
          setLink(null);
        } else {
          setLink(data);
          setNotFound(false);
          // Instant no-login entry for view, track, and edit share links (guest edits go through owner approval)
          if (!user && (data.accessMode === 'view' || data.accessMode === 'track' || data.accessMode === 'edit')) {
            onGuestAccess({
              groupId: data.groupId,
              mode: data.accessMode,
              tokenId: data.tokenId,
            });
          }
        }
      })
      .catch(() => {
        if (mounted) setNotFound(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [tokenId, user, onGuestAccess]);

  const handleJoin = async () => {
    if (!user || !link) return;
    setJoining(true);
    try {
      const groupId = await joinGroupViaShareLink(link, user, profile);
      pushToast({
        title: `Đã tham gia "${link.groupName}"`,
        description: `Quyền truy cập: ${SHARE_MODE_LABELS[link.accessMode].label}`,
        tone: 'success',
      });
      onJoined(groupId);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#FFF9F5] dark:bg-[#16121C] p-5">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] cute-card p-6 space-y-5">
        {loading ? (
          <AppSplashLoader fullScreen={false} caption="Đang mở liên kết..." />
        ) : notFound || !link ? (
          <>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 flex items-center justify-center">
              <XCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                Đường dẫn không hợp lệ hoặc đã bị thu hồi
              </h2>
              <p className="text-sm text-[#564664] dark:text-[#A495B5]">
                Người tạo nhóm có thể đã tắt liên kết này. Vui lòng yêu cầu gửi lại đường dẫn mới.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="w-full h-11 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-sm font-display font-bold shadow-[0_6px_16px_-4px_rgba(244,63,94,0.45)]"
            >
              Về trang chủ ChiaNhanh
            </button>
          </>
        ) : !user ? (
          /* Only 'edit' links require sign-in so audit trails record editor identity */
          <>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-300 flex items-center justify-center">
              <Link2 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs text-[#564664] dark:text-[#A495B5]">
                {GROUP_CATEGORY_LABELS[link.groupCategory]} · Mời bởi {link.createdByName}
              </div>
              <h2 className="font-display text-xl font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                {link.groupName}
              </h2>
              <p className="text-sm text-[#564664] dark:text-[#A495B5] leading-relaxed">
                Đường dẫn này cấp quyền <strong>Chỉnh sửa</strong>. Vui lòng đăng nhập Google để định danh và tự động lưu dấu vết chỉnh sửa.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={signingIn}
                onClick={signInWithGoogle}
                className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-sm font-display font-bold shadow-[0_8px_20px_-4px_rgba(244,63,94,0.45)] transition-all disabled:opacity-50"
              >
                {signingIn ? 'Đang mở đăng nhập...' : 'Đăng nhập Google để chỉnh sửa'}
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="h-12 px-4 rounded-2xl border border-rose-200/80 dark:border-[#3B2E4E] text-sm font-semibold text-[#564664] dark:text-[#C5B7D6]"
              >
                Đóng
              </button>
            </div>
          </>
        ) : (
          /* Signed-in user opening any share link */
          <>
            <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs text-[#564664] dark:text-[#A495B5]">
                {GROUP_CATEGORY_LABELS[link.groupCategory]} · Mời bởi {link.createdByName}
              </div>
              <h2 className="font-display text-xl font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
                {link.groupName}
              </h2>
            </div>

            <div className="rounded-2xl bg-[#FFF7F3] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] p-4 space-y-1">
              <div className="text-xs font-display font-bold text-rose-600 dark:text-rose-300">
                Quyền truy cập: {SHARE_MODE_LABELS[link.accessMode].label}
              </div>
              <p className="text-xs text-[#564664] dark:text-[#C5B7D6] leading-relaxed">
                {SHARE_MODE_LABELS[link.accessMode].desc}
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={joining}
                onClick={handleJoin}
                className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-sm font-display font-bold shadow-[0_8px_20px_-4px_rgba(244,63,94,0.45)] inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {joining ? 'Đang tham gia...' : 'Tham gia nhóm ngay'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="h-12 px-4 rounded-2xl border border-rose-200/80 dark:border-[#3B2E4E] text-sm font-semibold text-[#564664] dark:text-[#C5B7D6]"
              >
                Bỏ qua
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
