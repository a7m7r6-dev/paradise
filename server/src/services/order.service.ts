import crypto from 'node:crypto';
import type { OrderStatus, Prisma } from '@prisma/client';
import {
  canTransitionOrderStatus,
  convertYerToSar,
  RESTOCK_ON_CANCEL_FROM,
  type CreateOrderPayload,
  type ReviewReceiptInput,
  type SarRoundingMode,
} from '@paradise/shared';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/errors.js';
import type { DetectedImageFormat } from '../utils/file-validation.js';
import { deleteStoredAsset, uploadPrivateReceipt } from './storage.service.js';

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `PRD-${y}${m}${d}-${rand}`;
}

async function restoreOrderStockTx(
  tx: Prisma.TransactionClient,
  orderId: string
): Promise<boolean> {
  // Atomic guard ensures stock can never be restored twice even under concurrent requests.
  const locked = await tx.order.updateMany({
    where: { id: orderId, stockRestored: false },
    data: { stockRestored: true },
  });

  if (locked.count === 0) {
    return false;
  }

  const items = await tx.orderItem.findMany({ where: { orderId } });
  for (const item of items) {
    if (item.variantId) {
      await tx.productVariant.updateMany({
        where: { id: item.variantId },
        data: { stock: { increment: item.quantity } },
      });
    } else if (item.productId) {
      await tx.product.updateMany({
        where: { id: item.productId },
        data: { stock: { increment: item.quantity } },
      });
    }
  }
  return true;
}

export interface CreateOrderParams {
  payload: CreateOrderPayload;
  userId: string | null;
  receiptBuffer: Buffer;
  receiptFormat: DetectedImageFormat;
}

