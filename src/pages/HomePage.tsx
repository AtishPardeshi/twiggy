import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import { CATEGORY_ITEMS, getCuisinePhoto } from '../foodImages';
import type { ActiveRestrictions, DishView, OrderView, RestaurantView, UserProfile } from '../types';
import { DishRow, OrderProgress, RestaurantRow } from '../components/Cards';
import { ErrorNote, isActiveOrder, LeaderRow, Rating, rulesKey, rulesPhrase, sessionRules, STATUS_TEXT, VegMark } from '../components/Primitives';

const HERO_SUGGESTIONS = [
  'Spicy vegetarian food under ₹300',
  'Jain-friendly dinner',
  'Something healthy and high protein',
  'Biryani for two under ₹500',
];

function mealQuestion(hour: number): string {
  if (hour >= 5 && hour < 11) return 'What’s for breakfast?';
  if (hour >= 11 && hour < 16) return 'What’s for lunch?';
  if (hour >= 16 && hour < 19) return 'Something with chai?';
  if (hour >= 19 && hour < 22) return 'What’s for dinner?';
  return 'Up late and hungry?';
}

type Sections = Awaited<ReturnType<typeof api.getFeaturedRestaurants>>;

export function HomePage({
  user,
  rules,
  orders,
  onAskGenie,
  onOpenExplore,
  onOpenRestaurant,
  onOpenOrder,
  onOpenProfile,
  onAddDish,
}: {
  user: UserProfile;
  rules: ActiveRestrictions;
  orders: OrderView[];
  onAskGenie: (prompt: string) => void;
  onOpenExplore: (cuisine?: string) => void;
  onOpenRestaurant: (restaurantId: string) => void;
  onOpenOrder: (orderId: string) => void;
  onOpenProfile: () => void;
  onAddDish: (dish: DishView) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sections, setSections] = useState<Sections | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setSections(await api.getFeaturedRestaurants());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load restaurants.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [user.city, rulesKey(rules)]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = prompt.trim();
    if (q) onAskGenie(q);
  };

  const liveOrder = orders.find((o) => isActiveOrder(o.status));

  return (
    <div>
      {/* Ask first: Genie is the product, so the question owns the page. */}
      <section className="bg-primary text-white">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_42vw]">
          <div className="px-4 pt-9 pb-8 sm:px-6 sm:pt-14 sm:pb-12 lg:pr-14 lg:pl-[max(1.5rem,calc((100vw-1280px)/2+1.5rem))]">
            <h1 className="display text-[46px] sm:text-[68px] xl:text-[80px]">{mealQuestion(new Date().getHours())}</h1>
            <form onSubmit={handleSubmit} className="mt-6 flex max-w-[600px] rounded-md bg-white p-1.5 sm:mt-8">
              <label htmlFor="hero-genie-input" className="visually-hidden">
                Tell Genie what you want to eat
              </label>
              <input
                id="hero-genie-input"
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Paneer, under ₹300"
                className="h-11 min-w-0 flex-1 bg-transparent px-3 text-[17px] text-ink placeholder:text-ink-subtle focus-visible:outline-none"
              />
              <Button type="submit" className="h-11 bg-ink px-5 text-[15px] font-semibold hover:bg-ink/85">
                Ask Genie
              </Button>
            </form>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px]">
              {HERO_SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => onAskGenie(s)}
                    className="text-left underline decoration-white/45 underline-offset-4 hover:decoration-white focus-visible:outline-white"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative hidden lg:block">
            <img
              src="/images/dosa.jpg"
              alt="Masala dosa with coconut chutney and sambar"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* The rules every list below has already been filtered by */}
      <div className="border-b border-border">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[15px] sm:px-6">
          <VegMark type={rules.diet === 'nonveg' ? 'nonveg' : rules.diet === 'eggetarian' ? 'egg' : 'veg'} />
          <span className="font-medium">{rulesPhrase(rules)}</span>
          {sessionRules(rules) && <span className="text-amber">Added in Genie chat: {sessionRules(rules)}</span>}
          <span className="text-ink-muted">around ₹{user.budget} an order</span>
          <button type="button" onClick={onOpenProfile} className="text-link sm:ml-auto">
            Change food rules
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-6 sm:pb-24">
        {liveOrder && (
          <button
            type="button"
            onClick={() => onOpenOrder(liveOrder.id)}
            className="mt-6 grid w-full items-center gap-x-6 gap-y-2 border-y border-ink py-4 text-left hover:bg-surface-subtle sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-2"
          >
            <span>
              <span className="font-semibold text-primary">{STATUS_TEXT[liveOrder.status]}</span>
              <span className="text-ink-muted">, from {liveOrder.restaurant_name}</span>
            </span>
            <OrderProgress status={liveOrder.status} />
            <span className="font-medium">{liveOrder.remaining_eta_minutes} min</span>
          </button>
        )}

        {/* Cuisines */}
        <section aria-labelledby="cat-heading" className="mt-10">
          <h2 id="cat-heading" className="visually-hidden">Browse by cuisine</h2>
          <div className="soft-scroll -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {CATEGORY_ITEMS.map((cat) => (
              <button
                key={cat.label}
                type="button"
                onClick={() => onOpenExplore(cat.cuisine)}
                className="group w-[118px] shrink-0 text-left lg:w-auto lg:flex-1"
              >
                <img
                  src={cat.image}
                  alt=""
                  className="aspect-[4/5] w-full object-cover transition-[filter] group-hover:brightness-90"
                  loading="lazy"
                />
                <span className="mt-2 block text-[15px] font-medium group-hover:text-primary">{cat.label}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-[15px] text-ink-muted">
            Also{' '}
            <button type="button" onClick={() => onOpenExplore('Seafood')} className="text-link text-ink">
              seafood
            </button>
            , or{' '}
            <button type="button" onClick={() => onOpenExplore()} className="text-link text-ink">
              every restaurant in {user.city}
            </button>
          </p>
        </section>

        {error && (
          <div className="mt-10">
            <ErrorNote onRetry={load}>{error}</ErrorNote>
          </div>
        )}

        {loading && !sections ? (
          <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]" aria-hidden="true">
            <div className="space-y-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="h-11 w-full bg-surface-subtle" />
              ))}
            </div>
            <Skeleton className="h-96 w-full bg-surface-subtle" />
          </div>
        ) : (
          sections && (
            <Discovery
              city={user.city}
              sections={sections}
              onOpenRestaurant={onOpenRestaurant}
              onOpenExplore={() => onOpenExplore()}
              onAddDish={onAddDish}
            />
          )
        )}
      </div>
    </div>
  );
}

