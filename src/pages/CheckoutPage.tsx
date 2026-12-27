import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../api';
import type { ActiveRestrictions, CartView, OrderPreview, OrderView, PaymentMethod, SavedAddress, UserProfile } from '../types';
import { BillItems, BillLines, ErrorNote, rulesPhrase } from '../components/Primitives';

const PAYMENT_METHODS: Array<{ id: PaymentMethod; label: string; desc: string }> = [
  { id: 'UPI_DEMO', label: 'UPI', desc: 'Pretend debit, instant' },
  { id: 'CARD_DEMO', label: 'Card', desc: 'Pretend authorisation' },
  { id: 'COD_DEMO', label: 'Cash on delivery', desc: 'Pretend cash' },
];

/** Checkout is a real sequence, so its parts are numbered. */
function Step({ n, title, aside, children }: { n: number; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-6 gap-y-3 border-t border-ink pt-4 pb-10 sm:grid-cols-[36px_minmax(0,1fr)]">
      <span className="display hidden text-[26px] text-ink-subtle sm:block" aria-hidden="true">{n}</span>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-[19px] font-semibold">{title}</h2>
          {aside}
        </div>
        {children}
      </div>
    </section>
  );
}

function RadioLine({
  name,
  checked,
  onSelect,
  title,
  detail,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label className="flex cursor-pointer items-baseline gap-3 border-b border-border py-3 last:border-b-0 hover:bg-surface-subtle">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="h-4 w-4 shrink-0 translate-y-[2px] accent-primary" />
      <span className={`w-36 shrink-0 ${checked ? 'font-semibold' : ''}`}>{title}</span>
      <span className="min-w-0 text-ink-muted">{detail}</span>
    </label>
  );
}

