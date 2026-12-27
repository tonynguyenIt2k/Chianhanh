import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { GROUP_CATEGORY_LABELS, type GroupCategory } from '../types/models';
import { createGroup } from '../lib/firestoreService';
import { useApp } from '../contexts/AppContext';

interface Props {
  onCreated: (groupId: string) => void;
  onClose: () => void;
}

const CATEGORIES: GroupCategory[] = ['an_uong', 'du_lich', 'vui_choi', 'khac'];

export function CreateGroupModal({ onCreated, onClose }: Props) {
  const { user, profile, pushToast } = useApp();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GroupCategory>('an_uong');
  const [guestInput, setGuestInput] = useState('');
  const [guestNames, setGuestNames] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const addGuestFromInput = () => {
    const parts = guestInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (parts.length === 0) return;
    setGuestNames((prev) => Array.from(new Set([...prev, ...parts])).slice(0, 20));
    setGuestInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;

    const pendingGuests = guestInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const allGuests = Array.from(new Set([...guestNames, ...pendingGuests]));

    setCreating(true);
    try {
      const id = await createGroup({
        name: name.trim(),
        description: description.trim(),
        category,
        initialGuestNames: allGuests,
        user,
        profile,
      });
      pushToast({
        title: 'Đã tạo nhóm mới',
        description: `Bạn là Người tạo của "${name.trim()}" và có toàn quyền quản trị.`,
        tone: 'success',
      });
      onCreated(id);
      onClose();
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#16121C]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tạo nhóm chia tiền mới"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100/90 dark:border-[#332842] shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-rose-200 dark:bg-[#3B2E4E] rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-rose-100/90 dark:border-[#332842]">
          <h3 className="font-display text-base font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
            Tạo nhóm chia tiền mới
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#564664] hover:text-[#2D2235] dark:text-[#A495B5] dark:hover:text-[#FFF8FB] hover:bg-rose-50 dark:hover:bg-[#2D243B]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
              Tên sự kiện / chuyến đi
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Du lịch Đà Lạt 3N2Đ, Liên hoan cuối năm..."
              className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
              Phân loại
            </label>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-10 px-3 rounded-2xl text-xs font-display font-bold border transition-all whitespace-nowrap ${
                    category === cat
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border-rose-400 dark:border-rose-400/70'
                      : 'bg-white dark:bg-[#191423] text-[#564664] dark:text-[#A495B5] border-rose-100/90 dark:border-[#332842] hover:bg-rose-50/50 dark:hover:bg-[#282035]'
                  }`}
                >
                  {GROUP_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
              Thêm nhanh bạn bè tham gia (tùy chọn)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={guestInput}
                onChange={(e) => setGuestInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addGuestFromInput();
                  }
                }}
                placeholder="Nhập tên, cách nhau bằng dấu phẩy..."
                className="flex-1 h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
              />
              <button
                type="button"
                onClick={addGuestFromInput}
                className="h-11 px-3.5 rounded-2xl bg-rose-50 dark:bg-[#282035] hover:bg-rose-100 dark:hover:bg-[#322742] text-rose-600 dark:text-rose-300 text-xs font-display font-bold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-4 h-4" />
                Thêm
              </button>
            </div>
            {guestNames.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {guestNames.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGuestNames((prev) => prev.filter((item) => item !== g))}
                    className="h-8 px-2.5 rounded-xl bg-rose-50 dark:bg-[#282035] text-xs font-semibold text-[#2D2235] dark:text-[#FFF8FB] inline-flex items-center gap-1.5 hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:text-rose-600 dark:hover:text-rose-300 transition-colors"
                  >
                    <span>{g}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#564664] dark:text-[#A495B5] mb-1.5">
              Mô tả ngắn (không bắt buộc)
            </label>
            <input
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ví dụ: Quỹ chung đi chơi cuối tuần..."
              className="w-full h-11 px-3.5 rounded-2xl bg-[#FFF9F5] dark:bg-[#191423] border border-rose-100/90 dark:border-[#332842] text-sm text-[#2D2235] dark:text-[#FFF8FB] placeholder:text-[#8C7B9B] focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
          </div>

          <div className="pt-1 pb-safe">
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-sm font-display font-bold shadow-[0_8px_20px_-4px_rgba(244,63,94,0.45)] transition-all disabled:opacity-40"
            >
              {creating ? 'Đang khởi tạo nhóm...' : 'Tạo nhóm ngay'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
