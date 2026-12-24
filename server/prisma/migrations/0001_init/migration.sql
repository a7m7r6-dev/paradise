-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "VerificationMethod" AS ENUM ('NONE', 'TELEGRAM', 'WHATSAPP', 'ADMIN');

-- CreateEnum
CREATE TYPE "SarRoundingMode" AS ENUM ('CEIL_INT', 'NEAREST_HALF', 'NEAREST_INT', 'EXACT_2');

-- CreateEnum
CREATE TYPE "PaymentAccountType" AS ENUM ('BANK', 'WALLET');

-- CreateEnum
CREATE TYPE "CurrencyCode" AS ENUM ('YER', 'SAR');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING_PAYMENT_REVIEW', 'RECEIPT_REJECTED_RETRY', 'CONFIRMED', 'PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED_RETRY', 'REJECTED_FINAL');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
    "status" "AccountStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "verificationMethod" "VerificationMethod" NOT NULL DEFAULT 'NONE',
    "verifiedAt" TIMESTAMP(3),
    "whatsappVerificationCode" TEXT,
    "telegramUserId" TEXT,
    "telegramUsername" TEXT,
    "pendingTelegramUserId" TEXT,
    "pendingTelegramChatId" TEXT,
    "pairingCipherHash" TEXT,
    "pairingCipherExpiresAt" TIMESTAMP(3),
    "activationCodeHash" TEXT,
    "activationCodeExpiresAt" TIMESTAMP(3),
    "activationAttempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "storeNameAr" TEXT NOT NULL DEFAULT 'بارادايس',
    "storeNameEn" TEXT NOT NULL DEFAULT 'Paradise',
    "taglineAr" TEXT NOT NULL DEFAULT 'وجهتك العصرية لاقتناء الأناقة والتقنية والمنزل',
    "descriptionAr" TEXT NOT NULL DEFAULT 'متجر بارادايس الإلكتروني — تشكيلة منتقاة بعناية من الأزياء والإكسسوارات والإلكترونيات ومستلزمات المنزل.',
    "logoUrl" TEXT,
    "logoPublicId" TEXT,
    "faviconUrl" TEXT,
    "faviconPublicId" TEXT,
    "ogImageUrl" TEXT,
    "ogImagePublicId" TEXT,
    "announcementEnabled" BOOLEAN NOT NULL DEFAULT true,
    "announcementText" TEXT NOT NULL DEFAULT 'شحن مجاني للطلبات فوق 50,000 ر.ي — مراجعة سريعة لإيصالات التحويل',
    "announcementLink" TEXT,
    "contactPhone" TEXT NOT NULL DEFAULT '',
    "contactWhatsappDisplay" TEXT NOT NULL DEFAULT '',
    "contactEmail" TEXT NOT NULL DEFAULT '',
    "addressAr" TEXT NOT NULL DEFAULT '',
    "workingHoursAr" TEXT NOT NULL DEFAULT '',
    "socialLinks" JSONB NOT NULL DEFAULT '{}',
    "footerAboutAr" TEXT NOT NULL DEFAULT 'في بارادايس نختار لك قطعاً يومية تجمع بين الجمال والوظيفة، مع تسعير شفاف بالريال اليمني وما يعادله بالسعودي.',
    "copyrightText" TEXT NOT NULL DEFAULT 'جميع الحقوق محفوظة لمتجر بارادايس (Paradise)',
    "shippingPolicyAr" TEXT NOT NULL DEFAULT 'يتم تجهيز الطلبات خلال 24 ساعة بعد تأكيد إيصال التحويل البنكي أو المحفظة، وتصل حسب المدينة المختارة.',
    "returnPolicyAr" TEXT NOT NULL DEFAULT 'يمكن الاستبدال أو الاسترجاع خلال 7 أيام من تاريخ الاستلام بشرط بقاء المنتج بحالته الأصلية وتغليفه.',
    "exchangeRateYerPerSar" DECIMAL(12,4) NOT NULL DEFAULT 140,
    "sarRoundingMode" "SarRoundingMode" NOT NULL DEFAULT 'CEIL_INT',
    "showSarEquivalent" BOOLEAN NOT NULL DEFAULT true,
    "primaryCurrencyLabel" TEXT NOT NULL DEFAULT 'ر.ي',
    "secondaryCurrencyLabel" TEXT NOT NULL DEFAULT 'ر.س',
    "freeShippingThresholdYer" INTEGER DEFAULT 50000,
    "seoTitle" TEXT NOT NULL DEFAULT 'بارادايس | Paradise — متجر إلكتروني عصري',
    "seoDescription" TEXT NOT NULL DEFAULT 'تسوق أحدث الأزياء والإكسسوارات والإلكترونيات ومستلزمات المنزل من متجر بارادايس مع تسعير واضح باليمني والسعودي.',
    "heroBadgeAr" TEXT NOT NULL DEFAULT 'مجموعة الموسم الجديدة',
    "heroTitleAr" TEXT NOT NULL DEFAULT 'تفاصيل تصنع فرقاً هادئاً في يومك',
    "heroSubtitleAr" TEXT NOT NULL DEFAULT 'قطع منتقاة من الأزياء والتقنية والعطور والمنزل بهوية دافئة وأسعار شفافة بالريال اليمني والسعودي.',
    "heroCtaTextAr" TEXT NOT NULL DEFAULT 'تصفح المنتجات',
    "heroCtaLink" TEXT DEFAULT '/products',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShippingZone" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "feeYer" INTEGER NOT NULL,
    "estimatedDaysAr" TEXT NOT NULL DEFAULT '1 - 3 أيام عمل',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShippingZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAccount" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "type" "PaymentAccountType" NOT NULL DEFAULT 'BANK',
    "accountHolder" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "currency" "CurrencyCode" NOT NULL DEFAULT 'YER',
    "instructionsAr" TEXT NOT NULL DEFAULT '',
    "logoUrl" TEXT,
    "logoPublicId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Banner" (
    "id" TEXT NOT NULL,
    "titleAr" TEXT NOT NULL,
    "subtitleAr" TEXT NOT NULL DEFAULT '',
    "badgeAr" TEXT NOT NULL DEFAULT '',
    "ctaTextAr" TEXT NOT NULL DEFAULT 'اكتشف الآن',
    "ctaLink" TEXT DEFAULT '/products',
    "imageUrl" TEXT NOT NULL,
    "imagePublicId" TEXT,
    "mobileImageUrl" TEXT,
    "mobileImagePublicId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Banner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "descriptionAr" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT,
    "imagePublicId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sku" TEXT,
    "shortDescriptionAr" TEXT NOT NULL DEFAULT '',
    "descriptionAr" TEXT NOT NULL DEFAULT '',
    "priceYer" INTEGER NOT NULL,
    "compareAtPriceYer" INTEGER,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 5,
    "hasVariants" BOOLEAN NOT NULL DEFAULT false,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "publicId" TEXT,
    "altAr" TEXT NOT NULL DEFAULT '',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "labelAr" TEXT NOT NULL,
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "sku" TEXT,
    "priceYer" INTEGER,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "userId" TEXT,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT_REVIEW',
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "shippingZoneId" TEXT,
    "cityNameSnapshot" TEXT NOT NULL,
    "addressDetails" TEXT NOT NULL,
    "customerNotes" TEXT NOT NULL DEFAULT '',
    "subtotalYer" INTEGER NOT NULL,
    "shippingFeeYer" INTEGER NOT NULL,
    "totalYer" INTEGER NOT NULL,
    "exchangeRateSnapshot" DECIMAL(12,4) NOT NULL,
    "sarRoundingModeSnapshot" "SarRoundingMode" NOT NULL DEFAULT 'CEIL_INT',
    "subtotalSarSnapshot" DECIMAL(12,2) NOT NULL,
    "shippingFeeSarSnapshot" DECIMAL(12,2) NOT NULL,
    "totalSarSnapshot" DECIMAL(12,2) NOT NULL,
    "paymentAccountId" TEXT,
    "paymentMethodNameSnapshot" TEXT NOT NULL,
    "paymentAccountSnapshot" TEXT NOT NULL,
    "paymentCurrencySnapshot" "CurrencyCode" NOT NULL DEFAULT 'YER',
    "stockRestored" BOOLEAN NOT NULL DEFAULT false,
    "adminNotes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT,
    "variantId" TEXT,
    "productNameAr" TEXT NOT NULL,
    "variantLabelAr" TEXT,
    "imageUrl" TEXT,
    "sku" TEXT,
    "unitPriceYer" INTEGER NOT NULL,
    "unitPriceSar" DECIMAL(12,2) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotalYer" INTEGER NOT NULL,
    "lineTotalSar" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentReceipt" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "storageProvider" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'jpg',
    "status" "ReceiptStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT NOT NULL DEFAULT '',
    "senderName" TEXT NOT NULL DEFAULT '',
    "transferReference" TEXT NOT NULL DEFAULT '',
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,

    CONSTRAINT "PaymentReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderStatusHistory" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_whatsappVerificationCode_key" ON "User"("whatsappVerificationCode");

-- CreateIndex
CREATE UNIQUE INDEX "User_telegramUserId_key" ON "User"("telegramUserId");

-- CreateIndex
CREATE INDEX "User_status_createdAt_idx" ON "User"("status", "createdAt");

-- CreateIndex
CREATE INDEX "User_pairingCipherHash_idx" ON "User"("pairingCipherHash");

-- CreateIndex
CREATE UNIQUE INDEX "ShippingZone_nameAr_key" ON "ShippingZone"("nameAr");

-- CreateIndex
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");

-- CreateIndex
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");

-- CreateIndex
CREATE INDEX "Product_isActive_isFeatured_idx" ON "Product"("isActive", "isFeatured");

-- CreateIndex
CREATE INDEX "Product_priceYer_idx" ON "Product"("priceYer");

-- CreateIndex
CREATE INDEX "ProductImage_productId_idx" ON "ProductImage"("productId");

-- CreateIndex
CREATE INDEX "ProductVariant_productId_idx" ON "ProductVariant"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_orderNumber_key" ON "Order"("orderNumber");

-- CreateIndex
CREATE INDEX "Order_customerPhone_idx" ON "Order"("customerPhone");

-- CreateIndex
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Order_userId_idx" ON "Order"("userId");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "PaymentReceipt_orderId_uploadedAt_idx" ON "PaymentReceipt"("orderId", "uploadedAt");

-- CreateIndex
CREATE INDEX "OrderStatusHistory_orderId_createdAt_idx" ON "OrderStatusHistory"("orderId", "createdAt");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_shippingZoneId_fkey" FOREIGN KEY ("shippingZoneId") REFERENCES "ShippingZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_paymentAccountId_fkey" FOREIGN KEY ("paymentAccountId") REFERENCES "PaymentAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

