import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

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
        'Chưa cấu hình khóa Gemini AI trên máy chủ. Hãy kiểm tra mục Settings > Secrets để kích hoạt tính năng AI.',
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
      message: 'Khóa Gemini AI không hợp lệ. Vui lòng kiểm tra trong mục Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: 'Không thể xử lý yêu cầu AI lúc này. Vui lòng thử lại.',
  };
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '12mb' }));

  // Allow native Android app & cross-origin preview clients to call /api/*
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY) });
  });

  // =========================================================================
  // POST /api/ai/scan-bill — Gemini Vision Receipt OCR & Item Extraction
  // =========================================================================
  app.post('/api/ai/scan-bill', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string' || imageBase64.length < 32) {
        res.status(400).json({ error: 'Vui lòng chọn hoặc chụp một ảnh hóa đơn hợp lệ.' });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
      const safeMime =
        typeof mimeType === 'string' && allowedMimes.includes(mimeType.toLowerCase())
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
            .map((item: Record<string, unknown>) => {
              const qty = Math.max(1, Number(item.quantity) || 1);
              const total = Math.max(0, Math.round(Number(item.totalPrice) || 0));
              const unit = Math.max(0, Math.round(Number(item.unitPrice) || (qty > 0 ? total / qty : total)));
              return {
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

      res.json({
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
  });

  // =========================================================================
  // POST /api/ai/parse-input — Natural Vietnamese Voice/Text Quick Entry
  // =========================================================================
  app.post('/api/ai/parse-input', async (req, res) => {
    try {
      const { text, mode, memberNames, currentUserName, today, todayIso } = req.body as {
        text?: string;
        mode?: 'group' | 'personal';
        memberNames?: string[];
        currentUserName?: string;
        today?: string;
        todayIso?: string;
      };

      const cleanText = typeof text === 'string' ? text.trim().slice(0, 500) : '';
      if (cleanText.length < 2) {
        res.status(400).json({ error: 'Vui lòng nhập hoặc đọc câu mô tả khoản chi/nợ.' });
        return;
      }

      const rawToday = typeof today === 'string' ? today : typeof todayIso === 'string' ? todayIso : '';
      const safeToday =
        /^\d{4}-\d{2}-\d{2}$/.test(rawToday)
          ? rawToday
          : new Date().toISOString().slice(0, 10);
      const safeMembers = Array.isArray(memberNames)
        ? memberNames.map((n) => String(n).trim().slice(0, 80)).filter(Boolean).slice(0, 50)
        : [];
      const safeUser = typeof currentUserName === 'string' ? currentUserName.trim().slice(0, 80) : '';
      const targetMode = mode === 'personal' ? 'personal' : 'group';

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Bạn là bộ phân tích câu tiếng Việt cho ứng dụng chia tiền nhóm & sổ nợ ChiaNhanh. ' +
          `Ngày hiện tại là ${safeToday}. ` +
          'Quy đổi mọi số tiền tiếng Việt sang VND nguyên: ví dụ 185k -> 185000, 1tr2 / 1.2tr / 1 triệu 2 -> 1200000, 50 nghìn -> 50000, 2 xị -> 200000, 1 củ -> 1000000. ' +
          'Hiểu các mốc ngày tương đối ("hôm qua", "ngày mai", "thứ 6", "cuối tuần", "tuần sau", "đầu tháng sau") thành YYYY-MM-DD dựa trên ngày hiện tại. ' +
          'Nếu câu nói có nhắc tên thành viên gần đúng với danh sách nhóm, hãy chuẩn hóa khớp đúng tên trong danh sách thành viên. ' +
          'Nếu người dùng nói "trừ Lan" hoặc "không tính Nam", đưa tên đó vào excludedNames và không đưa vào participantNames. ' +
          'Nếu người dùng nói "mình trả" hoặc "tôi trả", dùng tên người dùng hiện tại làm paidByName.',
        input:
          `Chế độ hiện tại: ${targetMode === 'group' ? 'Khoản chi nhóm' : 'Sổ nợ cá nhân'}.\n` +
          `Người dùng hiện tại: ${safeUser || '(không rõ)'}.\n` +
          `Danh sách thành viên nhóm: ${safeMembers.length > 0 ? safeMembers.join(', ') : '(không có)'}.\n` +
          `Câu nhập của người dùng: "${cleanText}"\n` +
          'Hãy phân tích và trả về JSON có cấu trúc chính xác.',
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              intent: {
                type: 'string',
                enum: ['group_expense', 'personal_debt'],
                description: 'Phân loại là khoản chi nhóm hay ghi sổ nợ cá nhân',
              },
              title: {
                type: 'string',
                description: 'Tên khoản chi hoặc lý do nợ ngắn gọn, tự nhiên (VD: Ăn lẩu, Trà sữa, Cho mượn tiền nhà)',
              },
              amount: {
                type: 'number',
                description: 'Số tiền tính bằng VND (số nguyên dương)',
              },
              category: {
                type: 'string',
                enum: ['an_uong', 'di_chuyen', 'luu_tru', 'vui_choi', 'mua_sam', 'khac'],
              },
              paidByName: {
                type: 'string',
                description: 'Tên người đã trả tiền (để rỗng nếu không nhắc)',
              },
              participantNames: {
                type: 'array',
                items: { type: 'string' },
                description: 'Danh sách tên người tham gia chia (để rỗng nếu chia tất cả mọi người)',
              },
              excludedNames: {
                type: 'array',
                items: { type: 'string' },
                description: 'Danh sách tên người bị loại trừ không tham gia chia',
              },
              personName: {
                type: 'string',
                description: 'Tên người trong sổ nợ cá nhân (nếu là personal_debt)',
              },
              debtDirection: {
                type: 'string',
                enum: ['they_owe_me', 'i_owe_them'],
                description: 'they_owe_me nếu họ nợ mình / mình cho vay; i_owe_them nếu mình nợ họ / mình vay',
              },
              debtEntryType: {
                type: 'string',
                enum: ['add', 'subtract'],
                description: 'add nếu ghi thêm nợ, subtract nếu họ/mình vừa trả bớt nợ',
              },
              entryDate: {
                type: 'string',
                description: 'Ngày phát sinh YYYY-MM-DD',
              },
              dueDate: {
                type: 'string',
                description: 'Ngày hẹn trả YYYY-MM-DD nếu có nhắc, để rỗng nếu không có',
              },
              note: {
                type: 'string',
                description: 'Ghi chú ngắn bổ sung nếu có',
              },
              summary: {
                type: 'string',
                description: 'Câu tóm tắt 1 dòng để người dùng xác nhận lại',
              },
            },
            required: [
              'intent',
              'title',
              'amount',
              'category',
              'paidByName',
              'participantNames',
              'excludedNames',
              'personName',
              'debtDirection',
              'debtEntryType',
              'entryDate',
              'dueDate',
              'note',
              'summary',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Không thể phân tích câu nhập này. Hãy thử nói rõ số tiền và nội dung.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const validCategories = ['an_uong', 'di_chuyen', 'luu_tru', 'vui_choi', 'mua_sam', 'khac'];

      const debtDirection = parsed.debtDirection === 'i_owe_them' ? 'i_owe_them' : 'they_owe_me';
      const debtEntryType = parsed.debtEntryType === 'subtract' ? 'subtract' : 'add';

      res.json({
        intent: parsed.intent === 'personal_debt' ? 'personal_debt' : 'group_expense',
        title: String(parsed.title || cleanText).trim().slice(0, 120),
        amount: Math.max(0, Math.round(Number(parsed.amount) || 0)),
        category: validCategories.includes(parsed.category) ? parsed.category : 'an_uong',
        paidByName: String(parsed.paidByName || '').trim().slice(0, 80),
        participantNames: Array.isArray(parsed.participantNames)
          ? parsed.participantNames.map((s: unknown) => String(s).trim().slice(0, 80)).filter(Boolean)
          : [],
        excludedNames: Array.isArray(parsed.excludedNames)
          ? parsed.excludedNames.map((s: unknown) => String(s).trim().slice(0, 80)).filter(Boolean)
          : [],
        personName: String(parsed.personName || '').trim().slice(0, 80),
        debtDirection,
        direction: debtDirection,
        debtEntryType,
        entryType: debtEntryType,
        entryDate:
          typeof parsed.entryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.entryDate)
            ? parsed.entryDate
            : safeToday,
        dueDate:
          typeof parsed.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dueDate)
            ? parsed.dueDate
            : '',
        note: String(parsed.note || '').trim().slice(0, 200),
        summary: String(parsed.summary || '').trim().slice(0, 220),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // =========================================================================
  // POST /api/ai/assistant — Unified ChiaAI Assistant (Q&A + Actions)
  // =========================================================================
  app.post('/api/ai/assistant', async (req, res) => {
    const { default: assistantHandler } = await import('./api/ai/assistant.ts');
    await assistantHandler(req, res);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChiaNhanh server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ChiaNhanh server:', err);
  process.exit(1);
});
