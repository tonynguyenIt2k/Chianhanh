import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  compressImageToBase64,
  scanReceiptWithAI,
  type ScannedBillItem,
} from '../lib/aiSmartApi';
import { formatVND } from '../lib/splitting';
import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type ExpenseSplit,
  type GroupMember,
} from '../types/models';
import type { ExpenseInput } from '../lib/firestoreService';

interface Props {
  open: boolean;
  members: GroupMember[];
  defaultPayerId: string;
  onClose: () => void;
  onConfirmExpense: (input: ExpenseInput) => Promise<void>;
}

export function BillScannerModal({
  open,
  members,
  defaultPayerId,
  onClose,
  onConfirmExpense,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'upload' | 'assign'>('upload');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Scanned & editable receipt fields
  const [merchantName, setMerchantName] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<ExpenseCategory>('an_uong');
  const [paidByMemberId, setPaidByMemberId] = useState(defaultPayerId || members[0]?.id || '');
  const [items, setItems] = useState<ScannedBillItem[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string[]>>({});
  const [taxAmount, setTaxAmount] = useState(0);
  const [serviceCharge, setServiceCharge] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);

  const allMemberIds = useMemo(() => members.map((m) => m.id), [members]);

  const resetAll = () => {
    setStep('upload');
    setScanning(false);
    setSaving(false);
    setError(null);
    setPreviewUrl(null);
    setMerchantName('');
    setItems([]);
    setAssignments({});
    setTaxAmount(0);
    setServiceCharge(0);
    setDiscountAmount(0);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const processFile = async (file: File) => {
    setError(null);
    setScanning(true);
    try {
      const { base64, mimeType, previewUrl: url } = await compressImageToBase64(file);
      setPreviewUrl(url);
      const scanned = await scanReceiptWithAI(base64, mimeType);
      setMerchantName(scanned.merchantName || 'Hóa đơn quán ăn');
      setExpenseDate(scanned.expenseDate || new Date().toISOString().slice(0, 10));
      setCategory(scanned.category || 'an_uong');
      setTaxAmount(scanned.taxAmount);
      setServiceCharge(scanned.serviceCharge);
      setDiscountAmount(scanned.discountAmount);

      const safeItems: ScannedBillItem[] =
        scanned.items.length > 0
          ? scanned.items
          : [
              {
                id: `item_fallback_${Date.now()}`,
                name: scanned.merchantName || 'Tổng hóa đơn',
                quantity: 1,
                unitPrice: scanned.grandTotal,
                totalPrice: scanned.grandTotal,
              },
            ];
      setItems(safeItems);

      const initialAssign: Record<string, string[]> = {};
      for (const it of safeItems) {
        initialAssign[it.id] = [...allMemberIds];
      }
      setAssignments(initialAssign);
      if (!paidByMemberId && members[0]) {
        setPaidByMemberId(defaultPayerId || members[0].id);
      }
      setStep('assign');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc hóa đơn. Vui lòng thử lại.');
    } finally {
      setScanning(false);
    }
  };

  const toggleMemberForItem = (itemId: string, memberId: string) => {
    setAssignments((prev) => {
      const current = prev[itemId] || [];
      const exists = current.includes(memberId);
      const next = exists ? current.filter((id) => id !== memberId) : [...current, memberId];
      return { ...prev, [itemId]: next };
    });
  };

  const toggleAllForItem = (itemId: string) => {
    setAssignments((prev) => {
      const current = prev[itemId] || [];
      const isAll = current.length === allMemberIds.length;
      return { ...prev, [itemId]: isAll ? [] : [...allMemberIds] };
    });
  };

  const addEmptyItem = () => {
    const newId = `item_manual_${Date.now()}`;
    setItems((prev) => [
      ...prev,
      { id: newId, name: 'Món thêm', quantity: 1, unitPrice: 0, totalPrice: 0 },
    ]);
    setAssignments((prev) => ({ ...prev, [newId]: [...allMemberIds] }));
  };

  const updateItemField = (
    itemId: string,
    field: 'name' | 'totalPrice',
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        if (field === 'name') return { ...it, name: String(value) };
        const price = Math.max(0, Math.round(Number(value) || 0));
        return { ...it, totalPrice: price, unitPrice: price };
      })
    );
  };

  const removeItem = (itemId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== itemId));
    setAssignments((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  // Compute proportional member shares including VAT, service charge, and discount
  const breakdown = useMemo(() => {
    const itemSubtotal = items.reduce((sum, it) => sum + Math.max(0, it.totalPrice), 0);
    const netAdjustment = taxAmount + serviceCharge - discountAmount;
    const grandTotal = Math.max(0, Math.round(itemSubtotal + netAdjustment));

    const rawByMember = new Map<string, number>();
    for (const m of members) rawByMember.set(m.id, 0);

    let unassignedItems = 0;
    for (const it of items) {
      if (it.totalPrice <= 0) continue;
      const assigned = (assignments[it.id] || []).filter((id) => rawByMember.has(id));
      if (assigned.length === 0) {
        unassignedItems += 1;
        continue;
      }
      const each = it.totalPrice / assigned.length;
      for (const id of assigned) {
        rawByMember.set(id, (rawByMember.get(id) || 0) + each);
      }
    }

    const assignedSubtotal = Array.from(rawByMember.values()).reduce((a, b) => a + b, 0);
    const activeEntries = members
      .map((m) => {
        const base = rawByMember.get(m.id) || 0;
        const ratio = assignedSubtotal > 0 ? base / assignedSubtotal : 0;
        const exactFinal = Math.max(0, base + netAdjustment * ratio);
        return { member: m, base, exactFinal };
      })
      .filter((e) => e.exactFinal > 0.5);

    // Normalize rounded amounts and percentages so sum === grandTotal & 100%
    let runningAmt = 0;
    let runningPct = 0;
    const splits: ExpenseSplit[] = activeEntries.map((entry, idx) => {
      const isLast = idx === activeEntries.length - 1;
      const amount = isLast
        ? Math.max(0, grandTotal - runningAmt)
        : Math.max(0, Math.round(entry.exactFinal));
      runningAmt += amount;
      const pct = isLast
        ? Math.max(0, Number((100 - runningPct).toFixed(2)))
        : grandTotal > 0
        ? Number(((amount / grandTotal) * 100).toFixed(2))
        : 0;
      runningPct += pct;
      return {
        memberId: entry.member.id,
        memberName: entry.member.name,
        amount,
        percentage: Math.max(0, Math.min(100, pct)),
      };
    });

    return { itemSubtotal, netAdjustment, grandTotal, splits, unassignedItems };
  }, [items, assignments, members, taxAmount, serviceCharge, discountAmount]);

  if (!open) return null;

  const handleSave = async () => {
    if (breakdown.grandTotal <= 0) {
      setError('Tổng tiền hóa đơn phải lớn hơn 0 ₫.');
      return;
    }
    if (breakdown.unassignedItems > 0) {
      setError(`Còn ${breakdown.unassignedItems} món chưa chọn người ăn/dùng.`);
      return;
    }
    if (breakdown.splits.length === 0) {
      setError('Vui lòng chọn ít nhất 1 thành viên để chia hóa đơn.');
      return;
    }
    const payer = members.find((m) => m.id === paidByMemberId) || members[0];
    if (!payer) return;

    setSaving(true);
    setError(null);
    try {
      const itemSummary = items
        .slice(0, 6)
        .map((it) => `${it.name} (${Math.round(it.totalPrice / 1000)}k)`)
        .join(', ');
      const extraParts: string[] = [];
      if (taxAmount > 0) extraParts.push(`VAT +${formatVND(taxAmount)}`);
      if (serviceCharge > 0) extraParts.push(`Phí +${formatVND(serviceCharge)}`);
      if (discountAmount > 0) extraParts.push(`Giảm -${formatVND(discountAmount)}`);

      const note = `Quét bill AI · ${itemSummary}${items.length > 6 ? ` (+${items.length - 6} món)` : ''}${
        extraParts.length > 0 ? ` · ${extraParts.join(', ')}` : ''
      }`.slice(0, 290);

      await onConfirmExpense({
        title: merchantName.trim() || 'Hóa đơn quét AI',
        amount: breakdown.grandTotal,
        category,
        paidByMemberId: payer.id,
        paidByName: payer.name,
        splitType: 'percentage',
        splits: breakdown.splits,
        note,
        expenseDate,
      });
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu khoản chi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#14101B]/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FFFDFB] dark:bg-[#1E1828] border border-rose-200/70 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-rose-100 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/12 dark:bg-rose-400/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#2D2235] dark:text-white truncate">
                Quét hóa đơn AI tách từng món
              </h3>
              <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8] truncate">
                Tự đọc món, cộng VAT/giảm giá theo tỷ lệ & chạm chọn ai ăn gì
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 rounded-full bg-rose-50 dark:bg-white/5 text-[#6B5B78] dark:text-[#C5B8D4] hover:bg-rose-100 dark:hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          {step === 'upload' ? (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processFile(file);
                  e.target.value = '';
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processFile(file);
                  e.target.value = '';
                }}
              />

              <div className="rounded-3xl border-2 border-dashed border-rose-200 dark:border-white/15 bg-rose-50/40 dark:bg-white/[0.03] p-6 sm:p-8 text-center space-y-4">
                {scanning ? (
                  <div className="py-8 flex flex-col items-center gap-3">
                    {previewUrl && (
                      <img
                        src={previewUrl}
                        alt="Hóa đơn đang quét"
                        className="w-28 h-36 object-cover rounded-2xl border border-rose-200 dark:border-white/15 opacity-80"
                      />
                    )}
                    <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#2D2235] dark:text-white">
                        Đang đọc từng món trên hóa đơn...
                      </p>
                      <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8]">
                        AI đang nhận diện tên món, giá tiền, thuế VAT và giảm giá
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/10 dark:bg-rose-400/15 text-rose-600 dark:text-rose-300 flex items-center justify-center">
                      <Camera className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-[#2D2235] dark:text-white">
                        Chụp hoặc tải ảnh hóa đơn lên
                      </h4>
                      <p className="text-xs text-[#6B5B78] dark:text-[#A99BB8] max-w-sm mx-auto">
                        Hỗ trợ bill quán ăn, trà sữa, siêu thị, karaoke. Chụp rõ phần tên món và giá tiền để AI tách chính xác nhất.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <Camera className="w-4 h-4" />
                        Chụp hóa đơn
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-white dark:bg-white/10 border border-rose-200 dark:border-white/15 hover:bg-rose-50 dark:hover:bg-white/15 text-[#2D2235] dark:text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <Upload className="w-4 h-4" />
                        Chọn từ thư viện
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top receipt info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#6B5B78] dark:text-[#A99BB8] mb-1">
                    Tên quán / Khoản chi
                  </label>
                  <input
                    type="text"
                    value={merchantName}
                    onChange={(e) => setMerchantName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-white/5 border border-rose-200/80 dark:border-white/15 text-sm font-medium text-[#2D2235] dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#6B5B78] dark:text-[#A99BB8] mb-1">
                      Người trả tiền
                    </label>
                    <select
                      value={paidByMemberId}
                      onChange={(e) => setPaidByMemberId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#271F35] border border-rose-200/80 dark:border-white/15 text-sm font-medium text-[#2D2235] dark:text-white"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#6B5B78] dark:text-[#A99BB8] mb-1">
                      Danh mục
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#271F35] border border-rose-200/80 dark:border-white/15 text-sm font-medium text-[#2D2235] dark:text-white"
                    >
                      {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {EXPENSE_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Line Items with interactive tap-to-assign */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-[#2D2235] dark:text-white">
                      Chạm chọn ai ăn từng món ({items.length})
                    </h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('upload');
                        setError(null);
                      }}
                      className="text-xs font-semibold text-[#6B5B78] dark:text-[#B8ABC7] hover:text-rose-600 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Quét lại
                    </button>
                    <button
                      type="button"
                      onClick={addEmptyItem}
                      className="text-xs font-semibold text-rose-600 dark:text-rose-300 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm món
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-rose-100 dark:divide-white/10 rounded-2xl border border-rose-200/70 dark:border-white/10 bg-white dark:bg-white/[0.03]">
                  {items.map((item) => {
                    const assigned = assignments[item.id] || [];
                    const isAll = assigned.length === allMemberIds.length && allMemberIds.length > 0;
                    return (
                      <div key={item.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => updateItemField(item.id, 'name', e.target.value)}
                            className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-[#2D2235] dark:text-white focus:outline-none border-b border-transparent focus:border-rose-300"
                          />
                          <input
                            type="number"
                            inputMode="numeric"
                            value={item.totalPrice || ''}
                            onChange={(e) => updateItemField(item.id, 'totalPrice', e.target.value)}
                            className="w-28 text-right font-mono tabular-nums text-sm font-bold text-rose-600 dark:text-rose-300 bg-rose-50/70 dark:bg-white/5 rounded-lg px-2 py-1 border border-rose-200/60 dark:border-white/10"
                          />
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="p-1.5 text-[#8A7A99] hover:text-rose-600 transition-colors"
                            aria-label="Xóa món"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleAllForItem(item.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                              isAll
                                ? 'bg-[#2D2235] text-white dark:bg-white dark:text-[#1A1324]'
                                : 'bg-rose-50 dark:bg-white/5 text-[#6B5B78] dark:text-[#B8ABC7]'
                            }`}
                          >
                            <Users className="w-3 h-3" />
                            Cả nhóm
                          </button>
                          {members.map((m) => {
                            const selected = assigned.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => toggleMemberForItem(item.id, m.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                                  selected
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-slate-100 dark:bg-white/5 text-[#6B5B78] dark:text-[#A99BB8] hover:bg-rose-100/70 dark:hover:bg-white/10'
                                }`}
                              >
                                {selected && <Check className="w-3 h-3" />}
                                <span className="max-w-[100px] truncate">{m.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tax / Service / Discount adjustments */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B5B78] dark:text-[#A99BB8] mb-1">
                    Thuế VAT (+)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={taxAmount || ''}
                    placeholder="0"
                    onChange={(e) => setTaxAmount(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-white/5 border border-rose-200/80 dark:border-white/15 text-sm font-mono tabular-nums text-[#2D2235] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B5B78] dark:text-[#A99BB8] mb-1">
                    Phí phục vụ (+)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={serviceCharge || ''}
                    placeholder="0"
                    onChange={(e) =>
                      setServiceCharge(Math.max(0, Math.round(Number(e.target.value) || 0)))
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-white/5 border border-rose-200/80 dark:border-white/15 text-sm font-mono tabular-nums text-[#2D2235] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B5B78] dark:text-[#A99BB8] mb-1">
                    Giảm giá (-)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={discountAmount || ''}
                    placeholder="0"
                    onChange={(e) =>
                      setDiscountAmount(Math.max(0, Math.round(Number(e.target.value) || 0)))
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-white/5 border border-rose-200/80 dark:border-white/15 text-sm font-mono tabular-nums text-teal-700 dark:text-teal-300"
                  />
                </div>
              </div>

              {/* Per-member summary preview */}
              <div className="rounded-2xl bg-rose-50/70 dark:bg-white/[0.04] border border-rose-200/60 dark:border-white/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#6B5B78] dark:text-[#A99BB8]">
                    Tổng thanh toán (đã tính thuế & giảm giá theo tỷ lệ)
                  </span>
                  <span className="text-lg font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-300">
                    {formatVND(breakdown.grandTotal)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-rose-200/50 dark:border-white/10">
                  {breakdown.splits.map((s) => (
                    <div
                      key={s.memberId}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span className="font-semibold text-[#2D2235] dark:text-white truncate">
                        {s.memberName}
                      </span>
                      <span className="font-mono tabular-nums text-[#6B5B78] dark:text-[#C5B8D4] shrink-0">
                        {formatVND(s.amount)} ({s.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {step === 'assign' && (
          <div className="px-5 py-3.5 border-t border-rose-100 dark:border-white/10 flex items-center justify-end gap-3 bg-[#FFFDFB] dark:bg-[#1E1828] shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] px-4 rounded-2xl text-sm font-semibold text-[#6B5B78] dark:text-[#B8ABC7] hover:bg-rose-50 dark:hover:bg-white/5"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving || breakdown.grandTotal <= 0}
              onClick={handleSave}
              className="min-h-[44px] px-6 rounded-2xl bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Lưu khoản chia ({formatVND(breakdown.grandTotal)})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
