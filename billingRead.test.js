import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { getRequestHeaders } from '../../lib/queryClient.js';
import { sessionGeneration } from '../../lib/browserSession.js';
import { billingQueryOptions, readBilling, validateBillingResponse } from './billingRead.js';

vi.mock('../../lib/queryClient.js', () => ({
  getRequestHeaders: vi.fn(() => ({ Authorization: 'Bearer current', 'x-admin-session': 'admin-current' })),
}));
vi.mock('../../lib/browserSession.js', () => ({ sessionGeneration: vi.fn(() => 1) }));

const overview = { totalSubscriptions: 17, activeSubscriptions: 12, mrr: null, churnRate: null };
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  sessionGeneration.mockReturnValue(1);
});

describe('billing response contracts', () => {
  it('preserves verified counts and unavailable financial metrics', () => {
    expect(validateBillingResponse({ ok: true, data: overview }, 'overview')).toEqual(overview);
  });
  it.each([
    ['overview', overview],
    ['subscriptions', { subscriptions: [] }],
    ['plan-distribution', { distribution: [] }],
  ])('rejects ok:false even with a shaped %s payload', (resource, data) => {
    expect(() => validateBillingResponse({ ok: false, data }, resource)).toThrow();
  });
  it.each([
    ['overview', { ...overview, totalSubscriptions: '17' }],
    ['overview', { ...overview, churnRate: NaN }],
    ['subscriptions', {}],
    ['subscriptions', { subscriptions: [{}] }],
    ['plan-distribution', { distribution: [{ tier: 'plus', status: 'active', count: 'unknown' }] }],
  ])('rejects malformed %s data rather than inventing an empty result', (resource, data) => {
    expect(() => validateBillingResponse(data, resource)).toThrow();
  });
  it('accepts empty verified lists and database count strings without estimating', () => {
    expect(validateBillingResponse({ subscriptions: [] }, 'subscriptions')).toEqual({ subscriptions: [] });
    const data = { distribution: [{ tier: 'plus', status: 'active', count: '7' }] };
    expect(validateBillingResponse(data, 'plan-distribution')).toEqual(data);
  });
});

describe('bounded billing reads', () => {
  it('uses existing auth headers and cookies', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, data: overview }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(readBilling('overview', new AbortController().signal)).resolves.toEqual(overview);
    expect(getRequestHeaders).toHaveBeenCalledWith('/api/admin/billing/overview');
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/billing/overview', expect.objectContaining({
      credentials: 'include',
      headers: { Authorization: 'Bearer current', 'x-admin-session': 'admin-current' },
    }));
  });
  it.each(['transport', 'body'])('aborts a stalled %s after 30 seconds', async stage => {
    vi.useFakeTimers();
    let requestSignal;
    vi.stubGlobal('fetch', vi.fn((_url, init) => {
      requestSignal = init.signal;
      if (stage === 'transport') return new Promise(() => {});
      return Promise.resolve({ ok: true, json: () => new Promise(() => {}) });
    }));
    const pending = readBilling('overview', new AbortController().signal);
    const rejected = expect(pending).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(30000);
    await rejected;
    expect(requestSignal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('propagates cancellation and preserves its reason identity', async () => {
    let requestSignal;
    vi.stubGlobal('fetch', vi.fn((_url, init) => {
      requestSignal = init.signal;
      return new Promise(() => {});
    }));
    const caller = new AbortController();
    const pending = readBilling('overview', caller.signal);
    const reason = new DOMException('Identity cancelled', 'AbortError');
    const rejected = expect(pending).rejects.toBe(reason);
    caller.abort(reason);
    await rejected;
    expect(requestSignal.reason).toBe(reason);
  });
  it('rejects data from an obsolete identity', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => {
        sessionGeneration.mockReturnValue(2);
        return overview;
      },
    }));
    await expect(readBilling('overview', new AbortController().signal)).rejects.toThrow('session changed');
  });
  it('rejects HTTP errors and successful HTTP application failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    await expect(readBilling('overview')).rejects.toThrow('403');
    fetch.mockResolvedValue({ ok: true, json: async () => ({ ok: false, data: overview }) });
    await expect(readBilling('overview')).rejects.toThrow('Unexpected');
  });
  it('does not retry automatically or wait for online/focus events', () => {
    expect(billingQueryOptions('overview')).toMatchObject({
      retry: false, networkMode: 'always', refetchOnWindowFocus: false, refetchOnReconnect: false,
    });
  });
});

describe('revenue dashboard billing contract', () => {
  const source = readFileSync(new URL('./RevenueAdmin.jsx', import.meta.url), 'utf8');

  it('uses the validated bounded reader for every displayed billing dataset', () => {
    expect(source).toContain('useQuery(billingQueryOptions("overview"))');
    expect(source).toContain('useQuery(billingQueryOptions("plan-distribution"))');
    expect(source).not.toContain('activeSubscriptions || 0');
    expect(source).not.toContain('parseInt(p.count) || 0');
  });

  it('refreshes both datasets and exposes no nonfunctional period selector', () => {
    expect(source).toContain('onClick={() => { refetch(); refetchPlans(); }}');
    expect(source).not.toContain('panel-period-selector');
    expect(source).not.toContain('setPeriod(');
  });
});