export function CheckoutPage({
  user,
  rules,
  cart,
  onCartChange,
  onUserChange,
  onOrderPlaced,
  onGoExplore,
  onGoOffers,
}: {
  user: UserProfile;
  rules: ActiveRestrictions;
  cart: CartView | null;
  onCartChange: (cart: CartView) => void;
  onUserChange: (user: UserProfile) => void;
  onOrderPlaced: (order: OrderView) => void;
  onGoExplore: () => void;
  onGoOffers: () => void;
}) {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI_DEMO');
  const [instructions, setInstructions] = useState('');

  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueStep, setHighValueStep] = useState(0);
  /** Issued by the server when it refuses the first attempt above ₹2,000. */
  const [highValueId, setHighValueId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .listAddresses()
      .then((res) => setAddresses(res.addresses))
      .catch(() => {});
  }, [user.id, user.address]);

  const discardPreview = () => {
    setPreview(null);
    setHighValueStep(0);
    setHighValueId(undefined);
  };

  // The server voids a preview when the cart, promo or address changes, so drop ours too
  useEffect(discardPreview, [cart?.updated_at, cart?.pricing.total, user.address, user.city]);

  const handleSelectAddress = async (addrId: string) => {
    try {
      const res = await api.setDefaultAddress(addrId);
      setAddresses(res.addresses);
      onUserChange(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update address.');
    }
  };

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setPromoError('');
    try {
      const res = await api.applyPromo(promoInput.trim());
      onCartChange(res.cart);
      setPromoInput('');
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Invalid promo code.');
    }
  };

  const handleRemovePromo = async () => {
    try {
      const res = await api.removePromo();
      onCartChange(res.cart);
    } catch {
      // ignore
    }
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    setError('');
    try {
      const res = await api.updateCartItem(dishId, qty);
      onCartChange(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update quantity.');
    }
  };

  const handlePreview = async () => {
    setBusy(true);
    setError('');
    try {
      const p = await api.previewOrder();
      setPreview(p);
      setHighValueStep(p.requires_high_value_reconfirm ? 1 : 0);
      setHighValueId(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare order preview.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.placeOrder(
        preview.confirmation_id,
        highValueStep === 2 ? highValueId : undefined,
        paymentMethod,
        instructions.trim() || undefined,
      );
      onOrderPlaced(res.order);
    } catch (err) {
      const refusal = err as { code?: string; details?: { high_value_confirmation_id?: string } };
      if (refusal.code === 'HIGH_VALUE_RECONFIRM_REQUIRED' && refusal.details?.high_value_confirmation_id) {
        if (highValueStep === 2) setError('The order changed since your first check. Please confirm it once more.');
        setHighValueId(refusal.details.high_value_confirmation_id);
        setHighValueStep(2);
        return;
      }
      if (refusal.code === 'CART_CHANGED' || refusal.code === 'CONFIRMATION_EXPIRED') {
        // Changed elsewhere (another tab, Genie, an MCP client) or too old: show the current order and ask again.
        discardPreview();
        setError(
          refusal.code === 'CART_CHANGED'
            ? 'Your order changed since you reviewed it, so nothing was placed. Check it and review again.'
            : 'That review is more than 5 minutes old, so nothing was placed. Review your order again.',
        );
        const [latestCart, latestProfile] = await Promise.all([api.getCart(), api.getProfile()]).catch(() => []);
        if (latestCart) onCartChange(latestCart.cart);
        if (latestProfile) onUserChange(latestProfile.user);
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not place order.');
    } finally {
      setBusy(false);
    }
  };

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-[1080px] px-4 pt-7 pb-28 sm:px-6 sm:pt-10">
        <h1 className="display text-[38px] sm:text-[52px]">Nothing to pay for yet</h1>
        <p className="mt-3 max-w-md text-[16px] text-ink-muted">
          Pick dishes from a menu, or tell Genie what you want and it will fill the order for you.
        </p>
        <Button type="button" onClick={onGoExplore} className="mt-6 h-11 px-5 text-[15px] font-semibold">
          Browse restaurants
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1180px] px-4 pt-7 pb-20 sm:px-6 sm:pt-10">
      <h1 className="display text-[38px] sm:text-[52px]">{cart.restaurant_name}</h1>
      <p className="mt-3 text-[16px] text-ink-muted">
        Arrives about {cart.eta_minutes ?? 25} minutes after you order.
      </p>

      <div className="mt-9 grid grid-cols-1 gap-x-16 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <Step n={1} title="Where to">
            {addresses.length > 0 ? (
              <div role="radiogroup" aria-label="Delivery address">
                {addresses.map((addr) => (
                  <RadioLine
                    key={addr.id}
                    name="address"
                    checked={addr.address === user.address}
                    onSelect={() => handleSelectAddress(addr.id)}
                    title={addr.label}
                    detail={addr.address}
                  />
                ))}
              </div>
            ) : (
              <p className="text-ink-muted">{user.address}</p>
            )}
            <label htmlFor="order-note" className="mt-4 mb-1 block text-[14px] text-ink-muted">
              Note for the rider (this can’t change the address)
            </label>
            <input
              id="order-note"
              type="text"
              maxLength={200}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Leave at the security gate"
              className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-[16px] placeholder:text-ink-subtle"
            />
          </Step>

          <Step
            n={2}
            title="What’s in it"
            aside={
              <button
                type="button"
                onClick={async () => {
                  const res = await api.clearCart();
                  onCartChange(res.cart);
                }}
                className="text-link text-[15px] text-danger"
              >
                Empty the order
              </button>
            }
          >
            <BillItems items={cart.items} onUpdateQty={handleUpdateQty} />
          </Step>

          <Step
            n={3}
            title="How you’ll pay"
            aside={<span className="text-[15px] text-amber">Simulated, no money moves</span>}
          >
            <div role="radiogroup" aria-label="Payment method">
              {PAYMENT_METHODS.map((m) => (
                <RadioLine
                  key={m.id}
                  name="payment"
                  checked={paymentMethod === m.id}
                  onSelect={() => setPaymentMethod(m.id)}
                  title={m.label}
                  detail={m.desc}
                />
              ))}
            </div>
          </Step>
        </div>

        <aside aria-label="Bill" className="lg:sticky lg:top-20 lg:self-start">
          <div className="ticket">
            <div className="flex items-baseline justify-between">
              <h2 className="display text-[24px]">Bill</h2>
              <button type="button" onClick={onGoOffers} className="text-link text-[14px]">
                See offers
              </button>
            </div>

            {cart.pricing.promo_code ? (
              <p className="mt-4 flex items-baseline justify-between text-[15px]">
                <span className="font-medium text-veg">{cart.pricing.promo_code} applied</span>
                <button type="button" onClick={handleRemovePromo} className="text-link text-[14px]">
                  Remove
                </button>
              </p>
            ) : (
              <form onSubmit={handleApplyPromo} className="mt-4 flex gap-2">
                <input
                  type="text"
                  aria-label="Promo code"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Promo code"
                  className="h-10 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 text-[16px] placeholder:text-ink-subtle"
                />
                <Button type="submit" variant="outline" className="h-10 border-border-strong px-4 text-[15px]">
                  Apply
                </Button>
              </form>
            )}
            {promoError && <p role="alert" className="mt-2 text-[14px] text-danger">{promoError}</p>}

            <div className="mt-5 border-t border-ink pt-4">
              <BillLines pricing={cart.pricing} />
            </div>

            <p className={`mt-3 text-[14px] ${cart.guardrails.issues.length === 0 ? 'text-veg' : 'text-danger'}`}>
              {cart.guardrails.issues.length === 0
                ? `Every dish checked: ${rulesPhrase(rules).toLowerCase()}`
                : cart.guardrails.issues[0]}
            </p>

            {!cart.guardrails.within_budget && (
              <p role="note" className="mt-2 text-[14px] text-amber">
                ₹{cart.pricing.total - user.budget} over your ₹{user.budget} budget.
              </p>
            )}
            {cart.requires_high_value_reconfirm && (
              <p role="note" className="mt-2 text-[14px] text-amber">
                {highValueStep === 2
                  ? `Second and last check. Tap again to place a ₹${cart.pricing.total} order.`
                  : 'Orders above ₹2,000 are confirmed twice.'}
              </p>
            )}

            {error && (
              <div className="mt-3">
                <ErrorNote>{error}</ErrorNote>
              </div>
            )}

            {preview && <p className="mt-3 text-[14px]">Going to {preview.delivery_address}</p>}

            {!preview ? (
              <Button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                className="mt-4 h-12 w-full text-[16px] font-semibold"
              >
                {busy ? 'Checking your order' : 'Review order'}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={handlePlaceOrder}
                  className="mt-4 h-12 w-full bg-ink text-[16px] font-semibold hover:bg-ink/85"
                >
                  {busy
                    ? 'Placing order'
                    : preview.requires_high_value_reconfirm && highValueStep < 2
                      ? 'Confirm, 1 of 2'
                      : `Place order, ₹${preview.pricing.total}`}
                </Button>
                <p className="mt-2 text-[13px] text-ink-subtle">
                  Price held for 5 minutes. Changing the order starts a new check.
                </p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
