import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../api';
import { ALL_ALLERGENS, ALL_CITIES, type ActiveRestrictions, type Allergen, type Diet, type IndianLanguage, type SavedAddress, type UserProfile } from '../types';
import { allergenName, DIET_NAME, sessionRules, VegMark } from '../components/Primitives';

const DIETS: Array<{ id: Diet; mark: 'veg' | 'egg' | 'nonveg'; desc: string }> = [
  { id: 'veg', mark: 'veg', desc: 'No meat, fish or egg' },
  { id: 'jain', mark: 'veg', desc: 'Only Jain-friendly dishes' },
  { id: 'eggetarian', mark: 'egg', desc: 'Egg is fine, meat is not' },
  { id: 'nonveg', mark: 'nonveg', desc: 'No restriction' },
];

const field = 'h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-[16px] placeholder:text-ink-subtle';
const fieldLabel = 'mb-1 block text-[14px] text-ink-muted';

function Group({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-14 gap-y-5 border-t border-ink pt-5 pb-12 md:grid-cols-[260px_minmax(0,1fr)]">
      <div>
        <h2 className="text-[19px] font-semibold">{title}</h2>
        <p className="mt-1 max-w-sm text-[15px] text-ink-muted">{note}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function ProfilePage({
  user,
  rules,
  languages,
  onUserUpdated,
  onOpenAuthModal,
  onOpenMcpModal,
  onToast,
}: {
  user: UserProfile;
  rules: ActiveRestrictions;
  languages: IndianLanguage[];
  onUserUpdated: (user: UserProfile) => void;
  onOpenAuthModal: () => void;
  onOpenMcpModal: () => void;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [city, setCity] = useState(user.city);
  const [diet, setDiet] = useState<Diet>(user.diet);
  const [allergens, setAllergens] = useState<Allergen[]>(user.allergens);
  const [budget, setBudget] = useState(String(user.budget));
  const [language, setLanguage] = useState(user.language ?? 'en');
  const [saving, setSaving] = useState(false);

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [newLabel, setNewLabel] = useState('Home');
  const [newAddr, setNewAddr] = useState('');
  const [newCity, setNewCity] = useState(user.city);

  useEffect(() => {
    setName(user.name);
    setPhone(user.phone ?? '');
    setCity(user.city);
    setDiet(user.diet);
    setAllergens(user.allergens);
    setBudget(String(user.budget));
    setLanguage(user.language ?? 'en');
    api.listAddresses().then((r) => setAddresses(r.addresses)).catch(() => {});
  }, [user]);

  const toggleAllergen = (a: Allergen) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        city,
        diet,
        allergens,
        budget: Math.max(100, Number(budget) || 500),
        language,
      });
      onUserUpdated(res.user);
      onToast('Profile saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddr.trim()) return;
    try {
      const res = await api.createAddress({
        label: newLabel.trim() || 'Other',
        address: newAddr.trim(),
        city: newCity,
        set_default: true,
      });
      setAddresses(res.addresses);
      onUserUpdated(res.user);
      setNewAddr('');
      onToast('Address added & set as default');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add address');
    }
  };

  const dirty =
    name !== user.name ||
    phone !== (user.phone ?? '') ||
    city !== user.city ||
    diet !== user.diet ||
    budget !== String(user.budget) ||
    language !== (user.language ?? 'en') ||
    [...allergens].sort().join() !== [...user.allergens].sort().join();

  return (
    <div className="mx-auto max-w-[1080px] px-4 pt-7 pb-20 sm:px-6 sm:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h1 className="display text-[38px] sm:text-[52px]">{user.name}</h1>
          <p className="mt-2 text-[16px] text-ink-muted">{user.email}</p>
        </div>
        <div className="flex gap-5 text-[15px]">
          <button type="button" onClick={onOpenAuthModal} className="text-link">
            Switch account
          </button>
          <button type="button" onClick={onOpenMcpModal} className="text-link">
            Connect over MCP
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-9">
        <Group
          title="Food rules"
          note="Checked by the server on every menu, cart and Genie order. Nothing that breaks them can be ordered."
        >
          {sessionRules(rules) && (
            <div className="mb-6 border-l-[3px] border-amber pl-3 text-[15px] text-amber">
              {rules.session_diet && (
                <p>
                  {DIET_NAME[rules.session_diet]} is also on, from your Genie chat. It ends when you save a different diet here or
                  start over in Genie.
                </p>
              )}
              {rules.session_allergens.length > 0 && (
                <p>
                  Also avoiding {rules.session_allergens.map(allergenName).join(', ')}, from your Genie chat, until you start over
                  in Genie.
                </p>
              )}
            </div>
          )}
          <fieldset>
            <legend className={fieldLabel}>I eat</legend>
            <div className="grid sm:grid-cols-2 sm:gap-x-8">
              {DIETS.map((d) => (
                <label key={d.id} className="flex cursor-pointer items-center gap-3 border-b border-border py-2.5 hover:bg-surface-subtle">
                  <input type="radio" name="p-diet" checked={diet === d.id} onChange={() => setDiet(d.id)} className="h-4 w-4 accent-primary" />
                  <VegMark type={d.mark} />
                  <span>
                    <span className={diet === d.id ? 'font-semibold' : ''}>{DIET_NAME[d.id]}</span>
                    <span className="block text-[14px] text-ink-subtle">{d.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-7">
            <legend className={fieldLabel}>Never give me</legend>
            <div className="flex flex-wrap gap-x-7 gap-y-1">
              {ALL_ALLERGENS.map((a) => (
                <label key={a} className="flex min-h-9 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allergens.includes(a)}
                    onChange={() => toggleAllergen(a)}
                    className="h-4 w-4 accent-danger"
                  />
                  <span className={`first-letter:uppercase ${allergens.includes(a) ? 'font-semibold text-danger' : ''}`}>{allergenName(a)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-6 w-44">
            <label htmlFor="p-budget" className={fieldLabel}>Usual spend per order</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-3 flex items-center text-ink-subtle" aria-hidden="true">₹</span>
              <input
                id="p-budget"
                type="text"
                inputMode="numeric"
                value={budget}
                onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ''))}
                className={`${field} pl-7`}
              />
            </div>
          </div>
        </Group>

        <Group title="You" note="Your name goes on the order. Genie replies in the language you pick.">
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <div>
              <label htmlFor="p-name" className={fieldLabel}>Full name</label>
              <input id="p-name" type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="p-phone" className={fieldLabel}>Phone</label>
              <input id="p-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className={field} />
            </div>
            <div>
              <label htmlFor="p-city" className={fieldLabel}>City</label>
              <select id="p-city" value={city} onChange={(e) => setCity(e.target.value)} className={field}>
                {ALL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="p-lang" className={fieldLabel}>Genie’s language</label>
              <select id="p-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className={field}>
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName === l.name ? l.name : `${l.nativeName} (${l.name})`}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-7 flex items-center gap-4">
            <Button type="submit" disabled={saving || !dirty} className="h-11 px-6 text-[15px] font-semibold">
              {saving ? 'Saving' : 'Save changes'}
            </Button>
            {dirty && !saving && <span className="text-[15px] text-amber">Not saved yet</span>}
          </div>
        </Group>
      </form>

      <Group title="Addresses" note="Orders only ever go to an address saved here. No menu, message or assistant can change it.">
        <ul className="border-t border-border">
          {addresses.length === 0 && <li className="border-b border-border py-3 text-ink-muted">{user.address}</li>}
          {addresses.map((addr) => (
            <li key={addr.id} className="grid gap-x-4 border-b border-border py-3 sm:grid-cols-[110px_minmax(0,1fr)_auto] sm:items-baseline">
              <span className="font-semibold">{addr.label}</span>
              <span className="text-ink-muted">{addr.address}</span>
              <span className="flex gap-4 text-[15px]">
                {addr.is_default ? (
                  <span className="text-veg">Delivering here</span>
                ) : (
                  <button
                    type="button"
                    className="text-link"
                    onClick={async () => {
                      const res = await api.setDefaultAddress(addr.id);
                      setAddresses(res.addresses);
                      onUserUpdated(res.user);
                      onToast(`Delivering to ${addr.label}`);
                    }}
                  >
                    Deliver here
                  </button>
                )}
                {addresses.length > 1 && (
                  <button
                    type="button"
                    className="text-link text-danger"
                    aria-label={`Delete ${addr.label} address`}
                    onClick={async () => {
                      const res = await api.deleteAddress(addr.id);
                      setAddresses(res.addresses);
                    }}
                  >
                    Delete
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>

        <form onSubmit={handleAddAddress} className="mt-6 grid gap-3 sm:grid-cols-[110px_140px_minmax(0,1fr)_auto] sm:items-end">
          <div>
            <label htmlFor="a-label" className={fieldLabel}>Name</label>
            <input id="a-label" type="text" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="a-city" className={fieldLabel}>City</label>
            <select id="a-city" value={newCity} onChange={(e) => setNewCity(e.target.value)} className={field}>
              {ALL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="a-street" className={fieldLabel}>Street address</label>
            <input id="a-street" type="text" autoComplete="street-address" value={newAddr} onChange={(e) => setNewAddr(e.target.value)} className={field} />
          </div>
          <Button type="submit" variant="outline" disabled={!newAddr.trim()} className="h-10 border-ink px-4 text-[15px]">
            Add address
          </Button>
        </form>
      </Group>
    </div>
  );
}
