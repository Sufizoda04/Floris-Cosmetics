'use client';

import Link from 'next/link';
import { useCart } from '@/hooks/useCart';
import { useTranslation } from '@/hooks/useTranslation';
import { haptic } from '@/hooks/useTelegram';
import { PriceTag } from '@/components/features/PriceTag';
import { Badge } from '@/components/ui/Badge';
import type { Product } from '@/lib/api';

export function ProductCard({ product }: { product: Product }) {
  const { t, pick } = useTranslation();
  const cart = useCart();
  const inCart = cart.quantityOf(product.id);
  const name = pick(product.name);
  const image = product.images[0];
  const href = `/product/${product.id}`;

  return (
    <article className="flex flex-col gap-2 overflow-hidden rounded-3xl bg-surface p-2.5 shadow-[0_1px_2px_rgba(58,42,46,0.06)]">
      <div className="relative">
        <Link href={href} className="block aspect-square overflow-hidden rounded-2xl bg-rose-soft" tabIndex={-1} aria-hidden>
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center font-serif text-3xl text-rose/60">F</span>
          )}
        </Link>
        {!product.in_stock && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-surface/60">
            <Badge tone="neutral">{t('catalog.outOfStock')}</Badge>
          </div>
        )}
        {product.in_stock && (
          <button
            type="button"
            aria-label={inCart > 0 ? t('catalog.inCart', { count: inCart }) : t('catalog.addToCart')}
            onClick={() => {
              haptic('light');
              cart.add(product, inCart + 1);
            }}
            disabled={inCart >= product.stock}
            className="absolute bottom-2 right-2 flex h-9 min-w-9 items-center justify-center rounded-full bg-rose px-2.5 text-sm font-bold text-on-rose shadow-md transition active:scale-95 disabled:opacity-50"
          >
            {inCart > 0 ? inCart : '+'}
          </button>
        )}
      </div>
      <Link href={href} className="flex flex-col gap-0.5 px-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-rose">{product.brand}</span>
        <h3 className="line-clamp-2 min-h-[2.5em] text-[13px] leading-tight font-medium">{name}</h3>
      </Link>
      <PriceTag amount={product.price} currency={product.currency} cargoNote="short" className="px-1" />
    </article>
  );
}
