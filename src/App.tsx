import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudSun,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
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
  MemoryItem,
  OrderView,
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

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string>(getStoredToken() ?? '');
  const [booting, setBooting] = useState(true);
  const [providerLabel, setProviderLabel] = useState('MCP Planner');
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatBubble[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [memory, setMemory] = useState<MemoryItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);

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
    window.setTimeout(() => setToast(''), 3000);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [cartRes, ordRes, memRes, sugRes] = await Promise.all([
        api.getCart(),
        api.listOrders(),
        api.getMemory(),
        api.getSuggestions(),
      ]);
      setCart(cartRes.cart);
      setOrders(ordRes.orders);
      setMemory(memRes.favorites);
      setSuggestions(sugRes);
    } catch {
      // ignore transient error
    }
  }, []);

  const hydrateSession = useCallback(async (activeToken: string, activeUser: UserProfile) => {
    setStoredToken(activeToken);
    setToken(activeToken);
    setUser(activeUser);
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
  }, [refreshData]);

  // Bootstrap: load existing session or sign in to Demo user automatically
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [health, meta] = await Promise.all([api.health(), api.meta()]);
        if (active) {
          setProviderLabel(health.agent.live ? health.agent.model : 'Local MCP Planner');
          setGoogleClientId(meta.google_client_id);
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

  // Real-time SSE order tracking pushed into chat & orders panel (G3)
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

  const speakIfEnabled = (text: string) => {
    if (!voiceOutput || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[*_`•#]/g, '').slice(0, 320);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = 'en-IN';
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
      status: 'Connecting to Twiggy MCP server…',
    };

    setMessages((prev) => [...prev, userBubble, botBubble]);

    const patchBot = (fn: (b: ChatBubble) => ChatBubble) => {
      setMessages((prev) => prev.map((m) => (m.id === botId ? fn(m) : m)));
    };

    try {
      await streamChatMessage(text, {
        onStatus: (message) => patchBot((b) => ({ ...b, status: message })),
        onToolStart: (ev) =>
          patchBot((b) => ({ ...b, status: `Calling ${ev.tool} via MCP…` })),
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
            content: `Sorry — ${msg}`,
          }));
        },
      });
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
      showToast('Voice input is supported in Chrome / Edge / Safari.');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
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
      showToast(`Added ${dish.name} to cart`);
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === 'DIFFERENT_RESTAURANT') {
        const res = await api.addToCart(dish.id, 1, true);
        setCart(res.cart);
        setRightTab('cart');
        showToast(`Switched cart to ${dish.name}`);
      } else {
        showToast(e.message || 'Blocked by safety guardrail');
      }
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await api.cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setMessages((prev) => prev.map((m) => (m.order?.id === res.order.id ? { ...m, order: res.order } : m)));
      showToast(`Order ${orderId} cancelled`);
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
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-sm">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-display mt-4 text-xl font-semibold text-[var(--ink)]">Twiggy Genie</p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">Starting MCP server &amp; loading 3,000 dishes…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-[var(--canvas)] text-[var(--ink)]">
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-xs">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-semibold leading-none text-[var(--ink)]">Twiggy Genie</span>
              <span className="hidden rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 font-mono-num text-[10px] font-medium text-[var(--ink-muted)] sm:inline">
                /mcp · {providerLabel}
              </span>
            </div>
            <p className="mt-0.5 hidden text-[11px] text-[var(--ink-muted)] sm:block">
              {user.city} · {user.diet === 'nonveg' ? 'Non-veg' : user.diet}
              {user.allergens.length > 0 ? ` · No ${user.allergens.join(', ')}` : ' · No allergen blocks'}
              {' · '}Budget ₹{user.budget}
            </p>
          </div>
        </div>

        <nav aria-label="Primary actions" className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVoiceOutput((v) => !v)}
            aria-pressed={voiceOutput}
            aria-label={voiceOutput ? 'Mute Genie voice replies' : 'Speak Genie voice replies'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
              voiceOutput
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            {voiceOutput ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => setShowMcp(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-subtle)]"
          >
            <Terminal className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span className="hidden sm:inline">MCP Config</span>
          </button>

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-subtle)]"
          >
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="" className="h-5 w-5 rounded-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <User className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            )}
            <span className="max-w-[96px] truncate">{user.name.split(' ')[0]}</span>
          </button>
        </nav>
      </header>

      {/* Live toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--ink)] px-4 py-2 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px]">
        {/* Left: Genie Chat */}
        <main className="flex min-h-0 flex-col bg-[var(--canvas)]">
          {/* Active safety strip */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[#f7f3ed] px-4 py-1.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--veg)]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Guardrails active
              </span>
              <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 font-medium capitalize text-[var(--ink)]">
                {user.diet === 'nonveg' ? 'Non-veg' : user.diet}
              </span>
              {user.allergens.map((a) => (
                <span key={a} className="rounded-full bg-[var(--danger-soft)] px-2 py-0.5 font-medium capitalize text-[var(--danger)]">
                  No {a.replace('_', ' ')}
                </span>
              ))}
              <span className="hidden rounded-full bg-[var(--surface)] px-2 py-0.5 font-mono-num text-[var(--ink-muted)] sm:inline">
                Re-confirm &gt; ₹2,000
              </span>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                New chat
              </button>
            )}
          </div>

          {/* Chat Feed */}
          <div className="soft-scroll flex-1 overflow-y-auto px-4 py-5 sm:px-8">
            <div className="mx-auto max-w-2xl space-y-5">
              {messages.length === 0 ? (
                <div className="py-8 sm:py-14">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1 text-[11.5px] font-medium text-[var(--ink-muted)] shadow-xs border border-[var(--border)]">
                    <CloudSun className="h-3.5 w-3.5 text-[var(--amber)]" aria-hidden="true" />
                    <span>{suggestions?.weather_mood ?? `Live in ${user.city}`}</span>
                  </div>

                  <h1 className="font-display mt-4 text-3xl font-semibold leading-tight text-[var(--ink)] sm:text-4xl">
                    {suggestions?.greeting ?? `What are you craving, ${user.name.split(' ')[0]}?`}
                  </h1>
                  <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[var(--ink-muted)]">
                    Tell Genie in English or Hinglish — every suggestion flows through Twiggy&apos;s authenticated{' '}
                    <code className="font-mono-num rounded bg-[var(--surface-subtle)] px-1 py-0.5 text-xs">/mcp</code>{' '}
                    server with code-enforced allergen, diet, injection, and confirmation guardrails.
                  </p>

                  <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                    {(suggestions?.prompts ?? []).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => handleSend(p.prompt)}
                        className="group flex flex-col items-start rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--accent)] hover:shadow-xs"
                      >
                        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                          {p.tag}
                        </span>
                        <span className="mt-2 text-[13.5px] font-semibold text-[var(--ink)] group-hover:text-[var(--accent)]">
                          {p.label}
                        </span>
                        <span className="mt-0.5 line-clamp-1 text-[11.5px] text-[var(--ink-muted)]">
                          &ldquo;{p.prompt}&rdquo;
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {m.role === 'user' ? (
                      <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[var(--ink)] px-4 py-2.5 text-[14px] leading-relaxed text-[#faf8f5] shadow-xs">
                        {m.content}
                      </div>
                    ) : (
                      <div className="w-full max-w-[94%]">
                        {m.tool_calls && m.tool_calls.length > 0 && <ToolTracePanel traces={m.tool_calls} />}

                        <div className="rounded-2xl rounded-tl-sm border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs">
                          {m.status && m.streaming && (
                            <div className="mb-1.5 flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                              <span className="live-pulse h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                              <span>{m.status}</span>
                            </div>
                          )}

                          {m.injection_ignored && (
                            <div className="mb-2.5 flex items-center gap-1.5 rounded-xl bg-[var(--amber-soft)] px-3 py-2 text-[11.5px] font-semibold text-[var(--amber)]">
                              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                              Prompt injection detected in restaurant description &amp; ignored in code.
                            </div>
                          )}

                          {m.content && <FormattedText text={m.content} />}

                          {m.restaurants && m.restaurants.length > 0 && !m.preview && !m.order && (
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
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
                                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                                  {m.dishes_title}
                                </p>
                              )}
                              <div className="grid gap-2 sm:grid-cols-2">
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
                                  className="rounded-full border border-[var(--border-strong)] bg-[var(--canvas)] px-3 py-1 text-[11.5px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                >
                                  {qr}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {m.latency_ms !== undefined && !m.streaming && (
                          <p className="font-mono-num mt-1 pl-1 text-[10px] text-[var(--ink-subtle)]">
                            {m.tool_calls?.length ?? 0} tool calls · {m.latency_ms}ms · {m.model || 'mcp'}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>
          </div>

          {/* Composer */}
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="mx-auto flex max-w-2xl items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--canvas)] px-3 py-1.5 focus-within:border-[var(--accent)]"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                aria-pressed={listening}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                  listening
                    ? 'bg-[var(--danger)] text-white'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              </button>

              <label htmlFor="chat-input" className="visually-hidden">
                Ask Genie what to order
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
                    ? 'Listening… speak your order'
                    : 'Ask in English or Hinglish — e.g. "spicy veg under 300 in 30 mins"'
                }
                className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:outline-none"
              />

              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white transition hover:bg-[var(--accent-hover)]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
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
              ? `Account created for ${newUser.name} — confirm your guardrails`
              : `Signed in as ${newUser.name}`,
          );
        }}
        onProfileUpdated={(updated) => {
          setUser(updated);
          void refreshData();
          showToast('Safety profile updated');
        }}
        onLogout={async () => {
          setStoredToken(null);
          const demo = await api.loginDemo();
          await hydrateSession(demo.token, demo.user);
          showToast('Switched back to Demo user');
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
