import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { createApp } from '../app.js';

// Tiny valid 1x1 PNG magic-bytes buffer
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

let server: http.Server;
let baseUrl = '';
let adminCookie = '';
let customerCookie = '';
let testCategoryId = '';
let testZoneId = '';
let testPaymentId = '';
let testProductId = '';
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

    // Seed isolated test fixtures
    const adminHash = await bcrypt.hash('TestAdmin123!', 8);
    await prisma.user.upsert({
      where: { phone: '+967779990001' },
      update: { passwordHash: adminHash, role: 'ADMIN' },
      create: { name: 'Test Admin', phone: '+967779990001', passwordHash: adminHash, role: 'ADMIN' },
    });

    const custHash = await bcrypt.hash('TestCust123!', 8);
    await prisma.user.upsert({
      where: { phone: '+967779990002' },
      update: { passwordHash: custHash, role: 'CUSTOMER' },
      create: { name: 'Test Customer', phone: '+967779990002', passwordHash: custHash, role: 'CUSTOMER' },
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
        hasVariants: false,
        isActive: true,
      },
    });
    testProductId = prod.id;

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
  });

  after(async () => {
    // Cleanup test fixtures
    await prisma.order.deleteMany({ where: { shippingZoneId: testZoneId } });
    if (testProductId) await prisma.product.deleteMany({ where: { id: testProductId } });
    if (testPaymentId) await prisma.paymentAccount.deleteMany({ where: { id: testPaymentId } });
    if (testZoneId) await prisma.shippingZone.deleteMany({ where: { id: testZoneId } });
    if (testCategoryId) await prisma.category.deleteMany({ where: { id: testCategoryId } });
    await prisma.user.deleteMany({ where: { phone: { in: ['+967779990001', '+967779990002'] } } });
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

  it('prevents overselling under concurrent checkout requests for the last unit', async () => {
    const formA = buildOrderForm({
      name: 'عميل أ',
      phone: '771111111',
      zoneId: testZoneId,
      paymentId: testPaymentId,
      items: [{ productId: testProductId, quantity: 1 }],
    });
    const formB = buildOrderForm({
      name: 'عميل ب',
      phone: '772222222',
      zoneId: testZoneId,
      paymentId: testPaymentId,
      items: [{ productId: testProductId, quantity: 1 }],
    });

    const [resA, resB] = await Promise.all([
      fetch(`${baseUrl}/api/orders`, { method: 'POST', body: formA }),
      fetch(`${baseUrl}/api/orders`, { method: 'POST', body: formB }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const winningRes = resA.status === 201 ? resA : resB;
    const winningBody = (await winningRes.json()) as {
      order: { id: string; orderNumber: string; customerPhone: string; totalYer: number; totalSarSnapshot: number; exchangeRateSnapshot: number };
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
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ decision: 'REJECT_RETRY', rejectionReason: 'صورة الإيصال غير واضحة' }),
    });
    assert.equal(retryRes.status, 200);
    const retryBody = (await retryRes.json()) as { order: { status: string } };
    assert.equal(retryBody.order.status, 'RECEIPT_REJECTED_RETRY');

    // Stock should still be reserved (0) while awaiting retry
    const stockDuringRetry = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } });
    assert.equal(stockDuringRetry.stock, 0);

    // Customer re-uploads receipt using orderNumber + phone
    const reuploadForm = new FormData();
    reuploadForm.set('customerPhone', winningOrder.customerPhone);
    reuploadForm.set('senderName', 'اسم معدل');
    reuploadForm.set('transferReference', 'TX-NEW-999');
    reuploadForm.set('receipt', new Blob([TINY_PNG], { type: 'image/png' }), 'receipt2.png');

    const reuploadRes = await fetch(`${baseUrl}/api/orders/${winningOrder.orderNumber}/receipt`, {
      method: 'POST',
      body: reuploadForm,
    });
    assert.equal(reuploadRes.status, 200);
    const reuploadBody = (await reuploadRes.json()) as { order: { status: string; receipts: unknown[] } };
    assert.equal(reuploadBody.order.status, 'PENDING_PAYMENT_REVIEW');
    assert.equal(reuploadBody.order.receipts.length, 2);

    // Admin updates site exchange rate -> historical order snapshot must stay unchanged!
    const currentSite = await (await fetch(`${baseUrl}/api/site`)).json() as { settings: Record<string, unknown> };
    const updateRateRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        ...currentSite.settings,
        exchangeRateYerPerSar: 200,
      }),
    });
    assert.equal(updateRateRes.status, 200);

    const trackedRes = await fetch(`${baseUrl}/api/orders/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderNumber: winningOrder.orderNumber,
        customerPhone: winningOrder.customerPhone,
      }),
    });
    assert.equal(trackedRes.status, 200);
    const trackedBody = (await trackedRes.json()) as {
      order: { exchangeRateSnapshot: number; totalSarSnapshot: number };
    };
    assert.equal(trackedBody.order.exchangeRateSnapshot, 140);
    assert.equal(trackedBody.order.totalSarSnapshot, 110);

    // Admin rejects final -> cancels order & restores stock to 1
    const finalRejectRes = await fetch(`${baseUrl}/api/admin/orders/${winningOrder.id}/review-receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ decision: 'REJECT_FINAL', rejectionReason: 'لم يصل التحويل إلى الحساب' }),
    });
    assert.equal(finalRejectRes.status, 200);

    const stockAfterCancel = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } });
    assert.equal(stockAfterCancel.stock, 1);

    // Attempting to cancel again must not double-restore stock
    const secondCancelRes = await fetch(`${baseUrl}/api/admin/orders/${winningOrder.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'CANCELLED', note: 'تكرار' }),
    });
    assert.equal(secondCancelRes.status, 200);
    const stockAfterSecondCancel = await prisma.product.findUniqueOrThrow({ where: { id: testProductId } });
    assert.equal(stockAfterSecondCancel.stock, 1);
  });
});
