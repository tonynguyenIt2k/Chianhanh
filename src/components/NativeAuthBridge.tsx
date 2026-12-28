import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { CuteBrandMark } from './CuteBrandMark';

export function NativeAuthBridge() {
  const [status, setStatus] = useState<'idle' | 'signing_in' | 'done' | 'error'>('idle');
  const [errorText, setErrorText] = useState('');
  const [callbackUrl, setCallbackUrl] = useState('');

  const handleGoogleSignIn = async () => {
    setStatus('signing_in');
    setErrorText('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken || '';
      const accessToken = cred?.accessToken || '';

      if (!idToken && !accessToken) {
        throw new Error('Không nhận được mã xác thực từ Google.');
      }

      const params = new URLSearchParams();
      if (idToken) params.set('id_token', idToken);
      if (accessToken) params.set('access_token', accessToken);

      const target = `chianhanh://auth-callback#${params.toString()}`;
      setCallbackUrl(target);
      setStatus('done');
      window.location.href = target;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập chưa hoàn tất.';
      if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setErrorText(
          `Tên miền "${host}" chưa có trong Firebase Authorized domains. Hãy thêm vào Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (msg.includes('popup-closed-by-user')) {
        setErrorText('Bạn đã đóng cửa sổ chọn tài khoản Google. Hãy thử bấm lại.');
      } else {
        setErrorText('Chưa thể hoàn tất đăng nhập Google. Vui lòng thử lại.');
      }
      setStatus('error');
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-5 bg-[#FFF9F5] dark:bg-[#16121C]">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#201A29] border border-rose-100 dark:border-[#342942] shadow-2xl p-6 text-center space-y-5">
        <div className="flex justify-center">
          <CuteBrandMark size="lg" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-display font-extrabold text-[#2D2235] dark:text-[#FFF8FB]">
            Đăng nhập ChiaNhanh
          </h1>
          <p className="text-sm text-[#7D6B8B] dark:text-[#B4A3C8]">
            Xác thực tài khoản Google an toàn rồi tự động quay lại ứng dụng ChiaNhanh.
          </p>
        </div>

        {status === 'done' ? (
          <div className="space-y-4 pt-1">
            <div className="rounded-2xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200/70 dark:border-teal-500/30 p-3.5 text-teal-700 dark:text-teal-300 text-sm font-semibold flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Xác thực thành công! Đang mở lại app...</span>
            </div>
            <a
              href={callbackUrl}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-sm font-display font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>Quay lại ứng dụng ChiaNhanh</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {errorText && (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-200 text-left leading-relaxed">
                {errorText}
              </div>
            )}
            <button
              type="button"
              disabled={status === 'signing_in'}
              onClick={handleGoogleSignIn}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 active:scale-[0.98] text-white text-sm font-display font-bold inline-flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60"
            >
              {status === 'signing_in' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang mở tài khoản Google...</span>
                </>
              ) : (
                <span>Chọn tài khoản Google</span>
              )}
            </button>
            <p className="text-[11px] text-[#9A89A8] dark:text-[#8E7EA3] inline-flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <span>Phiên đăng nhập được lưu trực tiếp trong ứng dụng</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
