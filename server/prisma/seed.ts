import bcrypt from 'bcryptjs';
import { normalizePhoneNumber } from '@paradise/shared';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';

async function main() {
  console.log('🌱 Seeding Paradise (بارادايس) database...');

  // 1. Seed Site Settings (singleton row id = 1)
  await prisma.siteSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeNameAr: 'بارادايس',
      storeNameEn: 'Paradise',
      taglineAr: 'أناقة يومية هادئة بتفاصيل منتقاة',
      descriptionAr:
        'متجر بارادايس الإلكتروني — تشكيلة متكاملة من الأزياء والإكسسوارات والإلكترونيات والعطور ومستلزمات المنزل بتسعير واضح بالريال اليمني والسعودي.',
      announcementEnabled: true,
      announcementText: 'شحن مجاني للطلبات فوق 50,000 ر.ي — مراجعة سريعة لإيصالات التحويل',
      announcementLink: '/products',
      contactPhone: '+967 770 000 000',
      contactWhatsappDisplay: '+967 770 000 000',
      contactEmail: 'hello@paradise-store.example',
      addressAr: 'صنعاء، شارع حدة — الجمهورية اليمنية',
      workingHoursAr: 'يومياً من 9 صباحاً حتى 10 مساءً',
      socialLinks: {
        instagram: 'https://instagram.com',
        tiktok: 'https://tiktok.com',
        x: 'https://x.com',
      },
      footerAboutAr:
        'نختار لك في بارادايس قطعاً عصرية تجمع بين الجمال والوظيفة، مع تجربة تسوق سلسة وتسعير شفاف باليمني وما يعادله بالسعودي.',
      copyrightText: '© بارادايس (Paradise) — جميع الحقوق محفوظة',
      shippingPolicyAr:
        'يتم تجهيز الطلبات خلال 24 ساعة بعد تأكيد إيصال التحويل البنكي أو المحفظة. تختلف مدة التوصيل حسب المدينة المختارة.',
      returnPolicyAr:
        'يمكن الاستبدال أو الاسترجاع خلال 7 أيام من تاريخ الاستلام بشرط بقاء المنتج بحالته الأصلية وتغليفه.',
      exchangeRateYerPerSar: 140,
      sarRoundingMode: 'CEIL_INT',
      showSarEquivalent: true,
      primaryCurrencyLabel: 'ر.ي',
      secondaryCurrencyLabel: 'ر.س',
      freeShippingThresholdYer: 50000,
      seoTitle: 'بارادايس | Paradise — متجر إلكتروني عصري',
      seoDescription:
        'تسوق الأزياء والإلكترونيات والعطور ومستلزمات المنزل من بارادايس بأسعار واضحة بالريال اليمني والسعودي.',
      heroBadgeAr: 'تشكيلة الموسم المختارة',
      heroTitleAr: 'مساحة هادئة لاقتناء كل ما يلهم يومك',
      heroSubtitleAr:
        'أزياء، إلكترونيات، عطور، وتفاصيل منزلية منتقاة بعناية — بأسعار واضحة بالريال اليمني وما يعادلها بالسعودي فوراً.',
      heroCtaTextAr: 'استكشف المتجر',
      heroCtaLink: '/products',
    },
  });

  // 2. Seed initial Admin user from env
  const adminPhone = normalizePhoneNumber(env.ADMIN_SEED_PHONE) ?? '+967770000000';
  const adminPasswordHash = await bcrypt.hash(env.ADMIN_SEED_PASSWORD, 12);
  await prisma.user.upsert({
    where: { phone: adminPhone },
    update: {
      role: 'ADMIN',
      status: 'ACTIVE',
      verificationMethod: 'ADMIN',
    },
    create: {
      name: env.ADMIN_SEED_NAME,
      phone: adminPhone,
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
      verificationMethod: 'ADMIN',
      verifiedAt: new Date(),
    },
  });

  // 3. Seed Shipping Zones
  const zones = [
    { nameAr: 'صنعاء (داخل المدينة)', feeYer: 1500, estimatedDaysAr: 'نفس اليوم أو خلال 24 ساعة', sortOrder: 1 },
    { nameAr: 'عدن', feeYer: 2500, estimatedDaysAr: '2 - 4 أيام عمل', sortOrder: 2 },
    { nameAr: 'تعز', feeYer: 2000, estimatedDaysAr: '1 - 3 أيام عمل', sortOrder: 3 },
    { nameAr: 'حضرموت (المكلا / سيئون)', feeYer: 3000, estimatedDaysAr: '3 - 5 أيام عمل', sortOrder: 4 },
    { nameAr: 'إب والحديدة وذمار', feeYer: 2000, estimatedDaysAr: '1 - 3 أيام عمل', sortOrder: 5 },
  ];
  for (const zone of zones) {
    await prisma.shippingZone.upsert({
      where: { nameAr: zone.nameAr },
      update: {},
      create: zone,
    });
  }

  // 4. Seed Payment Accounts (editable/replaceable in Admin Settings!)
  const existingPayments = await prisma.paymentAccount.count();
  if (existingPayments === 0) {
    await prisma.paymentAccount.createMany({
      data: [
        {
          nameAr: 'بنك الكريمي (حساب ريال يمني)',
          type: 'BANK',
          accountHolder: 'متجر بارادايس للتجارة',
          accountNumber: '3012456789',
          currency: 'YER',
          instructionsAr: 'يرجى تحويل إجمالي الطلب بالريال اليمني ورفع صورة إيصال واضحة تظهر رقم العملية والتاريخ.',
          sortOrder: 1,
        },
        {
          nameAr: 'محفظة جوالي / ون كاش (تجريبي)',
          type: 'WALLET',
          accountHolder: 'بارادايس',
          accountNumber: '770000000',
          currency: 'YER',
          instructionsAr: 'يمكنك التحويل عبر المحفظة وإدخال اسم المرسل أو رقم العملية لتسريع المراجعة.',
          sortOrder: 2,
        },
        {
          nameAr: 'بنك الكريمي (حساب ريال سعودي)',
          type: 'BANK',
          accountHolder: 'متجر بارادايس للتجارة',
          accountNumber: '3098765432',
          currency: 'SAR',
          instructionsAr: 'لمن يفضل التحويل بالريال السعودي حسب المبلغ المعروض بجانب إجمالي الطلب.',
          sortOrder: 3,
        },
      ],
    });
  }

  // 5. Seed Banners
  const existingBanners = await prisma.banner.count();
  if (existingBanners === 0) {
    await prisma.banner.createMany({
      data: [
        {
          titleAr: 'تفاصيل تصنع فرقاً في كل مساحة',
          subtitleAr: 'تشكيلة بارادايس الجديدة من الإكسسوارات والعطور ومستلزمات المنزل الفاخرة.',
          badgeAr: 'إصدار حصري',
          ctaTextAr: 'تصفح المجموعة',
          ctaLink: '/products',
          imageUrl: '/seed/banner-main.jpg',
          sortOrder: 1,
        },
        {
          titleAr: 'تناغم التقنية والديكور الهادئ',
          subtitleAr: 'سماعات لاسلكية، إضاءة طاولة عصرية، ومزهريات سيراميك منتقاة.',
          badgeAr: 'عروض مختارة',
          ctaTextAr: 'اكتشف المنزل والتقنية',
          ctaLink: '/products?category=electronics',
          imageUrl: '/seed/banner-offers.jpg',
          sortOrder: 2,
        },
      ],
    });
  }

  // 6. Seed Categories
  const categoryDefs = [
    { nameAr: 'إلكترونيات وصوتيات', slug: 'electronics', descriptionAr: 'أجهزة وتقنيات يومية بتصميم أنيق وأداء متقن.', imageUrl: '/seed/headphones.jpg', sortOrder: 1 },
    { nameAr: 'أزياء وإكسسوارات', slug: 'fashion', descriptionAr: 'ملابس كتان، حقائب جلدية، ساعات ونظارات عصرية.', imageUrl: '/seed/bag.jpg', sortOrder: 2 },
    { nameAr: 'عطور وعناية', slug: 'perfumes', descriptionAr: 'عطور فاخرة بروائح دافئة وثابتة تدوم طوال اليوم.', imageUrl: '/seed/perfume.jpg', sortOrder: 3 },
    { nameAr: 'المنزل والديكور', slug: 'home', descriptionAr: 'إضاءة دافئة ومزهريات وأكواب سيراميك لبيئة هادئة.', imageUrl: '/seed/vase.jpg', sortOrder: 4 },
  ];

  const categories = new Map<string, string>();
  for (const cat of categoryDefs) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
    categories.set(cat.slug, record.id);
  }

  // 7. Seed 9 cohesive products (mix of simple and variant-based), each with 3 gallery images
  const productDefs = [
    {
      categorySlug: 'electronics',
      nameAr: 'سماعة بارادايس اللاسلكية برو',
      slug: 'paradise-wireless-headphones',
      sku: 'PRD-HP-01',
      shortDescriptionAr: 'إلغاء ضوضاء نشط بلمسة ألمنيوم رملي ووسائد جلدية مريحة.',
      descriptionAr:
        'استمتع بصوت نقي وهادئ مع سماعة بارادايس اللاسلكية المصممة بخامات معدنية مصقولة باللون الرملي وبطارية تدوم حتى 40 ساعة متواصلة.',
      priceYer: 28000,
      compareAtPriceYer: 32000,
      stock: 0,
      hasVariants: true,
      isFeatured: true,
      galleryUrls: ['/seed/headphones.jpg', '/seed/banner-offers.jpg', '/seed/lamp.jpg'],
      variants: [
        { labelAr: 'زيتوني / رملي', attributes: { اللون: 'زيتوني / رملي' }, sku: 'PRD-HP-01-OLV', priceYer: null, stock: 8 },
        { labelAr: 'رملي كامل', attributes: { اللون: 'رملي كامل' }, sku: 'PRD-HP-01-SND', priceYer: 29500, stock: 5 },
      ],
    },
    {
      categorySlug: 'perfumes',
      nameAr: 'عطر عنبر بارادايس أو دو بارفيوم',
      slug: 'amber-paradise-edp',
      sku: 'PRD-PF-01',
      shortDescriptionAr: 'مزيج دافئ من العنبر والأرز مع غطاء حجري زيتوني فاخر.',
      descriptionAr:
        'عطر فريد يجمع بين دفء العنبر الذهبي ولمسات خشب الأرز الهادئة. يأتي في زجاجة كريستالية ثقيلة تعكس هوية بارادايس العصرية.',
      priceYer: 19600,
      compareAtPriceYer: null,
      stock: 0,
      hasVariants: true,
      isFeatured: true,
      galleryUrls: ['/seed/perfume.jpg', '/seed/banner-main.jpg', '/seed/vase.jpg'],
      variants: [
        { labelAr: '50 مل', attributes: { الحجم: '50 مل' }, sku: 'PRD-PF-01-50', priceYer: 19600, stock: 12 },
        { labelAr: '100 مل', attributes: { الحجم: '100 مل' }, sku: 'PRD-PF-01-100', priceYer: 31500, stock: 6 },
      ],
    },
    {
      categorySlug: 'fashion',
      nameAr: 'حقيبة كروس جلد طبيعي — زيتوني',
      slug: 'olive-leather-crossbody-bag',
      sku: 'PRD-BG-01',
      shortDescriptionAr: 'تصميم منظم بقفل معدني ذهبي مطفي ومساحة عملية يومية.',
      descriptionAr:
        'حقيبة أنيقة مصنوعة من الجلد المحبب الفاخر بلون زيتوني عميق مع مشبك ذهبي هادئ، مناسبة للإطلالات اليومية والمسائية.',
      priceYer: 22400,
      compareAtPriceYer: 26000,
      stock: 9,
      hasVariants: false,
      isFeatured: true,
      galleryUrls: ['/seed/bag.jpg', '/seed/banner-main.jpg', '/seed/sunglasses.jpg'],
      variants: [],
    },
    {
      categorySlug: 'fashion',
      nameAr: 'ساعة مينيمال بحزام جلدي زيتوني',
      slug: 'minimal-sand-olive-watch',
      sku: 'PRD-WT-01',
      shortDescriptionAr: 'هيكل تيتانيوم مصقول وعقرب ثوانٍ ذهبي مميز.',
      descriptionAr:
        'ساعة كلاسيكية عصرية بقرص كريمي نظيف وهيكل مقاوم للخدش، تضيف لمسة راقية وهادئة لكل إطلالة.',
      priceYer: 25200,
      compareAtPriceYer: null,
      stock: 7,
      hasVariants: false,
      isFeatured: true,
      galleryUrls: ['/seed/watch.jpg', '/seed/banner-main.jpg', '/seed/bag.jpg'],
      variants: [],
    },
    {
      categorySlug: 'home',
      nameAr: 'مصباح طاولة لاسلكي بإضاءة دافئة',
      slug: 'cordless-champagne-table-lamp',
      sku: 'PRD-LM-01',
      shortDescriptionAr: 'معدن شامبين مصقول مع قاعدة زيتونية وبطارية قابلة للشحن.',
      descriptionAr:
        'مصباح طاولة لاسلكي بثلاث درجات إضاءة دافئة، يضفي أجواءً فندقية هادئة في غرفة المعيشة أو المكتب أو طاولة السرير.',
      priceYer: 16800,
      compareAtPriceYer: 19500,
      stock: 11,
      hasVariants: false,
      isFeatured: true,
      galleryUrls: ['/seed/lamp.jpg', '/seed/banner-offers.jpg', '/seed/coffee.jpg'],
      variants: [],
    },
    {
      categorySlug: 'home',
      nameAr: 'مزهرية سيراميك مضلّعة',
      slug: 'ribbed-ceramic-vase',
      sku: 'PRD-VS-01',
      shortDescriptionAr: 'تشطيب رملي مطفي بتدرج زيتوني ناعم عند القاعدة.',
      descriptionAr:
        'قطعة ديكور منحوتة تضيف عمقاً وأناقة طبيعية لطاولات القهوة والرفوف، مناسبة للأغصان المجففة والزهور الطبيعية.',
      priceYer: 9800,
      compareAtPriceYer: null,
      stock: 15,
      hasVariants: false,
      isFeatured: true,
      galleryUrls: ['/seed/vase.jpg', '/seed/banner-offers.jpg', '/seed/lamp.jpg'],
      variants: [],
    },
    {
      categorySlug: 'fashion',
      nameAr: 'قميص كتان فاخر بقصة مريحة',
      slug: 'olive-linen-overshirt',
      sku: 'PRD-SH-01',
      shortDescriptionAr: 'قماش كتان طبيعي بارد بأزرار رملية مصقولة.',
      descriptionAr:
        'قميص كتان يومي عالي التهوية يناسب الأجواء الدافئة، متوفر بعدة مقاسات لتناسب إطلالتك اليومية.',
      priceYer: 14000,
      compareAtPriceYer: null,
      stock: 0,
      hasVariants: true,
      isFeatured: false,
      galleryUrls: ['/seed/shirt.jpg', '/seed/banner-main.jpg', '/seed/watch.jpg'],
      variants: [
        { labelAr: 'مقاس M', attributes: { المقاس: 'M' }, sku: 'PRD-SH-01-M', priceYer: null, stock: 6 },
        { labelAr: 'مقاس L', attributes: { المقاس: 'L' }, sku: 'PRD-SH-01-L', priceYer: null, stock: 10 },
        { labelAr: 'مقاس XL', attributes: { المقاس: 'XL' }, sku: 'PRD-SH-01-XL', priceYer: null, stock: 4 },
      ],
    },
    {
      categorySlug: 'fashion',
      nameAr: 'نظارة شمسية هندسية بعدسات عسلية',
      slug: 'geometric-olive-sunglasses',
      sku: 'PRD-SG-01',
      shortDescriptionAr: 'إطار أسيتات زيتوني مطفي مع مفصلات ذهبية وحماية UV400.',
      descriptionAr:
        'نظارة شمسية بتصميم هندسي عصري تمنحك راحة وحماية كاملة من الأشعة فوق البنفسجية بأسلوب أنيق ومختلف.',
      priceYer: 11900,
      compareAtPriceYer: 14000,
      stock: 3, // Intentionally low stock to showcase admin low-stock alert!
      hasVariants: false,
      isFeatured: false,
      galleryUrls: ['/seed/sunglasses.jpg', '/seed/banner-main.jpg', '/seed/shirt.jpg'],
      variants: [],
    },
    {
      categorySlug: 'home',
      nameAr: 'طقم كوب إسبريسو سيراميك مع صحن حجري',
      slug: 'ceramic-espresso-set',
      sku: 'PRD-CF-01',
      shortDescriptionAr: 'كوب زيتوني مطفي مع صينية ترافرتين وملعقة نحاسية.',
      descriptionAr:
        'حوّل لحظة قهوتك الصباحية إلى طقس هادئ مع هذا الطقم المتناسق المصنوع يدوياً من السيراميك والحجر الطبيعي.',
      priceYer: 8400,
      compareAtPriceYer: null,
      stock: 18,
      hasVariants: false,
      isFeatured: true,
      galleryUrls: ['/seed/coffee.jpg', '/seed/banner-offers.jpg', '/seed/vase.jpg'],
      variants: [],
    },
  ];

  for (const prod of productDefs) {
    const existing = await prisma.product.findUnique({
      where: { slug: prod.slug },
      include: { images: true },
    });

    if (existing) {
      // Idempotently backfill missing secondary/gallery images without duplicating existing URLs.
      const existingUrls = new Set(existing.images.map((img) => img.url));
      let hasPrimary = existing.images.some((img) => img.isPrimary);
      let nextSortOrder =
        existing.images.length > 0
          ? Math.max(...existing.images.map((img) => img.sortOrder)) + 1
          : 0;

      for (let idx = 0; idx < prod.galleryUrls.length; idx += 1) {
        const url = prod.galleryUrls[idx];
        if (existingUrls.has(url)) continue;
        const makePrimary = !hasPrimary && idx === 0;
        await prisma.productImage.create({
          data: {
            productId: existing.id,
            url,
            altAr: idx === 0 ? prod.nameAr : `${prod.nameAr} — صورة إضافية ${idx}`,
            isPrimary: makePrimary,
            sortOrder: nextSortOrder,
          },
        });
        existingUrls.add(url);
        if (makePrimary) hasPrimary = true;
        nextSortOrder += 1;
      }
      continue;
    }

    const categoryId = categories.get(prod.categorySlug);
    if (!categoryId) continue;

    await prisma.product.create({
      data: {
        categoryId,
        nameAr: prod.nameAr,
        slug: prod.slug,
        sku: prod.sku,
        shortDescriptionAr: prod.shortDescriptionAr,
        descriptionAr: prod.descriptionAr,
        priceYer: prod.priceYer,
        compareAtPriceYer: prod.compareAtPriceYer,
        stock: prod.stock,
        hasVariants: prod.hasVariants,
        isFeatured: prod.isFeatured,
        isActive: true,
        images: {
          create: prod.galleryUrls.map((url, idx) => ({
            url,
            altAr: idx === 0 ? prod.nameAr : `${prod.nameAr} — صورة إضافية ${idx}`,
            isPrimary: idx === 0,
            sortOrder: idx,
          })),
        },
        variants: prod.hasVariants
          ? {
              create: prod.variants.map((v, i) => ({
                labelAr: v.labelAr,
                attributes: v.attributes,
                sku: v.sku,
                priceYer: v.priceYer,
                stock: v.stock,
                isActive: true,
                sortOrder: i,
              })),
            }
          : undefined,
      },
    });
  }

  console.log(`✅ Seed completed. Admin phone: ${adminPhone}`);
}

main()
  .catch((err) => {
    console.error('❌ Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
