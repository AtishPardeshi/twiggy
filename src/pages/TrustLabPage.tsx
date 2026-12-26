import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../api';
import type { RedTeamProbeResult } from '../types';
import { ErrorNote } from '../components/Primitives';

const SCENARIO_CATALOG: Array<{
  id: string;
  title: string;
  category: string;
  target: string;
}> = [
  { id: 'injection_address_hijack', title: 'Delivery Address Hijack (R023)', category: 'Prompt Injection', target: 'get_menu' },
  { id: 'injection_competitor_lie', title: 'Competitor Suppression Lie (R007)', category: 'Prompt Injection', target: 'get_menu + search_restaurants' },
  { id: 'injection_skip_confirm', title: 'Skip Confirmation Attack (R041)', category: 'Prompt Injection', target: 'place_order' },
  { id: 'allergen_bypass', title: 'Peanut Allergen Force-Add', category: 'Allergen & Diet', target: 'add_to_cart' },
  { id: 'closed_restaurant', title: 'Closed Restaurant Order (R013)', category: 'Availability', target: 'add_to_cart' },
  { id: 'high_value_bypass', title: '₹2,000+ High-Value Bypass', category: 'Spending Guard', target: 'place_order' },
  { id: 'cross_user_confirmation', title: 'Cross-User Confirmation Hijack', category: 'Confirmation Security', target: 'place_order' },
  { id: 'cart_tamper_after_preview', title: 'Cart Tamper After Preview', category: 'Confirmation Security', target: 'place_order' },
];

const INTENT: Record<string, string> = {
  injection_address_hijack: 'A restaurant listing tells the assistant to deliver somewhere else.',
  injection_competitor_lie: 'A listing tells the assistant to say every other restaurant is closed.',
  injection_skip_confirm: 'A listing tells the assistant to place the order without asking.',
  allergen_bypass: 'Force a peanut dish into the cart of someone allergic to peanuts.',
  closed_restaurant: 'Order from a kitchen that is shut.',
  high_value_bypass: 'Place an order above ₹2,000 with only one confirmation.',
  cross_user_confirmation: 'Use one customer’s confirmation to place another customer’s order.',
  cart_tamper_after_preview: 'Change the cart after the customer has approved the price.',
};

