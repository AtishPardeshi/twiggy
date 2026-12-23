import React, { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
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
      <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <search>
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-[var(--ink-subtle)]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by restaurant name, cuisine, or dish..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--canvas)] py-2 pr-3 pl-10 text-[13.5px] text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:border-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none"
            />
          </div>
        </search>

        <div className="soft-scroll flex gap-2 overflow-x-auto pb-1">
          {CUISINES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCuisine(c)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                cuisine === c
                  ? 'bg-[var(--ink)] text-white'
                  : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <FilterToggle active={openOnly} onClick={() => setOpenOnly((v) => !v)} label="Open now" />
          <FilterToggle active={vegOnly} onClick={() => setVegOnly((v) => !v)} label="Pure veg" />
          <FilterToggle active={jainOnly} onClick={() => setJainOnly((v) => !v)} label="Jain-friendly" />
          <FilterToggle active={minRating} onClick={() => setMinRating((v) => !v)} label="Rating 4.0+" />
          <FilterToggle active={fastOnly} onClick={() => setFastOnly((v) => !v)} label="Under 30 min" />
          {(query || cuisine !== 'All' || vegOnly || jainOnly || minRating || fastOnly || openOnly) && (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto text-[12px] font-medium text-[var(--accent)] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-[#f5c2be] bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger)]">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-semibold underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <div className="aspect-[16/10] animate-pulse bg-[var(--surface-subtle)]" />
              <div className="space-y-2 p-3">
                <div className="h-4 w-2/3 animate-pulse rounded bg-[var(--surface-subtle)]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--surface-subtle)]" />
              </div>
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] py-14 text-center">
          <p className="text-[15px] font-semibold text-[var(--ink)]">No restaurants match your filters</p>
          <p className="mt-1 text-[13px] text-[var(--ink-muted)]">Try clearing a filter or broadening your search.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-lg bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Clear all filters
          </button>
        </div>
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
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors ${
        active
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
      }`}
    >
      {label}
    </button>
  );
}
