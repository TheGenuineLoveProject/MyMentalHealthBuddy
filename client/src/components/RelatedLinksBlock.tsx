import { Link } from "wouter";

type ResolvedLink = { 
  label: string; 
  routeKey: string; 
  href: string; 
};

export function RelatedLinksBlock({ 
  links = [],
  title = "What to do next",
  subtitle = "Pick one next step"
}: { 
  links?: ResolvedLink[]; 
  title?: string;
  subtitle?: string;
}) {
  if (!links?.length) return null;

  return (
    <section 
      className="mt-10 mb-24 rounded-2xl border p-5"
      style={{ borderColor: "rgba(47,93,93,0.16)", background: "#fff" }}
      data-testid="section-related-links"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold" style={{ color: "#1a3a2a" }}>{title}</h2>
        <span className="text-xs" style={{ color: "#5a6b60" }}>{subtitle}</span>
      </div>

      <div className="mt-3 grid gap-2">
        {links.map((l, idx) => (
          <Link 
            key={l.routeKey} 
            href={l.href} 
            className="block"
            data-testid={`link-related-${idx}`}
          >
            <div className="rounded-xl border px-3 py-3 flex items-center justify-between gap-3" style={{ borderColor: "rgba(47,93,93,0.14)", background: "#f7f4ee", color: "#1a3a2a" }}>
              <div className="text-sm font-medium">{l.label}</div>
              <span className="text-xs" aria-hidden="true">→</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}