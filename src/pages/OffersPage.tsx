import { useEffect, useState } from 'react';
import { Tag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import type { CartView, OfferRecord } from '../types';
import { CopyButton } from '../components/Dialogs';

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

  return (
    <div className="mx-auto max-w-[960px] space-y-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-[26px] font-semibold text-[var(--ink)]">Offers &amp; promo codes</h1>
        <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
          Verified server-side coupons you can apply during checkout.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f5c2be] bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-36 w-full rounded-2xl bg-[var(--surface-subtle)]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {offers.map((offer) => {
            const isApplied = cart?.pricing.promo_code === offer.code;
            const eligible = (cart?.pricing.subtotal ?? 0) >= offer.min_order;
            return (
              <Card
                key={offer.code}
                className="justify-between gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 ring-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant="outline"
                      className="font-mono-num h-7 gap-1.5 rounded-lg border-transparent bg-primary-soft px-2.5 text-[12px] font-semibold text-primary"
                    >
                      <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                      {offer.code}
                    </Badge>
                    <CopyButton text={offer.code} ariaLabel={`Copy promo code ${offer.code}`} />
                  </div>
                  <h2 className="mt-3 text-[18px] font-semibold text-[var(--ink)]">{offer.title}</h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">{offer.description}</p>
                </div>

                <div>
                  <Separator className="mt-4 mb-3" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-[11.5px] text-[var(--ink-subtle)]">
                      Min order ₹{offer.min_order}
                    </span>
                    {!cart || cart.items.length === 0 ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onGoExplore}
                        className="h-8 border-[var(--border-strong)] px-3 text-[12px] font-semibold"
                      >
                        Browse food
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant={isApplied ? 'secondary' : eligible ? 'default' : 'outline'}
                        size="sm"
                        disabled={isApplied || applying === offer.code}
                        onClick={() => handleApply(offer.code)}
                        className={`h-8 px-3.5 text-[12px] font-semibold ${
                          isApplied
                            ? 'bg-veg-soft text-veg hover:bg-veg-soft'
                            : eligible
                              ? ''
                              : 'border-[var(--border-strong)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {isApplied ? 'Applied' : applying === offer.code ? 'Applying…' : 'Apply'}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
