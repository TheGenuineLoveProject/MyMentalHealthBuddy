import { getRequestHeaders } from '../../lib/queryClient.js';
import { sessionGeneration } from '../../lib/browserSession.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && value.length > 0;
const nullableText = value => value === null || text(value);
const date = value => value === null || (text(value) && Number.isFinite(Date.parse(value)));

export function validateBillingResponse(payload, resource) {
  const invalid = () => { throw new Error(`Unexpected billing ${resource} response. Retry to request verified data.`); };
  if (!object(payload) || payload.ok === false) return invalid();
  const data = Object.hasOwn(payload, 'data') ? payload.data : payload;
  if (!object(data)) return invalid();
  if (resource === 'overview') {
    if (!count(data.totalSubscriptions) || !count(data.activeSubscriptions) ||
        !(data.mrr === null || (typeof data.mrr === 'number' && Number.isFinite(data.mrr) && data.mrr >= 0)) ||
        !(data.churnRate === null || (typeof data.churnRate === 'number' && Number.isFinite(data.churnRate) && data.churnRate >= 0))) return invalid();
    return data;
  }
  if (resource === 'subscriptions') {
    if (!Array.isArray(data.subscriptions) || !data.subscriptions.every(row =>
      object(row) && (text(row.id) || count(row.id)) &&
      nullableText(row.userId) && nullableText(row.userEmail) &&
      text(row.tier) && text(row.status) && date(row.createdAt) && date(row.currentPeriodEnd)
    )) return invalid();
    return data;
  }
  if (resource === 'plan-distribution') {
    if (!Array.isArray(data.distribution) || !data.distribution.every(row =>
      object(row) && text(row.tier) && text(row.status) &&
      (count(row.count) || (typeof row.count === 'string' && /^\d+$/.test(row.count) && count(Number(row.count))))
    )) return invalid();
    return data;
  }
  return invalid();
}

// Local to billing: bound both transport and body consumption without changing
// shared query/session behavior. Cancellation keeps the caller's abort reason.
export async function readBilling(resource, signal) {
  const url = `/api/admin/billing/${resource}`;
  const generation = sessionGeneration();
  const controller = new AbortController();
  let timeout;
  let onAbort;
  try {
    const cancelled = new Promise((_, reject) => {
      onAbort = () => {
        const reason = signal.reason ?? new DOMException('Request cancelled', 'AbortError');
        reject(reason);
        controller.abort(reason);
      };
      if (signal?.aborted) onAbort();
      else signal?.addEventListener('abort', onAbort, { once: true });
    });
    const deadline = new Promise((_, reject) => {
      timeout = setTimeout(() => {
        const error = new Error('Billing read timed out after 30 seconds. Check your connection and retry.');
        error.name = 'TimeoutError';
        reject(error);
        controller.abort(error);
      }, 30000);
    });
    const request = async () => {
      if (controller.signal.aborted) throw controller.signal.reason;
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: getRequestHeaders(url),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Billing read failed (${response.status}). Check administrator access and retry.`);
      const payload = await response.json();
      if (generation !== sessionGeneration()) throw new Error('The account session changed. Return to Command Center and reload billing.');
      return validateBillingResponse(payload, resource);
    };
    return await Promise.race([cancelled, deadline, request()]);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}

export function billingQueryOptions(resource) {
  return {
    queryKey: [`/api/admin/billing/${resource}`],
    queryFn: ({ signal }) => readBilling(resource, signal),
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
  };
}