function Discovery({
  city,
  sections,
  onOpenRestaurant,
  onOpenExplore,
  onAddDish,
}: {
  city: string;
  sections: Sections;
  onOpenRestaurant: (id: string) => void;
  onOpenExplore: () => void;
  onAddDish: (dish: DishView) => void;
}) {
  const top = sections.top_rated.find((r) => (r.top_safe_dishes?.length ?? 0) > 0) ?? sections.top_rated[0];
  // One dish per recommended kitchen, skipping the featured one, so the list stays varied.
  const dishes = sections.recommended
    .filter((r) => r.id !== top?.id && r.is_open)
    .flatMap((r) => (r.top_safe_dishes ?? []).slice(0, 2).map((d) => ({ ...d, restaurant_name: r.name })))
    .slice(0, 6);

  return (
    <>
      <div className="mt-14 grid grid-cols-1 gap-x-10 gap-y-14 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-x-14 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-labelledby="popular-heading">
          <div className="flex items-baseline justify-between gap-4 border-b border-ink pb-3">
            <h2 id="popular-heading" className="display text-[30px]">Popular in {city}</h2>
            <button
              type="button"
              onClick={onOpenExplore}
              className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:text-primary-hover"
            >
              See all <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <ul>
            {sections.popular.map((r) => (
              <RestaurantRow key={r.id} restaurant={r} onOpen={onOpenRestaurant} />
            ))}
          </ul>
        </section>

        {top && <Featured restaurant={top} onOpen={onOpenRestaurant} />}
      </div>

      <div className="mt-16 grid grid-cols-1 gap-x-14 gap-y-12 md:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr]">
        {dishes.length > 0 && (
          <section aria-labelledby="dishes-heading" className="md:col-span-2 lg:col-span-1">
            <h2 id="dishes-heading" className="border-b border-ink pb-2.5 text-[19px] font-semibold">
              Dishes that fit your rules
            </h2>
            <ul>
              {dishes.map((d) => (
                <DishRow key={d.id} dish={d} onAdd={onAddDish} />
              ))}
            </ul>
          </section>
        )}
        <Ranked
          title="Soonest at your door"
          rows={sections.quick_delivery}
          metric={(r) => `${r.eta_minutes} min`}
          onOpen={onOpenRestaurant}
        />
        <Ranked
          title="Cheapest for two"
          rows={sections.budget_friendly}
          metric={(r) => (r.price_for_two ? `₹${r.price_for_two}` : '')}
          onOpen={onOpenRestaurant}
        />
      </div>
    </>
  );
}

function Featured({ restaurant: r, onOpen }: { restaurant: RestaurantView; onOpen: (id: string) => void }) {
  const photo = getCuisinePhoto(r.cuisine);
  return (
    <section aria-labelledby="featured-heading">
      {photo && <img src={photo} alt="" className="aspect-[5/3] w-full object-cover" loading="lazy" />}
      <h2 id="featured-heading" className="display mt-4 text-[30px]">{r.name}</h2>
      <p className="mt-1.5 flex flex-wrap gap-x-3 text-ink-muted">
        <span className="text-ink"><Rating value={r.rating} /></span>
        <span>Highest rated nearby</span>
        <span>{r.eta_minutes} min</span>
      </p>
      {r.top_safe_dishes && r.top_safe_dishes.length > 0 && (
        <dl className="mt-4 space-y-2 text-[15px]">
          {r.top_safe_dishes.slice(0, 4).map((d) => (
            <LeaderRow key={d.id} label={d.name} value={`₹${d.price}`} />
          ))}
        </dl>
      )}
      <Button
        type="button"
        variant="outline"
        onClick={() => onOpen(r.id)}
        className="mt-5 h-10 border-ink px-4 text-[15px]"
      >
        Open the menu
      </Button>
    </section>
  );
}

/** Lists sorted by one number put that number first. */
function Ranked({
  title,
  rows,
  metric,
  onOpen,
}: {
  title: string;
  rows: RestaurantView[];
  metric: (r: RestaurantView) => string;
  onOpen: (id: string) => void;
}) {
  if (!rows.length) return null;
  return (
    <section>
      <h2 className="border-b border-ink pb-2.5 text-[19px] font-semibold">{title}</h2>
      <ol>
        {rows.slice(0, 5).map((r) => (
          <li key={r.id} className="border-b border-border last:border-b-0">
            <button
              type="button"
              onClick={() => onOpen(r.id)}
              className="group grid w-full grid-cols-[76px_minmax(0,1fr)] items-baseline py-2.5 text-left hover:bg-surface-subtle"
            >
              <span className="display text-[22px] group-hover:text-primary">{metric(r)}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="block truncate text-[13.5px] text-ink-subtle">{r.cuisine}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
