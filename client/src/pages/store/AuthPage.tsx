import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../lib/api';
import { BrandLogo } from '../../components/common/BrandLogo';

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login(phone, password)
          : await register(name, phone, password);
      toast.success(mode === 'login' ? `مرحباً بعودتك ${user.name}` : 'تم إنشاء حسابك بنجاح');
      navigate(user.role === 'ADMIN' ? '/admin' : '/account/orders');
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
              ? 'سجّل الدخول برقم هاتفك لمتابعة طلباتك بسهولة'
              : 'أنشئ حساباً جديداً لتتبع جميع طلباتك في مكان واحد'}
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
            {submitting ? 'جاري التحقق...' : mode === 'login' ? 'دخول' : 'إنشاء الحساب'}
          </button>
        </form>
      </div>
    </div>
  );
}
