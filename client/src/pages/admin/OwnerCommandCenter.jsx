import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useSEO } from "@/hooks/useSEO";
import { apiRequest } from "@/lib/queryClient";

async function fetchOwnerOverview() {
  return apiRequest("GET", "/api/admin/owner-overview");
}

function formatWhen(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export default function OwnerCommandCenter() {
  useSEO({
    title: "Owner Command Center - MyMentalHealthBuddy",
    description: "Owner navigation, membership counts, and email status.",
    noIndex: true,
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["/api/admin/owner-overview"],
    queryFn: fetchOwnerOverview,
    retry: false,
  });

  const overview = data?.data;

  if (isLoading) {
    return <p className="p-8" role="status">Loading owner command center…</p>;
  }

  if (error || !overview) {
    return (
      <div className="p-8" role="alert">
        <h1 className="text-2xl font-semibold">Owner Command Center</h1>
        <p className="mt-2">This page is only available to administrators.</p>
        <button type="button" className="mt-4 underline" onClick={() => refetch()}>Try again</button>
      </div>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8" data-testid="page-owner-command-center">
      <h1 className="text-3xl font-semibold" style={{ color: "#1a3a2a" }}>Owner Command Center</h1>
      <p className="mt-2 text-sm" style={{ color: "#3d5348" }}>
        Read-only counts and navigation. Journal, chat, and health notes are never shown here.
      </p>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="owner-counts">
        {[
          ["Total users", overview.counts.totalUsers],
          ["New in 7 days", overview.counts.newUsers7d],
          ["Pro members", overview.counts.proUsers],
          ["Likely trialing", overview.counts.trialingUsers],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl p-4 bg-white" style={{ border: "1px solid #d4ddd4" }}>
            <p className="text-sm">{label}</p>
            <p className="text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <section className="mt-8" data-testid="owner-health">
        <h2 className="text-xl font-semibold">Health</h2>
        <p className="mt-2 text-sm">Database: {overview.health?.database || "unknown"}</p>
      </section>

      <section className="mt-8" data-testid="owner-email-status">
        <h2 className="text-xl font-semibold">Email send status</h2>
        <p className="mt-2 text-sm">
          Last welcome email: {overview.emailStatus?.welcome
            ? `${overview.emailStatus.welcome.success ? "succeeded" : "failed"} at ${formatWhen(overview.emailStatus.welcome.at)}`
            : "No welcome send recorded yet"}
        </p>
        <p className="mt-1 text-sm">
          Last Pro confirmation email: {overview.emailStatus?.upgrade
            ? `${overview.emailStatus.upgrade.success ? "succeeded" : "failed"} at ${formatWhen(overview.emailStatus.upgrade.at)}`
            : "No Pro confirmation send recorded yet"}
        </p>
      </section>

      <section className="mt-8" data-testid="owner-refund-unresolved">
        <h2 className="text-xl font-semibold">Unresolved refunds</h2>
        {(overview.refundUnresolved || []).length === 0 ? (
          <p className="mt-2 text-sm">No REFUND_UNRESOLVED records.</p>
        ) : (
          <ul className="mt-2 text-sm">
            {overview.refundUnresolved.map((row) => (
              <li key={`${row.chargeId}-${row.at}`}>REFUND_UNRESOLVED {row.chargeId} at {formatWhen(row.at)}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" data-testid="owner-signups">
        <h2 className="text-xl font-semibold">Recent signups</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left py-2">Name</th>
                <th className="text-left py-2">Email</th>
                <th className="text-left py-2">Plan</th>
                <th className="text-left py-2">Joined</th>
              </tr>
            </thead>
            <tbody>
              {overview.recentSignups.map((row) => (
                <tr key={`${row.email}-${row.createdAt}`}>
                  <td className="py-2">{row.name}</td>
                  <td className="py-2">{row.email}</td>
                  <td className="py-2">{row.plan}</td>
                  <td className="py-2">{formatWhen(row.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8" data-testid="owner-subscriptions">
        <h2 className="text-xl font-semibold">Recent subscription status</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left py-2">Email</th>
                <th className="text-left py-2">Plan</th>
                <th className="text-left py-2">Expires</th>
                <th className="text-left py-2">Stripe linked</th>
              </tr>
            </thead>
            <tbody>
              {overview.subscriptions.map((row) => (
                <tr key={`${row.email}-${row.expiresAt}`}>
                  <td className="py-2">{row.email}</td>
                  <td className="py-2">{row.plan}{row.billingFlag ? ` (${row.billingFlag})` : ""}</td>
                  <td className="py-2">{formatWhen(row.expiresAt)}</td>
                  <td className="py-2">{row.hasStripeSubscription ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8" data-testid="owner-sitemap">
        <h2 className="text-xl font-semibold">Site map</h2>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          {overview.siteMap.map((group) => (
            <div key={group.group}>
              <h3 className="font-medium mb-2">{group.group}</h3>
              <ul className="space-y-1">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="underline">{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
