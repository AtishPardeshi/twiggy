import React, { useEffect, useState } from 'react';
import { Tag } from 'lucide-react';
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
        <div role="alert" className="rounded-xl border border-[#f5c2be] bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {offers.map((offer) => {
            const isApplied = cart?.pricing.promo_code === offer.code;
            const eligible = (cart?.pricing.subtotal ?? 0) >= offer.min_order;
            return (
              <div
                key={offer.code}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 font-mono-num text-[12px] font-semibold text-[var(--accent)]">
                      <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                      {offer.code}
                    </span>
                    <CopyButton text={offer.code} ariaLabel={`Copy promo code ${offer.code}`} />
                  </div>
                  <h2 className="mt-3 text-[18px] font-semibold text-[var(--ink)]">{offer.title}</h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">{offer.description}</p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                  <span className="font-mono-num text-[11.5px] text-[var(--ink-subtle)]">
                    Min order ₹{offer.min_order}
                  </span>
                  {!cart || cart.items.length === 0 ? (
                    <button
                      type="button"
                      onClick={onGoExplore}
                      className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                    >
                      Browse food
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isApplied || applying === offer.code}
                      onClick={() => handleApply(offer.code)}
                      className={`rounded-lg px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
                        isApplied
                          ? 'bg-[var(--veg-soft)] text-[var(--veg)]'
                          : eligible
                            ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                            : 'border border-[var(--border-strong)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {isApplied ? 'Applied' : applying === offer.code ? 'Applying…' : 'Apply'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
