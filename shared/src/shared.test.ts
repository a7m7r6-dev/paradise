import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { convertYerToSar } from './currency.js';
import { normalizePhoneNumber } from './phone.js';
import { canTransitionOrderStatus } from './order-status.js';
import {
  currencyPreviewQuerySchema,
  productSchema,
  verifyActivationCodeSchema,
} from './schemas.js';

describe('convertYerToSar', () => {
  it('ceils to whole SAR integer by default without floating-point overshoot', () => {
    assert.equal(convertYerToSar(1400, 140, 'CEIL_INT'), 10);
    assert.equal(convertYerToSar(1401, 140, 'CEIL_INT'), 11);
    assert.equal(convertYerToSar(25000, 140, 'CEIL_INT'), 179);
    assert.equal(convertYerToSar(5300, 530, 'CEIL_INT'), 10);
    assert.equal(convertYerToSar(5301, 530, 'CEIL_INT'), 11);
  });

  it('supports nearest half, nearest int, and exact 2 decimals', () => {
    assert.equal(convertYerToSar(1470, 140, 'NEAREST_HALF'), 10.5);
    assert.equal(convertYerToSar(1440, 140, 'NEAREST_INT'), 10);
    assert.equal(convertYerToSar(1480, 140, 'NEAREST_INT'), 11);
    assert.equal(convertYerToSar(1000, 140, 'EXACT_2'), 7.14);
  });

  it('returns 0 for zero or negative amounts', () => {
    assert.equal(convertYerToSar(0, 140, 'CEIL_INT'), 0);
    assert.equal(convertYerToSar(-500, 140, 'CEIL_INT'), 0);
  });
});

describe('normalizePhoneNumber', () => {
  it('normalizes Yemeni local, 0-prefixed, Arabic digits, and 00-prefixed phones', () => {
    assert.equal(normalizePhoneNumber('771234567'), '+967771234567');
    assert.equal(normalizePhoneNumber('0781234567'), '+967781234567');
    assert.equal(normalizePhoneNumber('00967 73 123 4567'), '+967731234567');
    assert.equal(normalizePhoneNumber('٧٧١٢٣٤٥٦٧'), '+967771234567');
  });

  it('normalizes Saudi and valid international phones', () => {
    assert.equal(normalizePhoneNumber('0551234567'), '+966551234567');
    assert.equal(normalizePhoneNumber('551234567'), '+966551234567');
    assert.equal(normalizePhoneNumber('+971501234567'), '+971501234567');
  });

  it('rejects invalid numbers', () => {
    assert.equal(normalizePhoneNumber('12345'), null);
    assert.equal(normalizePhoneNumber('+967111111111'), null);
    assert.equal(normalizePhoneNumber('abc'), null);
  });
});

describe('canTransitionOrderStatus', () => {
  it('enforces valid order lifecycle transitions', () => {
    assert.equal(canTransitionOrderStatus('PENDING_PAYMENT_REVIEW', 'CONFIRMED'), true);
    assert.equal(canTransitionOrderStatus('PENDING_PAYMENT_REVIEW', 'RECEIPT_REJECTED_RETRY'), true);
    assert.equal(canTransitionOrderStatus('RECEIPT_REJECTED_RETRY', 'PENDING_PAYMENT_REVIEW'), true);
    assert.equal(canTransitionOrderStatus('PENDING_PAYMENT_REVIEW', 'DELIVERED'), false);
    assert.equal(canTransitionOrderStatus('CANCELLED', 'CONFIRMED'), false);
    assert.equal(canTransitionOrderStatus('DELIVERED', 'CANCELLED'), false);
  });
});

describe('schemas validation', () => {
  it('rejects compareAtPriceYer <= priceYer in productSchema', () => {
    const base = {
      categoryId: 'cat-1',
      nameAr: 'منتج تجريبي',
      slug: 'test-product',
      priceYer: 10000,
    };
    assert.equal(productSchema.safeParse({ ...base, compareAtPriceYer: 10000 }).success, false);
    assert.equal(productSchema.safeParse({ ...base, compareAtPriceYer: 9000 }).success, false);
    assert.equal(productSchema.safeParse({ ...base, compareAtPriceYer: 12000 }).success, true);
    assert.equal(productSchema.safeParse({ ...base, compareAtPriceYer: null }).success, true);
  });

  it('normalizes Arabic-Indic digits in verifyActivationCodeSchema', () => {
    assert.deepEqual(verifyActivationCodeSchema.parse({ code: '١٢٣٤٥٦' }), { code: '123456' });
    assert.deepEqual(verifyActivationCodeSchema.parse({ code: ' 654 321 ' }), { code: '654321' });
    assert.equal(verifyActivationCodeSchema.safeParse({ code: '12345' }).success, false);
    assert.equal(verifyActivationCodeSchema.safeParse({ code: 'abcdef' }).success, false);
  });

  it('validates currencyPreviewQuerySchema bounds and rounding mode', () => {
    assert.equal(currencyPreviewQuerySchema.safeParse({ amountYer: 1400, rate: -10 }).success, false);
    assert.equal(currencyPreviewQuerySchema.safeParse({ amountYer: 1400, rate: 140, mode: 'BAD' }).success, false);
    const ok = currencyPreviewQuerySchema.parse({ amountYer: '14000', rate: '140', mode: 'EXACT_2' });
    assert.equal(ok.amountYer, 14000);
    assert.equal(ok.rate, 140);
    assert.equal(ok.mode, 'EXACT_2');
  });
});