export async function createOrderWithReceipt(params: CreateOrderParams) {
  const { payload, userId, receiptBuffer, receiptFormat } = params;

  // Consolidate duplicate (productId, variantId) lines so stock check & items stay clean.
  const consolidated = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
  for (const rawItem of payload.items) {
    const key = `${rawItem.productId}:${rawItem.variantId ?? 'BASE'}`;
    const existing = consolidated.get(key);
    if (existing) {
      existing.quantity += rawItem.quantity;
    } else {
      consolidated.set(key, {
        productId: rawItem.productId,
        variantId: rawItem.variantId ?? null,
        quantity: rawItem.quantity,
      });
    }
  }
  const requestedItems = Array.from(consolidated.values());

  // Upload receipt first only after pre-validating zone/payment/items? Actually upload right before DB tx
  // and delete if tx fails, so DB row lock duration stays minimal!
  let uploadedReceipt: { publicId: string; provider: string; format: string } | null = null;

  try {
    // Quick pre-checks before upload to avoid unnecessary uploads on bad requests.
    const [preZone, preAccount] = await Promise.all([
      prisma.shippingZone.findFirst({ where: { id: payload.shippingZoneId, isActive: true } }),
      prisma.paymentAccount.findFirst({ where: { id: payload.paymentAccountId, isActive: true } }),
    ]);
    if (!preZone) {
      throw new AppError(400, 'منطقة الشحن المختارة غير متاحة', 'INVALID_SHIPPING_ZONE');
    }
    if (!preAccount) {
      throw new AppError(400, 'حساب الدفع المختار غير متاح', 'INVALID_PAYMENT_ACCOUNT');
    }

    uploadedReceipt = await uploadPrivateReceipt(receiptBuffer, receiptFormat);

    const createdOrder = await prisma.$transaction(async (tx) => {
      const settings = await tx.siteSettings.findUnique({ where: { id: 1 } });
      if (!settings) {
        throw new AppError(500, 'إعدادات المتجر غير مهيأة بعد', 'SETTINGS_MISSING');
      }

      const exchangeRate = Number(settings.exchangeRateYerPerSar);
      const roundingMode = settings.sarRoundingMode as SarRoundingMode;

      const shippingZone = await tx.shippingZone.findFirst({
        where: { id: payload.shippingZoneId, isActive: true },
      });
      if (!shippingZone) {
        throw new AppError(400, 'منطقة الشحن المختارة غير متاحة', 'INVALID_SHIPPING_ZONE');
      }

      const paymentAccount = await tx.paymentAccount.findFirst({
        where: { id: payload.paymentAccountId, isActive: true },
      });
      if (!paymentAccount) {
        throw new AppError(400, 'حساب الدفع المختار غير متاح', 'INVALID_PAYMENT_ACCOUNT');
      }

      let subtotalYer = 0;
      const orderItemsData: Prisma.OrderItemCreateWithoutOrderInput[] = [];

      for (const reqItem of requestedItems) {
        const product = await tx.product.findFirst({
          where: { id: reqItem.productId, isActive: true },
          include: {
            images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
          },
        });

        if (!product) {
          throw new AppError(404, 'أحد المنتجات في سلتك لم يعد متاحاً', 'PRODUCT_UNAVAILABLE');
        }

        if (product.hasVariants) {
          if (!reqItem.variantId) {
            throw new AppError(
              400,
              `يرجى اختيار الخيار (المقاس/اللون) للمنتج: ${product.nameAr}`,
              'VARIANT_REQUIRED'
            );
          }

          const variant = await tx.productVariant.findFirst({
            where: { id: reqItem.variantId, productId: product.id, isActive: true },
          });
          if (!variant) {
            throw new AppError(
              404,
              `الخيار المطلوب للمنتج ${product.nameAr} غير متوفر`,
              'VARIANT_UNAVAILABLE'
            );
          }

          // Atomic conditional decrement to prevent overselling under concurrent requests.
          const decrement = await tx.productVariant.updateMany({
            where: { id: variant.id, isActive: true, stock: { gte: reqItem.quantity } },
            data: { stock: { decrement: reqItem.quantity } },
          });
          if (decrement.count === 0) {
            throw new AppError(
              409,
              `الكمية المطلوبة غير متوفرة حالياً للمنتج: ${product.nameAr} (${variant.labelAr})`,
              'INSUFFICIENT_STOCK'
            );
          }

          const unitPriceYer = variant.priceYer ?? product.priceYer;
          const lineTotalYer = unitPriceYer * reqItem.quantity;
          const unitPriceSar = convertYerToSar(unitPriceYer, exchangeRate, roundingMode);
          const lineTotalSar = convertYerToSar(lineTotalYer, exchangeRate, roundingMode);
          subtotalYer += lineTotalYer;

          orderItemsData.push({
            product: { connect: { id: product.id } },
            variant: { connect: { id: variant.id } },
            productNameAr: product.nameAr,
            variantLabelAr: variant.labelAr,
            imageUrl: product.images[0]?.url ?? null,
            sku: variant.sku ?? product.sku,
            unitPriceYer,
            unitPriceSar,
            quantity: reqItem.quantity,
            lineTotalYer,
            lineTotalSar,
          });
        } else {
          const decrement = await tx.product.updateMany({
            where: { id: product.id, isActive: true, stock: { gte: reqItem.quantity } },
            data: { stock: { decrement: reqItem.quantity } },
          });
          if (decrement.count === 0) {
            throw new AppError(
              409,
              `الكمية المطلوبة غير متوفرة حالياً للمنتج: ${product.nameAr}`,
              'INSUFFICIENT_STOCK'
            );
          }

          const unitPriceYer = product.priceYer;
          const lineTotalYer = unitPriceYer * reqItem.quantity;
          const unitPriceSar = convertYerToSar(unitPriceYer, exchangeRate, roundingMode);
          const lineTotalSar = convertYerToSar(lineTotalYer, exchangeRate, roundingMode);
          subtotalYer += lineTotalYer;

          orderItemsData.push({
            product: { connect: { id: product.id } },
            productNameAr: product.nameAr,
            variantLabelAr: null,
            imageUrl: product.images[0]?.url ?? null,
            sku: product.sku,
            unitPriceYer,
            unitPriceSar,
            quantity: reqItem.quantity,
            lineTotalYer,
            lineTotalSar,
          });
        }
      }

      const threshold = settings.freeShippingThresholdYer;
      const qualifiesFreeShipping = threshold !== null && threshold > 0 && subtotalYer >= threshold;
      const shippingFeeYer = qualifiesFreeShipping ? 0 : shippingZone.feeYer;
      const totalYer = subtotalYer + shippingFeeYer;

      const subtotalSarSnapshot = convertYerToSar(subtotalYer, exchangeRate, roundingMode);
      const shippingFeeSarSnapshot = convertYerToSar(shippingFeeYer, exchangeRate, roundingMode);
      const totalSarSnapshot = convertYerToSar(totalYer, exchangeRate, roundingMode);

      const orderNumber = generateOrderNumber();

      return tx.order.create({
        data: {
          orderNumber,
          userId: userId ?? undefined,
          status: 'PENDING_PAYMENT_REVIEW',
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          shippingZoneId: shippingZone.id,
          cityNameSnapshot: shippingZone.nameAr,
          addressDetails: payload.addressDetails,
          customerNotes: payload.customerNotes,
          subtotalYer,
          shippingFeeYer,
          totalYer,
          exchangeRateSnapshot: exchangeRate,
          sarRoundingModeSnapshot: roundingMode,
          subtotalSarSnapshot,
          shippingFeeSarSnapshot,
          totalSarSnapshot,
          paymentAccountId: paymentAccount.id,
          paymentMethodNameSnapshot: paymentAccount.nameAr,
          paymentAccountSnapshot: paymentAccount.accountNumber,
          paymentCurrencySnapshot: paymentAccount.currency,
          items: { create: orderItemsData },
          receipts: {
            create: {
              storageProvider: uploadedReceipt!.provider,
              publicId: uploadedReceipt!.publicId,
              format: uploadedReceipt!.format,
              status: 'PENDING',
              senderName: payload.senderName,
              transferReference: payload.transferReference,
            },
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: 'PENDING_PAYMENT_REVIEW',
              note: 'تم إنشاء الطلب وحجز المخزون بانتظار مراجعة إيصال الدفع',
              changedById: userId ?? undefined,
            },
          },
        },
        include: {
          items: true,
          receipts: true,
          statusHistory: true,
        },
      });
    });

    return createdOrder;
  } catch (err) {
    // Cleanup orphaned uploaded receipt if DB transaction fails
    if (uploadedReceipt) {
      await deleteStoredAsset(uploadedReceipt.publicId, 'authenticated');
    }
    throw err;
  }
}