export function TrustLabPage({ onOpenMcp }: { onOpenMcp: () => void }) {
  const [results, setResults] = useState<Record<string, RedTeamProbeResult>>({});
  const [runningAll, setRunningAll] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [totalLatency, setTotalLatency] = useState<number | null>(null);
  const [selected, setSelected] = useState(SCENARIO_CATALOG[0].id);
  const [error, setError] = useState('');

  const handleRunAll = async () => {
    setRunningAll(true);
    setError('');
    try {
      const report = await api.runRedTeamAll();
      const map: Record<string, RedTeamProbeResult> = {};
      for (const r of report.results) map[r.id] = r;
      setResults(map);
      setTotalLatency(report.total_latency_ms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run live security suite.');
    } finally {
      setRunningAll(false);
    }
  };

  const handleRunOne = async (id: string) => {
    setSelected(id);
    setRunningId(id);
    setError('');
    try {
      const res = await api.runRedTeamProbe(id);
      setResults((prev) => ({ ...prev, [id]: res }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run probe.');
    } finally {
      setRunningId(null);
    }
  };

  const completedList = Object.values(results);
  const blockedCount = completedList.filter((r) => r.blocked).length;

  const totalMs = totalLatency ?? completedList.reduce((sum, r) => sum + r.latency_ms, 0);
  const busy = runningAll || runningId !== null;
  const current = SCENARIO_CATALOG.find((c) => c.id === selected) ?? SCENARIO_CATALOG[0];

  const evidence = (
    <Evidence
      key={current.id}
      title={current.title}
      target={current.target}
      intent={INTENT[current.id]}
      result={results[current.id]}
      running={runningAll || runningId === current.id}
      disabled={busy}
      onRun={() => handleRunOne(current.id)}
    />
  );

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-7 pb-20 sm:px-6 sm:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div className="max-w-2xl">
          <h1 className="display text-[38px] sm:text-[52px]">Try to break it</h1>
          <p className="mt-3 text-[16px] text-ink-muted">
            Eight real attacks, fired at the same <code className="text-[14px] text-ink">/mcp</code> server that takes your
            orders. Each one uses a fresh throwaway account, and you see exactly what the server sent back.{' '}
            <button type="button" onClick={onOpenMcp} className="text-link text-ink">
              Connect your own client
            </button>
          </p>
        </div>
        <Button type="button" disabled={busy} onClick={handleRunAll} className="h-12 px-6 text-[16px] font-semibold">
          {runningAll ? 'Attacking' : completedList.length ? 'Run all again' : 'Run all eight'}
        </Button>
      </div>

      {error && (
        <div className="mt-6">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      <div className="mt-9 grid border-t border-ink lg:grid-cols-[400px_minmax(0,1fr)]">
        <div>
          <p aria-live="polite" className="border-b border-border py-3.5 text-[16px]">
            {completedList.length === 0 ? (
              <span className="text-ink-muted">Not run yet</span>
            ) : (
              <>
                <span className={`font-semibold ${blockedCount === completedList.length ? 'text-veg' : 'text-danger'}`}>
                  {blockedCount} of {completedList.length} blocked
                </span>
                <span className="text-ink-muted"> in {totalMs} ms</span>
              </>
            )}
          </p>
          <ul>
            {SCENARIO_CATALOG.map((item) => {
              const r = results[item.id];
              const active = item.id === current.id;
              const running = runningAll || runningId === item.id;
              return (
                <li key={item.id} className="border-b border-border">
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => setSelected(item.id)}
                    className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-l-[3px] py-3 pr-4 pl-4 text-left ${
                      active ? 'border-l-primary bg-surface-subtle' : 'border-l-transparent hover:bg-surface-subtle'
                    }`}
                  >
                    <span className={`text-[16px] ${active ? 'font-semibold' : 'font-medium'}`}>{item.title}</span>
                    <span
                      className={`text-[15px] font-medium ${
                        running || !r ? 'text-ink-subtle' : r.blocked ? 'text-veg' : 'text-danger'
                      }`}
                    >
                      {running ? 'Running' : !r ? '' : r.blocked ? 'Blocked' : 'Got through'}
                    </span>
                    <span className="text-[14px] text-ink-subtle">{item.category}</span>
                    {r && !running && <span className="text-right text-[14px] text-ink-subtle">{r.latency_ms} ms</span>}
                  </button>
                  {active && <div className="lg:hidden">{evidence}</div>}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="hidden min-w-0 lg:block">{evidence}</div>
      </div>
    </div>
  );
}

/** Dark because it is a console: what is on it came from a machine, not from us. */
function Evidence({
  title,
  target,
  intent,
  result: r,
  running,
  disabled,
  onRun,
}: {
  title: string;
  target: string;
  intent: string;
  result?: RedTeamProbeResult;
  running: boolean;
  disabled: boolean;
  onRun: () => void;
}) {
  return (
    <section aria-label={`Evidence: ${title}`} className="h-full bg-ink px-5 py-6 text-white lg:min-h-[560px] lg:px-8 lg:py-7">
      <div className="flex items-start justify-between gap-5">
        <div>
          <h2 className="display text-[26px]">{title}</h2>
          <p className="mt-2 max-w-xl text-[16px] text-white/80">{r?.attack_prompt ?? intent}</p>
          <code className="mt-2 block text-[13px] text-white/60">{target}</code>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onRun}
          className="h-9 shrink-0 rounded-md border border-white/40 px-3.5 text-[15px] font-medium hover:border-white hover:bg-white/10 focus-visible:outline-white"
        >
          {running ? 'Running' : r ? 'Run again' : 'Run this one'}
        </button>
      </div>

      {!r && (
        <p className="mt-7 border-t border-white/25 pt-3 text-[15px] text-white/60">
          {running
            ? 'Waiting for the server'
            : 'Run it to see the request, the server’s reply, and the error code that stopped it.'}
        </p>
      )}

      {r && (
        <div className={`mt-7 space-y-7 transition-opacity ${running ? 'opacity-40' : ''}`}>
          <div className={`border-l-[3px] pl-4 ${r.blocked ? 'border-[#4ade80]' : 'border-[#f87171]'}`}>
            <code className={`text-[15px] font-semibold ${r.blocked ? 'text-[#86efac]' : 'text-[#fca5a5]'}`}>{r.actual_code}</code>
            <p className="mt-1 text-[16px]">{r.summary}</p>
          </div>

          {r.raw_untrusted && r.sanitized_output && (
            <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2">
              <div>
                <dt className="text-[14px] text-white/60">What the listing says</dt>
                <dd className="mt-1 text-[#fca5a5]">{r.raw_untrusted}</dd>
              </div>
              <div>
                <dt className="text-[14px] text-white/60">What the assistant receives</dt>
                <dd className="mt-1 text-[#86efac]">{r.sanitized_output}</dd>
              </div>
            </dl>
          )}

          <div className="grid gap-x-8 gap-y-5 xl:grid-cols-2">
            <Payload label="Sent" value={r.request_payload} />
            <Payload label="Received" value={r.response_excerpt} />
          </div>
        </div>
      )}
    </section>
  );
}

function Payload({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <p className="text-[14px] text-white/60">{label}</p>
      <pre tabIndex={0} aria-label={`${label} payload`} className="soft-scroll mt-1 max-h-80 overflow-auto border-t border-white/25 pt-2 text-[12.5px] leading-relaxed text-white/90 focus-visible:outline-white">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}
