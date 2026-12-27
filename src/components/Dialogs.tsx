import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ALL_ALLERGENS, ALL_CITIES, type Allergen, type Diet, type GroupOrderView, type UserProfile } from '../types';
import { api } from '../api';
import { allergenName, DIET_NAME } from './Primitives';

function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Fallback light-dismiss for browsers without closedby support (Safari)
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) dialog.close();
    };
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [onClose]);

  return ref;
}

export function CopyButton({ text, label = 'Copy', ariaLabel }: { text: string; label?: string; ariaLabel: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<number | null>(null);

  const handleCopy = async () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    timerRef.current = window.setTimeout(() => setStatus('idle'), 2000);
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={handleCopy}
        aria-label={ariaLabel}
        className="min-h-[30px] gap-1.5 px-2.5 text-[14px] font-medium"
      >
        {status === 'copied' ? (
          <Check className="h-3.5 w-3.5 text-veg" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{status === 'copied' ? 'Copied' : status === 'failed' ? 'Failed' : label}</span>
      </Button>
      <span className="visually-hidden" role="status">
        {status === 'copied' ? 'Copied to clipboard' : status === 'failed' ? 'Copy failed' : ''}
      </span>
    </span>
  );
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with';
      shape?: 'rectangular' | 'pill';
      width?: number;
    },
  ) => void;
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.77-2.11-6.72-4.96H1.29v3.11A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.11z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.11c.95-2.85 3.6-4.97 6.72-4.97z" />
    </svg>
  );
}

function GoogleAuthButton({
  clientId,
  mode,
  onCredential,
  onError,
}: {
  clientId: string | null;
  mode: 'login' | 'signup';
  onCredential: (credential: string) => void;
  onError: (message: string) => void;
}) {
  const btnRef = useRef<HTMLDivElement>(null);
  const [showSetup, setShowSetup] = useState(false);

  useEffect(() => {
    if (!clientId || !btnRef.current) return;
    let cancelled = false;

    const renderBtn = () => {
      if (cancelled || !btnRef.current) return;
      const g = (window as unknown as { google?: { accounts?: { id?: GoogleAccountsId } } }).google?.accounts?.id;
      if (!g) return;
      btnRef.current.innerHTML = '';
      g.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response?.credential) onCredential(response.credential);
          else onError('Google sign-in did not return a credential.');
        },
      });
      g.renderButton(btnRef.current, {
        theme: 'outline',
        size: 'large',
        text: mode === 'signup' ? 'signup_with' : 'continue_with',
        shape: 'rectangular',
        width: 380,
      });
    };

    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if ((window as unknown as { google?: { accounts?: { id?: GoogleAccountsId } } }).google?.accounts?.id) {
        renderBtn();
      } else {
        existing.addEventListener('load', renderBtn);
      }
      return () => {
        cancelled = true;
        existing.removeEventListener('load', renderBtn);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderBtn;
    script.onerror = () => onError('Could not load Google Sign-In script.');
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [clientId, mode, onCredential, onError]);

  if (clientId) {
    return (
      <div className="mb-4">
        <div ref={btnRef} className="flex min-h-[42px] justify-center" />
        <div className="mt-4 flex items-center gap-3 text-[14px] text-[var(--ink-subtle)]">
          <span className="h-px flex-1 bg-[var(--border)]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[var(--border)]" />
        </div>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={() => setShowSetup((v) => !v)}
        className="flex w-full items-center justify-center gap-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-[15px] font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-subtle)]"
      >
        <GoogleMark />
        <span>{mode === 'signup' ? 'Create account with Google' : 'Continue with Google'}</span>
      </button>

      {showSetup && (
        <div className="mt-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-[14px] leading-relaxed text-[var(--ink-muted)]">
          <p className="font-semibold text-[var(--ink)]">Enable real Google OAuth in 1 step:</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>Create an OAuth 2.0 Web Client ID in Google Cloud Console.</li>
            <li>
              Add Authorized JS origin: <code className="text-[11px] text-[var(--ink)]">{window.location.origin}</code>
            </li>
            <li>
              Add to <code className="text-[11px] text-[var(--ink)]">.env</code> and restart:
            </li>
          </ol>
          <code className="mt-2 block rounded-md bg-[#1c1917] px-2.5 py-1.5 text-[12.5px] text-[#faf8f5]">
            GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
          </code>
        </div>
      )}

      <div className="mt-4 flex items-center gap-3 text-[14px] text-[var(--ink-subtle)]">
        <span className="h-px flex-1 bg-[var(--border)]" />
        <span>or use email</span>
        <span className="h-px flex-1 bg-[var(--border)]" />
      </div>
    </div>
  );
}

