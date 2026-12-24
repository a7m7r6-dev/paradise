# متجر بارادايس | Paradise Store

متجر إلكتروني عربي (`RTL`) بتصميم `3D` عصري وهوية لونية قائمة على قاعدة **60 / 30 / 10**:
- الأساسي (60%): `#D8C3A0` (رملي دافئ)
- الثانوي (30%): `#5B5E3C` (زيتوني داكن)
- الملفت للنظر (10%): `#FFD21F` (ذهبي مشرق)

## التقنيات المستخدمة
- **الواجهة (`client/`):** React 19 + Vite + TypeScript + Tailwind CSS v4 + Three.js / React Three Fiber + Framer Motion + TanStack Query + Zustand
- **الخادم (`server/`):** Node.js + Express + TypeScript + Prisma ORM + PostgreSQL + Cloudinary
- **المشترك (`shared/`):** Zod schemas + تحويل العملات (`YER -> SAR`) + تطبيع أرقام الهواتف + آلة حالات الطلب

## التشغيل المحلي (Development)
1. انسخ ملف البيئة:
   ```bash
   cp .env.example .env
   ln -sf ../.env server/.env
   ```
2. شغّل قاعدة بيانات PostgreSQL عبر Docker:
   ```bash
   npm run db:up
   ```
3. ثبّت الحزم، ادفع مخطط Prisma، وأضف البيانات الأولية:
   ```bash
   npm install
   npm run build -w shared
   npm run db:push
   npm run db:seed
   ```
4. شغّل المشروع كاملاً:
   ```bash
   npm run dev
   ```
   - المتجر: `http://localhost:5173`
   - لوحة الإدارة: `http://localhost:5173/admin`
   - بيانات دخول الأدمن الافتراضية من `.env`:
     - رقم الهاتف: `ADMIN_SEED_PHONE` (افتراضياً `+967770000000` أو `770000000`)
     - كلمة المرور: `ADMIN_SEED_PASSWORD` (افتراضياً `ChangeMe123!` — **غيّرها فوراً في الإنتاج**)

## نظام تفعيل الحسابات (إلزامي قبل إتمام الطلبات)
لا يُسمح بإتمام الطلبات أو تتبعها أو إعادة رفع الإيصالات إلا للمستخدمين المسجّلين **والمفعّلين** (`status = ACTIVE`). تُنشأ جميع الحسابات الجديدة بحالة `PENDING_APPROVAL` وتُفعَّل بإحدى طريقتين:
1. **بوت تيليجرام التلقائي (`TELEGRAM`):** يحصل العميل في صفحة `/activate-account` على شيفرة ربط مؤقتة (`PRD-XXXX-XXXX` صالحة 15 دقيقة)، يرسلها للبوت، ويشارك جهة اتصاله الأصلية (`request_contact: true`)، فيتحقق الخادم من ملكية الجهة ومطابقة الرقم ويرسل كود `OTP` من 6 أرقام لتفعيل الحساب فورياً.
2. **التوثيق اليدوي عبر واتساب (`WHATSAPP`):** يُولَّد لكل عميل كود فريد (`WA-XXXXXX`) مع زر رسالة واتساب جاهزة إلى رقم `contactWhatsappDisplay` المحدّد في إعدادات المتجر. يطابق الأدمن رقم المرسل والكود في `/admin/customers?segment=PENDING` ويضغط **توثيق واتساب**.
3. **تحكم إداري مباشر (`ADMIN` / `SUSPENDED`):** إمكانية التفعيل الإداري أو الإيقاف الفوري لأي حساب من لوحة الإدارة.

### متغيرات تيليجرام الاختيارية (`.env`)
- `TELEGRAM_MODE`: `disabled` (افتراضي)، `polling` (مناسب للتطوير المحلي أو VPS)، أو `webhook` (موصى به للإنتاج مع HTTPS).
- `TELEGRAM_BOT_TOKEN`: توكن البوت من `@BotFather`.
- `TELEGRAM_BOT_USERNAME`: اسم مستخدم البوت بدون `@`.
- `TELEGRAM_WEBHOOK_SECRET`: سر التحقق من ترويسة `X-Telegram-Bot-Api-Secret-Token` عند استخدام وضع `webhook`.
  - مسار الـ Webhook في الخادم: `POST /api/auth/telegram/webhook`.

## النشر في الإنتاج (Vercel + Backend + PostgreSQL + Cloudinary)
1. **قاعدة البيانات:** أنشئ قاعدة PostgreSQL سحابية (مثل Neon أو Supabase أو Railway) وضع الرابط في `DATABASE_URL`.
2. **التخزين (`Cloudinary`):** أضف `CLOUDINARY_CLOUD_NAME` و`CLOUDINARY_API_KEY` و`CLOUDINARY_API_SECRET` واضبط `STORAGE_DRIVER=cloudinary` (في الإنتاج يُمنع التخزين المحلي تماماً وتُحفظ إيصالات الدفع كملفات `authenticated` خاصة لا يراها إلا الأدمن).
3. **الخادم (`server/`):** انشره على Render أو Railway أو VPS:
   - Build Command: `npm install && npm run build -w shared && npm run build -w server && npm run db:migrate:deploy -w server`
   - Start Command: `npm run start -w server`
   - المتغيرات المطلوبة: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN=https://your-store.vercel.app`, `COOKIE_SAMESITE=none`, `COOKIE_SECURE=true`, `STORAGE_DRIVER=cloudinary`, ومفاتيح Cloudinary، ومتغيرات تيليجرام إن كان مفعّلاً.
   - ملاحظة: استخدم `npm run db:migrate:deploy -w server` بدلاً من `db:push` في الإنتاج لتطبيق الهجرات الموثقة بأمان.
4. **الواجهة (`client/`) على Vercel:**
   - اختر **Root Directory** ليكون `client` (أو أنشئ مشروع Vercel يشير لمجلد `client`).
   - Framework Preset: `Vite`
   - Build Command: `cd .. && npm install && npm run build -w shared && npm run build -w client`
   - Output Directory: `dist`
   - **موصى به بشدة (لتفادي حجب كوكيز الطرف الثالث في Safari/Brave):** أضف قاعدة Rewrite داخل `client/vercel.json` قبل قاعدة SPA لتوجيه `/api/:path*` إلى رابط الخادم الخلفي، مع ترك `VITE_API_URL` فارغاً:
     ```json
     {
       "rewrites": [
         { "source": "/api/:path*", "destination": "https://your-backend-domain.com/api/:path*" },
         { "source": "/(.*)", "destination": "/index.html" }
       ]
     }
     ```
   - البديل (نطاقات مختلفة): اضبط `VITE_API_URL=https://your-backend-domain.com` مع `COOKIE_SAMESITE=none` و`COOKIE_SECURE=true`.

## الاختبارات والتحقق
```bash
npm run typecheck
npm run test
npm run build
```

