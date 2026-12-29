// Administrative operations in mixed routers. Do not blanket-guard the router:
// adjacent public and ordinary-account operations must remain available.
export function isExtendedAdministratorOperation(path, method = "GET") {
  method = method.toUpperCase();
  const p = path.replace(/\/+$/, "");
  if (/^\/api\/(ai\/(business|healing)\/admin|blog\/admin|integrations|narrative-drafts)(\/|$)/.test(p)) return true;
  if (p === "/api/social-posting/platforms/status") return false; // Public configuration summary.
  if (p === "/api/products" && ["GET", "POST"].includes(method)) return true;
  if (/^\/api\/products\/[^/]+$/.test(p) && ["PATCH", "DELETE"].includes(method)) return true;
  if (/^\/api\/products\/[^/]+\/purchases$/.test(p) && method === "GET") return true;
  if (/^\/api\/social-posting\/(platforms|post|schedule|scheduled|process-scheduled|drafts)(\/|$)/.test(p)) return true;
  if (method === "GET" && [
    "/api/ai/insights", "/api/analytics/admin/summary", "/api/feedback",
    "/api/kernel/health", "/api/kernel/schema", "/api/leads", "/api/leads/export", "/api/system/history",
  ].includes(p)) return true;
  if (method === "POST" && [
    "/api/kernel/validate", "/api/content/items", "/api/content/seed-demo",
    "/api/email/welcome", "/api/email/challenge-reminder", "/api/email/milestone",
  ].includes(p)) return true;
  return method === "PATCH" && /^\/api\/content\/items\/[^/]+$/.test(p);
}
