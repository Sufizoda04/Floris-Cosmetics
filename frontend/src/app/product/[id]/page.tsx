'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ApiError, appApi, type Product } from '@/lib/api';
import { useMarket } from '@/hooks/useMarket';
import { useCart } from '@/hooks/useCart';
import { useTranslation } from '@/hooks/useTranslation';
import { haptic, useBackButton } from '@/hooks/useTelegram';
import { Header } from '@/components/layout/Header';
import { MainButton } from '@/components/layout/MainButton';
import { PriceTag } from '@/components/features/PriceTag';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { Skeleton } from '@/components/ui/Skeleton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { MAX_QUANTITY } from '@/store/cartStore';

export default function ProductPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const { t, pick, money, weight, errorText } = useTranslation();
  const { market } = useMarket();
  const cart = useCart();
  const inCart = cart.quantityOf(id);

  const [product, setProduct] = useState<Product | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(Math.max(inCart, 1));
  const [added, setAdded] = useState(false);
  const [activeImage, setActiveImage] = useState(0);

  useBackButton(() => (window.history.length > 1 ? router.back() : router.push('/')));

  useEffect(() => {
    let cancelled = false;
    setErrorCode(null);
    appApi
      .product(id, market)
      .then((data) => !cancelled && setProduct(data))
      .catch((err: unknown) => !cancelled && setErrorCode(err instanceof ApiError ? err.code : 'generic'));
    return () => {
      cancelled = true;
    };
  }, [id, market]);

  if (errorCode) {
    return (
      <>
        <Header />
        <main className="flex flex-col items-center gap-4 px-6 py-20 text-center">
          <p className="font-serif text-xl">{errorCode === 'PRODUCT_NOT_FOUND' ? t('product.notFound') : errorText(errorCode)}</p>
          <Button variant="secondary" onClick={() => router.push('/')}>
            {t('cart.goToCatalog')}
          </Button>
        </main>
      </>
    );
  }

  if (!product) {
    return (
      <>
        <Header />
        <main className="flex flex-col gap-4 px-4">
          <Skeleton className="aspect-square w-full rounded-3xl" />
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-8 w-1/3" />
        </main>
      </>
    );
  }

  const name = pick(product.name);
  const description = pick(product.description);
  const maxQuantity = Math.min(MAX_QUANTITY, product.stock);

  function addToCart() {
    if (!product) return;
    cart.add(product, quantity);
    haptic('success');
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  }

  return (
    <>
      <Header />
      <main className="flex flex-col gap-5 px-4 pb-40">
        <div className="relative overflow-hidden rounded-3xl bg-rose-soft">
          {product.images.length > 0 ? (
            <div
              className="no-scrollbar flex aspect-square snap-x snap-mandatory overflow-x-auto"
              onScroll={(event) => {
                const target = event.currentTarget;
                setActiveImage(Math.round(target.scrollLeft / target.clientWidth));
              }}
            >
              {product.images.map((src, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt={`${name} ${index + 1}`} loading={index === 0 ? 'eager' : 'lazy'} className="h-full w-full shrink-0 snap-center object-cover" />
              ))}
            </div>
          ) : (
            <div className="flex aspect-square items-center justify-center font-serif text-6xl text-rose/50" aria-hidden>
              F
            </div>
          )}
          {product.images.length > 1 && (
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
              {product.images.map((src, index) => (
                <span key={src} className={`h-1.5 rounded-full transition-all ${index === activeImage ? 'w-4 bg-rose' : 'w-1.5 bg-surface/80'}`} />
              ))}
            </div>
          )}
        </div>

        <section className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-rose">{product.brand}</span>
          <h1 className="font-serif text-3xl leading-tight font-semibold">{name}</h1>
          <div className="flex items-end justify-between gap-3">
            <PriceTag amount={product.price} currency={product.currency} cargoNote="full" size="lg" />
            <span className="text-xs text-muted">{weight(product.weight_g)}</span>
          </div>
        </section>

        {product.in_stock ? (
          <section className="flex items-center justify-between rounded-3xl bg-surface px-4 py-3">
            <div>
              <p className="text-sm font-medium">{t('product.quantity')}</p>
              <p className="text-[11px] text-muted">{t('product.left', { count: product.stock })}</p>
            </div>
            <QuantityStepper
              value={Math.min(quantity, maxQuantity)}
              max={maxQuantity}
              onChange={setQuantity}
              labels={{ decrease: t('common.decrease'), increase: t('common.increase') }}
            />
          </section>
        ) : (
          <Badge tone="neutral" className="self-start px-4 py-1.5 text-sm">
            {t('product.outOfStock')}
          </Badge>
        )}

        {added && (
          <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 text-center text-sm font-medium text-success">
            ✓ {t('product.added')}
          </p>
        )}

        {description && (
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">{t('product.description')}</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink/80">{description}</p>
          </section>
        )}
      </main>

      <MainButton
        aboveNavigation={false}
        visible={product.in_stock}
        text={t(inCart > 0 ? 'product.updateCart' : 'product.addToCart', {
          total: money(product.price * Math.min(quantity, maxQuantity), product.currency),
        })}
        onClick={addToCart}
      />
    </>
  );
}
