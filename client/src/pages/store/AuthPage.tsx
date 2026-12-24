import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../lib/api';
import { BrandLogo } from '../../components/common/BrandLogo';

function safeRedirect(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}

export function AuthPage() {
  const { user, isLoading, login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = safeRedirect(searchParams.get('redirect'));
  const switchAccount = searchParams.get('switch') === '1';

  const [mode, setMode] = useState<'login' | 'register'>(
    searchParams.get('mode') === 'register' ? 'register' : 'login'
  );
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Redirect already authenticated users away from /auth unless explicitly switching accounts
  useEffect(() => {
    if (isLoading || !user || switchAccount) return;
    if (user.role === 'ADMIN') {
      navigate(redirectTarget ?? '/admin', { replace: true });
    } else if (user.status === 'PENDING_APPROVAL') {
      const target = redirectTarget
        ? `/activate-account?redirect=${encodeURIComponent(redirectTarget)}`
        : '/activate-account';
      navigate(target, { replace: true });
    } else {
      navigate(redirectTarget ?? '/account/orders', { replace: true });
    }
  }, [isLoading, user, switchAccount, navigate, redirectTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(phone, password);
        if (loggedUser.status === 'PENDING_APPROVAL' && loggedUser.role !== 'ADMIN') {
          toast.info('يرجى تفعيل حسابك عبر تيليجرام أو واتساب لإتمام طلباتك');
          const target = redirectTarget
            ? `/activate-account?redirect=${encodeURIComponent(redirectTarget)}`
            : '/activate-account';
          navigate(target, { replace: true });
          return;
        }
        toast.success(`مرحباً بعودتك ${loggedUser.name}`);
        navigate(loggedUser.role === 'ADMIN' ? redirectTarget ?? '/admin' : redirectTarget ?? '/account/orders', {
          replace: true,
        });
      } else {
        await register(name, phone, password);
        toast.success('تم إنشاء حسابك! الخطوة الأخيرة: فعّل حسابك عبر تيليجرام أو واتساب');
        const target = redirectTarget
          ? `/activate-account?redirect=${encodeURIComponent(redirectTarget)}`
          : '/activate-account';
        navigate(target, { replace: true });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر إتمام العملية');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="surface-plinth rounded-[2rem] p-7 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo />
          <p className="text-sm text-ink-soft">
            {mode === 'login'
              ? 'سجّل الدخول برقم هاتفك لإتمام وطلب ومتابعة طلباتك'
              : 'أنشئ حساباً جديداً ثم فعّله خلال لحظات عبر تيليجرام أو واتساب'}
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-2xl bg-sand-light p-1 border border-olive/15">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`rounded-xl py-2 text-sm font-bold cursor-pointer ${
              mode === 'login' ? 'bg-olive text-sand-white shadow-sm' : 'text-olive-deep'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`rounded-xl py-2 text-sm font-bold cursor-pointer ${
              mode === 'register' ? 'bg-olive text-sand-white shadow-sm' : 'text-olive-deep'
            }`}
          >
            حساب جديد
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-olive-deep">الاسم الكامل</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: سالم علي"
                className="input-paradise"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-olive-deep">رقم الهاتف (يمني / سعودي / دولي)</label>
            <input
              required
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="77XXXXXXX / 05XXXXXXX"
              className="input-paradise text-right tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-olive-deep">كلمة المرور</label>
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-paradise"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl py-3.5 text-base btn-sun disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'جاري التحقق...' : mode === 'login' ? 'دخول' : 'إنشاء الحساب والمتابعة للتفعيل'}
          </button>
        </form>
      </div>
    </div>
  );
}
