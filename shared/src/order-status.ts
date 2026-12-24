export const ORDER_STATUSES = [
  'PENDING_PAYMENT_REVIEW',
  'RECEIPT_REJECTED_RETRY',
  'CONFIRMED',
  'PREPARING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT_REVIEW: 'بانتظار مراجعة الدفع',
  RECEIPT_REJECTED_RETRY: 'يحتاج إعادة رفع الإيصال',
  CONFIRMED: 'تم التأكيد',
  PREPARING: 'قيد التجهيز',
  SHIPPED: 'تم الشحن',
  DELIVERED: 'تم التوصيل',
  CANCELLED: 'ملغي',
};

export const ORDER_STATUS_DESCRIPTIONS: Record<OrderStatus, string> = {
  PENDING_PAYMENT_REVIEW: 'تم استلام طلبك وإيصالك وحجز المنتجات مؤقتاً لحين مراجعة التحويل من الإدارة.',
  RECEIPT_REJECTED_RETRY: 'لم يُقبل الإيصال الحالي. يرجى مراجعة السبب وإعادة رفع إيصال واضح لاستكمال الطلب.',
  CONFIRMED: 'تم تأكيد استلام المبلغ بنجاح وجاري تحويل الطلب لمرحلة التجهيز.',
  PREPARING: 'نقوم الآن بتجهيز وتغليف طلبك بعناية.',
  SHIPPED: 'تم تسليم الطلب لشركة التوصيل وهو في طريقه إليك.',
  DELIVERED: 'تم توصيل الطلب بنجاح. شكراً لتسوقك من بارادايس!',
  CANCELLED: 'تم إلغاء الطلب وإعادة الكميات إلى المخزون.',
};

export const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT_REVIEW: ['CONFIRMED', 'RECEIPT_REJECTED_RETRY', 'CANCELLED'],
  RECEIPT_REJECTED_RETRY: ['PENDING_PAYMENT_REVIEW', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

export const RESTOCK_ON_CANCEL_FROM: readonly OrderStatus[] = [
  'PENDING_PAYMENT_REVIEW',
  'RECEIPT_REJECTED_RETRY',
  'CONFIRMED',
  'PREPARING',
];

export const RECEIPT_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED_RETRY',
  'REJECTED_FINAL',
] as const;

export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  PENDING: 'قيد المراجعة',
  APPROVED: 'مقبول',
  REJECTED_RETRY: 'مرفوض (إعادة رفع)',
  REJECTED_FINAL: 'مرفوض نهائياً',
};
