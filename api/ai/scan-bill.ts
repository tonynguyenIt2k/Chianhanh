import { GoogleGenAI } from '@google/genai';

interface VercelLikeRequest {
  method?: string;
  body?: unknown;
}

interface VercelLikeResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
  end: () => void;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === 'GEMINI_API_KEY_MISSING') {
    return {
      status: 503,
      message:
        'Máy chủ chưa cấu hình GEMINI_API_KEY. Hãy thêm biến môi trường GEMINI_API_KEY trên Vercel để bật quét hóa đơn AI.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Hệ thống AI đang tạm đạt giới hạn lượt dùng. Vui lòng thử lại sau ít phút.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Khóa GEMINI_API_KEY không hợp lệ. Vui lòng kiểm tra lại trên máy chủ.',
    };
  }
  return {
    status: 500,
    message: 'Không thể đọc hóa đơn bằng AI lúc này. Vui lòng thử lại.',
  };
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  return {};
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = parseBody(req.body);
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg';

    if (imageBase64.length < 32) {
      res.status(400).json({ error: 'Vui lòng chọn hoặc chụp một ảnh hóa đơn hợp lệ.' });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    const safeMime = allowedMimes.includes(mimeType.toLowerCase())
      ? mimeType.toLowerCase()
      : 'image/jpeg';

    const ai = getGeminiClient();
    const today = new Date().toISOString().slice(0, 10);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'Bạn là chuyên gia đọc hóa đơn Việt Nam (quán ăn, cà phê, siêu thị, karaoke, khách sạn). ' +
        'Hãy trích xuất chính xác từng món hàng, số lượng, thành tiền (đơn vị VND số nguyên, ví dụ 45000 không phải 45), ' +
        'thuế VAT, phí phục vụ, giảm giá/khuyến mãi (số dương đại diện số tiền được giảm), và tổng cộng. ' +
        'Nếu hóa đơn ghi giá kiểu 45k hoặc 45.000 hoặc 45,000 thì quy đổi thành 45000. ' +
        'Nếu không thấy ngày trên hóa đơn thì dùng ngày hôm nay: ' +
        today +
        '.',
      input: [
        {
          type: 'image',
          mime_type: safeMime,
          data: cleanBase64,
        },
        {
          type: 'text',
          text:
            'Đọc toàn bộ hóa đơn trong ảnh và trả về JSON chính xác gồm tên quán/tiêu đề, danh mục, ngày, ' +
            'danh sách từng món (name, quantity, unitPrice, totalPrice), subtotal, taxAmount, serviceCharge, discountAmount, grandTotal.',
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            merchantName: {
              type: 'string',
              description: 'Tên quán ăn / cửa hàng / tiêu đề ngắn gọn của hóa đơn',
            },
            expenseDate: {
              type: 'string',
              description: 'Ngày trên hóa đơn theo định dạng YYYY-MM-DD',
            },
            category: {
              type: 'string',
              enum: ['an_uong', 'di_chuyen', 'luu_tru', 'vui_choi', 'mua_sam', 'khac'],
              description: 'Danh mục chi tiêu phù hợp nhất',
            },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', description: 'Tên món hoặc mặt hàng' },
                  quantity: { type: 'number', description: 'Số lượng (>= 1)' },
                  unitPrice: { type: 'number', description: 'Đơn giá VND (số nguyên)' },
                  totalPrice: { type: 'number', description: 'Thành tiền dòng này theo VND (số nguyên)' },
                },
                required: ['name', 'quantity', 'unitPrice', 'totalPrice'],
              },
            },
            subtotal: { type: 'number', description: 'Tổng tiền hàng trước thuế/giảm giá (VND)' },
            taxAmount: { type: 'number', description: 'Thuế VAT nếu có (VND, 0 nếu không có)' },
            serviceCharge: { type: 'number', description: 'Phí phục vụ/tip nếu có (VND, 0 nếu không có)' },
            discountAmount: {
              type: 'number',
              description: 'Số tiền giảm giá/voucher nếu có (số dương VND, 0 nếu không có)',
            },
            grandTotal: { type: 'number', description: 'Tổng tiền thanh toán cuối cùng (VND)' },
          },
          required: [
            'merchantName',
            'expenseDate',
            'category',
            'items',
            'subtotal',
            'taxAmount',
            'serviceCharge',
            'discountAmount',
            'grandTotal',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'AI không đọc được nội dung hóa đơn. Hãy thử ảnh rõ nét hơn.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const validCategories = ['an_uong', 'di_chuyen', 'luu_tru', 'vui_choi', 'mua_sam', 'khac'];
    const items = Array.isArray(parsed.items)
      ? parsed.items
          .slice(0, 60)
          .map((item: Record<string, unknown>, idx: number) => {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const total = Math.max(0, Math.round(Number(item.totalPrice) || 0));
            const unit = Math.max(0, Math.round(Number(item.unitPrice) || (qty > 0 ? total / qty : total)));
            return {
              id: `item_${idx + 1}`,
              name: String(item.name || 'Món không tên').trim().slice(0, 100),
              quantity: qty,
              unitPrice: unit,
              totalPrice: total > 0 ? total : Math.round(unit * qty),
            };
          })
          .filter((it: { totalPrice: number }) => it.totalPrice > 0)
      : [];

    const subtotal =
      Math.max(0, Math.round(Number(parsed.subtotal) || 0)) ||
      items.reduce((sum: number, it: { totalPrice: number }) => sum + it.totalPrice, 0);
    const taxAmount = Math.max(0, Math.round(Number(parsed.taxAmount) || 0));
    const serviceCharge = Math.max(0, Math.round(Number(parsed.serviceCharge) || 0));
    const discountAmount = Math.max(0, Math.round(Number(parsed.discountAmount) || 0));
    const computedTotal = Math.max(0, subtotal + taxAmount + serviceCharge - discountAmount);
    const grandTotal = Math.max(0, Math.round(Number(parsed.grandTotal) || 0)) || computedTotal;
    const merchantName = String(parsed.merchantName || 'Hóa đơn quét AI').trim().slice(0, 120);
    const expenseDate =
      typeof parsed.expenseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.expenseDate)
        ? parsed.expenseDate
        : today;

    res.status(200).json({
      merchantName,
      merchant: merchantName,
      expenseDate,
      date: expenseDate,
      category: validCategories.includes(parsed.category) ? parsed.category : 'an_uong',
      items,
      subtotal,
      taxAmount,
      serviceCharge,
      discountAmount,
      grandTotal,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
}