export async function reuploadOrderReceipt(params: {
  orderNumber: string;
  normalizedPhone: string;
  senderName: string;
  transferReference: string;
  receiptBuffer: Buffer;
  receiptFormat: DetectedImageFormat;
  userId: string | null;
}) {
  const existing = await prisma.order.findFirst({
    where: {
      orderNumber: params.orderNumber.toUpperCase(),
      customerPhone: params.normalizedPhone,
    },
  });

  if (!existing) {
    throw new AppError(404, 'لم يتم العثور على طلب مطابق لرقم الطلب ورقم الهاتف', 'ORDER_NOT_FOUND');
  }

  if (existing.status !== 'RECEIPT_REJECTED_RETRY') {
    throw new AppError(
      400,
      'لا يمكن إعادة رفع الإيصال إلا للطلبات المرفوض إيصالها مع إتاحة إعادة الرفع',
      'RECEIPT_RETRY_NOT_ALLOWED'
    );
  }

  const uploaded = await uploadPrivateReceipt(params.receiptBuffer, params.receiptFormat);

  try {
    return await prisma.$transaction(async (tx) => {
      const updatedGuard = await tx.order.updateMany({
        where: { id: existing.id, status: 'RECEIPT_REJECTED_RETRY' },
        data: { status: 'PENDING_PAYMENT_REVIEW' },
      });
      if (updatedGuard.count === 0) {
        throw new AppError(409, 'تغيرت حالة الطلب، يرجى تحديث الصفحة', 'ORDER_STATE_CONFLICT');
      }

      await tx.paymentReceipt.create({
        data: {
          orderId: existing.id,
          storageProvider: uploaded.provider,
          publicId: uploaded.publicId,
          format: uploaded.format,
          status: 'PENDING',
          senderName: params.senderName,
          transferReference: params.transferReference,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.id,
          fromStatus: 'RECEIPT_REJECTED_RETRY',
          toStatus: 'PENDING_PAYMENT_REVIEW',
          note: 'قام العميل بإعادة رفع إيصال تحويل جديد',
          changedById: params.userId ?? undefined,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: existing.id },
        include: { items: true, receipts: true, statusHistory: true },
      });
    });
  } catch (err) {
    await deleteStoredAsset(uploaded.publicId, 'authenticated');
    throw err;
  }
}

