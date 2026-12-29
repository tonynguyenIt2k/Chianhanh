import React, { useState } from 'react';
import { Check, Copy, Eye, Link2, Pencil, Power, Radio, Trash2, X } from 'lucide-react';
import {
  SHARE_MODE_LABELS,
  type Group,
  type ShareAccessMode,
  type ShareLink,
} from '../types/models';
import {
  buildShareUrl,
  createShareLink,
  deleteShareLink,
  toggleShareLinkStatus,
  type ActorInfo,
} from '../lib/firestoreService';
import { useApp } from '../contexts/AppContext';
import { SwipeableListItem } from './SwipeableListItem';

interface Props {
  group: Group;
  shareLinks: ShareLink[];
  canCreateShareLink: boolean;
  actor: ActorInfo;
  onClose: () => void;
}

const MODES: { mode: ShareAccessMode; icon: React.ReactNode }[] = [
  { mode: 'view', icon: <Eye className="w-4 h-4" /> },
  { mode: 'track', icon: <Radio className="w-4 h-4" /> },
  { mode: 'edit', icon: <Pencil className="w-4 h-4" /> },
];

export function ShareLinksModal({
  group,
  shareLinks,
  canCreateShareLink,
  actor,
  onClose,
}: Props) {
  const { pushToast } = useApp();
  const [selectedMode, setSelectedMode] = useState<ShareAccessMode>('track');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCopy = async (tokenId: string) => {
    const url = buildShareUrl(tokenId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(tokenId);
      window.setTimeout(() => setCopiedId(null), 1800);
      pushToast({
        title: 'Đã sao chép đường dẫn chia sẻ',
        description: 'Gửi link này cho bạn bè để tham gia nhóm đúng phân quyền.',
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Không thể sao chép tự động', tone: 'warning' });
    }
  };

  const handleCreate = async () => {
    if (!canCreateShareLink) return;
    setCreating(true);
    try {
      const created = await createShareLink(group, selectedMode, actor);
      await handleCopy(created.tokenId);
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (link: ShareLink) => {
    setTogglingId(link.tokenId);
    try {
      await toggleShareLinkStatus(link, !link.active, shareLinks, actor);
      pushToast({
        title: link.active ? 'Đã thu hồi đường dẫn chia sẻ' : 'Đã mở lại đường dẫn chia sẻ',
        tone: 'info',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (link: ShareLink) => {
    if (deletingId === link.tokenId) return;
    setDeletingId(link.tokenId);
    try {
      await deleteShareLink(link, shareLinks, actor);
      pushToast({
        title: 'Đã xóa đường dẫn chia sẻ',
        tone: 'success',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chia sẻ nhóm qua đường dẫn"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Gửi link chia sẻ nhóm
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Chọn quyền truy cập cụ thể trước khi tạo đường dẫn mời.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {!canCreateShareLink ? (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 text-sm text-slate-600 dark:text-slate-300">
              Chỉ người tạo nhóm hoặc thành viên được cấp quyền <strong>Tạo link chia sẻ</strong> mới có thể tạo và quản lý đường dẫn mời.
            </div>
          ) : (
            <>
              {/* Access Mode Selection */}
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Chọn mức quyền cho đường dẫn mới
                </div>
                <div className="space-y-2">
                  {MODES.map(({ mode, icon }) => {
                    const active = selectedMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSelectedMode(mode)}
                        className={`w-full p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                          active
                            ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {icon}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {SHARE_MODE_LABELS[mode].label}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {SHARE_MODE_LABELS[mode].desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={creating}
                  onClick={handleCreate}
                  className="w-full h-12 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors disabled:opacity-50"
                >
                  <Link2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {creating
                      ? 'Đang tạo link...'
                      : `Tạo link · ${SHARE_MODE_LABELS[selectedMode].label}`}
                  </span>
                </button>
              </div>

              {/* Existing Links */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Đường dẫn đã tạo ({shareLinks.length})
                  </h4>
                  {shareLinks.length > 0 && (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Vuốt mạnh sang trái để xóa
                    </span>
                  )}
                </div>

                {shareLinks.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    Chưa có đường dẫn nào được tạo cho nhóm này.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    {shareLinks.map((link) => (
                      <SwipeableListItem
                        key={link.tokenId}
                        variant="row"
                        actions={[
                          {
                            id: 'toggle',
                            label: link.active ? 'Tắt' : 'Bật',
                            icon: Power,
                            tone: link.active ? 'amber' : 'teal',
                            disabled: togglingId === link.tokenId || deletingId === link.tokenId,
                            onClick: () => void handleToggle(link),
                          },
                          {
                            id: 'delete',
                            label: 'Xóa',
                            icon: Trash2,
                            tone: 'rose',
                            disabled: deletingId === link.tokenId,
                            onClick: () => void handleDelete(link),
                          },
                        ]}
                      >
                        <div className="p-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                              <span>Quyền {SHARE_MODE_LABELS[link.accessMode].label}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  link.active
                                    ? 'text-xs font-medium text-emerald-600 dark:text-emerald-400'
                                    : 'text-xs font-medium text-slate-400'
                                }
                              >
                                {link.active ? 'Đang mở' : 'Đã tắt'}
                              </span>
                            </div>
                            <div className="text-xs font-mono text-slate-400 truncate mt-0.5">
                              ?share={link.tokenId}
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            data-no-swipe="true"
                          >
                            {link.active && (
                              <button
                                type="button"
                                onClick={() => handleCopy(link.tokenId)}
                                className="h-9 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                {copiedId === link.tokenId ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                Chép
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={togglingId === link.tokenId || deletingId === link.tokenId}
                              onClick={() => handleToggle(link)}
                              title={link.active ? 'Thu hồi link' : 'Mở lại link'}
                              className={`h-9 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                                link.active
                                  ? 'border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                  : 'border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              {link.active ? 'Tắt' : 'Bật'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === link.tokenId}
                              onClick={() => handleDelete(link)}
                              title="Xóa đường dẫn"
                              aria-label="Xóa đường dẫn"
                              className="h-9 w-9 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </SwipeableListItem>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
