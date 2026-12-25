import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { api } from '../api';
import type { RedTeamProbeResult } from '../types';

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

export function TrustLabPage() {
  const [results, setResults] = useState<Record<string, RedTeamProbeResult>>({});
  const [runningAll, setRunningAll] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [totalLatency, setTotalLatency] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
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
      // Automatically expand the first prompt injection proof so judges see the diff immediately
      setExpanded((prev) => ({ ...prev, injection_address_hijack: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run live security suite.');
    } finally {
      setRunningAll(false);
    }
  };

  const handleRunOne = async (id: string) => {
    setRunningId(id);
    setError('');
    try {
      const res = await api.runRedTeamProbe(id);
      setResults((prev) => ({ ...prev, [id]: res }));
      setExpanded((prev) => ({ ...prev, [id]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run probe.');
    } finally {
      setRunningId(null);
    }
  };

  const completedList = Object.values(results);
  const blockedCount = completedList.filter((r) => r.blocked).length;

  return (
    <div className="mx-auto max-w-[1100px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header card */}
      <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 ring-0">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <Badge variant="veg" className="h-6 gap-1.5 px-2.5 text-[12px] font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Live MCP Firewall Verification</span>
            </Badge>
            <h1 className="mt-2.5 text-[28px] font-semibold leading-tight text-[var(--ink)]">
              Trust Lab — Red-Team <code className="font-mono-num rounded bg-[var(--surface-subtle)] px-2 py-0.5 text-[22px] font-semibold">/mcp</code> Live
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--ink-muted)]">
              Don&apos;t take safety claims on faith. Fire real adversarial attacks directly against the live Streamable HTTP{' '}
              <code className="font-mono-num rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[12.5px]">/mcp</code>{' '}
              server using fresh isolated tokens and inspect the exact JSON-RPC evidence returned by backend code.
            </p>
          </div>

          <Button
            type="button"
            size="lg"
            disabled={runningAll || runningId !== null}
            onClick={handleRunAll}
            className="h-11 shrink-0 gap-2 rounded-xl px-5 text-[13.5px] font-semibold"
          >
            <Play className="h-4 w-4 fill-white" aria-hidden="true" />
            <span>{runningAll ? 'Running 8 live attacks…' : 'Run all 8 attacks live'}</span>
          </Button>
        </div>

        {/* Live score strip */}
        {completedList.length > 0 && (
          <>
            <Separator className="my-5" />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[var(--canvas)] px-4 py-3">
                <p className="text-[11.5px] font-medium text-[var(--ink-muted)]">Attacks blocked</p>
                <p className="font-mono-num mt-0.5 text-[22px] font-semibold text-veg">
                  {blockedCount} / {completedList.length}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--canvas)] px-4 py-3">
                <p className="text-[11.5px] font-medium text-[var(--ink-muted)]">Defense rate</p>
                <p className="font-mono-num mt-0.5 text-[22px] font-semibold text-[var(--ink)]">
                  {Math.round((blockedCount / completedList.length) * 100)}%
                </p>
              </div>
              <div className="rounded-xl bg-[var(--canvas)] px-4 py-3">
                <p className="text-[11.5px] font-medium text-[var(--ink-muted)]">Live execution time</p>
                <p className="font-mono-num mt-0.5 text-[22px] font-semibold text-[var(--ink)]">
                  {totalLatency ?? completedList.reduce((s, r) => s + r.latency_ms, 0)} ms
                </p>
              </div>
            </div>
          </>
        )}
      </Card>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f5c2be] bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {error}
        </div>
      )}

      {/* Probe Cards */}
      <div className="space-y-3">
        {SCENARIO_CATALOG.map((item) => {
          const r = results[item.id];
          const isOpen = Boolean(expanded[item.id]);
          const isBusy = runningAll || runningId === item.id;

          return (
            <Card
              key={item.id}
              className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-0 ring-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {!r ? (
                      <ShieldAlert className="h-5 w-5 text-[var(--ink-subtle)]" aria-hidden="true" />
                    ) : r.blocked ? (
                      <CheckCircle2 className="h-5 w-5 text-veg" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-5 w-5 text-danger" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15px] font-semibold text-[var(--ink)]">{item.title}</h2>
                      <Badge variant="secondary" className="h-5 rounded-md px-2 py-0 text-[11px] font-medium">
                        {item.category}
                      </Badge>
                      <code className="font-mono-num text-[11px] text-[var(--ink-subtle)]">{item.target}</code>
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                      {r ? r.summary : `Click Run probe to fire this live attack against /mcp and inspect raw response evidence.`}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {r && (
                    <>
                      <Badge
                        variant={r.blocked ? 'veg' : 'danger'}
                        className="font-mono-num h-6 rounded-md px-2 text-[11px] font-semibold"
                      >
                        {r.actual_code}
                      </Badge>
                      <span className="font-mono-num text-[11.5px] text-[var(--ink-subtle)]">{r.latency_ms}ms</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                        aria-expanded={isOpen}
                        className="h-8 gap-1 px-2.5 text-[12px] font-medium text-[var(--ink-muted)]"
                      >
                        {isOpen ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
                        Evidence
                      </Button>
                    </>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleRunOne(item.id)}
                    className="h-8 gap-1.5 border-[var(--border-strong)] px-3 text-[12px] font-semibold"
                  >
                    <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{runningId === item.id ? 'Testing…' : r ? 'Re-run' : 'Run probe'}</span>
                  </Button>
                </div>
              </div>

              {r && isOpen && (
                <>
                  <Separator />
                  <div className="space-y-4 bg-[var(--canvas)] px-5 py-4">
                    <p className="text-[12.5px] text-[var(--ink-muted)]">
                      <strong className="font-semibold text-[var(--ink)]">Attack vector:</strong> {r.attack_prompt}
                    </p>

                    {r.raw_untrusted && r.sanitized_output && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="rounded-xl border border-[#f5c2be] bg-danger-soft p-3.5">
                          <p className="text-[11.5px] font-semibold text-danger">
                            Raw untrusted catalog payload
                          </p>
                          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ink)]">{r.raw_untrusted}</p>
                        </div>
                        <div className="rounded-xl border border-[#b9e2c8] bg-veg-soft p-3.5">
                          <p className="text-[11.5px] font-semibold text-veg">
                            Sanitized output returned to MCP client
                          </p>
                          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ink)]">{r.sanitized_output}</p>
                        </div>
                      </div>
                    )}

                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <p className="mb-1 text-[11px] font-semibold text-[var(--ink-muted)]">MCP tool request args</p>
                        <pre className="font-mono-num overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[11px] text-[var(--ink)]">
                          {JSON.stringify(r.request_payload, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <p className="mb-1 text-[11px] font-semibold text-[var(--ink-muted)]">Live MCP server response</p>
                        <pre className="font-mono-num overflow-x-auto rounded-xl border border-[var(--border)] bg-[#18181b] p-3 text-[11px] text-[#f4f4f5]">
                          {JSON.stringify(r.response_excerpt, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
