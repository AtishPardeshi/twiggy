import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import type { ActiveRestrictions, RestaurantView, UserProfile } from '../types';
import { RestaurantRow } from '../components/Cards';
import { ErrorNote, rulesKey, rulesPhrase, sessionRules } from '../components/Primitives';

const CUISINES = ['All', 'South Indian', 'North Indian', 'Biryani', 'Chinese', 'Street Food', 'Healthy', 'Desserts', 'Seafood'];

export function ExplorePage({
  user,
  rules,
  initialCuisine,
  onOpenRestaurant,
}: {
  user: UserProfile;
  rules: ActiveRestrictions;
  initialCuisine?: string;
  onOpenRestaurant: (restaurantId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState(initialCuisine || 'All');
  const [sort, setSort] = useState('relevance');
  const [vegOnly, setVegOnly] = useState(false);
  const [pureVeg, setPureVeg] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [minRating, setMinRating] = useState(false);
  const [fastOnly, setFastOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [restaurants, setRestaurants] = useState<RestaurantView[]>([]);

  useEffect(() => {
    if (initialCuisine) setCuisine(initialCuisine);
  }, [initialCuisine]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.searchRestaurants({
        city: user.city,
        q: query.trim() || undefined,
        cuisine: cuisine === 'All' ? undefined : cuisine,
        veg_only: vegOnly || undefined,
        pure_veg: pureVeg || undefined,
        jain_only: jainOnly || undefined,
        min_rating: minRating ? 4 : undefined,
        max_eta: fastOnly ? 30 : undefined,
        open_only: openOnly || undefined,
        sort,
        limit: 120,
      });
      setRestaurants(res.restaurants);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurants.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 120);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.city, rulesKey(rules), query, cuisine, sort, vegOnly, pureVeg, jainOnly, minRating, fastOnly, openOnly]);

  const clearFilters = () => {
    setQuery('');
    setCuisine('All');
    setSort('relevance');
    setVegOnly(false);
    setPureVeg(false);
    setJainOnly(false);
    setMinRating(false);
    setFastOnly(false);
    setOpenOnly(false);
  };

  const filtered = Boolean(query) || cuisine !== 'All' || vegOnly || pureVeg || jainOnly || minRating || fastOnly || openOnly;
  const firstLoad = loading && restaurants.length === 0;

  const toggles = [
    { label: 'Open now', on: openOnly, flip: () => setOpenOnly((v) => !v) },
    { label: 'Under 30 min', on: fastOnly, flip: () => setFastOnly((v) => !v) },
    { label: 'Rated 4.0 and up', on: minRating, flip: () => setMinRating((v) => !v) },
    { label: 'Vegetarian dishes', on: vegOnly, flip: () => setVegOnly((v) => !v) },
    { label: 'Pure veg kitchens', on: pureVeg, flip: () => setPureVeg((v) => !v) },
    { label: 'Jain-friendly', on: jainOnly, flip: () => setJainOnly((v) => !v) },
  ];

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-7 pb-20 sm:px-6 sm:pt-10">
      <div className="grid grid-cols-1 gap-x-14 lg:grid-rows-[auto_1fr] lg:grid-cols-[216px_minmax(0,1fr)]">
        <h1 className="display text-[38px] sm:text-[52px] lg:col-start-2">Restaurants in {user.city}</h1>

        {/* Filters: a rail beside the list on desktop, two scrolling lines above it on a phone */}
        <aside aria-label="Filters" className="mt-5 min-w-0 lg:sticky lg:top-20 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mt-3 lg:self-start">
          <search className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search restaurants, cuisines or dishes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name or dish"
              className="h-10 w-full border-b border-ink bg-transparent pl-7 text-[16px] placeholder:text-ink-subtle focus-visible:border-primary focus-visible:shadow-[0_1px_0_var(--primary)] focus-visible:outline-none"
            />
          </search>

          <fieldset className="mt-4 min-w-0 lg:mt-7">
            <legend className="mb-1.5 hidden text-[14px] text-ink-subtle lg:block">Cuisine</legend>
            <div className="soft-scroll -mx-4 flex gap-5 overflow-x-auto px-4 lg:mx-0 lg:block lg:px-0">
              {CUISINES.map((c) => (
                <label
                  key={c}
                  className={`relative flex min-h-9 shrink-0 cursor-pointer items-center border-b-2 text-[15px] has-focus-visible:outline-2 has-focus-visible:outline-ring lg:min-h-8 lg:border-b-0 lg:border-l-2 lg:pl-3 ${
                    cuisine === c
                      ? 'border-primary font-semibold text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink lg:border-border'
                  }`}
                >
                  <input
                    type="radio"
                    name="cuisine"
                    checked={cuisine === c}
                    onChange={() => setCuisine(c)}
                    className="visually-hidden"
                  />
                  {c === 'All' ? 'All cuisines' : c}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-3 min-w-0 lg:mt-7">
            <legend className="mb-1.5 hidden text-[14px] text-ink-subtle lg:block">Only show</legend>
            <div className="soft-scroll -mx-4 flex gap-5 overflow-x-auto px-4 lg:mx-0 lg:block lg:px-0">
              {toggles.map((t) => (
                <label key={t.label} className="flex min-h-9 shrink-0 cursor-pointer items-center gap-2 text-[15px] lg:min-h-8">
                  <input type="checkbox" checked={t.on} onChange={t.flip} className="h-4 w-4 accent-primary" />
                  {t.label}
                </label>
              ))}
            </div>
          </fieldset>

          {filtered && (
            <button type="button" onClick={clearFilters} className="text-link mt-3 text-[15px] lg:mt-5">
              Clear filters
            </button>
          )}
        </aside>

        <div className="mt-6 min-w-0 lg:col-start-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-[15px] text-ink-muted">
            <p aria-live="polite">
              {firstLoad ? 'Loading restaurants' : `${restaurants.length} ${restaurants.length === 1 ? 'place' : 'places'}`}
              <span className="text-ink-subtle"> · {rulesPhrase(rules)}</span>
              {sessionRules(rules) && <span className="text-amber"> · Added in Genie chat: {sessionRules(rules)}</span>}
            </p>
            <label className="flex items-baseline gap-2">
              Sort by
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="cursor-pointer border-b border-border-strong bg-transparent py-1 font-medium text-ink"
              >
                <option value="relevance">Best match</option>
                <option value="rating">Rating</option>
                <option value="delivery_time">Delivery time</option>
                <option value="price_asc">Price, low to high</option>
                <option value="price_desc">Price, high to low</option>
              </select>
            </label>
          </div>

          {error && (
            <div className="mt-4">
              <ErrorNote onRetry={load}>{error}</ErrorNote>
            </div>
          )}

          <div
            aria-hidden="true"
            className="mt-4 hidden gap-x-4 px-2 pb-2 text-right text-[14px] text-ink-subtle md:grid md:grid-cols-[minmax(0,1fr)_56px_72px_88px_104px]"
          >
            <span className="text-left">Restaurant</span>
            <span>Rating</span>
            <span>Arrives</span>
            <span>For two</span>
            <span>Dishes</span>
          </div>

          {firstLoad ? (
            <div className="space-y-px border-t border-ink pt-3" aria-hidden="true">
              {Array.from({ length: 9 }, (_, i) => (
                <Skeleton key={i} className="mb-4 h-12 w-full bg-surface-subtle" />
              ))}
            </div>
          ) : restaurants.length === 0 && !error ? (
            <div className="border-t border-ink py-12">
              <p className="display text-[26px]">Nothing matches all of that</p>
              <p className="mt-2 max-w-md text-ink-muted">
                {pureVeg
                  ? 'Pure veg kitchens have no egg, meat or fish on the menu at all. Turn that off to see places that also cook vegetarian food.'
                  : 'Your food rules stay on. Loosen the cuisine, rating or time and try again.'}
              </p>
              <Button type="button" onClick={clearFilters} className="mt-5 h-10 px-4 text-[15px]">
                Clear filters
              </Button>
            </div>
          ) : (
            <ul className={`mt-3 border-t border-ink transition-opacity md:mt-0 ${loading ? 'opacity-50' : ''}`}>
              {restaurants.map((r) => (
                <RestaurantRow key={r.id} restaurant={r} onOpen={onOpenRestaurant} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
