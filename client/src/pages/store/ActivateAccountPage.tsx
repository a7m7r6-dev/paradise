import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Send,
  MessageCircle,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  ArrowLeft,
  LogOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch, type TelegramPairingCipherDTO } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { useCartStore } from '../../store/cartStore';

function buildWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (/^7[01378]\d{7}$/.test(digits)) return `967${digits}`;
  if (/^07[01378]\d{7}$/.test(digits)) return `967${digits.slice(1)}`;
  if (/^05\d{8}$/.test(digits)) return `966${digits.slice(1)}`;
  return digits;
}

function safeRedirect(raw: string | null, fallback: string): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}

export function ActivateAccountPage() {
  const { user, isLoading, isActiveUser, telegramEnabled, telegramBotUsername, refreshUser, setUser, logout } =
    useAuth();
  const { settings } = useSiteConfig();
  const cartCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const redirectTarget = safeRedirect(
    searchParams.get('redirect'),
    cartCount > 0 ? '/checkout' : '/account/orders'
  );

  const [pairing, setPairing] = useState<TelegramPairingCipherDTO | null>(null);
  const [loadingCipher, setLoadingCipher] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [waCode, setWaCode] = useState<string>(user?.whatsappVerificationCode ?? '');

  useEffect(() => {
    if (user?.whatsappVerificationCode) {
      setWaCode(user.whatsappVerificationCode);
    }
  }, [user?.whatsappVerificationCode]);

  // Redirect once activated
  useEffect(() => {
    if (!isLoading && user && isActiveUser) {
      toast.success('حسابك مفعّل وجاهز للتسوق وإتمام الطلبات!');
      navigate(redirectTarget, { replace: true });
    }
  }, [isLoading, user, isActiveUser, navigate, redirectTarget]);

  // Load initial Telegram pairing cipher + ensure WhatsApp code exists
  useEffect(() => {
    if (!user || isActiveUser) return;
    let cancelled = false;

    const loadCodes = async () => {
      setLoadingCipher(true);
      try {
        const res = await apiFetch<{ telegramPairing: TelegramPairingCipherDTO }>(
          '/api/auth/activation/cipher',
          { method: 'POST' }
        );
        if (!cancelled) setPairing(res.telegramPairing);
      } catch {
        // Ignore initial cipher fetch error; user can retry manually
      } finally {
        if (!cancelled) setLoadingCipher(false);
      }

      if (!user.whatsappVerificationCode) {
        try {
          const res = await apiFetch<{ whatsappVerificationCode: string }>(
            '/api/auth/activation/whatsapp-code',
            { method: 'POST', body: JSON.stringify({ regenerate: false }) }
          );
          if (!cancelled) setWaCode(res.whatsappVerificationCode);
        } catch {
          // ignore
        }
      }
    };

    void loadCodes();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isActiveUser]);

  // Background poll every 12 seconds to detect manual WhatsApp/Admin activation automatically
  useEffect(() => {
    if (!user || isActiveUser) return;
    const timer = window.setInterval(() => {
      void refreshUser().catch(() => undefined);
    }, 12_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isActiveUser]);

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`تم نسخ ${label}`);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      toast.error('تعذّر النسخ التلقائي، يمكنك النسخ يدوياً');
    }
  };

  const handleRegenerateCipher = async () => {
    setLoadingCipher(true);
    try {
      const res = await apiFetch<{ telegramPairing: TelegramPairingCipherDTO }>(
        '/api/auth/activation/cipher',
        { method: 'POST' }
      );
      setPairing(res.telegramPairing);
      toast.success('تم توليد شيفرة ربط جديدة صالحة لمدة 15 دقيقة');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذّر توليد الشيفرة');
    } finally {
      setLoadingCipher(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) return;
    setVerifying(true);
    try {
      const res = await apiFetch<{ user: typeof user }>('/api/auth/activation/verify', {
        method: 'POST',
        body: JSON.stringify({ code: otpCode.trim() }),
      });
      if (res.user) {
        setUser(res.user);
      } else {
        await refreshUser();
      }
      toast.success('تم تفعيل حسابك بنجاح عبر تيليجرام!');
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'كود التفعيل غير صحيح');
    } finally {
      setVerifying(false);
    }
  };

  const handleCheckStatusNow = async () => {
    setCheckingStatus(true);
    try {
      const fresh = await refreshUser();
      if (fresh && fresh.status === 'ACTIVE') {
        toast.success('تم تفعيل حسابك بنجاح!');
        navigate(redirectTarget, { replace: true });
      } else {
        toast.info('الحساب لا يزال بانتظار التفعيل — أرسل كود واتساب أو أكمل التحقق عبر تيليجرام');
      }
    } catch {
      toast.error('تعذّر التحقق من حالة الحساب الآن');
    } finally {
      setCheckingStatus(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-80 animate-pulse rounded-[2rem] bg-sand-light" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-olive-deep">يرجى تسجيل الدخول أولاً</h1>
        <p className="text-sm text-ink-soft">أنشئ حساباً أو سجّل الدخول لتفعيل حسابك وإتمام طلباتك.</p>
        <Link
          to={`/auth?redirect=${encodeURIComponent(`/activate-account?redirect=${redirectTarget}`)}`}
          className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm btn-sun"
        >
          تسجيل الدخول / حساب جديد
        </Link>
      </div>
    );
  }

  const storeWaRaw = settings.contactWhatsappDisplay || settings.contactPhone || '';
  const storeWaDigits = buildWhatsAppDigits(storeWaRaw);
  const waMessage =
    `مرحباً إدارة متجر ${settings.storeNameAr}،\n` +
    `أرغب بتوثيق وتفعيل حسابي:\n` +
    `الاسم: ${user.name}\n` +
    `رقم الهاتف المسجّل: ${user.phone}\n` +
    `كود التوثيق: ${waCode || '—'}`;
  const waLink =
    storeWaDigits && waCode
      ? `https://wa.me/${storeWaDigits}?text=${encodeURIComponent(waMessage)}`
      : null;

  const botUsername = pairing?.botUsername || telegramBotUsername;
  const botAvailable = (pairing?.telegramEnabled ?? telegramEnabled) && Boolean(botUsername);
  const botDeepLink =
    pairing?.deepLink ||
    (botAvailable && pairing?.cipher
      ? `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(pairing.cipher)}`
      : null);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12 sm:px-6 space-y-6">
      {/* Header Banner */}
      <div className="surface-plinth rounded-[2rem] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-200/80 border border-amber-500/40 px-3.5 py-1 text-xs font-bold text-amber-950">
            <AlertTriangle className="h-3.5 w-3.5" />
            حسابك بانتظار التفعيل
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">
            توثيق وتفعيل الحساب
          </h1>
          <p className="text-sm text-ink-soft leading-relaxed max-w-2xl">
            لحماية حسابات العملاء ومنع الطلبات الوهمية، اختر إحدى الطريقتين بالأسفل لتفعيل حسابك{' '}
            <strong dir="ltr" className="tabular-nums text-olive-deep">
              {user.phone}
            </strong>{' '}
            والبدء بإتمام طلباتك فوراً.
          </p>
        </div>

        <div className="shrink-0 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkingStatus}
            onClick={() => void handleCheckStatusNow()}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs btn-outline-olive cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checkingStatus ? 'animate-spin' : ''}`} />
            تحقق من التفعيل الآن
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await logout();
                toast.success('تم تسجيل الخروج');
                navigate('/auth', { replace: true });
              } catch (err) {
                toast.error(err instanceof ApiError ? err.message : 'تعذّر تسجيل الخروج حالياً');
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-rose-900 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            تسجيل الخروج
          </button>
        </div>
      </div>

      {/* Dual Activation Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Method 1: Automated Telegram Cipher -> OTP */}
        <section className="surface-glass rounded-[1.75rem] p-6 flex flex-col gap-5 border-2 border-olive/15">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-sm">
                <Send className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-olive-deep">الطريقة 1: عبر بوت تيليجرام</h2>
                <p className="text-xs font-semibold text-olive">تفعيل تلقائي فوري بدون SMS</p>
              </div>
            </div>
            <span className="rounded-full bg-olive text-sand-white px-2.5 py-0.5 text-[10px] font-bold">
              الأسرع
            </span>
          </div>

          <ol className="space-y-2 text-xs text-ink-soft leading-relaxed list-decimal list-inside">
            <li>انسخ شيفرة الربط بالأسفل أو اضغط زر فتح بوت تيليجرام مباشرةً.</li>
            <li>في البوت، اضغط زر <strong>مشاركة رقم هاتفي</strong> للتحقق من ملكية الرقم.</li>
            <li>سيرسل لك البوت فوراً <strong>كود تفعيل من 6 أرقام</strong> — أدخله هنا.</li>
          </ol>

          <div className="rounded-2xl bg-sand-white border border-olive/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-ink-soft">
              <span>شيفرة الربط المؤقتة (15 دقيقة)</span>
              <button
                type="button"
                disabled={loadingCipher}
                onClick={() => void handleRegenerateCipher()}
                className="inline-flex items-center gap-1 font-bold text-olive hover:text-olive-deep cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${loadingCipher ? 'animate-spin' : ''}`} />
                تجديد الشيفرة
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span
                dir="ltr"
                className="font-latin text-xl font-bold tracking-wider text-olive-deep tabular-nums select-all"
              >
                {pairing?.cipher || (loadingCipher ? '...' : '—')}
              </span>
              {pairing?.cipher && (
                <button
                  type="button"
                  onClick={() => void copyText('cipher', pairing.cipher, 'شيفرة الربط')}
                  className="inline-flex items-center gap-1 rounded-lg bg-sand-light px-3 py-1.5 text-xs font-bold text-olive-deep border border-olive/20 hover:bg-sun cursor-pointer"
                >
                  {copiedKey === 'cipher' ? <Check className="h-3.5 w-3.5 text-olive" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'cipher' ? 'تم' : 'نسخ'}
                </button>
              )}
            </div>
          </div>

          {botAvailable && botDeepLink ? (
            <a
              href={botDeepLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold bg-sky-600 text-white hover:bg-sky-700 shadow-sm"
            >
              <Send className="h-4 w-4" />
              فتح بوت @{botUsername} وإرسال الشيفرة
            </a>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-300/70 px-3.5 py-2.5 text-xs text-amber-950">
              بوت تيليجرام غير مفعّل من إعدادات الخادم حالياً. يمكنك استخدام <strong>طريقة واتساب</strong> المجاورة لتفعيل حسابك فوراً من الإدارة.
            </div>
          )}

          <form onSubmit={handleVerifyOtp} className="mt-auto pt-3 border-t border-olive/15 space-y-3">
            <label className="flex items-center gap-1.5 text-xs font-bold text-olive-deep">
              <KeyRound className="h-4 w-4 text-olive" />
              أدخل كود التفعيل (6 أرقام) المستلم من البوت:
            </label>
            <div className="flex gap-2">
              <input
                dir="ltr"
                inputMode="numeric"
                maxLength={10}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="input-paradise text-center font-latin text-lg font-bold tracking-[0.25em] tabular-nums"
              />
              <button
                type="submit"
                disabled={verifying || !otpCode.trim()}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm btn-sun cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {verifying ? 'جاري التحقق...' : 'تفعيل'}
              </button>
            </div>
          </form>
        </section>

        {/* Method 2: WhatsApp Code -> Manual Admin Verification */}
        <section className="surface-glass rounded-[1.75rem] p-6 flex flex-col gap-5 border-2 border-emerald-600/20">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <MessageCircle className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-olive-deep">الطريقة 2: عبر واتساب المتجر</h2>
                <p className="text-xs font-semibold text-emerald-800">مطابقة يدوية سريعة من الإدارة</p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 px-2.5 py-0.5 text-[10px] font-bold">
              موثّق يدوياً
            </span>
          </div>

          <ol className="space-y-2 text-xs text-ink-soft leading-relaxed list-decimal list-inside">
            <li>
              تأكد من إرسال الرسالة من <strong>نفس رقم واتساب المسجّل</strong> ({' '}
              <span dir="ltr" className="font-bold tabular-nums text-olive-deep">
                {user.phone}
              </span>{' '}
              ).
            </li>
            <li>اضغط زر واتساب بالأسفل لإرسال رسالة جاهزة تحتوي على اسمك ورقمك وكود التوثيق.</li>
            <li>تطابق الإدارة الرقم المرسِل مع الكود وتفعّل حسابك (تتحدث هذه الصفحة تلقائياً).</li>
          </ol>

          <div className="rounded-2xl bg-sand-white border border-emerald-600/25 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-ink-soft">
              <span>كود توثيق واتساب الخاص بك</span>
              <span className="font-semibold text-emerald-800">مرتبط برقمك المسجّل</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span
                dir="ltr"
                className="font-latin text-2xl font-bold tracking-wider text-emerald-900 tabular-nums select-all"
              >
                {waCode || '—'}
              </span>
              {waCode && (
                <button
                  type="button"
                  onClick={() => void copyText('wa', waCode, 'كود توثيق واتساب')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 border border-emerald-300 hover:bg-emerald-100 cursor-pointer"
                >
                  {copiedKey === 'wa' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'wa' ? 'تم' : 'نسخ'}
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-sand-white/80 border border-olive/10 p-3.5 text-xs text-ink-soft space-y-1">
            <div className="font-bold text-olive-deep">نص الرسالة الجاهزة:</div>
            <pre className="whitespace-pre-wrap font-sans leading-relaxed text-[11px]">{waMessage}</pre>
          </div>

          <div className="mt-auto space-y-2.5">
            {waLink ? (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
              >
                <MessageCircle className="h-4 w-4" />
                إرسال كود التوثيق عبر واتساب
              </a>
            ) : (
              <div className="rounded-xl bg-amber-50 border border-amber-300/70 px-3.5 py-2.5 text-xs text-amber-950">
                لم يُضف رقم واتساب المتجر بعد في إعدادات الموقع — يمكنك نسخ الكود ومشاركته مع إدارة المتجر.
              </div>
            )}

            <button
              type="button"
              onClick={() => void copyText('waMsg', waMessage, 'رسالة التوثيق الكاملة')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs btn-outline-olive cursor-pointer"
            >
              {copiedKey === 'waMsg' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'waMsg' ? 'تم نسخ الرسالة' : 'نسخ نص الرسالة الكامل'}
            </button>
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sand-card/80 border border-olive/10 px-5 py-3.5 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-olive" />
          يتم فحص حالة التفعيل تلقائياً كل 12 ثانية — ستنتقل مباشرةً بمجرد تفعيل حسابك.
        </span>
        <Link to="/products" className="inline-flex items-center gap-1 font-bold text-olive hover:text-olive-deep">
          متابعة تصفح المنتجات
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
