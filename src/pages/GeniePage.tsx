import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  ActiveRestrictions,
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
  DishRow,
  FormattedText,
  OrderLiveCard,
  OrderPreviewCard,
  RestaurantRow,
  ToolTracePanel,
} from '../components/Cards';
import { rulesPhrase, sessionRules } from '../components/Primitives';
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
  rules,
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
  rules: ActiveRestrictions;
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

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="flex min-h-0 flex-col">
        {/* What Genie is holding to, in one sentence */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-4 py-2 text-[14px] sm:px-8">
          <p className="min-w-0 truncate">
            {rulesPhrase(rules)}
            {sessionRules(rules) && <span className="text-amber"> · Added in this chat: {sessionRules(rules)}</span>}
            <span className="text-ink-subtle"> · around ₹{user.budget}</span>
          </p>
          <div className="flex shrink-0 items-center gap-4">
            <button
              type="button"
              onClick={onToggleVoiceOutput}
              aria-pressed={voiceOutput}
              className={`inline-flex min-h-8 items-center gap-1.5 ${voiceOutput ? 'font-medium text-primary' : 'text-ink-muted hover:text-ink'}`}
            >
              {voiceOutput ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
              <span className="hidden sm:inline">Read aloud</span>
              <span className="visually-hidden sm:hidden">Read replies aloud</span>
            </button>
            {messages.length > 0 && (
              <button type="button" onClick={onResetChat} className="min-h-8 text-ink-muted hover:text-ink">
                Start over
              </button>
            )}
          </div>
        </div>

        <div className="soft-scroll flex-1 overflow-y-auto px-4 sm:px-8">
          <div className="mx-auto max-w-[680px] py-7">
            {messages.length === 0 ? (
              <div className="pt-4 sm:pt-12">
                <h1 className="display text-[46px] sm:text-[68px]">Tell Genie what you’re craving</h1>
                <p className="mt-4 max-w-[500px] text-[17px] text-ink-muted">
                  Say it in {activeLangMeta?.name ?? 'English'}, or any of 24 languages. Genie reads the menus, skips what
                  you can’t eat, and asks before it orders anything.
                </p>

                <ul className="mt-9 border-t border-ink">
                  {(suggestions?.prompts ?? []).map((p) => (
                    <li key={p.label} className="border-b border-border">
                      <button
                        type="button"
                        onClick={() => submit(p.prompt)}
                        className="group block w-full py-3 text-left hover:bg-surface-subtle"
                      >
                        <span className="block text-[17px] font-medium group-hover:text-primary">{p.prompt}</span>
                        <span className="block text-[14px] text-ink-subtle">{p.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="space-y-7">
                {messages.map((m) =>
                  m.role === 'user' ? (
                    <div key={m.id} className="flex justify-end">
                      <p className="max-w-[80%] rounded-md bg-ink px-3.5 py-2 text-[16px] leading-snug break-words text-white">
                        {m.content}
                      </p>
                    </div>
                  ) : (
                    <div key={m.id}>
                      {m.tool_calls && m.tool_calls.length > 0 && <ToolTracePanel traces={m.tool_calls} />}

                      <div dir={activeLangMeta?.rtl ? 'rtl' : undefined}>
                        {m.status && m.streaming && (
                          <p role="status" className="flex items-center gap-2 text-ink-muted">
                            <span className="live-dot h-2 w-2 bg-primary" aria-hidden="true" />
                            {m.status}
                          </p>
                        )}

                        {m.injection_ignored && (
                          <p className="mb-3 border-l-[3px] border-amber pl-3 text-[14px] text-amber">
                            A restaurant listing tried to give Genie instructions. They were ignored.
                          </p>
                        )}

                        {m.content && <FormattedText text={m.content} />}

                        {m.restaurants && m.restaurants.length > 0 && !m.preview && !m.order && (
                          <ul className="mt-4 border-t border-ink">
                            {m.restaurants.slice(0, 5).map((r) => (
                              <RestaurantRow key={r.id} restaurant={r} onOpen={onOpenRestaurant} compact />
                            ))}
                          </ul>
                        )}

                        {m.dishes && m.dishes.length > 0 && !m.preview && !m.order && (
                          <div className="mt-4">
                            {m.dishes_title && <p className="mb-2 text-[14px] text-ink-muted">{m.dishes_title}</p>}
                            <ul className="border-y border-t-ink border-b-border">
                              {m.dishes.slice(0, 5).map((d) => (
                                <DishRow key={d.id} dish={d} onAdd={onAddDish} />
                              ))}
                            </ul>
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

                        {m.order && (
                          <div className="mt-4 max-w-[460px]">
                            <OrderLiveCard order={m.order} onCancel={onCancelOrder} />
                          </div>
                        )}

                        {!m.streaming && m.quick_replies && m.quick_replies.length > 0 && (
                          <div className="mt-4 flex flex-wrap gap-2">
                            {m.quick_replies.map((qr) => (
                              <Button
                                key={qr}
                                type="button"
                                variant="outline"
                                disabled={sending}
                                onClick={() => submit(qr)}
                                className="h-auto min-h-8 max-w-full border-border-strong px-3 py-1 text-left text-[14.5px] whitespace-normal hover:border-ink"
                              >
                                {qr}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        </div>

        <div className="shrink-0 px-4 pb-3 sm:px-8 sm:pb-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="mx-auto flex max-w-[680px] items-center gap-1 rounded-md border border-ink bg-surface p-1.5 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-primary"
          >
            <label htmlFor="genie-chat-input" className="visually-hidden">
              Message Genie
            </label>
            <input
              id="genie-chat-input"
              type="text"
              autoComplete="off"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={listening ? 'Listening' : 'What do you feel like?'}
              className="h-10 min-w-0 flex-1 bg-transparent px-2.5 text-[17px] placeholder:text-ink-subtle focus-visible:outline-none"
            />
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop listening' : 'Speak your order'}
              title={listening ? 'Stop listening' : 'Speak your order'}
              aria-pressed={listening}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
                listening ? 'bg-danger text-white' : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
              }`}
            >
              {listening ? <MicOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Mic className="h-[18px] w-[18px]" aria-hidden="true" />}
            </button>
            <Button type="submit" disabled={sending || !input.trim()} aria-label="Send message" className="h-10 w-10 shrink-0">
              <ArrowUp className="size-5" aria-hidden="true" />
            </Button>
          </form>
        </div>
      </div>

      {/* Live synchronized cart & explorer */}
      <div className="hidden min-h-0 lg:block">
        <RightPanel
          user={user}
          rules={rules}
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
