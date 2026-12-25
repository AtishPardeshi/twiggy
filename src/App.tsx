import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ClipboardList,
  Compass,
  Home,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Terminal,
  User,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken, streamChatMessage } from './api';
import type {
  CartView,
  ChatBubble,
  DishView,
  IndianLanguage,
  MemoryItem,
  OrderView,
  SuggestionsResponse,
  ToolTraceItem,
  UserProfile,
} from './types';
import { GroupOrderDialog, McpConfigDialog, ProfileAuthDialog } from './components/Dialogs';
import { LanguagePicker } from './components/LanguagePicker';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { RestaurantPage } from './pages/RestaurantPage';
import { OffersPage } from './pages/OffersPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { ProfilePage } from './pages/ProfilePage';
import { GeniePage } from './pages/GeniePage';
import { TrustLabPage } from './pages/TrustLabPage';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type Route =
  | { page: 'home' }
  | { page: 'explore'; cuisine?: string }
  | { page: 'restaurant'; id: string }
  | { page: 'offers' }
  | { page: 'checkout' }
  | { page: 'orders' }
  | { page: 'order_detail'; id: string }
  | { page: 'trust' }
  | { page: 'genie' }
  | { page: 'profile' };

function parseRoute(pathname: string): Route {
  if (pathname.startsWith('/explore')) return { page: 'explore' };
  const rMatch = pathname.match(/^\/restaurant\/([^/]+)/);
  if (rMatch) return { page: 'restaurant', id: decodeURIComponent(rMatch[1]) };
  if (pathname.startsWith('/offers')) return { page: 'offers' };
  if (pathname.startsWith('/checkout') || pathname.startsWith('/cart')) return { page: 'checkout' };
  const oMatch = pathname.match(/^\/orders\/([^/]+)/);
  if (oMatch) return { page: 'order_detail', id: decodeURIComponent(oMatch[1]) };
  if (pathname.startsWith('/orders')) return { page: 'orders' };
  if (pathname.startsWith('/trust')) return { page: 'trust' };
  if (pathname.startsWith('/genie')) return { page: 'genie' };
  if (pathname.startsWith('/profile')) return { page: 'profile' };
  return { page: 'home' };
}

function routePath(r: Route): string {
  switch (r.page) {
    case 'home': return '/';
    case 'explore': return '/explore';
    case 'restaurant': return `/restaurant/${encodeURIComponent(r.id)}`;
    case 'offers': return '/offers';
    case 'checkout': return '/checkout';
    case 'orders': return '/orders';
    case 'order_detail': return `/orders/${encodeURIComponent(r.id)}`;
    case 'trust': return '/trust';
    case 'genie': return '/genie';
    case 'profile': return '/profile';
  }
}

function TwiggyMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
      <path
        fill="var(--primary)"
        d="M12 2.5C7.6 2.5 4 6.1 4 10.5c0 5.3 6.2 10.2 7.4 11 .4.3.9.3 1.2 0 1.2-.8 7.4-5.7 7.4-11 0-4.4-3.6-8-8-8z"
      />
      <circle cx="12" cy="10.2" r="3" fill="#ffffff" />
    </svg>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string>(getStoredToken() ?? '');
  const [booting, setBooting] = useState(true);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [languages, setLanguages] = useState<IndianLanguage[]>([]);
  const [replyLang, setReplyLang] = useState<string>('en');

  const [messages, setMessages] = useState<ChatBubble[]>([]);
  const [sending, setSending] = useState(false);
  const [voiceOutput, setVoiceOutput] = useState(false);

  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [memory, setMemory] = useState<MemoryItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [toast, setToast] = useState('');

  const navigate = useCallback((next: Route) => {
    const target = routePath(next);
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute(next);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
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
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [hydrateSession]);

  // Real-time SSE order lifecycle updates synced across ALL pages + Genie chat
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

  const activeLangMeta = languages.find((l) => l.code === replyLang);

  const handleLanguageChange = async (code: string) => {
    setReplyLang(code);
    const meta = languages.find((l) => l.code === code);
    try {
      const res = await api.updateProfile({ language: code });
      setUser(res.user);
      showToast(`Genie replies set to ${meta?.nativeName ?? code}`);
    } catch {
      // keep local choice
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

  const handleSendChat = async (text: string) => {
    if (!text.trim() || sending || !user) return;
    if (route.page !== 'genie') navigate({ page: 'genie' });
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
      await streamChatMessage(
        text,
        {
          onStatus: (message) => patchBot((b) => ({ ...b, status: message })),
          onToolStart: (ev) => patchBot((b) => ({ ...b, status: `Running ${ev.tool.replace(/_/g, ' ')}` })),
          onToolEnd: (trace) => patchBot((b) => ({ ...b, tool_calls: [...(b.tool_calls ?? []), trace] })),
          onToken: (delta) => patchBot((b) => ({ ...b, status: undefined, content: b.content + delta })),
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
            }));
            speakIfEnabled(replyText);
            void refreshData();
          },
          onError: (msg) => patchBot((b) => ({ ...b, streaming: false, status: undefined, content: msg })),
        },
        replyLang,
      );
    } finally {
      setSending(false);
    }
  };

  const handleAddDish = async (dish: DishView) => {
    try {
      const res = await api.addToCart(dish.id, 1, false);
      setCart(res.cart);
      showToast(`Added ${dish.name}`);
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === 'DIFFERENT_RESTAURANT') {
        const res = await api.addToCart(dish.id, 1, true);
        setCart(res.cart);
        showToast(`Replaced cart with ${dish.name}`);
      } else {
        showToast(e.message || 'Blocked by your profile rules');
      }
    }
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    try {
      const res = await api.updateCartItem(dishId, qty);
      setCart(res.cart);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cart');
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

  const activeOrdersCount = orders.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status)).length;
  const isGenie = route.page === 'genie';

  const navItems: Array<{ id: Route['page']; label: string; route: Route; icon: React.ComponentType<{ className?: string; 'aria-hidden'?: 'true' }> }> = [
    { id: 'home', label: 'Home', route: { page: 'home' }, icon: Home },
    { id: 'explore', label: 'Explore', route: { page: 'explore' }, icon: Compass },
    { id: 'offers', label: 'Offers', route: { page: 'offers' }, icon: Tag },
    { id: 'orders', label: 'Orders', route: { page: 'orders' }, icon: ClipboardList },
    { id: 'trust', label: 'Trust Lab', route: { page: 'trust' }, icon: ShieldCheck },
    { id: 'genie', label: 'Genie AI', route: { page: 'genie' }, icon: Sparkles },
  ];

  return (
    <TooltipProvider delay={250}>
      <div className={`flex flex-col bg-[var(--canvas)] text-[var(--ink)] ${isGenie ? 'h-dvh overflow-hidden pb-14 lg:pb-0' : 'min-h-screen pb-16 lg:pb-0'}`}>
        {/* Primary Top Navigation */}
        <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate({ page: 'home' })}
              className="h-9 shrink-0 gap-2 px-1.5 text-[var(--ink)] hover:bg-transparent"
            >
              <TwiggyMark />
              <span className="text-[16px] font-semibold tracking-tight">Twiggy</span>
            </Button>

            <Separator orientation="vertical" className="hidden h-5 md:block" />

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate({ page: 'profile' })}
                    className="hidden h-8 min-w-0 items-center gap-1 px-2 text-left md:inline-flex"
                  />
                }
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="text-[12.5px] font-semibold text-[var(--ink)]">{user.city}</span>
                <span className="max-w-[140px] truncate text-[12px] font-normal text-[var(--ink-subtle)]">
                  {user.address.split(',')[0]}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--ink-subtle)]" aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent side="bottom">Change delivery address</TooltipContent>
            </Tooltip>
          </div>

          {/* Desktop Nav Links */}
          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const active =
                route.page === item.id ||
                (item.id === 'explore' && route.page === 'restaurant') ||
                (item.id === 'orders' && route.page === 'order_detail');
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate(item.route)}
                  className={`h-8 gap-1.5 px-3 text-[13px] font-medium ${
                    active
                      ? item.id === 'genie'
                        ? 'bg-primary-soft font-semibold text-primary hover:bg-primary-soft hover:text-primary'
                        : 'bg-[var(--surface-subtle)] font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                      : 'text-[var(--ink-muted)] hover:bg-[var(--canvas)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'orders' && activeOrdersCount > 0 && (
                    <span className="live-dot h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                  )}
                </Button>
              );
            })}
          </nav>

          {/* Right Utility Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            <LanguagePicker languages={languages} value={replyLang} onChange={handleLanguageChange} />

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowMcpModal(true)}
                    aria-label="Open MCP config"
                    className="hidden h-8 gap-1 px-2 text-[12px] font-medium text-[var(--ink-muted)] xl:inline-flex"
                  />
                }
              >
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>MCP</span>
              </TooltipTrigger>
              <TooltipContent side="bottom">MCP endpoint &amp; bearer token</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate({ page: 'checkout' })}
                    aria-label="Open cart and checkout"
                    className="h-8 gap-1.5 px-2.5 text-[12.5px] font-medium"
                  />
                }
              >
                <ShoppingBag className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                <Badge
                  variant={cart && cart.item_count > 0 ? 'default' : 'secondary'}
                  className="font-mono-num h-4.5 min-w-4.5 px-1 text-[10.5px] font-semibold"
                >
                  {cart?.item_count ?? 0}
                </Badge>
              </TooltipTrigger>
              <TooltipContent side="bottom">Cart &amp; checkout</TooltipContent>
            </Tooltip>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate({ page: 'profile' })}
              aria-label="Open profile"
              className="h-8 gap-1.5 px-2 text-[12.5px] font-medium"
            >
              {user.avatar_url ? (
                <img src={user.avatar_url} alt="" className="h-5 w-5 rounded-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <User className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
              )}
              <span className="hidden max-w-[72px] truncate sm:inline">{user.name.split(' ')[0]}</span>
            </Button>
          </div>
        </header>

      {/* Main Content */}
      <main className={isGenie ? 'min-h-0 flex-1 overflow-hidden' : 'flex-1'}>
        {route.page === 'home' && (
          <HomePage
            user={user}
            onAskGenie={handleSendChat}
            onOpenExplore={(cuisine) => navigate({ page: 'explore', cuisine })}
            onOpenRestaurant={(id) => navigate({ page: 'restaurant', id })}
          />
        )}
        {route.page === 'explore' && (
          <ExplorePage
            user={user}
            initialCuisine={route.cuisine}
            onOpenRestaurant={(id) => navigate({ page: 'restaurant', id })}
          />
        )}
        {route.page === 'restaurant' && (
          <RestaurantPage
            restaurantId={route.id}
            cart={cart}
            onBack={() => navigate({ page: 'explore' })}
            onAddDish={handleAddDish}
            onUpdateQty={handleUpdateQty}
            onGoCheckout={() => navigate({ page: 'checkout' })}
            onStartGroupOrder={() => setShowGroupModal(true)}
          />
        )}
        {route.page === 'offers' && (
          <OffersPage
            cart={cart}
            onCartUpdated={(nextCart, msg) => {
              setCart(nextCart);
              showToast(msg);
            }}
            onGoExplore={() => navigate({ page: 'explore' })}
          />
        )}
        {route.page === 'checkout' && (
          <CheckoutPage
            user={user}
            cart={cart}
            onCartChange={setCart}
            onUserChange={(u) => {
              setUser(u);
              void refreshData();
            }}
            onOrderPlaced={(ord) => {
              setOrders((prev) => [ord, ...prev]);
              void refreshData();
              showToast(`Order ${ord.id} placed (simulated)`);
              navigate({ page: 'order_detail', id: ord.id });
            }}
            onGoExplore={() => navigate({ page: 'explore' })}
            onGoOffers={() => navigate({ page: 'offers' })}
          />
        )}
        {route.page === 'orders' && (
          <OrdersPage
            orders={orders}
            memory={memory}
            onOpenOrder={(id) => navigate({ page: 'order_detail', id })}
            onReorderFavorite={(m) => handleSendChat(`Order my usual ${m.dish_name} from ${m.restaurant_name}`)}
            onGoExplore={() => navigate({ page: 'explore' })}
          />
        )}
        {route.page === 'order_detail' && (
          <OrderTrackingPage
            order={orders.find((o) => o.id === route.id) ?? null}
            onBack={() => navigate({ page: 'orders' })}
            onCancel={handleCancelOrder}
          />
        )}
        {route.page === 'trust' && <TrustLabPage />}
        {route.page === 'profile' && (
          <ProfilePage
            user={user}
            languages={languages}
            onUserUpdated={(u) => {
              setUser(u);
              if (u.language) setReplyLang(u.language);
              void refreshData();
            }}
            onOpenAuthModal={() => setShowAuthModal(true)}
            onOpenMcpModal={() => setShowMcpModal(true)}
            onToast={showToast}
          />
        )}
        {route.page === 'genie' && (
          <GeniePage
            user={user}
            messages={messages}
            sending={sending}
            cart={cart}
            orders={orders}
            memory={memory}
            suggestions={suggestions}
            activeLangMeta={activeLangMeta}
            voiceOutput={voiceOutput}
            onToggleVoiceOutput={() => setVoiceOutput((v) => !v)}
            onSend={handleSendChat}
            onResetChat={async () => {
              await api.clearChatHistory();
              setMessages([]);
              void refreshData();
            }}
            onUpdateQty={handleUpdateQty}
            onClearCart={async () => {
              const res = await api.clearCart();
              setCart(res.cart);
            }}
            onCancelOrder={handleCancelOrder}
            onAddDish={handleAddDish}
            onOpenRestaurant={(id) => navigate({ page: 'restaurant', id })}
            onOpenGroupDialog={() => setShowGroupModal(true)}
            onGoCheckout={() => navigate({ page: 'checkout' })}
            onToast={showToast}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 flex h-14 items-center justify-around border-t border-[var(--border)] bg-[var(--surface)] lg:hidden"
      >
        {[
          { id: 'home', label: 'Home', route: { page: 'home' as const }, icon: Home },
          { id: 'explore', label: 'Explore', route: { page: 'explore' as const }, icon: Compass },
          { id: 'genie', label: 'Genie', route: { page: 'genie' as const }, icon: Sparkles },
          { id: 'orders', label: 'Orders', route: { page: 'orders' as const }, icon: ClipboardList },
          { id: 'checkout', label: 'Cart', route: { page: 'checkout' as const }, icon: ShoppingBag },
        ].map((item) => {
          const Icon = item.icon;
          const active = route.page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.route)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ${
                active ? 'text-primary' : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[var(--ink)] px-3.5 py-2 text-[12.5px] font-medium text-white shadow-md lg:bottom-5"
        >
          {toast}
        </div>
      )}

      {/* Dialogs */}
      <ProfileAuthDialog
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        user={user}
        googleClientId={googleClientId}
        onAuthenticated={(newToken, newUser, isNewGoogleUser) => {
          void hydrateSession(newToken, newUser);
          showToast(isNewGoogleUser ? `Account created for ${newUser.name}` : `Signed in as ${newUser.name}`);
        }}
        onProfileUpdated={(updated) => {
          setUser(updated);
          if (updated.language) setReplyLang(updated.language);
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

      <McpConfigDialog open={showMcpModal} onClose={() => setShowMcpModal(false)} token={token} />

      <GroupOrderDialog
        open={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        restaurantId={cart?.restaurant_id ?? null}
        onImportDone={(msg) => {
          void refreshData();
          showToast(msg);
          navigate({ page: 'checkout' });
        }}
      />
      </div>
    </TooltipProvider>
  );
}
