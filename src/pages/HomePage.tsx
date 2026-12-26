import React, { useEffect, useState } from 'react';
import { ArrowRight, CloudSun, Search, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import { CATEGORY_ITEMS } from '../foodImages';
import type { RestaurantView, SuggestionsResponse, UserProfile } from '../types';
import { RestaurantMiniCard } from '../components/Cards';

const HERO_SUGGESTIONS = [
  'Spicy vegetarian food under ₹300',
  'Jain-friendly dinner',
  'Something healthy and high protein',
  'Biryani for two under ₹500',
];

function SectionSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <Card key={i} className="gap-0 border border-[var(--border)] bg-[var(--surface)] py-0 ring-0">
          <Skeleton className="aspect-[16/10] w-full rounded-none bg-[var(--surface-subtle)]" />
          <div className="space-y-2 p-3">
            <Skeleton className="h-4 w-2/3 bg-[var(--surface-subtle)]" />
            <Skeleton className="h-3 w-1/2 bg-[var(--surface-subtle)]" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function HomePage({
  user,
  onAskGenie,
  onOpenExplore,
  onOpenRestaurant,
}: {
  user: UserProfile;
  onAskGenie: (prompt: string) => void;
  onOpenExplore: (cuisine?: string) => void;
  onOpenRestaurant: (restaurantId: string) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sections, setSections] = useState<{
    popular: RestaurantView[];
    top_rated: RestaurantView[];
    quick_delivery: RestaurantView[];
    budget_friendly: RestaurantView[];
    recommended: RestaurantView[];
  } | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [data, sug] = await Promise.all([
        api.getFeaturedRestaurants(),
        api.getSuggestions(),
      ]);
      setSections(data);
      setSuggestions(sug);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load restaurants.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [user.city, user.diet, user.allergens]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = prompt.trim();
    if (!q) return;
    onAskGenie(q);
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-7 px-4 py-4 sm:space-y-10 sm:px-6 sm:py-6 lg:py-8">
      {/* Hero */}
      <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-0 ring-0">
        <div className="grid grid-cols-1 items-center gap-5 p-4 sm:gap-6 sm:p-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:p-10">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Delivering in {user.city}</span>
              </p>
              {suggestions && (
                <Badge
                  variant="outline"
                  className="h-auto max-w-full gap-1.5 whitespace-normal border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-left text-[11.5px] font-medium leading-snug text-[var(--ink-muted)]"
                >
                  <CloudSun className="h-3.5 w-3.5 shrink-0 text-amber" aria-hidden="true" />
                  <span className="min-w-0">{suggestions.meal_slot} · {suggestions.weather_mood}</span>
                </Badge>
              )}
            </div>
            <h1 className="mt-2 text-[26px] font-semibold leading-[1.15] tracking-tight text-[var(--ink)] sm:text-[42px] sm:leading-[1.12]">
              Good food. Great mood. Delivered.
            </h1>
            <p className="mt-2.5 max-w-lg text-[14px] leading-relaxed text-[var(--ink-muted)] sm:mt-3 sm:text-[15px]">
              Discover your favourites or let Genie find your perfect meal. Every menu automatically respects your{' '}
              <strong className="font-medium text-[var(--ink)]">{user.diet}</strong> diet
              {user.allergens.length > 0 ? ` and avoids ${user.allergens.join(', ')}` : ''}.
            </p>

            <form
              onSubmit={handleSubmit}
              className="mt-4 flex w-full min-w-0 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--canvas)] p-1.5 focus-within:border-[var(--ink)] focus-within:bg-[var(--surface)] sm:mt-6 sm:gap-2"
            >
              <Search className="ml-1.5 h-4 w-4 shrink-0 text-[var(--ink-subtle)] sm:ml-2" aria-hidden="true" />
              <label htmlFor="hero-genie-input" className="visually-hidden">
                Tell Genie what you want to eat
              </label>
              <Input
                id="hero-genie-input"
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Craving something? Tell Genie what you want..."
                className="h-9 min-w-0 flex-1 border-0 bg-transparent px-1 py-2 text-[14px] shadow-none focus-visible:border-transparent focus-visible:ring-0"
              />
              <Button type="submit" size="lg" className="h-9 shrink-0 px-3 text-[13px] font-semibold sm:px-4">
                Ask Genie
              </Button>
            </form>

            <div className="mt-3 flex flex-wrap gap-1.5 sm:mt-3.5 sm:gap-2">
              {HERO_SUGGESTIONS.map((s) => (
                <Button
                  key={s}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onAskGenie(s)}
                  className="h-auto max-w-full whitespace-normal rounded-full border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-left text-[12px] font-medium leading-snug text-[var(--ink-muted)] hover:border-primary hover:bg-[var(--surface)] hover:text-primary"
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>

          <div className="hidden lg:grid lg:grid-cols-2 lg:gap-3">
            <img
              src="/images/biryani.jpg"
              alt="Aromatic Indian biryani bowl"
              className="aspect-[4/5] w-full rounded-xl object-cover"
            />
            <div className="flex flex-col gap-3">
              <img
                src="/images/dosa.jpg"
                alt="Crisp Mysore masala dosa"
                className="aspect-[4/3] w-full rounded-xl object-cover"
              />
              <img
                src="/images/paneer.jpg"
                alt="Kadai paneer with butter naan"
                className="aspect-[4/3] w-full rounded-xl object-cover"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Food Categories */}
      <section aria-labelledby="cat-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="cat-heading" className="text-[18px] font-semibold text-[var(--ink)]">
            What&apos;s on your mind?
          </h2>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => onOpenExplore()}
            className="h-auto gap-1 p-0 text-[13px] font-medium"
          >
            All restaurants
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
        <div className="soft-scroll flex gap-4 overflow-x-auto pb-2">
          {CATEGORY_ITEMS.map((cat) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => onOpenExplore(cat.cuisine)}
              className="group flex shrink-0 flex-col items-center gap-2 text-center"
            >
              <div className="h-20 w-20 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface)] transition-transform group-hover:scale-105">
                <img src={cat.image} alt={cat.label} className="h-full w-full object-cover" loading="lazy" />
              </div>
              <span className="text-[12.5px] font-medium text-[var(--ink)] group-hover:text-primary">
                {cat.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-[#f5c2be] bg-danger-soft px-4 py-3 text-[13px] text-danger">
          <span>{error}</span>
          <Button type="button" variant="link" size="xs" onClick={load} className="h-auto p-0 font-semibold text-danger hover:text-danger">
            Retry
          </Button>
        </div>
      )}

      {/* Database-backed Discovery Sections */}
      {loading ? (
        <div className="space-y-8">
          <SectionSkeleton />
          <SectionSkeleton />
        </div>
      ) : (
        sections && (
          <div className="space-y-10">
            <DiscoveryRow
              title="Popular near you"
              subtitle={`Most ordered open kitchens in ${user.city}`}
              restaurants={sections.popular.slice(0, 3)}
              onOpenRestaurant={onOpenRestaurant}
              onSeeAll={() => onOpenExplore()}
            />
            <DiscoveryRow
              title="Top-rated restaurants"
              subtitle="Highest customer ratings with safe menu options"
              restaurants={sections.top_rated.slice(0, 3)}
              onOpenRestaurant={onOpenRestaurant}
              onSeeAll={() => onOpenExplore()}
            />
            <DiscoveryRow
              title="Quick delivery"
              subtitle="Fastest estimated arrival to your address"
              restaurants={sections.quick_delivery.slice(0, 3)}
              onOpenRestaurant={onOpenRestaurant}
              onSeeAll={() => onOpenExplore()}
            />
            <DiscoveryRow
              title="Budget-friendly meals"
              subtitle="Best value picks for two"
              restaurants={sections.budget_friendly.slice(0, 3)}
              onOpenRestaurant={onOpenRestaurant}
              onSeeAll={() => onOpenExplore()}
            />
            <DiscoveryRow
              title="Recommended for you"
              subtitle={`Personalized for your ${user.diet} profile`}
              restaurants={sections.recommended.slice(0, 3)}
              onOpenRestaurant={onOpenRestaurant}
              onSeeAll={() => onOpenExplore()}
            />
          </div>
        )
      )}
    </div>
  );
}

function DiscoveryRow({
  title,
  subtitle,
  restaurants,
  onOpenRestaurant,
  onSeeAll,
}: {
  title: string;
  subtitle: string;
  restaurants: RestaurantView[];
  onOpenRestaurant: (id: string) => void;
  onSeeAll: () => void;
}) {
  if (!restaurants.length) return null;
  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-2">
        <div>
          <h2 className="text-[19px] font-semibold text-[var(--ink)]">{title}</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">{subtitle}</p>
        </div>
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={onSeeAll}
          className="h-auto shrink-0 p-0 text-[12.5px] font-medium"
        >
          See all
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {restaurants.map((r) => (
          <RestaurantMiniCard key={r.id} restaurant={r} onInspect={onOpenRestaurant} />
        ))}
      </div>
    </section>
  );
}
