// Test-only preload. NEVER include this file in a runtime deliverable.
import net from "node:net";
import tls from "node:tls";
import { syncBuiltinESMExports } from "node:module";
function check(args) {
  const first = args[0];
  const host = typeof first === "object" ? first.host || first.hostname :
    typeof args[1] === "string" ? args[1] : undefined;
  if (host && !["127.0.0.1", "localhost", "::1"].includes(host)) throw Error("Qualification blocks outbound network");
}
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) { check(args); return connect.apply(this, args); };
const secure = tls.connect;
tls.connect = function (...args) { check(args); return secure.apply(this, args); };
syncBuiltinESMExports();
globalThis.fetch = async input => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname === "qualification.invalid" && url.pathname.includes(".well-known")) {
    return new Response(JSON.stringify({
      issuer: "https://qualification.invalid",
      authorization_endpoint: "https://qualification.invalid/auth",
      token_endpoint: "https://qualification.invalid/token",
      jwks_uri: "https://qualification.invalid/jwks",
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
    }), { headers: { "content-type": "application/json" } });
  }
  throw Error("Qualification blocks provider requests");
};
