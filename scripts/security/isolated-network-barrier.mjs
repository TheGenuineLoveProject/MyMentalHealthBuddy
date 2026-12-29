// Qualification-only preload. Never load this in the configured application.
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";

function fixturePort(value) {
  if (!/^[0-9]+$/.test(String(value))) throw new Error("Invalid fixture port");
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid fixture port");
  return port;
}
const pgPort = fixturePort(process.env.ISOLATED_PG_PORT);
const appPort = fixturePort(process.env.PORT);
const socketRoot = process.env.ISOLATED_SOCKET;
const owner = process.getuid();
function validateSocketRoot() {
  if (typeof socketRoot !== "string" || !/^\/tmp\/mmhb-full-[^/]+\/socket$/.test(socketRoot) || path.resolve(socketRoot) !== socketRoot) {
    throw new Error("Disposable runtime required");
  }
  const canonicalRoot = path.join(fs.realpathSync("/tmp"), socketRoot.slice("/tmp/".length));
  for (const directory of [path.dirname(socketRoot), socketRoot]) {
    const info = fs.lstatSync(directory);
    if (info.isSymbolicLink() || !info.isDirectory() || info.uid !== owner || (info.mode & 0o077)) {
      throw new Error("Fixture directories must be private, owned and unlinked");
    }
  }
  if (fs.realpathSync(socketRoot) !== canonicalRoot) throw new Error("Linked fixture socket root");
  return canonicalRoot;
}
validateSocketRoot();
const socketPath = path.join(socketRoot, ".s.PGSQL." + pgPort);
function allowedOptions(options, names) {
  if (Reflect.ownKeys(options).some(key => !names.includes(key))) throw new Error("Unsupported fixture socket options");
}
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const normalized = Array.isArray(args[0]);
  if (normalized && args.length !== 1) throw new Error("Unsupported connection arguments");
  const input = normalized ? [...args[0]] : [...args];
  if (normalized && input.at(-1) == null) input.pop();
  const callback = typeof input.at(-1) === "function" ? input.pop() : undefined;
  const first = input.shift();
  let options;
  if (first && typeof first === "object" && !Array.isArray(first)) {
    options = first;
  } else if (typeof first === "string" && !/^[0-9]+$/.test(first)) {
    options = { path: first };
  } else {
    options = { port: first, host: input.shift() };
  }
  if (input.length) throw new Error("Unsupported connection arguments");
  let safe;
  if ("path" in options) {
    allowedOptions(options, ["path"]);
    const canonicalRoot = validateSocketRoot();
    if (options.path !== socketPath) throw new Error("Only the fixture PostgreSQL socket is allowed");
    const info = fs.lstatSync(socketPath);
    if (info.isSymbolicLink() || !info.isSocket() || info.uid !== owner || fs.realpathSync(socketPath) !== path.join(canonicalRoot, path.basename(socketPath))) {
      throw new Error("Invalid fixture PostgreSQL socket");
    }
    safe = { path: socketPath };
  } else {
    allowedOptions(options, ["port", "host"]);
    if (fixturePort(options.port) !== pgPort || options.host !== "127.0.0.1") throw new Error("Isolated qualification blocked outbound connection");
    safe = { port: pgPort, host: "127.0.0.1" };
  }
  return connect.apply(this, callback ? [safe, callback] : [safe]);
};
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  const input = [...args];
  const callback = typeof input.at(-1) === "function" ? input.pop() : undefined;
  const first = input.shift();
  let port, host, backlog;
  if (first && typeof first === "object" && !Array.isArray(first)) {
    allowedOptions(first, ["port", "host", "backlog"]);
    ({ port, host, backlog } = first);
  } else {
    port = first;
    if (typeof input[0] === "string") host = input.shift();
    if (input.length) backlog = input.shift();
  }
  if (input.length || fixturePort(port) !== appPort) throw new Error("Unexpected listener blocked");
  if (host !== undefined && !["127.0.0.1", "localhost", "::1", "0.0.0.0", "::"].includes(host)) throw new Error("Unsupported listener host");
  if (backlog !== undefined && (!Number.isInteger(backlog) || backlog < 0 || backlog > 2147483647)) throw new Error("Invalid listener backlog");
  const safe = { port: appPort, host: "127.0.0.1" };
  if (backlog !== undefined) safe.backlog = backlog;
  return listen.apply(this, callback ? [safe, callback] : [safe]);
};
globalThis.fetch = async (input) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.href === "https://identity.fixture.invalid/.well-known/openid-configuration") {
    return new Response(JSON.stringify({
      issuer:"https://identity.fixture.invalid",
      authorization_endpoint:"https://identity.fixture.invalid/authorize",
      token_endpoint:"https://identity.fixture.invalid/token",
      jwks_uri:"https://identity.fixture.invalid/keys",
      response_types_supported:["code"], subject_types_supported:["public"],
      id_token_signing_alg_values_supported:["RS256"],
    }),{headers:{"content-type":"application/json"}});
  }
  throw new Error("Provider unavailable in isolated qualification");
};
for (const key of ["spawn","spawnSync","exec","execSync","execFile","execFileSync","fork"]) {
  childProcess[key] = () => { throw new Error("Side-effecting subprocess disabled in isolated qualification"); };
}
const kill = process.kill.bind(process);
process.kill = (pid,signal) => {
  if (pid !== process.pid) throw new Error("Other-process signaling forbidden in qualification");
  return kill(pid,signal);
};
syncBuiltinESMExports();
const unavailable = async () => { throw Object.assign(new Error("Controlled AI provider unavailable"),{status:503}); };
class UnavailableOpenAI {
  constructor() {
    this.chat = {completions:{create:unavailable}};
    this.responses = {create:unavailable};
    this.images = {generate:unavailable,edit:unavailable};
    this.audio = {speech:{create:unavailable},transcriptions:{create:unavailable}};
  }
}
mock.module("openai",{defaultExport:UnavailableOpenAI,namedExports:{OpenAI:UnavailableOpenAI,toFile:unavailable}});
