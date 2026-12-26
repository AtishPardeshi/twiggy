import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import type { CartView, OfferRecord } from '../types';
import { CopyButton } from '../components/Dialogs';
import { ErrorNote } from '../components/Primitives';

function headline(o: OfferRecord): string {
  if (o.discount_type === 'percent') return `${o.discount_value}%`;
  if (o.discount_type === 'flat') return `₹${o.discount_value}`;
  return 'Free';
}

export function OffersPage({
  cart,
  onCartUpdated,
  onGoExplore,
}: {
  cart: CartView | null;
  onCartUpdated: (cart: CartView, message: string) => void;
  onGoExplore: () => void;
}) {
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [applying, setApplying] = useState<string | null>(null);

  useEffect(() => {
    api
      .listOffers()
      .then((res) => setOffers(res.offers))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load offers.'))
      .finally(() => setLoading(false));
  }, []);

  const handleApply = async (code: string) => {
    setApplying(code);
    setError('');
    try {
      const res = await api.applyPromo(code);
      onCartUpdated(res.cart, `Promo ${code} applied to your cart`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply promo code.');
    } finally {
      setApplying(null);
    }
  };

  const subtotal = cart?.pricing.subtotal ?? 0;
  const hasItems = Boolean(cart && cart.items.length > 0);

  return (
    <div className="mx-auto max-w-[1080px] px-4 pt-7 pb-20 sm:px-6 sm:pt-10">
      <h1 className="display text-[38px] sm:text-[52px]">Offers</h1>
      <p className="mt-3 max-w-lg text-[16px] text-ink-muted">
        {hasItems
          ? `Your order from ${cart?.restaurant_name} is at ₹${subtotal} before fees. One code per order.`
          : 'One code per order. Add food first, then come back or type the code at checkout.'}
        {!hasItems && (
          <>
            {' '}
            <button type="button" onClick={onGoExplore} className="text-link text-ink">
              Browse restaurants
            </button>
          </>
        )}
      </p>

      {error && (
        <div className="mt-6">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      <ul className="mt-8 border-t border-ink">
        {loading &&
          [1, 2, 3, 4].map((i) => (
            <li key={i} className="border-b border-border py-6" aria-hidden="true">
              <Skeleton className="h-14 w-full bg-surface-subtle" />
            </li>
          ))}
        {offers.map((offer) => {
          const isApplied = cart?.pricing.promo_code === offer.code;
          const short = offer.min_order - subtotal;
          return (
            <li
              key={offer.code}
              className="grid grid-cols-[96px_minmax(0,1fr)] items-start gap-x-4 gap-y-3 border-b border-border py-6 sm:items-center sm:gap-x-8 sm:grid-cols-[150px_minmax(0,1fr)_auto]"
            >
              <p className="display text-[44px] text-primary sm:text-[64px]">{headline(offer)}</p>
              <div>
                <h2 className="text-[19px] font-semibold">{offer.title}</h2>
                <p className="mt-0.5 text-[15px] text-ink-muted">{offer.description}</p>
                {hasItems && !isApplied && short > 0 && (
                  <p className="mt-1 text-[15px] font-medium">Add ₹{short} more to use this.</p>
                )}
              </div>
              <div className="col-start-2 flex items-center gap-2 sm:col-start-3 sm:justify-end">
                <code className="flex h-9 items-center border border-dashed border-ink-subtle px-3 text-[14px] font-semibold tracking-wide">
                  {offer.code}
                </code>
                {hasItems && (short <= 0 || isApplied) ? (
                  <Button
                    type="button"
                    disabled={isApplied || applying === offer.code}
                    onClick={() => handleApply(offer.code)}
                    className="h-9 min-w-20 px-4 text-[15px] font-semibold"
                  >
                    {isApplied ? 'Applied' : applying === offer.code ? 'Applying' : 'Apply'}
                  </Button>
                ) : (
                  <CopyButton text={offer.code} ariaLabel={`Copy promo code ${offer.code}`} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
