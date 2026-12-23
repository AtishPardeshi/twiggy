import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import type { IndianLanguage } from '../types';

export function LanguagePicker({
  languages,
  value,
  onChange,
}: {
  languages: IndianLanguage[];
  value: string;
  onChange: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => languages.find((l) => l.code === value) ?? languages[0],
    [languages, value],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.script.toLowerCase().includes(q),
    );
  }, [languages, search]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!languages.length) return null;

  const popular = filtered.filter((l) => l.group === 'popular');
  const scheduled = filtered.filter((l) => l.group === 'scheduled');

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Reply language: ${selected?.name ?? 'English'}`}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
      >
        <Globe className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
        <span className="max-w-[78px] truncate">{selected?.nativeName ?? 'English'}</span>
        <ChevronDown className="h-3 w-3 text-[var(--ink-subtle)]" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose chat reply language"
          className="absolute right-0 z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-lg"
        >
          <div className="border-b border-[var(--border)] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[var(--ink-subtle)]" aria-hidden="true" />
              <input
                type="search"
                autoFocus
                placeholder="Search 24 Indian languages"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] py-1.5 pr-2.5 pl-8 text-[12px] text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:border-[var(--ink)] focus:outline-none"
              />
            </div>
          </div>

          <div className="soft-scroll max-h-80 overflow-y-auto py-1">
            {popular.length > 0 && (
              <div>
                <p className="px-3 py-1 text-[11px] font-medium text-[var(--ink-subtle)]">Popular</p>
                {popular.map((lang) => (
                  <LanguageOption
                    key={lang.code}
                    lang={lang}
                    active={lang.code === value}
                    onSelect={() => {
                      onChange(lang.code);
                      setOpen(false);
                      setSearch('');
                    }}
                  />
                ))}
              </div>
            )}

            {scheduled.length > 0 && (
              <div className={popular.length > 0 ? 'mt-1 border-t border-[var(--border)] pt-1' : ''}>
                <p className="px-3 py-1 text-[11px] font-medium text-[var(--ink-subtle)]">More Indian languages</p>
                {scheduled.map((lang) => (
                  <LanguageOption
                    key={lang.code}
                    lang={lang}
                    active={lang.code === value}
                    onSelect={() => {
                      onChange(lang.code);
                      setOpen(false);
                      setSearch('');
                    }}
                  />
                ))}
              </div>
            )}

            {filtered.length === 0 && (
              <p className="px-3 py-6 text-center text-[12px] text-[var(--ink-subtle)]">No language matches &ldquo;{search}&rdquo;</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function LanguageOption({
  lang,
  active,
  onSelect,
}: {
  lang: IndianLanguage;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
        active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--canvas)]'
      }`}
    >
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-[var(--ink)]" dir={lang.rtl ? 'rtl' : undefined}>
          {lang.nativeName}
        </p>
        <p className="truncate text-[11px] text-[var(--ink-subtle)]">
          {lang.name} · {lang.script}
        </p>
      </div>
      {active && <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />}
    </button>
  );
}
