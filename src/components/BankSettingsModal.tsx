import React, { useState } from 'react';
import { X } from 'lucide-react';
import { VIETNAM_BANKS } from '../lib/vietqr';
import { updateUserProfileBank } from '../lib/firestoreService';
import { useApp } from '../contexts/AppContext';

interface Props {
  onClose: () => void;
}

export function BankSettingsModal({ onClose }: Props) {
  const { user, profile, refreshProfile, pushToast } = useApp();
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.displayName || ''
  );
  const [bankCode, setBankCode] = useState(profile?.bankCode || 'MB');
  const [bankAccount, setBankAccount] = useState(profile?.bankAccount || '');
  const [bankAccountName, setBankAccountName] = useState(profile?.bankAccountName || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const payload = {
        displayName: displayName.trim() || user.displayName || 'Người dùng',
        bankCode: bankAccount.trim() ? bankCode : '',
        bankAccount: bankAccount.trim(),
        bankAccountName: bankAccountName.trim().toUpperCase(),
      };
      await updateUserProfileBank(user.uid, payload);
      if (profile) {
        refreshProfile({ ...profile, ...payload });
      }
      pushToast({
        title: 'Đã lưu tài khoản nhận VietQR mặc định',
        description: 'Thông tin này sẽ tự động áp dụng cho các nhóm mới bạn tạo hoặc tham gia.',
        tone: 'success',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt tài khoản ngân hàng VietQR"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tài khoản nhận VietQR cá nhân
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dùng để tự động sinh mã QR nhắc nợ khi bạn ứng tiền cho nhóm.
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

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Tên hiển thị của bạn
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Ngân hàng / Ví điện tử
            </label>
            <select
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {VIETNAM_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.shortName} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Số tài khoản / SĐT ví
            </label>
            <input
              type="text"
              maxLength={40}
              value={bankAccount}
              onChange={(e) => setBankAccount(e.target.value)}
              placeholder="Số TK hoặc SĐT MoMo/ZaloPay/ShopeePay"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Tên chủ tài khoản (không dấu)
            </label>
            <input
              type="text"
              maxLength={80}
              value={bankAccountName}
              onChange={(e) => setBankAccountName(e.target.value)}
              placeholder="NGUYEN VAN A"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="pt-1 pb-safe">
            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
