/**
 * [Yangi fayl] Miqdor tanlagich (− 1 +): mahsulot sahifasi va savatda bir xil ishlatiladi.
 */

import { cn } from '@/lib/utils';

interface QuantityStepperProps {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  labels: { decrease: string; increase: string };
  size?: 'sm' | 'md';
}

export function QuantityStepper({ value, min = 1, max, onChange, labels, size = 'md' }: QuantityStepperProps) {
  const button = cn(
    'flex items-center justify-center rounded-full bg-rose-soft text-rose transition active:scale-95 disabled:opacity-40',
    size === 'sm' ? 'h-7 w-7 text-base' : 'h-10 w-10 text-lg'
  );
  return (
    <div className="inline-flex items-center gap-3">
      <button type="button" className={button} aria-label={labels.decrease} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className={cn('min-w-6 text-center font-semibold tabular-nums', size === 'sm' ? 'text-sm' : 'text-base')} aria-live="polite">
        {value}
      </span>
      <button type="button" className={button} aria-label={labels.increase} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}
