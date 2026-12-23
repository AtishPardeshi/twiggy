import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  MapPin,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Terminal,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken, streamChatMessage } from './api';
import type {
  CartView,
  ChatBubble,
  DishView,
  IndianLanguage,
  MemoryItem,
  OrderView,
  RestaurantView,
  SuggestionsResponse,
  ToolTraceItem,
  UserProfile,
} from './types';
import {
  DishMiniCard,
  FormattedText,
  OrderLiveCard,
  OrderPreviewCard,
  RestaurantMiniCard,
  ToolTracePanel,
} from './components/Cards';
import { GroupOrderDialog, McpConfigDialog, ProfileAuthDialog } from './components/Dialogs';
import { LanguagePicker } from './components/LanguagePicker';
import { RightPanel } from './components/RightPanel';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function TwiggyMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
      <path
        fill="var(--accent)"
        d="M12 2.5C7.6 2.5 4 6.1 4 10.5c0 5.3 6.2 10.2 7.4 11 .4.3.9.3 1.2 0 1.2-.8 7.4-5.7 7.4-11 0-4.4-3.6-8-8-8z"
      />
      <circle cx="12" cy="10.2" r="3" fill="#ffffff" />
    </svg>
  );
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string>(getStoredToken() ?? '');
  const [booting, setBooting] = useState(true);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [languages, setLanguages] = useState<IndianLanguage[]>([]);
  const [replyLang, setReplyLang] = useState<string>('en');

  const [messages, setMessages] = useState<ChatBubble[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [memory, setMemory] = useState<MemoryItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);
  const [featuredRestaurants, setFeaturedRestaurants] = useState<RestaurantView[]>([]);

  const [rightTab, setRightTab] = useState<'cart' | 'orders' | 'explore'>('cart');
  const [inspectRestId, setInspectRestId] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showMcp, setShowMcp] = useState(false);
  const [showGroup, setShowGroup] = useState(false);

  const [voiceOutput, setVoiceOutput] = useState(false);
  const [listening, setListening] = useState(false);
  const [toast, setToast] = useState<string>('');

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [cartRes, ordRes, memRes, sugRes, restRes] = await Promise.all([
        api.getCart(),
        api.listOrders(),
        api.getMemory(),
        api.getSuggestions(),
        api.searchRestaurants({ open_only: true, limit: 3 }),
      ]);
      setCart(cartRes.cart);
      setOrders(ordRes.orders);
      setMemory(memRes.favorites);
      setSuggestions(sugRes);
      setFeaturedRestaurants(restRes.restaurants);
    } catch {
      // ignore transient error
    }
  }, []);

  const hydrateSession = useCallback(
    async (activeToken: string, activeUser: UserProfile) => {
      setStoredToken(activeToken);
      setToken(activeToken);
      setUser(activeUser);
      if (activeUser.language) setReplyLang(activeUser.language);
      const [histRes] = await Promise.all([api.getChatHistory(), refreshData()]);
      const restored: ChatBubble[] = histRes.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        created_at: m.created_at,
        tool_calls: (m.metadata?.tool_calls as ToolTraceItem[] | undefined) ?? undefined,
        restaurants: (m.metadata?.restaurants as ChatBubble['restaurants']) ?? undefined,
        dishes: (m.metadata?.dishes as ChatBubble['dishes']) ?? undefined,
        preview: (m.metadata?.preview as ChatBubble['preview']) ?? null,
        order: (m.metadata?.order as ChatBubble['order']) ?? null,
        quick_replies: (m.metadata?.quick_replies as string[] | undefined) ?? undefined,
        injection_ignored: Boolean(m.metadata?.injection_ignored),
        provider: m.metadata?.provider as string | undefined,
        model: m.metadata?.model as string | undefined,
        latency_ms: m.metadata?.latency_ms as number | undefined,
      }));
      setMessages(restored);
    },
    [refreshData],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meta = await api.meta();
        if (active) {
          setGoogleClientId(meta.google_client_id);
          setLanguages(meta.languages ?? []);
        }

        const existing = getStoredToken();
        if (existing) {
          try {
            const prof = await api.getProfile();
            if (active) {
              await hydrateSession(existing, prof.user);
              return;
            }
          } catch {
            setStoredToken(null);
          }
        }
        const demo = await api.loginDemo();
        if (active) await hydrateSession(demo.token, demo.user);
      } catch (err) {
        console.error('Bootstrap failed:', err);
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [hydrateSession]);

  useEffect(() => {
    if (!token) return;
    const es = new EventSource(`/api/events/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener('order_update', (ev) => {
      try {
        const updated = JSON.parse((ev as MessageEvent).data) as OrderView;
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === updated.id);
          return exists ? prev.map((o) => (o.id === updated.id ? updated : o)) : [updated, ...prev];
        });
        setMessages((prev) =>
          prev.map((m) => (m.order?.id === updated.id ? { ...m, order: updated } : m)),
        );
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [token]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const activeLangMeta = languages.find((l) => l.code === replyLang);

  const handleLanguageChange = async (code: string) => {
    setReplyLang(code);
    const meta = languages.find((l) => l.code === code);
    try {
      const res = await api.updateProfile({ language: code });
      setUser(res.user);
      showToast(`Replies switched to ${meta?.nativeName ?? code}`);
    } catch {
      // still keep local language active for next turn
    }
  };

  const speakIfEnabled = (text: string) => {
    if (!voiceOutput || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[*_`•#]/g, '').slice(0, 320);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = activeLangMeta?.speechLang ?? 'en-IN';
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS error
    }
  };

  const handleSend = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || sending || !user) return;
    setInput('');
    setSending(true);

    const userBubble: ChatBubble = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    const botId = `a_${Date.now()}`;
    const botBubble: ChatBubble = {
      id: botId,
      role: 'assistant',
      content: '',
      created_at: new Date().toISOString(),
      tool_calls: [],
      streaming: true,
      status: 'Checking menus near you',
    };

    setMessages((prev) => [...prev, userBubble, botBubble]);

    const patchBot = (fn: (b: ChatBubble) => ChatBubble) => {
      setMessages((prev) => prev.map((m) => (m.id === botId ? fn(m) : m)));
    };

    try {
      await streamChatMessage(text, {
        onStatus: (message) => patchBot((b) => ({ ...b, status: message })),
        onToolStart: (ev) => patchBot((b) => ({ ...b, status: `Running ${ev.tool.replace(/_/g, ' ')}` })),
        onToolEnd: (trace) =>
          patchBot((b) => ({
            ...b,
            tool_calls: [...(b.tool_calls ?? []), trace],
          })),
        onToken: (delta) =>
          patchBot((b) => ({
            ...b,
            status: undefined,
            content: b.content + delta,
          })),
        onRestaurants: (restaurants) => patchBot((b) => ({ ...b, restaurants })),
        onDishes: (dishes, title) => patchBot((b) => ({ ...b, dishes, dishes_title: title })),
        onCart: (nextCart) => setCart(nextCart),
        onPreview: (preview) => patchBot((b) => ({ ...b, preview })),
        onOrder: (order) => {
          patchBot((b) => ({ ...b, order }));
          setOrders((prev) => {
            const exists = prev.some((o) => o.id === order.id);
            return exists ? prev.map((o) => (o.id === order.id ? order : o)) : [order, ...prev];
          });
        },
        onDone: (summary) => {
          const replyText = String(summary.reply ?? '');
          patchBot((b) => ({
            ...b,
            streaming: false,
            status: undefined,
            content: b.content || replyText,
            quick_replies: (summary.quick_replies as string[] | undefined) ?? [],
            injection_ignored: Boolean(summary.injection_ignored),
            provider: String(summary.provider ?? ''),
            model: String(summary.model ?? ''),
            latency_ms: Number(summary.latency_ms ?? 0),
          }));
          speakIfEnabled(replyText);
          void refreshData();
        },
        onError: (msg) => {
          patchBot((b) => ({
            ...b,
            streaming: false,
            status: undefined,
            content: msg,
          }));
        },
      }, replyLang);
    } catch (err) {
      patchBot((b) => ({
        ...b,
        streaming: false,
        status: undefined,
        content: err instanceof Error ? err.message : 'Something went wrong.',
      }));
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      showToast('Voice input is available in Chrome, Edge, and Safari.');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    rec.lang = activeLangMeta?.speechLang ?? 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
        void handleSend(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    try {
      const res = await api.updateCartItem(dishId, qty);
      setCart(res.cart);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cart');
    }
  };

  const handleClearCart = async () => {
    try {
      const res = await api.clearCart();
      setCart(res.cart);
    } catch {
      // ignore
    }
  };

  const handleAddDish = async (dish: DishView) => {
    try {
      const res = await api.addToCart(dish.id, 1, false);
      setCart(res.cart);
      setRightTab('cart');
      showToast(`Added ${dish.name}`);
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === 'DIFFERENT_RESTAURANT') {
        const res = await api.addToCart(dish.id, 1, true);
        setCart(res.cart);
        setRightTab('cart');
        showToast(`Replaced cart with ${dish.name}`);
      } else {
        showToast(e.message || 'Blocked by your profile preferences');
      }
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await api.cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setMessages((prev) => prev.map((m) => (m.order?.id === res.order.id ? { ...m, order: res.order } : m)));
      showToast('Order cancelled');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot cancel order');
    }
  };

  const handleResetChat = async () => {
    await api.clearChatHistory();
    setMessages([]);
    void refreshData();
  };

  if (booting || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--canvas)]">
        <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--ink-muted)]">
          <TwiggyMark />
          <span>Loading Twiggy</span>
        </div>
      </div>
    );
  }

  const shortAddress = user.address.split(',').slice(0, 2).join(', ');
  const dietLabel =
    user.diet === 'nonveg' ? 'Non-veg' : user.diet === 'eggetarian' ? 'Egg' : user.diet === 'jain' ? 'Jain' : 'Veg';

  return (
    <div className="flex h-dvh flex-col bg-[var(--canvas)] text-[var(--ink)]">
      {/* Real consumer top navigation */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <a href="/" className="flex shrink-0 items-center gap-2 text-[var(--ink)]">
            <TwiggyMark />
            <span className="text-[16px] font-semibold tracking-tight">Twiggy</span>
          </a>

          <span className="hidden h-5 w-px bg-[var(--border)] sm:block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="hidden min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-subtle)] sm:flex"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span className="text-[12.5px] font-semibold text-[var(--ink)]">{user.city}</span>
            <span className="max-w-[200px] truncate text-[12.5px] text-[var(--ink-subtle)]">{shortAddress}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--ink-subtle)]" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary actions" className="flex shrink-0 items-center gap-1.5">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleResetChat}
              className="hidden h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] sm:inline-flex"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              New chat
            </button>
          )}

          <LanguagePicker
            languages={languages}
            value={replyLang}
            onChange={handleLanguageChange}
          />

          <button
            type="button"
            onClick={() => setVoiceOutput((v) => !v)}
            aria-pressed={voiceOutput}
            aria-label={voiceOutput ? 'Mute voice replies' : 'Enable voice replies'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              voiceOutput
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
            }`}
          >
            {voiceOutput ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => setShowMcp(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          >
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">MCP</span>
          </button>

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="" className="h-5 w-5 rounded-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <User className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            )}
            <span className="max-w-[88px] truncate">{user.name.split(' ')[0]}</span>
          </button>
        </nav>
      </header>

      {/* Quiet toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[var(--ink)] px-3.5 py-2 text-[12.5px] font-medium text-white shadow-md"
        >
          {toast}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left: Ordering Assistant */}
        <main className="flex min-h-0 flex-col bg-[var(--canvas)]">
          <div className="soft-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-[740px] space-y-5">
              {messages.length === 0 ? (
                <div className="space-y-8 py-4 sm:py-8">
                  <div>
                    <p className="text-[12.5px] font-medium text-[var(--ink-muted)]">
                      {suggestions?.meal_slot ?? 'Ordering'} · {dietLabel}
                      {user.allergens.length > 0 ? ` · Avoiding ${user.allergens.join(', ')}` : ''}
                    </p>
                    <h1 className="mt-1.5 text-[28px] font-semibold leading-tight text-[var(--ink)] sm:text-[32px]">
                      What would you like to eat?
                    </h1>
                    <p className="mt-2 max-w-[520px] text-[14px] leading-relaxed text-[var(--ink-muted)]">
                      Describe a craving, budget, or delivery time in English or Hinglish. We filter every menu for your diet and allergies before showing options.
                    </p>
                  </div>

                  {/* Real visual food strip from live open restaurants */}
                  {featuredRestaurants.length > 0 && (
                    <section aria-label="Popular open restaurants nearby">
                      <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                          Open near you in {user.city}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setRightTab('explore')}
                          className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
                        >
                          View all
                        </button>
                      </div>
                      <div className="grid gap-3.5 sm:grid-cols-3">
                        {featuredRestaurants.map((r) => (
                          <RestaurantMiniCard
                            key={r.id}
                            restaurant={r}
                            onInspect={(id) => setInspectRestId(id)}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Clean quick prompts */}
                  <section aria-label="Suggested requests">
                    <h2 className="mb-2.5 text-[13px] font-medium text-[var(--ink-muted)]">Try asking</h2>
                    <div className="flex flex-wrap gap-2">
                      {(suggestions?.prompts ?? []).map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => handleSend(p.prompt)}
                          className="rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {m.role === 'user' ? (
                      <div className="max-w-[78%] rounded-2xl rounded-br-sm bg-[var(--ink)] px-4 py-2.5 text-[14px] leading-relaxed text-white">
                        {m.content}
                      </div>
                    ) : (
                      <div className="w-full max-w-[92%]">
                        {m.tool_calls && m.tool_calls.length > 0 && <ToolTracePanel traces={m.tool_calls} />}

                        <div
                          className="rounded-2xl rounded-tl-sm border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5"
                          dir={activeLangMeta?.rtl ? 'rtl' : undefined}
                        >
                          {m.status && m.streaming && (
                            <div className="mb-1 flex items-center gap-2 text-[12.5px] text-[var(--ink-muted)]">
                              <span className="live-dot h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                              <span>{m.status}</span>
                            </div>
                          )}

                          {m.injection_ignored && (
                            <div className="mb-2.5 flex items-center gap-1.5 rounded-lg bg-[var(--amber-soft)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--amber)]">
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Suspicious instruction in restaurant listing was ignored.</span>
                            </div>
                          )}

                          {m.content && <FormattedText text={m.content} />}

                          {m.restaurants && m.restaurants.length > 0 && !m.preview && !m.order && (
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              {m.restaurants.slice(0, 4).map((r) => (
                                <RestaurantMiniCard
                                  key={r.id}
                                  restaurant={r}
                                  onInspect={(id) => setInspectRestId(id)}
                                />
                              ))}
                            </div>
                          )}

                          {m.dishes && m.dishes.length > 0 && !m.preview && !m.order && (
                            <div className="mt-3">
                              {m.dishes_title && (
                                <p className="mb-2 text-[12px] font-medium text-[var(--ink-muted)]">
                                  {m.dishes_title}
                                </p>
                              )}
                              <div className="grid gap-2.5 sm:grid-cols-2">
                                {m.dishes.slice(0, 4).map((d) => (
                                  <DishMiniCard key={d.id} dish={d} onAdd={handleAddDish} />
                                ))}
                              </div>
                            </div>
                          )}

                          {m.preview && (
                            <OrderPreviewCard
                              preview={m.preview}
                              busy={sending}
                              onConfirm={() => handleSend('yes')}
                              onCancel={() => handleSend('no')}
                            />
                          )}

                          {m.order && (
                            <OrderLiveCard
                              order={m.order}
                              onCancel={handleCancelOrder}
                            />
                          )}

                          {!m.streaming && m.quick_replies && m.quick_replies.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-2.5">
                              {m.quick_replies.map((qr) => (
                                <button
                                  key={qr}
                                  type="button"
                                  disabled={sending}
                                  onClick={() => handleSend(qr)}
                                  className="rounded-full border border-[var(--border-strong)] bg-[var(--canvas)] px-3 py-1 text-[12px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                >
                                  {qr}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>
          </div>

          {/* Grounded Composer */}
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="mx-auto flex max-w-[740px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--canvas)] px-2.5 py-1.5 focus-within:border-[var(--ink)] focus-within:bg-[var(--surface)]"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={listening ? 'Stop voice input' : 'Speak your order'}
                aria-pressed={listening}
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  listening
                    ? 'bg-[var(--danger)] text-white'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              </button>

              <label htmlFor="chat-input" className="visually-hidden">
                Ask what you want to order
              </label>
              <input
                id="chat-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  listening
                    ? 'Listening…'
                    : 'Ask for a dish, budget, or restaurant'
                }
                className="min-w-0 flex-1 bg-transparent py-1.5 text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:outline-none"
              />

              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>
        </main>

        {/* Right Sticky Panel */}
        <div className="hidden min-h-0 lg:block">
          <RightPanel
            user={user}
            cart={cart}
            orders={orders}
            memory={memory}
            activeTab={rightTab}
            onTabChange={setRightTab}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onPreviewViaChat={() => handleSend('view cart')}
            onCancelOrder={handleCancelOrder}
            onReorderFavorite={(m) => handleSend(`Order my usual ${m.dish_name} from ${m.restaurant_name}`)}
            onAddDish={handleAddDish}
            onOpenGroupDialog={() => setShowGroup(true)}
            inspectRestaurantId={inspectRestId}
            onInspectDone={() => setInspectRestId(null)}
          />
        </div>
      </div>

      {/* Native <dialog> Modals */}
      <ProfileAuthDialog
        open={showProfile}
        onClose={() => setShowProfile(false)}
        user={user}
        googleClientId={googleClientId}
        onAuthenticated={(newToken, newUser, isNewGoogleUser) => {
          void hydrateSession(newToken, newUser);
          showToast(
            isNewGoogleUser
              ? `Account created for ${newUser.name}`
              : `Signed in as ${newUser.name}`,
          );
        }}
        onProfileUpdated={(updated) => {
          setUser(updated);
          void refreshData();
          showToast('Profile saved');
        }}
        onLogout={async () => {
          setStoredToken(null);
          const demo = await api.loginDemo();
          await hydrateSession(demo.token, demo.user);
          showToast('Switched to demo account');
        }}
      />

      <McpConfigDialog open={showMcp} onClose={() => setShowMcp(false)} token={token} />

      <GroupOrderDialog
        open={showGroup}
        onClose={() => setShowGroup(false)}
        restaurantId={cart?.restaurant_id ?? null}
        onImportDone={(msg) => {
          void refreshData();
          setRightTab('cart');
          showToast(msg);
        }}
      />
    </div>
  );
}
