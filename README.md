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

## النشر في الإنتاج (Vercel + Backend + PostgreSQL + Cloudinary)
1. **قاعدة البيانات:** أنشئ قاعدة PostgreSQL سحابية (مثل Neon أو Supabase أو Railway) وضع الرابط في `DATABASE_URL`.
2. **التخزين (`Cloudinary`):** أضف `CLOUDINARY_CLOUD_NAME` و`CLOUDINARY_API_KEY` و`CLOUDINARY_API_SECRET` واضبط `STORAGE_DRIVER=cloudinary` (في الإنتاج يُمنع التخزين المحلي تماماً وتُحفظ إيصالات الدفع كملفات `authenticated` خاصة لا يراها إلا الأدمن).
3. **الخادم (`server/`):** انشره على Render أو Railway أو VPS:
   - Build Command: `npm install && npm run build -w shared && npm run build -w server && npm run db:push -w server`
   - Start Command: `npm run start -w server`
   - المتغيرات المطلوبة: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN=https://your-store.vercel.app`, `COOKIE_SAMESITE=none`, `COOKIE_SECURE=true`, `STORAGE_DRIVER=cloudinary`, ومفاتيح Cloudinary.
4. **الواجهة (`client/`) على Vercel:**
   - اختر **Root Directory** ليكون `client` (أو أنشئ مشروع Vercel يشير لمجلد `client`).
   - Framework Preset: `Vite`
   - Build Command: `cd .. && npm install && npm run build -w shared && npm run build -w client`
   - Output Directory: `dist`
   - Environment Variable: `VITE_API_URL=https://your-backend-domain.com` (أو أضف Rewrite داخل `client/vercel.json` لتوجيه `/api/:path*` إلى الخادم فتبقى الكوكيز First-Party!).

## الاختبارات والتحقق
```bash
npm run typecheck
npm run test
npm run build
```
