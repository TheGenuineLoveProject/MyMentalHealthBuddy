/**
 * Admin Billing Viewer (P128)
 * Read-only billing information for admins
 */

import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CreditCard, Users, TrendingUp, AlertCircle, CheckCircle, Clock, ArrowLeft } from 'lucide-react';
import SafetyFooter from "../../components/ui/ReflectionFooter";
import { SEO } from "../../components/SEO";
import { billingQueryOptions } from './billingRead';

function formatCurrency(cents) {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return 'Unavailable';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(cents / 100);
}

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function StatusBadge({ status }) {
  const variants = {
    active: { color: 'bg-green-100 text-green-800', icon: CheckCircle },
    trialing: { color: 'bg-blue-100 text-blue-800', icon: Clock },
    past_due: { color: 'bg-yellow-100 text-yellow-800', icon: AlertCircle },
    canceled: { color: 'bg-gray-100 text-gray-800', icon: AlertCircle },
    incomplete: { color: 'bg-red-100 text-red-800', icon: AlertCircle },
  };
  
  const v = variants[status] || variants.incomplete;
  const Icon = v.icon;
  
  return (
    <Badge className={`${v.color} gap-1`} data-testid={`badge-status-${status}`}>
      <Icon className="h-3 w-3" />
      {status}
    </Badge>
  );
}

function LoadingSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none bg-gray-200 dark:bg-gray-700 rounded h-8 w-16" />
  );
}

function BillingShell({ children }) {
  return (
    <div className="container min-w-0 max-w-full py-8 space-y-8">
      <SEO title="Billing Manager — Admin" noindex />
      <Link href="/admin" onFocus={(event) => {
        // Cancel page-level smooth scrolling when keyboard navigation returns
        // from a lower table, so the active return link is immediately visible.
        if (event.currentTarget.matches(':focus-visible')) {
          event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        }
      }} className="inline-flex items-center gap-2 text-sm text-[#8A9A5B] rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" data-testid="link-back-command-center">
        <ArrowLeft size={16} aria-hidden="true" /> Back to Command Center
      </Link>
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" data-testid="text-page-title">Billing Overview</h1>
        <p className="text-muted-foreground">Read-only view of subscription data</p>
      </div>
      {children}
      <SafetyFooter variant="compact" className="mt-12" />
    </div>
  );
}

