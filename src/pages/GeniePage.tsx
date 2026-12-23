import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, RotateCcw, Send, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import type {
  CartView,
  ChatBubble,
  DishView,
  IndianLanguage,
  MemoryItem,
  OrderView,
  SuggestionsResponse,
  UserProfile,
} from '../types';
import {
  DishMiniCard,
  FormattedText,
  OrderLiveCard,
  OrderPreviewCard,
  RestaurantMiniCard,
  ToolTracePanel,
} from '../components/Cards';
import { RightPanel } from '../components/RightPanel';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function GeniePage({
  user,
  messages,
  sending,
  cart,
  orders,
  memory,
  suggestions,
  activeLangMeta,
  voiceOutput,
  onToggleVoiceOutput,
  onSend,
  onResetChat,
  onUpdateQty,
  onClearCart,
  onCancelOrder,
  onAddDish,
  onOpenRestaurant,
  onOpenGroupDialog,
  onGoCheckout,
  onToast,
}: {
  user: UserProfile;
  messages: ChatBubble[];
  sending: boolean;
  cart: CartView | null;
  orders: OrderView[];
  memory: MemoryItem[];
  suggestions: SuggestionsResponse | null;
  activeLangMeta?: IndianLanguage;
  voiceOutput: boolean;
  onToggleVoiceOutput: () => void;
  onSend: (text: string) => void;
  onResetChat: () => void;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onCancelOrder: (orderId: string) => void;
  onAddDish: (dish: DishView) => void;
  onOpenRestaurant: (id: string) => void;
  onOpenGroupDialog: () => void;
  onGoCheckout: () => void;
  onToast: (msg: string) => void;
}) {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [rightTab, setRightTab] = useState<'cart' | 'orders' | 'explore'>('cart');
  const [inspectRestId, setInspectRestId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const submit = (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || sending) return;
    setInput('');
    onSend(text);
  };

  const toggleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      onToast('Voice input is available in Chrome, Edge, and Safari.');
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
        submit(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const dietLabel =
    user.diet === 'nonveg' ? 'Non-veg' : user.diet === 'eggetarian' ? 'Egg' : user.diet === 'jain' ? 'Jain' : 'Veg';

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Chat pane */}
      <div className="flex min-h-0 flex-col bg-[var(--canvas)]">
        {/* Sub-bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--ink-muted)]">
            <span className="font-semibold text-[var(--ink)]">Genie AI</span>
            <span>·</span>
            <span>{dietLabel}</span>
            {user.allergens.length > 0 && (
              <>
                <span>·</span>
                <span className="text-[var(--danger)]">No {user.allergens.join(', ')}</span>
              </>
            )}
            <span>·</span>
            <span className="font-mono-num">Budget ₹{user.budget}</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleVoiceOutput}
              aria-pressed={voiceOutput}
              aria-label={voiceOutput ? 'Mute voice replies' : 'Speak replies aloud'}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                voiceOutput ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              {voiceOutput ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onResetChat}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="soft-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-[740px] space-y-5">
            {messages.length === 0 ? (
              <div className="space-y-6 py-8">
                <div>
                  <h1 className="text-[28px] font-semibold leading-tight text-[var(--ink)]">
                    What would you like to eat?
                  </h1>
                  <p className="mt-2 max-w-[520px] text-[14px] leading-relaxed text-[var(--ink-muted)]">
                    Ask in {activeLangMeta?.name ?? 'English'} or any of 24 Indian languages. Genie uses real MCP tools synced directly with your cart, diet rules, and saved address.
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(suggestions?.prompts ?? []).map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => submit(p.prompt)}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left transition-colors hover:border-[var(--accent)]"
                    >
                      <p className="text-[13.5px] font-semibold text-[var(--ink)]">{p.label}</p>
                      <p className="mt-0.5 truncate text-[12px] text-[var(--ink-subtle)]">&ldquo;{p.prompt}&rdquo;</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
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
                              <RestaurantMiniCard key={r.id} restaurant={r} onInspect={onOpenRestaurant} />
                            ))}
                          </div>
                        )}

                        {m.dishes && m.dishes.length > 0 && !m.preview && !m.order && (
                          <div className="mt-3">
                            {m.dishes_title && (
                              <p className="mb-2 text-[12px] font-medium text-[var(--ink-muted)]">{m.dishes_title}</p>
                            )}
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              {m.dishes.slice(0, 4).map((d) => (
                                <DishMiniCard key={d.id} dish={d} onAdd={onAddDish} />
                              ))}
                            </div>
                          </div>
                        )}

                        {m.preview && (
                          <OrderPreviewCard
                            preview={m.preview}
                            busy={sending}
                            onConfirm={() => submit('yes')}
                            onCancel={() => submit('no')}
                          />
                        )}

                        {m.order && <OrderLiveCard order={m.order} onCancel={onCancelOrder} />}

                        {!m.streaming && m.quick_replies && m.quick_replies.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-2.5">
                            {m.quick_replies.map((qr) => (
                              <button
                                key={qr}
                                type="button"
                                disabled={sending}
                                onClick={() => submit(qr)}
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

        {/* Composer */}
        <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-8">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="mx-auto flex max-w-[740px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--canvas)] px-2.5 py-1.5 focus-within:border-[var(--ink)] focus-within:bg-[var(--surface)]"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Speak your order'}
              aria-pressed={listening}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                listening ? 'bg-[var(--danger)] text-white' : 'text-[var(--ink-muted)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
            </button>

            <label htmlFor="genie-chat-input" className="visually-hidden">
              Message Genie
            </label>
            <input
              id="genie-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={listening ? 'Listening…' : 'Ask for food, swaps, budget, or tracking…'}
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
      </div>

      {/* Live synchronized cart & explorer */}
      <div className="hidden min-h-0 lg:block">
        <RightPanel
          user={user}
          cart={cart}
          orders={orders}
          memory={memory}
          activeTab={rightTab}
          onTabChange={setRightTab}
          onUpdateQty={onUpdateQty}
          onClearCart={onClearCart}
          onPreviewViaChat={onGoCheckout}
          onCancelOrder={onCancelOrder}
          onReorderFavorite={(m) => submit(`Order my usual ${m.dish_name} from ${m.restaurant_name}`)}
          onAddDish={onAddDish}
          onOpenGroupDialog={onOpenGroupDialog}
          inspectRestaurantId={inspectRestId}
          onInspectDone={() => setInspectRestId(null)}
        />
      </div>
    </div>
  );
}
