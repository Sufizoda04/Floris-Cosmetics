import { Badge, type BadgeTone } from '@/components/ui/Badge';
import type { BatchStatus, DeliveryStatus, PaymentStatus, ReceiptStatus } from '@/lib/api';
import { adminText } from '@/lib/utils';

const PAYMENT_TONES: Record<PaymentStatus, BadgeTone> = { pending: 'warn', review: 'rose', paid: 'success', rejected: 'danger' };
const DELIVERY_TONES: Record<DeliveryStatus, BadgeTone> = {
  new: 'neutral',
  packed: 'rose',
  in_batch: 'rose',
  shipped: 'rose',
  arrived: 'success',
  delivered: 'success',
  handed_over: 'success',
};
const RECEIPT_TONES: Record<ReceiptStatus, BadgeTone> = { review: 'rose', approved: 'success', rejected: 'danger' };
const BATCH_TONES: Record<BatchStatus, BadgeTone> = { collecting: 'warn', shipped: 'rose', arrived: 'success', distributed: 'neutral' };

type StatusBadgeProps =
  | { kind: 'payment'; status: PaymentStatus }
  | { kind: 'delivery'; status: DeliveryStatus }
  | { kind: 'receipt'; status: ReceiptStatus }
  | { kind: 'batch'; status: BatchStatus };

export function StatusBadge(props: StatusBadgeProps) {
  const tone =
    props.kind === 'payment'
      ? PAYMENT_TONES[props.status]
      : props.kind === 'delivery'
        ? DELIVERY_TONES[props.status]
        : props.kind === 'receipt'
          ? RECEIPT_TONES[props.status]
          : BATCH_TONES[props.status];
  return <Badge tone={tone}>{adminText(`status.${props.kind}.${props.status}`)}</Badge>;
}