export default function BillingViewerPage() {
  const { data: billingData, isLoading, error, refetch } = useQuery(billingQueryOptions('overview'));
  const { data: subscriptions, isLoading: subsLoading, error: subsError, refetch: refetchSubs } = useQuery(billingQueryOptions('subscriptions'));
  const { data: plans, isLoading: plansLoading, error: plansError, refetch: refetchPlans } = useQuery(billingQueryOptions('plan-distribution'));

  if (error || subsError || plansError) {
    const failed = [error, subsError, plansError].filter(Boolean);
    const timedOut = failed.some(item => item.name === 'TimeoutError');
    return (
      <BillingShell>
        <section className="rounded-lg border border-destructive/20 bg-destructive/5 p-5 space-y-3" data-testid="error-state">
          <div role="alert" className="space-y-2">
            <h2 className="text-lg font-semibold">Billing reporting unavailable</h2>
            <p className="text-sm text-muted-foreground">
              {timedOut ? 'A billing read timed out after 30 seconds.' : 'Billing data could not be verified.'}
              {' '}No zero balances or revenue estimates are being substituted. Check your connection and administrator access, then retry. Reads do not change billing records.
            </p>
          </div>
          <button type="button" className="rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" data-testid="button-retry" onClick={() => { refetch(); refetchSubs(); refetchPlans(); }}>
            Retry billing reads
          </button>
        </section>
      </BillingShell>
    );
  }

  if (isLoading || subsLoading || plansLoading) {
    return (
      <BillingShell>
        <p role="status" aria-live="polite" data-testid="loading-state" className="text-sm text-muted-foreground">Loading billing overview, subscriptions and plan distribution. Each read has a 30-second limit.</p>
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i}>
              <CardHeader className="pb-2">
                 <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none bg-gray-200 dark:bg-gray-700 rounded h-4 w-24" />
              </CardHeader>
              <CardContent>
                <LoadingSkeleton />
              </CardContent>
            </Card>
          ))}
        </div>
      </BillingShell>
    );
  }

  const stats = billingData;
  const subsList = subscriptions.subscriptions;

  return (
    <BillingShell>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4 [&>*]:min-w-0" data-testid="section-stats">
        <Card data-testid="card-total-subscriptions">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Subscriptions</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-total-subs">
              {stats.totalSubscriptions ?? "Unavailable"}
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-active-subscriptions">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600" data-testid="stat-active-subs">
              {stats.activeSubscriptions ?? "Unavailable"}
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-mrr">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">MRR</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-mrr">
              {formatCurrency(stats.mrr)}
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-churn-rate">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Churn Rate</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-churn">
              {typeof stats.churnRate === "number" ? `${stats.churnRate.toFixed(1)}%` : "Unavailable"}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Subscriptions Table */}
      <Card data-testid="card-recent-subscriptions">
        <CardHeader>
          <CardTitle>Recent Subscriptions</CardTitle>
          <CardDescription>Last 50 subscription records (read-only)</CardDescription>
        </CardHeader>
        <CardContent>
          {subsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="animate-pulse motion-reduce:animate-none bg-gray-200 dark:bg-gray-700 rounded h-12 w-full" />
              ))}
            </div>
          ) : subsList.length === 0 ? (
            <p className="text-center text-muted-foreground py-8" data-testid="text-empty-subscriptions">
               No subscription records returned.
            </p>
          ) : (
            <div role="region" aria-label="Recent subscriptions table, use Left and Right arrow keys to scroll horizontally" tabIndex={0} className="max-w-full overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
                const region = event.currentTarget;
                const limit = region.scrollWidth - region.clientWidth;
                if (limit <= 0) return;
                const offsets = {
                  ArrowRight: region.scrollLeft + 80,
                  ArrowLeft: region.scrollLeft - 80,
                  Home: 0,
                  End: limit,
                };
                if (!(event.key in offsets)) return;
                event.preventDefault();
                region.scrollLeft = Math.max(0, Math.min(limit, offsets[event.key]));
              }}>
              <table aria-label="Recent subscriptions" className="w-full min-w-[600px] text-sm" data-testid="subscriptions-table">
                <thead className="border-b">
                  <tr>
                    <th scope="col" className="text-left py-3 px-2 font-medium">User</th>
                    <th scope="col" className="text-left py-3 px-2 font-medium">Plan</th>
                    <th scope="col" className="text-left py-3 px-2 font-medium">Status</th>
                    <th scope="col" className="text-left py-3 px-2 font-medium">Created</th>
                    <th scope="col" className="text-left py-3 px-2 font-medium">Expires</th>
                  </tr>
                </thead>
                <tbody>
                  {subsList.map((sub) => (
                    <tr key={sub.id} className="border-b hover:bg-gray-50 dark:hover:bg-gray-800" data-testid={`sub-row-${sub.id}`}>
                      <td className="py-3 px-2 font-medium">
                        {sub.userEmail || sub.userId || 'Unavailable'}
                      </td>
                      <td className="py-3 px-2">
                        <Badge variant="outline">{sub.tier || sub.plan}</Badge>
                      </td>
                      <td className="py-3 px-2">
                        <StatusBadge status={sub.status} />
                      </td>
                      <td className="py-3 px-2">{formatDate(sub.createdAt)}</td>
                      <td className="py-3 px-2">{formatDate(sub.currentPeriodEnd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      <Card data-testid="card-plan-distribution">
        <CardHeader>
          <CardTitle>Plan Distribution</CardTitle>
          <CardDescription>Subscription counts by plan and status (read-only)</CardDescription>
        </CardHeader>
        <CardContent>
          {plans.distribution.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground" data-testid="text-empty-plan-distribution">No plan distribution records returned.</p>
          ) : (
            <div role="region" aria-label="Plan distribution table, scroll horizontally" tabIndex={0} className="max-w-full overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              <table aria-label="Plan distribution" className="w-full min-w-[360px] text-sm" data-testid="plan-distribution-table">
                <thead className="border-b">
                  <tr>
                    <th scope="col" className="text-left py-3 px-2 font-medium">Plan</th>
                    <th scope="col" className="text-left py-3 px-2 font-medium">Status</th>
                    <th scope="col" className="text-right py-3 px-2 font-medium">Subscriptions</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.distribution.map((row, index) => (
                    <tr key={`${row.tier}-${row.status}-${index}`} className="border-b">
                      <td className="py-3 px-2"><Badge variant="outline">{row.tier}</Badge></td>
                      <td className="py-3 px-2"><StatusBadge status={row.status} /></td>
                      <td className="py-3 px-2 text-right tabular-nums">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </BillingShell>
  );
}
