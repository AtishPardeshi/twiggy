import React, { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import type { RestaurantView, UserProfile } from '../types';
import { RestaurantMiniCard } from '../components/Cards';

const CUISINES = ['All', 'South Indian', 'North Indian', 'Biryani', 'Chinese', 'Street Food', 'Healthy', 'Desserts', 'Seafood'];

export function ExplorePage({
  user,
  initialCuisine,
  onOpenRestaurant,
}: {
  user: UserProfile;
  initialCuisine?: string;
  onOpenRestaurant: (restaurantId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState(initialCuisine || 'All');
  const [sort, setSort] = useState('relevance');
  const [vegOnly, setVegOnly] = useState(false);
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
  }, [user.city, user.diet, user.allergens, query, cuisine, sort, vegOnly, jainOnly, minRating, fastOnly, openOnly]);

  const clearFilters = () => {
    setQuery('');
    setCuisine('All');
    setSort('relevance');
    setVegOnly(false);
    setJainOnly(false);
    setMinRating(false);
    setFastOnly(false);
    setOpenOnly(false);
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[26px] font-semibold text-[var(--ink)]">Explore restaurants in {user.city}</h1>
          <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
            Showing {restaurants.length} restaurant{restaurants.length === 1 ? '' : 's'} filtered for your {user.diet} profile
            {user.allergens.length > 0 ? ` (no ${user.allergens.join(', ')})` : ''}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--ink-subtle)]" aria-hidden="true" />
          <label htmlFor="sort-select" className="visually-hidden">Sort restaurants</label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[13px] font-medium text-[var(--ink)]"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="rating">Sort: Rating</option>
            <option value="delivery_time">Sort: Delivery time</option>
            <option value="price_asc">Sort: Price low to high</option>
            <option value="price_desc">Sort: Price high to low</option>
          </select>
        </div>
      </div>

      {/* Search + filter chips */}
      <Card className="space-y-3 gap-0 border border-[var(--border)] bg-[var(--surface)] p-4 ring-0">
        <search>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-subtle)]" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by restaurant name, cuisine, or dish..."
              className="h-10 border-[var(--border-strong)] bg-[var(--canvas)] pr-3 pl-10 text-[13.5px] focus-visible:border-[var(--ink)] focus-visible:bg-[var(--surface)]"
            />
          </div>
        </search>

        <div className="soft-scroll flex gap-2 overflow-x-auto pb-1">
          {CUISINES.map((c) => (
            <Button
              key={c}
              type="button"
              variant={cuisine === c ? 'default' : 'secondary'}
              size="xs"
              onClick={() => setCuisine(c)}
              className={`h-8 shrink-0 rounded-full px-3.5 text-[12px] font-medium ${
                cuisine === c
                  ? 'bg-[var(--ink)] text-white hover:bg-[var(--ink)]/90'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {c}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <FilterToggle active={openOnly} onClick={() => setOpenOnly((v) => !v)} label="Open now" />
          <FilterToggle active={vegOnly} onClick={() => setVegOnly((v) => !v)} label="Pure veg" />
          <FilterToggle active={jainOnly} onClick={() => setJainOnly((v) => !v)} label="Jain-friendly" />
          <FilterToggle active={minRating} onClick={() => setMinRating((v) => !v)} label="Rating 4.0+" />
          <FilterToggle active={fastOnly} onClick={() => setFastOnly((v) => !v)} label="Under 30 min" />
          {(query || cuisine !== 'All' || vegOnly || jainOnly || minRating || fastOnly || openOnly) && (
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={clearFilters}
              className="ml-auto h-auto p-0 text-[12px] font-medium"
            >
              Reset filters
            </Button>
          )}
        </div>
      </Card>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-[#f5c2be] bg-danger-soft px-4 py-3 text-[13px] text-danger">
          <span>{error}</span>
          <Button type="button" variant="link" size="xs" onClick={load} className="h-auto p-0 font-semibold text-danger hover:text-danger">
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="gap-0 border border-[var(--border)] bg-[var(--surface)] py-0 ring-0">
              <Skeleton className="aspect-[16/10] w-full rounded-none bg-[var(--surface-subtle)]" />
              <div className="space-y-2 p-3">
                <Skeleton className="h-4 w-2/3 bg-[var(--surface-subtle)]" />
                <Skeleton className="h-3 w-1/2 bg-[var(--surface-subtle)]" />
              </div>
            </Card>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <Card className="items-center gap-0 border border-[var(--border)] bg-[var(--surface)] py-14 text-center ring-0">
          <p className="text-[15px] font-semibold text-[var(--ink)]">No restaurants match your filters</p>
          <p className="mt-1 text-[13px] text-[var(--ink-muted)]">Try clearing a filter or broadening your search.</p>
          <Button type="button" size="lg" onClick={clearFilters} className="mt-4 h-9 px-4 text-[13px] font-semibold">
            Clear all filters
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => (
            <RestaurantMiniCard key={r.id} restaurant={r} onInspect={onOpenRestaurant} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterToggle({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={active}
      onClick={onClick}
      className={`h-8 rounded-lg px-3 text-[12px] font-medium ${
        active
          ? 'border-primary bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary'
          : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
      }`}
    >
      {label}
    </Button>
  );
}