export function ProfileAuthDialog({
  open,
  onClose,
  user,
  googleClientId,
  onAuthenticated,
  onProfileUpdated,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  user: UserProfile | null;
  googleClientId: string | null;
  onAuthenticated: (token: string, user: UserProfile, isNewGoogleUser?: boolean) => void;
  onProfileUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}) {
  const ref = useModalDialog(open, onClose);
  const [tab, setTab] = useState<'profile' | 'login' | 'signup'>(user ? 'profile' : 'login');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [onboardingNotice, setOnboardingNotice] = useState(false);

  // Profile fields
  const [name, setName] = useState(user?.name ?? '');
  const [city, setCity] = useState(user?.city ?? 'Bengaluru');
  const [address, setAddress] = useState(user?.address ?? '');
  const [diet, setDiet] = useState<Diet>(user?.diet ?? 'veg');
  const [allergens, setAllergens] = useState<Allergen[]>(user?.allergens ?? []);
  const [budget, setBudget] = useState(String(user?.budget ?? 500));

  // Auth fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name);
      setCity(user.city);
      setAddress(user.address);
      setDiet(user.diet);
      setAllergens(user.allergens);
      setBudget(String(user.budget));
      setTab('profile');
    } else {
      setTab('login');
    }
    setError('');
  }, [user]);

  // This dialog is reached from "Switch account"; food rules are edited on the profile page.
  // A new Google account changes `user` while open, which moves it to the food rules tab above.
  useEffect(() => {
    if (!open) return;
    setTab('login');
    setError('');
  }, [open]);

  const handleGoogleCredential = async (credential: string) => {
    setSaving(true);
    setError('');
    try {
      const res = await api.loginWithGoogle(credential);
      onAuthenticated(res.token, res.user, res.is_new_user);
      if (res.is_new_user) {
        setOnboardingNotice(true);
        setTab('profile');
      } else {
        setOnboardingNotice(false);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleAllergen = (a: Allergen) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api.updateProfile({
        name: name.trim(),
        city,
        address: address.trim(),
        diet,
        allergens,
        budget: Math.max(100, Number(budget) || 500),
      });
      setOnboardingNotice(false);
      onProfileUpdated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api.login(email, password);
      onAuthenticated(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api.signup({
        email,
        password,
        name: name.trim() || 'Foodie',
        city,
        address: address.trim(),
        diet,
        allergens,
        budget: Math.max(100, Number(budget) || 500),
      });
      onAuthenticated(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog ref={ref} {...({ closedby: 'any' } as Record<string, string>)} aria-labelledby="profile-dialog-title">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
        <div>
          <h1 id="profile-dialog-title" className="display text-[28px] text-[var(--ink)]">
            {tab === 'profile' ? 'Food rules' : tab === 'login' ? 'Sign in to Twiggy' : 'Create your account'}
          </h1>
          <p className="mt-0.5 text-[14px] text-[var(--ink-muted)]">
            Your diet, allergens and address are checked on every order, including Genie’s.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close dialog"
          className="h-8 w-8 text-[var(--ink-muted)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="soft-scroll max-h-[75dvh] overflow-y-auto px-6 py-5">
        <div className="mb-5 flex gap-6 border-b border-border">
          {user && (
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`-mb-px border-b-2 pb-2 text-[15px] ${
                tab === 'profile' ? 'border-primary font-semibold' : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              Food rules
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`-mb-px border-b-2 pb-2 text-[15px] ${
              tab === 'login' ? 'border-primary font-semibold' : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setTab('signup')}
            className={`-mb-px border-b-2 pb-2 text-[15px] ${
              tab === 'signup' ? 'border-primary font-semibold' : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            Sign up
          </button>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-md border border-[#f3c6c2] bg-[var(--danger-soft)] px-3.5 py-2.5 text-[14px] font-medium text-[var(--danger)]">
            {error}
          </div>
        )}

        {tab === 'login' && (
          <>
            <GoogleAuthButton
              clientId={googleClientId}
              mode="login"
              onCredential={handleGoogleCredential}
              onError={setError}
            />
            <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                Email
              </label>
              <Input
                id="login-email"
                name="email"
                type="email"
                required
                spellCheck={false}
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="demo@twiggy.in"
                className="h-10 rounded-md border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-[15px]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                Password
              </label>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 rounded-md border-[var(--border-strong)] bg-[var(--surface)] px-3.5 pr-11 text-[15px]"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-pressed={showPwd}
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute inset-y-0 right-1 my-auto h-8 w-8 text-[var(--ink-muted)] hover:bg-transparent hover:text-[var(--ink)]"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--ink-muted)]">
                Demo account: <code className="font-mono-num">demo@twiggy.in</code> / <code className="font-mono-num">twiggy123</code>
              </p>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={saving}
              className="h-10 w-full rounded-md text-[15px] font-semibold"
            >
              {saving ? 'Signing in' : 'Sign in'}
            </Button>
          </form>
          </>
        )}

        {(tab === 'profile' || tab === 'signup') && (
          <>
            {tab === 'signup' && (
              <GoogleAuthButton
                clientId={googleClientId}
                mode="signup"
                onCredential={handleGoogleCredential}
                onError={setError}
              />
            )}
            {tab === 'profile' && onboardingNotice && (
              <div role="status" className="mb-4 rounded-md border border-[#b9e2c8] bg-[var(--veg-soft)] px-3.5 py-2.5 text-[14px] font-medium text-[var(--veg)]">
                Your Google account is connected. Confirm your city, diet, allergens, and delivery address below.
              </div>
            )}
            {tab === 'profile' && user?.auth_provider === 'google' && !onboardingNotice && (
              <div className="mb-4 flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[14px] text-[var(--ink-muted)]">
                <GoogleMark />
                <span>Signed in with Google ({user.email})</span>
              </div>
            )}
          <form onSubmit={tab === 'profile' ? handleSaveProfile : handleSignup} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                  Full name
                </label>
                <input
                  id="prof-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[15px] text-[var(--ink)]"
                />
              </div>
              <div>
                <label htmlFor="prof-city" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                  City
                </label>
                <select
                  id="prof-city"
                  name="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[15px] text-[var(--ink)]"
                >
                  {ALL_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {tab === 'signup' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="su-email" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                    Email
                  </label>
                  <input
                    id="su-email"
                    name="email"
                    type="email"
                    required
                    spellCheck={false}
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[15px] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label htmlFor="su-pwd" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                    Password (min 6 chars)
                  </label>
                  <input
                    id="su-pwd"
                    name="password"
                    type="password"
                    minLength={6}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[15px] text-[var(--ink)]"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="prof-address" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                Delivery address
              </label>
              <textarea
                id="prof-address"
                name="address"
                rows={2}
                autoComplete="street-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Leave blank to use default city address"
                className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[15px] text-[var(--ink)]"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-[14px] font-semibold text-[var(--ink)]">I eat</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['veg', 'jain', 'eggetarian', 'nonveg'] as Diet[]).map((d) => (
                  <label
                    key={d}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-[14px] font-semibold transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring ${
                      diet === d
                        ? d === 'nonveg'
                          ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                          : d === 'jain' || d === 'eggetarian'
                            ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]'
                            : 'border-[var(--veg)] bg-[var(--veg-soft)] text-[var(--veg)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="diet"
                      value={d}
                      checked={diet === d}
                      onChange={() => setDiet(d)}
                      className="visually-hidden"
                    />
                    {DIET_NAME[d]}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-[14px] font-semibold text-[var(--ink)]">Never give me</legend>
              <div className="flex flex-wrap gap-2">
                {ALL_ALLERGENS.map((a) => {
                  const checked = allergens.includes(a);
                  return (
                    <label
                      key={a}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-[14px] font-medium transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring first-letter:uppercase ${
                        checked
                          ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAllergen(a)}
                        className="visually-hidden"
                      />
                      {allergenName(a)}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="prof-budget" className="mb-1 block text-[14px] font-semibold text-[var(--ink)]">
                Usual spend per order (₹)
              </label>
              <input
                id="prof-budget"
                name="budget"
                type="text"
                inputMode="numeric"
                value={budget}
                onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ''))}
                className="w-36 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[15px] text-[var(--ink)]"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              {tab === 'profile' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="h-9 gap-1.5 rounded-md px-3.5 text-[14px] font-semibold text-[var(--ink-muted)]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Use the demo account
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="submit"
                size="lg"
                disabled={saving}
                className="h-10 rounded-md px-5 text-[15px] font-semibold"
              >
                {saving ? 'Saving' : tab === 'profile' ? 'Save food rules' : 'Create account'}
              </Button>
            </div>
          </form>
          </>
        )}
      </div>
    </dialog>
  );
}

export function McpConfigDialog({
  open,
  onClose,
  token,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
}) {
  const ref = useModalDialog(open, onClose);
  const mcpUrl = `${window.location.origin}/mcp`;

  const clientJson = JSON.stringify(
    {
      mcpServers: {
        twiggy: {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );

  // Claude Desktop only starts local programs, so a small bridge carries its messages to the server.
  const desktopJson = JSON.stringify(
    {
      mcpServers: {
        twiggy: {
          command: 'npx',
          args: ['-y', 'mcp-remote', mcpUrl, ...(mcpUrl.startsWith('http:') ? ['--allow-http'] : []), '--header', 'Authorization:${TWIGGY_AUTH}'],
          env: { TWIGGY_AUTH: `Bearer ${token}` },
        },
      },
    },
    null,
    2,
  );

  const curlCmd = `curl -X POST ${mcpUrl} \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

  return (
    <dialog ref={ref} {...({ closedby: 'any' } as Record<string, string>)} aria-labelledby="mcp-dialog-title">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
        <div>
          <h1 id="mcp-dialog-title" className="display text-[28px] text-[var(--ink)]">
            Connect over MCP
          </h1>
          <p className="mt-0.5 text-[14px] text-[var(--ink-muted)]">
            Order from Claude Desktop, Cursor or any MCP client. The token acts as you, so keep it private.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close MCP config dialog"
          className="h-8 w-8 text-[var(--ink-muted)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="soft-scroll max-h-[75dvh] space-y-5 overflow-y-auto px-6 py-5">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[14px] font-semibold text-[var(--ink)]">Endpoint</span>
            <CopyButton text={mcpUrl} ariaLabel="Copy MCP endpoint URL" />
          </div>
          <code className="block rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[14px] text-[var(--ink)]">
            {mcpUrl}
          </code>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[14px] font-semibold text-[var(--ink)]">Your token</span>
            <CopyButton text={token} ariaLabel="Copy Bearer token" />
          </div>
          <code className="block break-all rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[14px] text-[var(--ink)]">
            {token}
          </code>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[14px] font-semibold text-[var(--ink)]">Config for Cursor</span>
            <CopyButton text={clientJson} label="Copy JSON" ariaLabel="Copy the Cursor config" />
          </div>
          <pre className="overflow-x-auto rounded-md border border-[var(--border)] bg-[#1c1917] p-3 text-[11px] leading-relaxed text-[#faf8f5]">
            {clientJson}
          </pre>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[14px] font-semibold text-[var(--ink)]">Config for Claude Desktop</span>
            <CopyButton text={desktopJson} label="Copy JSON" ariaLabel="Copy the Claude Desktop config" />
          </div>
          <pre className="overflow-x-auto rounded-md border border-[var(--border)] bg-[#1c1917] p-3 text-[11px] leading-relaxed text-[#faf8f5]">
            {desktopJson}
          </pre>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[14px] font-semibold text-[var(--ink)]">Test it with curl</span>
            <CopyButton text={curlCmd} label="Copy curl" ariaLabel="Copy curl test command" />
          </div>
          <pre className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-[11px] leading-relaxed text-[var(--ink)]">
            {curlCmd}
          </pre>
        </div>
      </div>
    </dialog>
  );
}

export function GroupOrderDialog({
  open,
  onClose,
  viewedRestaurantId,
  cartRestaurantId,
  onImportDone,
}: {
  open: boolean;
  onClose: () => void;
  /** The menu on screen, if there is one. It always decides which restaurant the link is for. */
  viewedRestaurantId: string | null;
  cartRestaurantId: string | null;
  onImportDone: (message: string) => void;
}) {
  const ref = useModalDialog(open, onClose);
  const [groups, setGroups] = useState<GroupOrderView[]>([]);
  // On a menu, only that restaurant's link will do. Elsewhere, show the latest one so the host can import it.
  const group = groups.find((g) => !viewedRestaurantId || g.restaurant_id === viewedRestaurantId.toUpperCase());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [joinCode, setJoinCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
  }, [open]);

  const handleCreate = async () => {
    setLoading(true);
    setError('');
    try {
      let targetRest = viewedRestaurantId ?? cartRestaurantId;
      if (!targetRest) {
        const res = await api.searchRestaurants({ open_only: true, limit: 1 });
        targetRest = res.restaurants[0]?.id ?? 'R001';
      }
      const res = await api.createGroup(targetRest);
      setGroups((prev) => [res.group, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group link');
    } finally {
      setLoading(false);
    }
  };

  /** Set when the import was refused because it would replace the host's own cart. */
  const [cartInTheWay, setCartInTheWay] = useState(false);

  const handleImport = async (replaceCart = false) => {
    const code = (joinCode || group?.code || '').trim().toUpperCase();
    if (!code) return;
    setLoading(true);
    setCartInTheWay(false);
    setError('');
    try {
      const res = await api.importGroup(code, replaceCart);
      const skipMsg =
        res.skipped.length > 0
          ? `. ${res.skipped.length} left out by your food rules`
          : '';
      onImportDone(`Group order ${code} added${skipMsg}`);
      onClose();
    } catch (err) {
      setCartInTheWay((err as { code?: string }).code === 'CART_NOT_EMPTY');
      setError(err instanceof Error ? err.message : 'Could not import group order');
    } finally {
      setLoading(false);
    }
  };

  const shareUrl = group ? `${window.location.origin}/group/${group.code}` : '';

  return (
    <dialog ref={ref} {...({ closedby: 'any' } as Record<string, string>)} aria-labelledby="group-dialog-title">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div>
            <h1 id="group-dialog-title" className="display text-[28px] text-[var(--ink)]">
              Order with friends
            </h1>
            <p className="text-[14px] text-[var(--ink-muted)]">Share a link. Friends add dishes without an account, and you place the order.</p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close group order dialog"
          className="h-8 w-8 text-[var(--ink-muted)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="space-y-4 px-6 py-5">
        {error && (
          <div role="alert" className="rounded-md bg-danger-soft px-3.5 py-2.5 text-[14px] text-danger">
            {error}
            {cartInTheWay && (
              <button type="button" onClick={() => handleImport(true)} disabled={loading} className="mt-1 block font-semibold underline">
                Replace my order
              </button>
            )}
          </div>
        )}

        {!group ? (
          <Button
            type="button"
            size="lg"
            disabled={loading}
            onClick={handleCreate}
            className="h-10 w-full rounded-md text-[15px] font-semibold"
          >
            {loading ? 'Creating link' : 'Create a link'}
          </Button>
        ) : (
          <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            <p className="text-[14px] font-medium text-[var(--ink-muted)]">Link for {group.restaurant_name}</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="truncate text-[14px] font-semibold text-primary underline hover:text-primary-hover"
              >
                {shareUrl}
              </a>
              <CopyButton text={shareUrl} ariaLabel="Copy group order share link" />
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => handleImport()}
              disabled={loading}
              className="mt-3 h-9 w-full rounded-md bg-[var(--ink)] text-[14px] font-semibold text-white hover:bg-[var(--ink)]/90"
            >
              Bring their dishes into my order
            </Button>
          </div>
        )}

        <Separator />
        <div>
          <label htmlFor="group-code-input" className="mb-1.5 block text-[14px] font-semibold text-[var(--ink)]">
            Already have a group code?
          </label>
          <div className="flex gap-2">
            <Input
              id="group-code-input"
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="e.g. ABC123"
              className="h-9 flex-1 rounded-md border-[var(--border-strong)] px-3 text-[14px] uppercase"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleImport()}
              disabled={!joinCode.trim() || loading}
              className="h-9 rounded-md border-[var(--border-strong)] px-4 text-[14px] font-semibold"
            >
              Import
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
