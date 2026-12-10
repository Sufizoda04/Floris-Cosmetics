import type { PickListRow } from '@/lib/api';
import { adminText, pickLocalized } from '@/lib/utils';

const kg = (grams: number) => (Math.round(grams / 10) / 100).toString();

/** Reys uchun yig'ish ro'yxati: mahsulot × umumiy soni va og'irligi. */
export function BatchPickList({ rows, totals }: { rows: PickListRow[]; totals: { items: number; weight_g: number } }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            <th className="py-2 pr-3 font-medium">{adminText('batches.pickProduct')}</th>
            <th className="py-2 pr-3 text-right font-medium">{adminText('batches.pickQty')}</th>
            <th className="py-2 text-right font-medium">{adminText('batches.pickWeight')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.product_id ?? 'x'}-${index}`} className="border-b border-line last:border-0">
              <td className="py-2 pr-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-rose">{row.brand}</p>
                <p className="font-medium">{pickLocalized(row.name, 'uz')}</p>
              </td>
              <td className="py-2 pr-3 text-right text-base font-bold tabular-nums">× {row.quantity}</td>
              <td className="whitespace-nowrap py-2 text-right tabular-nums text-muted">{adminText('batches.kg', { kg: kg(row.total_weight_g) })}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-line font-bold">
            <td className="py-2 pr-3">{adminText('batches.total')}</td>
            <td className="py-2 pr-3 text-right tabular-nums">× {totals.items}</td>
            <td className="whitespace-nowrap py-2 text-right tabular-nums">{adminText('batches.kg', { kg: kg(totals.weight_g) })}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
