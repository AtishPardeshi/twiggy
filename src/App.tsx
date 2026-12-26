import React, { useCallback, useEffect, useState } from 'react';
import { Home, MessageSquareText, ReceiptText, Search, ShoppingBag } from 'lucide-react';
import { api, getStoredToken, setStoredToken, streamChatMessage } from './api';
import type {
  ActiveRestrictions,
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
import { TooltipProvider } from '@/components/ui/tooltip';
import { isActiveOrder, TwiggyMark } from './components/Primitives';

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

  const [restrictions, setRestrictions] = useState<ActiveRestrictions | null>(null);
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [memory, setMemory] = useState<MemoryItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [toast, setToast] = useState('');
  const [otherKitchen, setOtherKitchen] = useState<DishView | null>(null);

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
    // On its own, so a failure elsewhere cannot leave the wrong food rules on screen
    const rulesReq = api
      .getRestrictions()
      .then((r) => setRestrictions(r.restrictions))
      .catch(() => {});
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
    await rulesReq;
  }, []);

  const hydrateSession = useCallback(
    async (activeToken: string, activeUser: UserProfile) => {
      setStoredToken(activeToken);
      setToken(activeToken);
      setUser(activeUser);
      setRestrictions(null);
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
          onToolStart: (ev) => patchBot((b) => ({ ...b, status: `Checking: ${ev.tool.replace(/_/g, ' ')}` })),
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
          onError: (msg) => {
            patchBot((b) => ({ ...b, streaming: false, status: undefined, content: msg }));
            void refreshData();
          },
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
        setOtherKitchen(dish);
      } else {
        showToast(e.message || 'Blocked by your profile rules');
      }
    }
  };

  const handleStartNewOrder = async () => {
    if (!otherKitchen) return;
    const dish = otherKitchen;
    setOtherKitchen(null);
    try {
      const res = await api.addToCart(dish.id, 1, true);
      setCart(res.cart);
      showToast(`Started a new order with ${dish.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start a new order');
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
          <span>Loading menus</span>
        </div>
      </div>
    );
  }

  const rules: ActiveRestrictions = restrictions ?? {
    diet: user.diet,
    allergens: user.allergens,
    session_diet: null,
    session_allergens: [],
  };
  const activeOrdersCount = orders.filter((o) => isActiveOrder(o.status)).length;
  const isGenie = route.page === 'genie';

  const navItems: Array<{ id: Route['page']; label: string; route: Route }> = [
    { id: 'genie', label: 'Genie', route: { page: 'genie' } },
    { id: 'explore', label: 'Restaurants', route: { page: 'explore' } },
    { id: 'offers', label: 'Offers', route: { page: 'offers' } },
    { id: 'orders', label: 'Orders', route: { page: 'orders' } },
    { id: 'trust', label: 'Trust Lab', route: { page: 'trust' } },
  ];

  const cartItemCount = cart?.item_count ?? 0;

  return (
    <TooltipProvider delay={250}>
      <div
        className={`flex flex-col bg-canvas text-ink ${
          isGenie
            ? 'h-dvh overflow-hidden pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0'
            : 'min-h-screen pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0'
        }`}
      >
        <a
          href="#main-content"
          className="visually-hidden fixed top-2 left-2 z-50 rounded-md bg-surface px-3 py-2 text-[13px] font-semibold text-ink shadow-md ring-1 ring-border-strong"
        >
          Skip to main content
        </a>

        <header className="sticky top-0 z-40 flex h-14 shrink-0 items-stretch gap-4 border-b border-border bg-surface px-4 sm:px-6 lg:gap-8">
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            aria-label="Twiggy home"
            className="flex shrink-0 items-center gap-1.5"
          >
            <TwiggyMark />
            <span className="display text-[24px] leading-none">Twiggy</span>
          </button>

          <nav aria-label="Main navigation" className="hidden items-stretch gap-6 lg:flex">
            {navItems.map((item) => {
              const active =
                route.page === item.id ||
                (item.id === 'explore' && route.page === 'restaurant') ||
                (item.id === 'orders' && route.page === 'order_detail');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.route)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 border-y-2 border-t-transparent text-[15px] ${
                    active ? 'border-b-primary font-semibold' : 'border-b-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                  {item.id === 'orders' && activeOrdersCount > 0 && (
                    <span className="font-semibold text-primary">
                      {activeOrdersCount}
                      <span className="visually-hidden"> in progress</span>
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex min-w-0 items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => navigate({ page: 'profile' })}
              title={user.address}
              className="hidden max-w-[260px] truncate text-[15px] hover:text-primary md:block"
            >
              <span className="text-ink-subtle">To </span>
              {user.address.split(',')[0]}, {user.city}
            </button>

            <LanguagePicker languages={languages} value={replyLang} onChange={handleLanguageChange} />

            <button
              type="button"
              onClick={() => navigate({ page: 'profile' })}
              aria-label={`Profile, ${user.name}`}
              aria-current={route.page === 'profile' ? 'page' : undefined}
              className="flex min-h-9 items-center gap-1.5 text-[15px] hover:text-primary"
            >
              {user.avatar_url && (
                <img src={user.avatar_url} alt="" className="h-6 w-6 rounded-full object-cover" referrerPolicy="no-referrer" />
              )}
              <span className="max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate({ page: 'checkout' })}
              aria-label={`Cart, ${cartItemCount} ${cartItemCount === 1 ? 'item' : 'items'}`}
              className={`hidden h-9 items-center gap-2 rounded-md px-3 text-[15px] font-medium transition-colors lg:flex ${
                cartItemCount > 0
                  ? 'bg-primary text-white hover:bg-primary-hover'
                  : 'border border-border-strong hover:border-ink'
              }`}
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              {cartItemCount > 0 ? `${cartItemCount} · ₹${cart?.pricing.total}` : 'Cart'}
            </button>
          </div>
        </header>

      {/* Main Content */}
      <main id="main-content" className={isGenie ? 'min-h-0 flex-1 overflow-hidden' : 'flex-1'}>
        {route.page === 'home' && (
          <HomePage
            user={user}
            rules={rules}
            orders={orders}
            onOpenOrder={(id) => navigate({ page: 'order_detail', id })}
            onOpenProfile={() => navigate({ page: 'profile' })}
            onAddDish={handleAddDish}
            onAskGenie={handleSendChat}
            onOpenExplore={(cuisine) => navigate({ page: 'explore', cuisine })}
            onOpenRestaurant={(id) => navigate({ page: 'restaurant', id })}
          />
        )}
        {route.page === 'explore' && (
          <ExplorePage
            user={user}
            rules={rules}
            initialCuisine={route.cuisine}
            onOpenRestaurant={(id) => navigate({ page: 'restaurant', id })}
          />
        )}
        {route.page === 'restaurant' && (
          <RestaurantPage
            restaurantId={route.id}
            rules={rules}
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
            rules={rules}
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
        {route.page === 'trust' && <TrustLabPage onOpenMcp={() => setShowMcpModal(true)} />}
        {route.page === 'profile' && (
          <ProfilePage
            user={user}
            rules={rules}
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
            rules={rules}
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

      {/* Everything that is not part of ordering lives here, which also makes it reachable on a phone */}
      {!isGenie && (
        <footer className="border-t border-ink">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-baseline justify-between gap-x-10 gap-y-4 px-4 py-7 text-[15px] sm:px-6">
            <p className="text-ink-muted">
              Good food. Great mood. Delivered. <span className="text-ink-subtle">Payments are simulated.</span>
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <li><button type="button" className="text-link" onClick={() => navigate({ page: 'offers' })}>Offers</button></li>
              <li><button type="button" className="text-link" onClick={() => setShowGroupModal(true)}>Group order</button></li>
              <li><button type="button" className="text-link" onClick={() => navigate({ page: 'trust' })}>Trust Lab</button></li>
              <li><button type="button" className="text-link" onClick={() => setShowMcpModal(true)}>Connect over MCP</button></li>
            </ul>
          </div>
        </footer>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 flex min-h-14 items-stretch justify-around border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {[
          { id: 'home', label: 'Home', route: { page: 'home' as const }, icon: Home },
          { id: 'explore', label: 'Browse', route: { page: 'explore' as const }, icon: Search },
          { id: 'genie', label: 'Genie', route: { page: 'genie' as const }, icon: MessageSquareText },
          { id: 'orders', label: 'Orders', route: { page: 'orders' as const }, icon: ReceiptText },
          { id: 'checkout', label: 'Cart', route: { page: 'checkout' as const }, icon: ShoppingBag },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            route.page === item.id ||
            (item.id === 'explore' && route.page === 'restaurant') ||
            (item.id === 'orders' && route.page === 'order_detail');
          const showOrdersDot = item.id === 'orders' && activeOrdersCount > 0;
          const showCartCount = item.id === 'checkout' && cartItemCount > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[12px] ${
                active ? 'font-semibold text-primary' : 'text-ink-muted'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                {showOrdersDot && (
                  <>
                    <span
                      className="live-dot absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                    <span className="visually-hidden">({activeOrdersCount} active)</span>
                  </>
                )}
                {showCartCount && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground"
                    >
                      {cartItemCount > 99 ? '99+' : cartItemCount}
                    </span>
                    <span className="visually-hidden">({cartItemCount} {cartItemCount === 1 ? 'item' : 'items'})</span>
                  </>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* One order, one kitchen: ask before throwing away what is already picked */}
      {otherKitchen && (
        <div
          role="alertdialog"
          aria-label="Start a new order?"
          onKeyDown={(e) => e.key === 'Escape' && setOtherKitchen(null)}
          className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 z-50 mx-auto max-w-[520px] rounded-md bg-ink p-4 text-white shadow-lg lg:bottom-6"
        >
          <p className="text-[16px]">
            Your order is from {cart?.restaurant_name ?? 'another restaurant'}. Adding {otherKitchen.name} starts a new one and
            drops those dishes.
          </p>
          <div className="mt-3 flex gap-2">
            <Button type="button" autoFocus onClick={() => setOtherKitchen(null)} className="h-10 bg-white px-4 text-[15px] text-ink hover:bg-white/90">
              Keep my order
            </Button>
            <Button type="button" variant="ghost" onClick={handleStartNewOrder} className="h-10 px-4 text-[15px] text-white hover:bg-white/15 hover:text-white">
              Start a new one
            </Button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && !otherKitchen && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-50 max-w-[calc(100vw-32px)] -translate-x-1/2 rounded-md bg-ink px-4 py-2.5 text-center text-[15px] font-medium text-primary-foreground shadow-md lg:bottom-5"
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
          showToast(isNewGoogleUser ? `Account created. Your city is set to ${newUser.city}; change it here if that is wrong` : `Signed in as ${newUser.name}`);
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
        viewedRestaurantId={route.page === 'restaurant' ? route.id : null}
        cartRestaurantId={cart?.restaurant_id ?? null}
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
