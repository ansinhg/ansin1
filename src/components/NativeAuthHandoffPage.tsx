import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import {
  ShieldCheck,
  ExternalLink,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Smartphone,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { NATIVE_AUTH_CALLBACK_BASE } from '../utils/nativeAuthBridge';
import { copyToClipboard } from '../utils/timeFormat';

interface NativeAuthHandoffPageProps {
  nativeAuthState: string;
}

export const NativeAuthHandoffPage: React.FC<NativeAuthHandoffPageProps> = ({
  nativeAuthState,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleBrowserGoogleAuth = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(res);
      const idToken = cred?.idToken || '';
      const accessToken = cred?.accessToken || '';

      if (!idToken && !accessToken) {
        setErrorMsg(
          'Googleの認証トークンを取得できませんでした。もう一度ボタンを押してアカウントを選択してください。'
        );
        return;
      }

      const params = new URLSearchParams();
      params.set('state', nativeAuthState);
      if (idToken) params.set('idToken', idToken);
      if (accessToken) params.set('accessToken', accessToken);

      const callbackUrl = `${NATIVE_AUTH_CALLBACK_BASE}#${params.toString()}`;
      setSignedInEmail(res.user?.email || res.user?.displayName || null);
      setDeepLink(callbackUrl);

      // 自動的にネイティブアプリへ遷移を試行（ブロック時は画面上のボタンから復帰可能）
      window.location.href = callbackUrl;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'ポップアップがブロックされました。ブラウザの設定でポップアップを許可して再実行してください。'
        );
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setErrorMsg('Google認証が途中でキャンセルされました。もう一度お試しください。');
      } else {
        setErrorMsg(
          `Google認証に失敗しました${code ? `（${code}）` : ''}。通信環境をご確認のうえ再試行してください。`
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyDeepLink = async () => {
    if (!deepLink) return;
    const ok = await copyToClipboard(deepLink);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-600/20 text-blue-400 flex items-center justify-center border border-blue-500/30 shrink-0">
            <Smartphone className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-blue-400 uppercase tracking-wider">
              A.hg.log Native Auth Bridge
            </div>
            <h1 className="text-lg font-bold text-white">
              アプリ連携用 Google認証
            </h1>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          アプリ本体から起動された標準ブラウザでGoogleアカウント認証を行います。下のボタンを押してGoogleアカウントでログインすると、自動的に「A.hg.log」アプリへ戻って管理者認証が完了します。
        </p>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {!deepLink ? (
          <button
            type="button"
            onClick={handleBrowserGoogleAuth}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold rounded-xl transition-all shadow-md cursor-pointer text-sm"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Google認証画面を開いています...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Googleアカウントで認証する</span>
              </>
            )}
          </button>
        ) : (
          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 space-y-1.5">
              <div className="flex items-center gap-1.5 text-emerald-300 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Google認証が完了しました</span>
              </div>
              {signedInEmail && (
                <div className="text-xs text-white font-mono break-all">
                  {signedInEmail}
                </div>
              )}
              <p className="text-[11px] text-emerald-100/90 leading-relaxed">
                自動でアプリに切り替わらない場合は、下の青いボタンを押してアプリに戻ってください。
              </p>
            </div>

            <a
              href={deepLink}
              className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-md text-sm text-center"
            >
              <ExternalLink className="w-4 h-4" />
              <span>A.hg.log アプリに戻ってログイン完了</span>
            </a>

            <button
              type="button"
              onClick={handleCopyDeepLink}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-700 hover:bg-slate-600 text-slate-100 font-semibold rounded-xl transition-colors text-xs cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>連携リンクをコピーしました（アプリ側で貼り付け可能）</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>開けない場合：連携リンクをコピー</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleBrowserGoogleAuth}
              disabled={isLoading}
              className="w-full py-2 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              別のGoogleアカウントでやり直す
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
