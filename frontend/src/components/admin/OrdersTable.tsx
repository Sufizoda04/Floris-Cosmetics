'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { StatusBadge } from '@/components/admin/StatusBadge';
import type { AdminOrderListItem } from '@/lib/api';
import { adminText, formatDateTime, formatMoney } from '@/lib/utils';

/** Kompyuterda jadval, telefonda kartochkalar. Qator bosilsa buyurtma sahifasi ochiladi. */
export function OrdersTable({ orders }: { orders: AdminOrderListItem[] }) {
  const router = useRouter();
  const money = (order: AdminOrderListItem) => formatMoney(order.total, order.currency, 'uz');

  return (
    <>
      <div className="hidden overflow-x-auto rounded-3xl bg-surface lg:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              {['colNumber', 'colDate', 'colCustomer', 'colMarket', 'colTotal', 'colPayment', 'colDelivery', 'colBatch'].map((key) => (
                <th key={key} className="px-4 py-3 font-medium">
                  {adminText(`orders.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr
                key={order.id}
                onClick={() => router.push(`/admin/orders/${order.id}`)}
                className="cursor-pointer border-b border-line last:border-0 hover:bg-bg"
              >
                <td className="whitespace-nowrap px-4 py-3 font-semibold">
                  <Link href={`/admin/orders/${order.id}`} onClick={(event) => event.stopPropagation()}>
                    {order.order_number}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(order.created_at)}</td>
                <td className="px-4 py-3">
                  <p className="font-medium">{order.customer_name}</p>
                  <p className="whitespace-nowrap text-xs text-muted">{order.phone}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3">{adminText(`market.${order.market}`)}</td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums">
                  {money(order)}
                  <p className="text-xs font-normal text-muted">{adminText('common.pieces', { count: order.items_count })}</p>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge kind="payment" status={order.payment_status} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge kind="delivery" status={order.delivery_status} />
                </td>
                <td className="px-4 py-3 text-xs text-muted">{order.batch?.name ?? adminText('common.dash')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-2 lg:hidden">
        {orders.map((order) => (
          <li key={order.id}>
            <Link href={`/admin/orders/${order.id}`} className="flex flex-col gap-2 rounded-3xl bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{order.order_number}</p>
                  <p className="text-xs text-muted">
                    {formatDateTime(order.created_at)} · {adminText(`market.${order.market}`)}
                  </p>
                </div>
                <p className="font-bold tabular-nums">{money(order)}</p>
              </div>
              <p className="text-sm">
                {order.customer_name} <span className="text-muted">· {order.phone}</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge kind="payment" status={order.payment_status} />
                <StatusBadge kind="delivery" status={order.delivery_status} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
