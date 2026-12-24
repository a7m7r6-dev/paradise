import { ORDER_STATUS_LABELS, type OrderStatus } from '@paradise/shared';

const STATUS_STYLES: Record<OrderStatus, string> = {
  PENDING_PAYMENT_REVIEW: 'bg-sun/35 text-ink-deep border border-sun-hover/50',
  RECEIPT_REJECTED_RETRY: 'bg-amber-200/80 text-amber-950 border border-amber-500/40',
  CONFIRMED: 'bg-olive text-sand-white border border-olive-dark/40',
  PREPARING: 'bg-olive/18 text-olive-deep border border-olive/35',
  SHIPPED: 'bg-sky-100 text-sky-900 border border-sky-300',
  DELIVERED: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
  CANCELLED: 'bg-rose-100 text-rose-900 border border-rose-300',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${STATUS_STYLES[status]}`}
    >
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}