export async function reviewOrderReceipt(
  orderId: string,
  input: ReviewReceiptInput,
  adminUserId: string
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { receipts: { orderBy: { uploadedAt: 'desc' }, take: 1 } },
    });
    if (!order) {
      throw new AppError(404, 'الطلب غير موجود', 'ORDER_NOT_FOUND');
    }
    if (order.status !== 'PENDING_PAYMENT_REVIEW') {
      throw new AppError(
        400,
        'لا يمكن مراجعة الإيصال إلا عندما يكون الطلب في حالة بانتظار مراجعة الدفع',
        'INVALID_ORDER_STATUS'
      );
    }
    const latestReceipt = order.receipts[0];
    if (!latestReceipt) {
      throw new AppError(400, 'لا يوجد إيصال مرفق لهذا الطلب', 'RECEIPT_NOT_FOUND');
    }

    const now = new Date();

    if (input.decision === 'APPROVE') {
      await tx.paymentReceipt.update({
        where: { id: latestReceipt.id },
        data: {
          status: 'APPROVED',
          rejectionReason: '',
          reviewedAt: now,
          reviewedById: adminUserId,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'CONFIRMED',
          adminNotes: input.adminNote || order.adminNotes,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: 'CONFIRMED',
          note: input.adminNote || 'تم قبول إيصال الدفع وتأكيد الطلب',
          changedById: adminUserId,
        },
      });
    } else if (input.decision === 'REJECT_RETRY') {
      await tx.paymentReceipt.update({
        where: { id: latestReceipt.id },
        data: {
          status: 'REJECTED_RETRY',
          rejectionReason: input.rejectionReason,
          reviewedAt: now,
          reviewedById: adminUserId,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'RECEIPT_REJECTED_RETRY',
          adminNotes: input.adminNote || order.adminNotes,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: 'RECEIPT_REJECTED_RETRY',
          note: `تم طلب إعادة رفع الإيصال: ${input.rejectionReason}`,
          changedById: adminUserId,
        },
      });
    } else {
      // REJECT_FINAL -> cancel order and restore stock exactly once
      await tx.paymentReceipt.update({
        where: { id: latestReceipt.id },
        data: {
          status: 'REJECTED_FINAL',
          rejectionReason: input.rejectionReason,
          reviewedAt: now,
          reviewedById: adminUserId,
        },
      });

      await restoreOrderStockTx(tx, order.id);

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          adminNotes: input.adminNote || order.adminNotes,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: 'CANCELLED',
          note: `رفض نهائي وإلغاء الطلب مع إعادة المخزون: ${input.rejectionReason}`,
          changedById: adminUserId,
        },
      });
    }

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true, receipts: true, statusHistory: true },
    });
  });
}

export async function updateOrderStatus(
  orderId: string,
  targetStatus: OrderStatus,
  note: string,
  adminUserId: string
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new AppError(404, 'الطلب غير موجود', 'ORDER_NOT_FOUND');
    }

    if (order.status === targetStatus) {
      return tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { items: true, receipts: true, statusHistory: true },
      });
    }

    if (!canTransitionOrderStatus(order.status, targetStatus)) {
      throw new AppError(
        400,
        `لا يمكن تحويل حالة الطلب من ${order.status} إلى ${targetStatus}`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    let restockMessage = '';
    if (targetStatus === 'CANCELLED' && RESTOCK_ON_CANCEL_FROM.includes(order.status)) {
      const restored = await restoreOrderStockTx(tx, order.id);
      if (restored) restockMessage = ' (تمت إعادة المخزون)';
    }

    await tx.order.update({
      where: { id: order.id },
      data: { status: targetStatus },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: targetStatus,
        note: `${note || 'تحديث حالة الطلب'}${restockMessage}`,
        changedById: adminUserId,
      },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true, receipts: true, statusHistory: true },
    });
  });
}
