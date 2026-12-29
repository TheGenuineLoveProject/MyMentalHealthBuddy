import { afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ effect: null, navigate: vi.fn() }));
vi.mock("react", async (original) => ({
  ...await original(),
  useEffect: (effect) => { state.effect = effect; },
  useState: (initial) => [initial, vi.fn()],
}));
vi.mock("wouter", () => ({ useLocation: () => ["/admin/billing", state.navigate] }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: null, isLoading: false }) }));
import AdminGuard from "./AdminGuard";

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
async function scenario({ cancel = false, replace = false, status = 200 }) {
  const values = new Map([["adminVerified", "true"], ["adminSessionToken", "first"]]);
  vi.stubGlobal("sessionStorage", {
    getItem: key => values.get(key),
    removeItem: key => values.delete(key),
  });
  let deliver;
  vi.stubGlobal("fetch", vi.fn(() => new Promise(resolve => { deliver = resolve; })));
  AdminGuard({ children: null });
  const cleanup = state.effect();
  if (cancel) cleanup();
  if (replace) values.set("adminSessionToken", "newer");
  deliver({ ok: status === 200, json: async () => ({ valid: true }) });
  await new Promise(resolve => setImmediate(resolve));
  return values;
}
it("does not erase a session when a cancelled verification actually completes", async () => {
  const values = await scenario({ cancel: true });
  expect(values.get("adminSessionToken")).toBe("first");
  expect(state.navigate).not.toHaveBeenCalled();
});
it("does not erase a newer credential when an older verification is rejected", async () => {
  const values = await scenario({ replace: true, status: 401 });
  expect(values.get("adminSessionToken")).toBe("newer");
});
it("still clears the current credential when its active verification is rejected", async () => {
  const values = await scenario({ status: 401 });
  expect(values.has("adminSessionToken")).toBe(false);
  expect(state.navigate).toHaveBeenCalledWith("/admin-login");
});
