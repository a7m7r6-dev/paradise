import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { createApp } from '../app.js';
import {
  processTelegramUpdate,
  type TelegramSendPayload,
} from '../services/telegram-verification.service.js';

// Tiny valid 1x1 PNG magic-bytes buffer
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

const CSRF_HEADER = { 'X-Requested-With': 'ParadiseClient' };
const TEST_PHONES = [
  '+967779990001', // Admin
  '+967779990002', // Active customer
  '+967779990003', // Suspended customer
  '+967779990004', // Telegram activation customer
  '+967779990005', // WhatsApp activation customer
];

let server: http.Server;
let baseUrl = '';
let adminCookie = '';
let customerCookie = '';
let suspendedCookie = '';
let testCategoryId = '';
let testZoneId = '';
let testPaymentId = '';
let testProductId = '';
let testSecondProductId = '';
let extraLowStockProductIds: string[] = [];
let originalSettings: {
  exchangeRateYerPerSar: number;
  sarRoundingMode: 'CEIL_INT' | 'NEAREST_HALF' | 'NEAREST_INT' | 'EXACT_2';
  freeShippingThresholdYer: number | null;
} | null = null;

function extractCookie(headers: Headers): string {
  const raw = headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

function buildOrderForm(params: {
  name: string;
  phone: string;
  zoneId: string;
  paymentId: string;
  items: Array<{ productId: string; variantId?: string | null; quantity: number }>;
}): FormData {
  const form = new FormData();
  form.set('customerName', params.name);
  form.set('customerPhone', params.phone);
  form.set('shippingZoneId', params.zoneId);
  form.set('addressDetails', 'شارع حدة، جوار المركز التجاري');
  form.set('paymentAccountId', params.paymentId);
  form.set('senderName', params.name);
  form.set('transferReference', 'TX-TEST-123');
  form.set('items', JSON.stringify(params.items));
  form.set('receipt', new Blob([TINY_PNG], { type: 'image/png' }), 'receipt.png');
  return form;
}

describe('Paradise API Integration Tests', () => {
  before(async () => {
    const app = createApp();
    server = app.listen(0);
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to start test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Save current settings so we restore cleanly after tests
    const settings = await prisma.siteSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, exchangeRateYerPerSar: 140, sarRoundingMode: 'CEIL_INT' },
    });
    originalSettings = {
      exchangeRateYerPerSar: Number(settings.exchangeRateYerPerSar),
      sarRoundingMode: settings.sarRoundingMode,
      freeShippingThresholdYer: settings.freeShippingThresholdYer,
    };

    // Ensure known rate for assertions
    await prisma.siteSettings.update({
      where: { id: 1 },
      data: { exchangeRateYerPerSar: 140, sarRoundingMode: 'CEIL_INT', freeShippingThresholdYer: 100000 },
    });

    // Clean any leftovers from previous aborted runs
    await prisma.user.deleteMany({ where: { phone: { in: TEST_PHONES } } });

    const now = new Date();
    // Seed isolated test fixtures
    const adminHash = await bcrypt.hash('TestAdmin123!', 8);
    await prisma.user.upsert({
      where: { phone: '+967779990001' },
      update: {
        passwordHash: adminHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        verificationMethod: 'ADMIN',
        verifiedAt: now,
      },
      create: {
        name: 'Test Admin',
        phone: '+967779990001',
        passwordHash: adminHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        verificationMethod: 'ADMIN',
        verifiedAt: now,
      },
    });

    const custHash = await bcrypt.hash('TestCust123!', 8);
    await prisma.user.upsert({
      where: { phone: '+967779990002' },
      update: {
        passwordHash: custHash,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        verificationMethod: 'ADMIN',
        verifiedAt: now,
      },
      create: {
        name: 'Test Customer',
        phone: '+967779990002',
        passwordHash: custHash,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        verificationMethod: 'ADMIN',
        verifiedAt: now,
      },
    });

    const suspendedUser = await prisma.user.create({
      data: {
        name: 'Suspended Customer',
        phone: '+967779990003',
        passwordHash: custHash,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        verificationMethod: 'ADMIN',
        verifiedAt: now,
      },
    });

    const cat = await prisma.category.upsert({
      where: { slug: 'it-test-cat' },
      update: {},
      create: { nameAr: 'قسم اختبار', slug: 'it-test-cat', isActive: true },
    });
    testCategoryId = cat.id;

    const zone = await prisma.shippingZone.upsert({
      where: { nameAr: 'منطقة اختبار آلي' },
      update: { feeYer: 1400, isActive: true },
      create: { nameAr: 'منطقة اختبار آلي', feeYer: 1400, isActive: true },
    });
    testZoneId = zone.id;

    const payment = await prisma.paymentAccount.create({
      data: {
        nameAr: 'حساب اختبار آلي',
        type: 'BANK',
        accountHolder: 'مختبر بارادايس',
        accountNumber: '000000111',
        currency: 'YER',
        isActive: true,
      },
    });
    testPaymentId = payment.id;

    const prod = await prisma.product.create({
      data: {
        categoryId: testCategoryId,
        nameAr: 'منتج آخر قطعة',
        slug: `it-last-item-${Date.now()}`,
        priceYer: 14000,
        stock: 1,
        lowStockThreshold: 5,
        hasVariants: false,
        isActive: true,
      },
    });
    testProductId = prod.id;

    const prod2 = await prisma.product.create({
      data: {
        categoryId: testCategoryId,
        nameAr: 'منتج ثاني للاختبار',
        slug: `it-second-item-${Date.now()}`,
        priceYer: 7000,
        stock: 10,
        lowStockThreshold: 2,
        hasVariants: false,
        isActive: true,
      },
    });
    testSecondProductId = prod2.id;

    // Login admin & customer
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '779990001', password: 'TestAdmin123!' }),
    });
    assert.equal(adminLogin.status, 200);
    adminCookie = extractCookie(adminLogin.headers);

    const custLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '779990002', password: 'TestCust123!' }),
    });
    assert.equal(custLogin.status, 200);
    customerCookie = extractCookie(custLogin.headers);

    // Login suspended user first, then suspend via DB to verify immediate cookie blocking
    const suspLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '779990003', password: 'TestCust123!' }),
    });
    assert.equal(suspLogin.status, 200);
    suspendedCookie = extractCookie(suspLogin.headers);

    await prisma.user.update({
      where: { id: suspendedUser.id },
      data: { status: 'SUSPENDED' },
    });
  });

  after(async () => {
    // Cleanup test fixtures
    await prisma.order.deleteMany({ where: { shippingZoneId: testZoneId } });
    const allProductIds = [testProductId, testSecondProductId, ...extraLowStockProductIds].filter(Boolean);
    if (allProductIds.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: allProductIds } } });
    }
    if (testPaymentId) await prisma.paymentAccount.deleteMany({ where: { id: testPaymentId } });
    if (testZoneId) await prisma.shippingZone.deleteMany({ where: { id: testZoneId } });
    if (testCategoryId) await prisma.category.deleteMany({ where: { id: testCategoryId } });
    await prisma.user.deleteMany({ where: { phone: { in: TEST_PHONES } } });
    if (originalSettings) {
      await prisma.siteSettings.update({
        where: { id: 1 },
        data: originalSettings,
      });
    }
    server?.close();
    await prisma.$disconnect();
  });

  it('protects admin endpoints from anonymous and customer roles', async () => {
    const anon = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.equal(anon.status, 401);

    const cust = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Cookie: customerCookie },
    });
    assert.equal(cust.status, 403);

    const admin = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(admin.status, 200);
  });

  it('enforces CSRF protection on cookie-authenticated mutations', async () => {
    const badOrigin = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        Origin: 'https://evil.example',
        ...CSRF_HEADER,
      },
      body: JSON.stringify({}),
    });
    assert.equal(badOrigin.status, 403);
    const badOriginBody = (await badOrigin.json()) as { code?: string };
    assert.equal(badOriginBody.code, 'CSRF_ORIGIN_DENIED');

    // Multipart request with cookie but missing X-Requested-With must be rejected
    const form = buildOrderForm({
      name: 'اختبار',
      phone: '779990002',
      zoneId: testZoneId,
      paymentId: testPaymentId,
      items: [{ productId: testSecondProductId, quantity: 1 }],
    });
    const noCsrfHeader = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { Cookie: customerCookie },
      body: form,
    });
    assert.equal(noCsrfHeader.status, 403);
    const noCsrfBody = (await noCsrfHeader.json()) as { code?: string };
    assert.equal(noCsrfBody.code, 'CSRF_HEADER_REQUIRED');
  });

  it('blocks anonymous and suspended users from placing orders', async () => {
    const anonForm = buildOrderForm({
      name: 'زائر',
      phone: '771111111',
      zoneId: testZoneId,
      paymentId: testPaymentId,
      items: [{ productId: testSecondProductId, quantity: 1 }],
    });
    const anonRes = await fetch(`${baseUrl}/api/orders`, { method: 'POST', body: anonForm });
    assert.equal(anonRes.status, 401);

    const suspForm = buildOrderForm({
      name: 'موقوف',
      phone: '779990003',
      zoneId: testZoneId,
      paymentId: testPaymentId,
      items: [{ productId: testSecondProductId, quantity: 1 }],
    });
    const suspRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { Cookie: suspendedCookie, ...CSRF_HEADER },
      body: suspForm,
    });
    assert.equal(suspRes.status, 403);
    const suspBody = (await suspRes.json()) as { code?: string };
    assert.equal(suspBody.code, 'ACCOUNT_SUSPENDED');
  });

  it('prevents overselling under concurrent checkout requests for the last unit', async () => {
    const formA = buildOrderForm({
      name: 'عميل أ',
      phone: '779990002',
      zoneId: testZoneId,
      paymentId: testPaymentId,
      items: [{ productId: testProductId, quantity: 1 }],
    });
    const formB = buildOrderForm({
      name: 'عميل ب',
      phone: '779990002',
      zoneId: testZoneId,
      paymentId: testPaymentId,
      items: [{ productId: testProductId, quantity: 1 }],
    });

    const [resA, resB] = await Promise.all([
      fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { Cookie: customerCookie, ...CSRF_HEADER },
        body: formA,
      }),
      fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { Cookie: customerCookie, ...CSRF_HEADER },
        body: formB,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const winningRes = resA.status === 201 ? resA : resB;
    const winningBody = (await winningRes.json()) as {
      order: {
        id: string;
        orderNumber: string;
        customerPhone: string;
        totalYer: number;
        totalSarSnapshot: number;
        exchangeRateSnapshot: number;
      };
    };
    const winningOrder = winningBody.order;
    assert.equal(winningOrder.totalYer, 15400); // 14000 + 1400 shipping
    assert.equal(winningOrder.totalSarSnapshot, 110); // 15400 / 140 = 110 exact
    assert.equal(winningOrder.exchangeRateSnapshot, 140);

    const stockAfterBuy = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } });
    assert.equal(stockAfterBuy.stock, 0);

    // Receipt rejection (retryable) -> customer re-uploads -> admin rejects final & restores stock once
    const retryRes = await fetch(`${baseUrl}/api/admin/orders/${winningOrder.id}/review-receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, ...CSRF_HEADER },
      body: JSON.stringify({ decision: 'REJECT_RETRY', rejectionReason: 'صورة الإيصال غير واضحة' }),
    });
    assert.equal(retryRes.status, 200);
    const retryBody = (await retryRes.json()) as { order: { status: string } };
    assert.equal(retryBody.order.status, 'RECEIPT_REJECTED_RETRY');

    // Stock should still be reserved (0) while awaiting retry
    const stockDuringRetry = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } });
    assert.equal(stockDuringRetry.stock, 0);

    // Customer re-uploads receipt strictly authenticated as order owner
    const reuploadForm = new FormData();
    reuploadForm.set('senderName', 'اسم معدل');
    reuploadForm.set('transferReference', 'TX-NEW-999');
    reuploadForm.set('receipt', new Blob([TINY_PNG], { type: 'image/png' }), 'receipt2.png');

    const reuploadRes = await fetch(`${baseUrl}/api/orders/${winningOrder.orderNumber}/receipt`, {
      method: 'POST',
      headers: { Cookie: customerCookie, ...CSRF_HEADER },
      body: reuploadForm,
    });
    assert.equal(reuploadRes.status, 200);
    const reuploadBody = (await reuploadRes.json()) as { order: { status: string; receipts: unknown[] } };
    assert.equal(reuploadBody.order.status, 'PENDING_PAYMENT_REVIEW');
    assert.equal(reuploadBody.order.receipts.length, 2);

    // Admin updates site exchange rate -> historical order snapshot must stay unchanged!
    const currentSite = (await (await fetch(`${baseUrl}/api/site`)).json()) as {
      settings: Record<string, unknown>;
    };
    const updateRateRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, ...CSRF_HEADER },
      body: JSON.stringify({
        ...currentSite.settings,
        exchangeRateYerPerSar: 200,
      }),
    });
    assert.equal(updateRateRes.status, 200);

    // Track order using only orderNumber while authenticated as owner
    const trackedRes = await fetch(`${baseUrl}/api/orders/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: customerCookie, ...CSRF_HEADER },
      body: JSON.stringify({
        orderNumber: winningOrder.orderNumber,
      }),
    });
    assert.equal(trackedRes.status, 200);
    const trackedBody = (await trackedRes.json()) as {
      order: { exchangeRateSnapshot: number; totalSarSnapshot: number };
    };
    assert.equal(trackedBody.order.exchangeRateSnapshot, 140);
    assert.equal(trackedBody.order.totalSarSnapshot, 110);

    // Restore rate back to 140 for subsequent tests
    await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, ...CSRF_HEADER },
      body: JSON.stringify({
        ...currentSite.settings,
        exchangeRateYerPerSar: 140,
      }),
    });

    // Admin rejects final -> cancels order & restores stock to 1
    const finalRejectRes = await fetch(`${baseUrl}/api/admin/orders/${winningOrder.id}/review-receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, ...CSRF_HEADER },
      body: JSON.stringify({ decision: 'REJECT_FINAL', rejectionReason: 'لم يصل التحويل إلى الحساب' }),
    });
    assert.equal(finalRejectRes.status, 200);

    const stockAfterCancel = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } });
    assert.equal(stockAfterCancel.stock, 1);

    // Attempting to cancel again must not double-restore stock
    const secondCancelRes = await fetch(`${baseUrl}/api/admin/orders/${winningOrder.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, ...CSRF_HEADER },
      body: JSON.stringify({ status: 'CANCELLED', note: 'تكرار' }),
    });
    assert.equal(secondCancelRes.status, 200);
    const stockAfterSecondCancel = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } });
    assert.equal(stockAfterSecondCancel.stock, 1);
  });

  it('activates pending customer via Telegram bot contact pairing + OTP and allows ordering', async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'عميل تيليجرام',
        phone: '779990004',
        password: 'Password123!',
      }),
    });
    assert.equal(regRes.status, 201);
    const tgCookie = extractCookie(regRes.headers);
    const regBody = (await regRes.json()) as {
      user: { id: string; status: string; verificationMethod: string };
      telegramPairing: { cipher: string };
    };
    assert.equal(regBody.user.status, 'PENDING_APPROVAL');
    assert.equal(regBody.user.verificationMethod, 'NONE');
    assert.match(regBody.telegramPairing.cipher, /^PRD-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // Pending customer cannot place order yet
    const blockedOrder = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { Cookie: tgCookie, ...CSRF_HEADER },
      body: buildOrderForm({
        name: 'عميل تيليجرام',
        phone: '779990004',
        zoneId: testZoneId,
        paymentId: testPaymentId,
        items: [{ productId: testSecondProductId, quantity: 1 }],
      }),
    });
    assert.equal(blockedOrder.status, 403);
    const blockedBody = (await blockedOrder.json()) as { code?: string };
    assert.equal(blockedBody.code, 'ACCOUNT_PENDING_APPROVAL');

    const sentMessages: TelegramSendPayload[] = [];
    const mockSend = async (payload: TelegramSendPayload) => {
      sentMessages.push(payload);
    };

    const tgUserId = 880001234;
    // Step 1: Send pairing cipher to bot
    const step1 = await processTelegramUpdate(
      {
        message: {
          from: { id: tgUserId, username: 'tg_test_user' },
          chat: { id: tgUserId },
          text: `/start ${regBody.telegramPairing.cipher}`,
        },
      },
      mockSend
    );
    assert.equal(step1.reason, 'CONTACT_REQUESTED');

    // Step 2a: Reject forwarded contact (contact.user_id !== from.id)
    const forwarded = await processTelegramUpdate(
      {
        message: {
          from: { id: tgUserId, username: 'tg_test_user' },
          chat: { id: tgUserId },
          contact: { phone_number: '+967779990004', user_id: 999999999 },
        },
      },
      mockSend
    );
    assert.equal(forwarded.reason, 'CONTACT_NOT_OWNED_BY_SENDER');

    // Step 2b: Reject mismatched phone number
    const mismatch = await processTelegramUpdate(
      {
        message: {
          from: { id: tgUserId, username: 'tg_test_user' },
          chat: { id: tgUserId },
          contact: { phone_number: '+967770009999', user_id: tgUserId },
        },
      },
      mockSend
    );
    assert.equal(mismatch.reason, 'PHONE_MISMATCH');

    // Step 2c: Accept matching own contact -> issues 6-digit OTP
    const step2 = await processTelegramUpdate(
      {
        message: {
          from: { id: tgUserId, username: 'tg_test_user' },
          chat: { id: tgUserId },
          contact: { phone_number: '967779990004', user_id: tgUserId },
        },
      },
      mockSend
    );
    assert.equal(step2.reason, 'OTP_ISSUED');
    const lastMsg = sentMessages[sentMessages.length - 1]?.text ?? '';
    const otpMatch = lastMsg.match(/\b(\d{6})\b/);
    assert.ok(otpMatch, 'Expected 6-digit OTP in bot message');
    const otpCode = otpMatch[1];

    // Step 3a: Wrong OTP rejected
    const wrongOtpRes = await fetch(`${baseUrl}/api/auth/activation/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: tgCookie, ...CSRF_HEADER },
      body: JSON.stringify({ code: otpCode === '000000' ? '111111' : '000000' }),
    });
    assert.equal(wrongOtpRes.status, 400);

    // Step 3b: Valid OTP activates user with TELEGRAM method
    const validOtpRes = await fetch(`${baseUrl}/api/auth/activation/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: tgCookie, ...CSRF_HEADER },
      body: JSON.stringify({ code: otpCode }),
    });
    assert.equal(validOtpRes.status, 200);
    const activeBody = (await validOtpRes.json()) as {
      user: { status: string; verificationMethod: string };
    };
    assert.equal(activeBody.user.status, 'ACTIVE');
    assert.equal(activeBody.user.verificationMethod, 'TELEGRAM');

    // Step 4: Now customer can place an order
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { Cookie: tgCookie, ...CSRF_HEADER },
      body: buildOrderForm({
        name: 'عميل تيليجرام',
        phone: '779990004',
        zoneId: testZoneId,
        paymentId: testPaymentId,
        items: [{ productId: testSecondProductId, quantity: 1 }],
      }),
    });
    assert.equal(orderRes.status, 201);
  });

  it('activates pending customer via manual WhatsApp code matching by admin', async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'عميل واتساب',
        phone: '779990005',
        password: 'Password123!',
      }),
    });
    assert.equal(regRes.status, 201);
    const waCookie = extractCookie(regRes.headers);
    const regBody = (await regRes.json()) as {
      user: { id: string; status: string; whatsappVerificationCode: string };
    };
    assert.equal(regBody.user.status, 'PENDING_APPROVAL');
    assert.match(regBody.user.whatsappVerificationCode, /^WA-[A-Z0-9]{6}$/);

    // Admin searches customers by WA code
    const searchRes = await fetch(
      `${baseUrl}/api/admin/customers?segment=PENDING&search=${encodeURIComponent(regBody.user.whatsappVerificationCode)}`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as {
      customers: Array<{ id: string; whatsappVerificationCode: string | null }>;
    };
    assert.ok(searchBody.customers.some((c) => c.id === regBody.user.id));

    // Admin approves customer via WhatsApp verification
    const approveRes = await fetch(`${baseUrl}/api/admin/customers/${regBody.user.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, ...CSRF_HEADER },
      body: JSON.stringify({ status: 'ACTIVE', verificationMethod: 'WHATSAPP' }),
    });
    assert.equal(approveRes.status, 200);
    const approveBody = (await approveRes.json()) as {
      customer: { status: string; verificationMethod: string };
    };
    assert.equal(approveBody.customer.status, 'ACTIVE');
    assert.equal(approveBody.customer.verificationMethod, 'WHATSAPP');

    // Customer can now place an order
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { Cookie: waCookie, ...CSRF_HEADER },
      body: buildOrderForm({
        name: 'عميل واتساب',
        phone: '779990005',
        zoneId: testZoneId,
        paymentId: testPaymentId,
        items: [{ productId: testSecondProductId, quantity: 1 }],
      }),
    });
    assert.equal(orderRes.status, 201);

    // Logout clears the session cookie cleanly
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: waCookie, ...CSRF_HEADER },
    });
    assert.equal(logoutRes.status, 200);
    const logoutBody = (await logoutRes.json()) as { ok?: boolean };
    assert.equal(logoutBody.ok, true);
    const clearedCookie = logoutRes.headers.get('set-cookie') ?? '';
    assert.match(clearedCookie, /paradise_session=;/);
    assert.match(clearedCookie, /(Expires=Thu, 01 Jan 1970|Max-Age=0)/i);
  });

  it('validates cart items, admin filters, image ownership, and true lowStockCount', async () => {
    // Cart validation endpoint returns live price & stock
    const cartRes = await fetch(`${baseUrl}/api/cart/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { productId: testSecondProductId, variantId: null },
          { productId: 'non-existent-id', variantId: null },
        ],
      }),
    });
    assert.equal(cartRes.status, 200);
    const cartBody = (await cartRes.json()) as {
      items: Array<{ productId: string; isAvailable: boolean; unitPriceYer: number; maxStock: number }>;
    };
    assert.equal(cartBody.items.length, 2);
    assert.equal(cartBody.items[0].isAvailable, true);
    assert.equal(cartBody.items[0].unitPriceYer, 7000);
    assert.equal(cartBody.items[1].isAvailable, false);

    // Invalid admin order status -> 400
    const badStatusRes = await fetch(`${baseUrl}/api/admin/orders?status=BOGUS`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(badStatusRes.status, 400);

    // Negative exchange rate preview -> 400
    const badPreviewRes = await fetch(`${baseUrl}/api/admin/currency-preview?rate=-5`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(badPreviewRes.status, 400);

    // Cross-product image ownership guard -> 404
    const img = await prisma.productImage.create({
      data: {
        productId: testSecondProductId,
        url: '/seed/test.jpg',
        publicId: 'test-key-ownership',
        isPrimary: true,
        sortOrder: 0,
      },
    });
    try {
      const hijackRes = await fetch(
        `${baseUrl}/api/admin/products/${testProductId}/images/${img.id}/primary`,
        {
          method: 'PATCH',
          headers: { Cookie: adminCookie, ...CSRF_HEADER },
        }
      );
      assert.equal(hijackRes.status, 404);
    } finally {
      await prisma.productImage.delete({ where: { id: img.id } });
    }

    // Create 9 low-stock products and verify dashboard lowStockCount > 8 (while list is capped at 8)
    const created = await Promise.all(
      Array.from({ length: 9 }).map((_, idx) =>
        prisma.product.create({
          data: {
            categoryId: testCategoryId,
            nameAr: `منتج مخزون منخفض ${idx}`,
            slug: `it-low-stock-${Date.now()}-${idx}`,
            priceYer: 1000,
            stock: 1,
            lowStockThreshold: 5,
            hasVariants: false,
            isActive: true,
          },
        })
      )
    );
    extraLowStockProductIds = created.map((p) => p.id);

    const dashRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(dashRes.status, 200);
    const dashBody = (await dashRes.json()) as {
      stats: { lowStockCount: number };
      lowStockProducts: unknown[];
    };
    assert.ok(dashBody.stats.lowStockCount >= 9, `Expected >= 9 lowStockCount, got ${dashBody.stats.lowStockCount}`);
    assert.equal(dashBody.lowStockProducts.length, 8);
  });
});
