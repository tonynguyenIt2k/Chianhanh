import type { ExpenseCategory, PersonalDebtDirection, PersonalDebtEntryType } from '../types/models';

export interface ScannedBillItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface ScannedBillResult {
  merchantName: string;
  expenseDate: string;
  category: ExpenseCategory;
  items: ScannedBillItem[];
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  discountAmount: number;
  grandTotal: number;
}

export interface ParsedNaturalInput {
  intent: 'group_expense' | 'personal_debt';
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByName: string;
  participantNames: string[];
  excludedNames: string[];
  personName: string;
  debtDirection: PersonalDebtDirection;
  debtEntryType: PersonalDebtEntryType;
  entryDate: string;
  dueDate: string;
  note: string;
  summary: string;
}

/**
 * Compresses an uploaded/captured receipt photo in the browser to max 1400px JPEG
 * so AI scanning stays fast and reliable even on mobile networks.
 */
export async function compressImageToBase64(file: File | Blob): Promise<{
  base64: string;
  mimeType: string;
  previewUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải ảnh hợp lệ.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            base64: dataUrl.replace(/^data:[^;]+;base64,/, ''),
            mimeType: 'image/jpeg',
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.84);
        resolve({
          base64: compressed.replace(/^data:[^;]+;base64,/, ''),
          mimeType: 'image/jpeg',
          previewUrl: compressed,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function scanReceiptWithAI(
  imageBase64: string,
  mimeType: string
): Promise<ScannedBillResult> {
  const res = await fetch('/api/ai/scan-bill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Không thể quét hóa đơn lúc này.');
  }

  const rawItems = Array.isArray(data.items) ? data.items : [];
  return {
    merchantName: String(data.merchantName || 'Hóa đơn quét AI'),
    expenseDate: String(data.expenseDate || new Date().toISOString().slice(0, 10)),
    category: (data.category as ExpenseCategory) || 'an_uong',
    items: rawItems.map((it: Record<string, unknown>, idx: number) => ({
      id: `item_${idx}_${Date.now()}`,
      name: String(it.name || `Món ${idx + 1}`),
      quantity: Math.max(1, Number(it.quantity) || 1),
      unitPrice: Math.max(0, Math.round(Number(it.unitPrice) || 0)),
      totalPrice: Math.max(0, Math.round(Number(it.totalPrice) || 0)),
    })),
    subtotal: Math.max(0, Math.round(Number(data.subtotal) || 0)),
    taxAmount: Math.max(0, Math.round(Number(data.taxAmount) || 0)),
    serviceCharge: Math.max(0, Math.round(Number(data.serviceCharge) || 0)),
    discountAmount: Math.max(0, Math.round(Number(data.discountAmount) || 0)),
    grandTotal: Math.max(0, Math.round(Number(data.grandTotal) || 0)),
  };
}

export async function parseNaturalTextWithAI(params: {
  text: string;
  mode: 'group' | 'personal';
  memberNames?: string[];
  currentUserName?: string;
}): Promise<ParsedNaturalInput> {
  const today = new Date().toISOString().slice(0, 10);
  const res = await fetch('/api/ai/parse-input', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      mode: params.mode,
      memberNames: params.memberNames || [],
      currentUserName: params.currentUserName || '',
      today,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Không thể phân tích câu nhập lúc này.');
  }
  return data as ParsedNaturalInput;
}
