import { useMemo, useState } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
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

  if (!languages.length) return null;

  const popular = filtered.filter((l) => l.group === 'popular');
  const scheduled = filtered.filter((l) => l.group === 'scheduled');

  const handleSelect = (code: string) => {
    onChange(code);
    setOpen(false);
    setSearch('');
  };

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setSearch('');
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Reply language: ${selected?.name ?? 'English'}`}
            className="h-9 gap-1.5 px-1 text-[15px] font-normal hover:bg-transparent hover:text-primary"
          />
        }
      >
        <Globe className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
        <span className="uppercase sm:hidden">
          {selected?.code.slice(0, 2) ?? 'EN'}
        </span>
        <span className="hidden max-w-[96px] truncate sm:inline">{selected?.nativeName ?? 'English'}</span>
        <ChevronDown className="hidden h-3 w-3 shrink-0 text-ink-subtle sm:inline-block" aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-72 max-w-[calc(100vw-24px)] overflow-hidden rounded-md border border-border-strong bg-surface p-0 shadow-md ring-0"
      >
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search languages"
              placeholder="Search 24 languages"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              className="h-9 bg-canvas pr-2.5 pl-8 text-base "
            />
          </div>
        </div>

        <div className="soft-scroll max-h-80 overflow-y-auto py-1">
          {popular.length > 0 && (
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-3 py-1 text-[13px] font-normal text-[var(--ink-subtle)]">
                Popular
              </DropdownMenuLabel>
              {popular.map((lang) => (
                <LanguageOption
                  key={lang.code}
                  lang={lang}
                  active={lang.code === value}
                  onSelect={() => handleSelect(lang.code)}
                />
              ))}
            </DropdownMenuGroup>
          )}

          {popular.length > 0 && scheduled.length > 0 && <DropdownMenuSeparator className="mx-0 my-1" />}

          {scheduled.length > 0 && (
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-3 py-1 text-[13px] font-normal text-[var(--ink-subtle)]">
                More Indian languages
              </DropdownMenuLabel>
              {scheduled.map((lang) => (
                <LanguageOption
                  key={lang.code}
                  lang={lang}
                  active={lang.code === value}
                  onSelect={() => handleSelect(lang.code)}
                />
              ))}
            </DropdownMenuGroup>
          )}

          {filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-[14px] text-[var(--ink-subtle)]">
              No language matches &ldquo;{search}&rdquo;
            </p>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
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
    <DropdownMenuItem
      onClick={onSelect}
      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-none px-3 py-2 text-left transition-colors ${
        active
          ? 'bg-primary-soft focus:bg-primary-soft'
          : 'focus:bg-[var(--canvas)]'
      }`}
    >
      <div className="min-w-0">
        <p className="truncate text-[16px] text-ink" dir={lang.rtl ? 'rtl' : undefined}>
          {lang.nativeName}
        </p>
        <p className="truncate text-[13px] text-ink-subtle">
          {lang.name} · {lang.script}
        </p>
      </div>
      {active && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
    </DropdownMenuItem>
  );
}
