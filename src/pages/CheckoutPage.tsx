import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { api } from '../api';
import type { CartView, OrderPreview, OrderView, PaymentMethod, SavedAddress, UserProfile } from '../types';

export function CheckoutPage({
  user,
  cart,
  onCartChange,
  onUserChange,
  onOrderPlaced,
  onGoExplore,
  onGoOffers,
}: {
  user: UserProfile;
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .listAddresses()
      .then((res) => setAddresses(res.addresses))
      .catch(() => {});
  }, [user.id]);

  // Invalidate local preview if cart changes
  useEffect(() => {
    setPreview(null);
    setHighValueStep(0);
  }, [cart?.updated_at, cart?.pricing.total]);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare order preview.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    if (preview.requires_high_value_reconfirm && highValueStep < 2) {
      setHighValueStep(2);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.placeOrder(
        preview.confirmation_id,
        preview.requires_high_value_reconfirm ? true : undefined,
        paymentMethod,
        instructions.trim() || undefined,
      );
      onOrderPlaced(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order.');
    } finally {
      setBusy(false);
    }
  };

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-[680px] px-4 py-16 text-center">
        <h1 className="text-[24px] font-semibold text-[var(--ink)]">Your cart is empty</h1>
        <p className="mt-2 text-[14px] text-[var(--ink-muted)]">
          Browse restaurants or ask Genie to add something safe to your cart.
        </p>
        <Button type="button" size="lg" onClick={onGoExplore} className="mt-5 h-10 px-5 text-[13.5px] font-semibold">
          Explore restaurants
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
      <h1 className="text-[26px] font-semibold text-[var(--ink)]">Checkout</h1>
      <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
        Review your order from <strong className="font-medium text-[var(--ink)]">{cart.restaurant_name}</strong> (~{cart.eta_minutes ?? 25} min delivery).
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-[#f5c2be] bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_380px]">
        {/* Left Column */}
        <div className="space-y-5">
          {/* Delivery Address */}
          <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 ring-0">
            <div className="flex items-center gap-2">
              <MapPin className="h-4.5 w-4.5 text-primary" aria-hidden="true" />
              <h2 className="text-[16px] font-semibold text-[var(--ink)]">Delivery address</h2>
            </div>

            {addresses.length > 0 ? (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => handleSelectAddress(addr.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      addr.is_default
                        ? 'border-primary bg-primary-soft'
                        : 'border-[var(--border)] bg-[var(--canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <p className="text-[13px] font-semibold text-[var(--ink)]">{addr.label}</p>
                    <p className="mt-1 text-[12px] leading-snug text-[var(--ink-muted)]">{addr.address}</p>
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-2 rounded-lg bg-[var(--canvas)] p-3 text-[13px] text-[var(--ink-muted)]">
                {user.address}
              </p>
            )}
          </Card>

          {/* Items */}
          <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 ring-0">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--ink)]">Order items ({cart.item_count})</h2>
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={async () => {
                  const res = await api.clearCart();
                  onCartChange(res.cart);
                }}
                className="h-auto gap-1 p-0 text-[12px] font-medium text-danger hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear cart
              </Button>
            </div>

            <ul className="mt-3 divide-y divide-[var(--border)]">
              {cart.items.map((item) => (
                <li key={item.dish_id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`veg-dot ${item.veg_type}`} />
                      <p className="truncate text-[14px] font-medium text-[var(--ink)]">{item.name}</p>
                    </div>
                    <p className="mt-0.5 pl-[22px] font-mono-num text-[12px] text-[var(--ink-subtle)]">
                      ₹{item.unit_price} each
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)]">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Decrease ${item.name}`}
                        onClick={() => handleUpdateQty(item.dish_id, item.quantity - 1)}
                        className="h-full w-7 rounded-r-none text-[var(--ink-muted)] hover:bg-transparent hover:text-[var(--ink)]"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </Button>
                      <span className="font-mono-num min-w-[20px] text-center text-[12.5px] font-semibold text-veg">
                        {item.quantity}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Increase ${item.name}`}
                        onClick={() => handleUpdateQty(item.dish_id, item.quantity + 1)}
                        className="h-full w-7 rounded-l-none text-veg hover:bg-transparent hover:text-veg hover:opacity-80"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </Button>
                    </div>
                    <span className="font-mono-num min-w-[56px] text-right text-[13.5px] font-semibold">
                      ₹{item.line_total}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-3">
              <label htmlFor="order-note" className="mb-1 block text-[12px] font-medium text-[var(--ink-muted)]">
                Delivery instructions (cannot override delivery address)
              </label>
              <Input
                id="order-note"
                type="text"
                maxLength={200}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. Leave at security gate, avoid ringing bell"
                className="h-9 border-[var(--border-strong)] bg-[var(--canvas)] px-3 text-[13px]"
              />
            </div>
          </Card>

          {/* Simulated Demo Payment */}
          <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 ring-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[var(--ink)]">Payment method</h2>
              <Badge variant="amber" className="rounded-md px-2 py-0.5 text-[11px] font-medium">
                Simulated demo payment — no real charge
              </Badge>
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {[
                { id: 'UPI_DEMO' as const, label: 'UPI (Demo)', desc: 'Instant mock debit', icon: Smartphone },
                { id: 'CARD_DEMO' as const, label: 'Card (Demo)', desc: 'Simulated card auth', icon: CreditCard },
                { id: 'COD_DEMO' as const, label: 'Cash on delivery', desc: 'Mock COD order', icon: Banknote },
              ].map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-primary bg-primary-soft'
                        : 'border-[var(--border)] bg-[var(--canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[var(--ink)]" aria-hidden="true" />
                    <span className="mt-2 text-[13px] font-semibold text-[var(--ink)]">{m.label}</span>
                    <span className="text-[11px] text-[var(--ink-muted)]">{m.desc}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Right Column: Promo + Bill Summary + 2-step confirmation */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 ring-0">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--ink)]">Apply coupon</h2>
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={onGoOffers}
                className="h-auto p-0 text-[12px] font-medium"
              >
                View offers
              </Button>
            </div>

            {cart.pricing.promo_code ? (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-veg-soft px-3 py-2 text-[12.5px] font-medium text-veg">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  {cart.pricing.promo_code} applied (−₹{cart.pricing.discount ?? 0})
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={handleRemovePromo}
                  aria-label="Remove promo code"
                  className="text-veg hover:bg-transparent hover:text-veg"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <form onSubmit={handleApplyPromo} className="mt-3 flex gap-2">
                <Input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="TWIGGY50"
                  className="font-mono-num h-9 min-w-0 flex-1 border-[var(--border-strong)] bg-[var(--canvas)] px-3 text-[12.5px] uppercase"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="h-9 border-[var(--border-strong)] px-3.5 text-[12.5px] font-semibold"
                >
                  Apply
                </Button>
              </form>
            )}
            {promoError && <p className="mt-2 text-[11.5px] text-danger">{promoError}</p>}
          </Card>

          <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 ring-0">
            <h2 className="text-[15px] font-semibold text-[var(--ink)]">Bill summary</h2>

            <div className="mt-3 space-y-2 text-[13px] text-[var(--ink-muted)]">
              <div className="flex justify-between">
                <span>Item total</span>
                <span className="font-mono-num">₹{cart.pricing.subtotal}</span>
              </div>
              {(cart.pricing.discount ?? 0) > 0 && (
                <div className="flex justify-between text-veg">
                  <span>Coupon discount</span>
                  <span className="font-mono-num">−₹{cart.pricing.discount}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery fee</span>
                <span className="font-mono-num">
                  {cart.pricing.delivery_fee === 0 ? 'Free' : `₹${cart.pricing.delivery_fee}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Platform fee</span>
                <span className="font-mono-num">₹{cart.pricing.platform_fee}</span>
              </div>
              <div className="flex justify-between">
                <span>GST (5%)</span>
                <span className="font-mono-num">₹{cart.pricing.gst}</span>
              </div>
              <Separator className="my-2.5" />
              <div className="flex justify-between text-[15.5px] font-semibold text-[var(--ink)]">
                <span>Grand total</span>
                <span className="font-mono-num">₹{cart.pricing.total}</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant="veg" className="font-normal">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                {user.diet} verified
              </Badge>
              <Badge variant="veg" className="font-normal">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Allergens clear
              </Badge>
            </div>

            {cart.requires_high_value_reconfirm && (
              <Badge
                variant="amber"
                className="mt-3 h-auto w-full justify-start gap-2 whitespace-normal rounded-lg px-3 py-2 text-[12px] font-normal"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {highValueStep === 2
                    ? `Second confirmation: tap below to authorize simulated order of ₹${cart.pricing.total}.`
                    : 'Orders above ₹2,000 require two explicit confirmations.'}
                </span>
              </Badge>
            )}

            <div className="mt-4 space-y-2">
              {!preview ? (
                <Button
                  type="button"
                  size="lg"
                  disabled={busy}
                  onClick={handlePreview}
                  className="h-11 w-full text-[14px] font-semibold"
                >
                  {busy ? 'Validating cart…' : `Review & confirm · ₹${cart.pricing.total}`}
                </Button>
              ) : (
                <>
                  <p className="font-mono-num text-center text-[11px] text-[var(--ink-subtle)]">
                    Confirmation ID: {preview.confirmation_id.slice(0, 14)}… (valid 5 min)
                  </p>
                  <Button
                    type="button"
                    size="lg"
                    disabled={busy}
                    onClick={handlePlaceOrder}
                    className="h-11 w-full bg-veg text-[14px] font-semibold text-white hover:bg-veg/90"
                  >
                    {busy
                      ? 'Placing order…'
                      : preview.requires_high_value_reconfirm && highValueStep < 2
                        ? 'Confirm step 1 of 2'
                        : `Place simulated order · ₹${preview.pricing.total}`}
                  </Button>
                </>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
