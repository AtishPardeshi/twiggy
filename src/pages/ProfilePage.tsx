import React, { useEffect, useState } from 'react';
import { MapPin, Plus, ShieldCheck, Terminal, Trash2 } from 'lucide-react';
import { api } from '../api';
import { ALL_ALLERGENS, ALL_CITIES, type Allergen, type Diet, type IndianLanguage, type SavedAddress, type UserProfile } from '../types';

export function ProfilePage({
  user,
  languages,
  onUserUpdated,
  onOpenAuthModal,
  onOpenMcpModal,
  onToast,
}: {
  user: UserProfile;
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
      onToast('Profile & guardrails saved');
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

  return (
    <div className="mx-auto max-w-[960px] space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[var(--ink)]">Profile &amp; preferences</h1>
          <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
            {user.email} · Enforced in backend code across both menus and Genie MCP tools.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onOpenMcpModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
          >
            <Terminal className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            MCP config
          </button>
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
          >
            Switch / Sign in
          </button>
        </div>
      </div>

      {/* Main Profile Form */}
      <form onSubmit={handleSave} className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="p-name" className="mb-1 block text-[12.5px] font-semibold text-[var(--ink)]">Full name</label>
            <input
              id="p-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13.5px]"
            />
          </div>
          <div>
            <label htmlFor="p-phone" className="mb-1 block text-[12.5px] font-semibold text-[var(--ink)]">Phone number</label>
            <input
              id="p-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13.5px]"
            />
          </div>
          <div>
            <label htmlFor="p-city" className="mb-1 block text-[12.5px] font-semibold text-[var(--ink)]">City</label>
            <select
              id="p-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13.5px]"
            >
              {ALL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="p-lang" className="mb-1 block text-[12.5px] font-semibold text-[var(--ink)]">Genie reply language</label>
            <select
              id="p-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13.5px]"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} — {l.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset>
          <legend className="mb-2 text-[12.5px] font-semibold text-[var(--ink)]">Dietary preference</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['veg', 'jain', 'eggetarian', 'nonveg'] as Diet[]).map((d) => (
              <label
                key={d}
                className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-[12.5px] font-semibold capitalize ${
                  diet === d
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-strong)] text-[var(--ink-muted)]'
                }`}
              >
                <input type="radio" name="p-diet" checked={diet === d} onChange={() => setDiet(d)} className="visually-hidden" />
                {d === 'nonveg' ? 'Non-veg' : d}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-[12.5px] font-semibold text-[var(--ink)]">Allergens to block</legend>
          <div className="flex flex-wrap gap-2">
            {ALL_ALLERGENS.map((a) => {
              const checked = allergens.includes(a);
              return (
                <label
                  key={a}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium capitalize ${
                    checked
                      ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                      : 'border-[var(--border-strong)] text-[var(--ink-muted)]'
                  }`}
                >
                  <input type="checkbox" checked={checked} onChange={() => toggleAllergen(a)} className="visually-hidden" />
                  {checked && <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                  {a.replace('_', ' ')}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="p-budget" className="mb-1 block text-[12.5px] font-semibold text-[var(--ink)]">Default budget per order (₹)</label>
          <input
            id="p-budget"
            type="text"
            inputMode="numeric"
            value={budget}
            onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ''))}
            className="font-mono-num w-36 rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13.5px]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[var(--accent)] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>

      {/* Saved Addresses */}
      <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-2">
          <MapPin className="h-4.5 w-4.5 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">Saved delivery addresses</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`flex flex-col justify-between rounded-xl border p-4 ${
                addr.is_default ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border)] bg-[var(--canvas)]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[var(--ink)]">{addr.label}</span>
                  {addr.is_default && (
                    <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">Default</span>
                  )}
                </div>
                <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">{addr.address}</p>
                <p className="mt-0.5 text-[11.5px] text-[var(--ink-subtle)]">{addr.city}</p>
              </div>
              <div className="mt-3 flex items-center gap-3 text-[12px]">
                {!addr.is_default && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.setDefaultAddress(addr.id);
                      setAddresses(res.addresses);
                      onUserUpdated(res.user);
                      onToast(`Default address switched to ${addr.label}`);
                    }}
                    className="font-semibold text-[var(--accent)] hover:underline"
                  >
                    Set default
                  </button>
                )}
                {addresses.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.deleteAddress(addr.id);
                      setAddresses(res.addresses);
                    }}
                    aria-label={`Delete ${addr.label} address`}
                    className="ml-auto text-[var(--danger)] hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAddress} className="grid gap-2.5 border-t border-[var(--border)] pt-4 sm:grid-cols-[120px_140px_minmax(0,1fr)_auto]">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Label (Home)"
            className="rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13px]"
          />
          <select
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            className="rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13px]"
          >
            {ALL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input
            type="text"
            value={newAddr}
            onChange={(e) => setNewAddr(e.target.value)}
            placeholder="Full street address"
            className="rounded-lg border border-[var(--border-strong)] px-3 py-2 text-[13px]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--ink)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add
          </button>
        </form>
      </section>
    </div>
  );
}
