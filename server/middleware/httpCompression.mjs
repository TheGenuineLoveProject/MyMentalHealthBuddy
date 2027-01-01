import compression from "compression";

function requestPath(req) {
  return String(req.originalUrl || req.url || req.path || "").split("?")[0];
}

function responseContentType(res) {
  const value = res.getHeader("Content-Type");
  if (Array.isArray(value)) return value.join(";");
  return String(value || "");
}

function acceptedEncoding(req) {
  const accept = String(req.headers["accept-encoding"] || "").toLowerCase();
  if (/\bbr\b/.test(accept)) return "br";
  if (/\bgzip\b/.test(accept) || accept.includes("*")) return "gzip";
  return null;
}

export function shouldCompressHttpResponse(req, res) {
  if (req.headers["x-no-compression"]) {
    return false;
  }

  if (requestPath(req).startsWith("/api/webhooks")) {
    return false;
  }

  // Range responses are sliced from the uncompressed entity. Compressing them
  // would leave Content-Range describing the original offsets.
  if (req.headers.range || res.statusCode === 206 || res.getHeader("Content-Range")) {
    return false;
  }

  if (responseContentType(res).toLowerCase().includes("text/event-stream")) {
    return false;
  }

  return compression.filter(req, res);
}

function applyHeadCompressionHeaders(req, res) {
  if (res.headersSent || !shouldCompressHttpResponse(req, res)) return;
  const encoding = acceptedEncoding(req);
  const length = Number(res.getHeader("Content-Length") || 0);
  if (!encoding || length < 1024) return;
  res.setHeader("Content-Encoding", encoding);
  res.removeHeader("Content-Length");
  const vary = String(res.getHeader("Vary") || "");
  if (!/\bAccept-Encoding\b/i.test(vary)) {
    res.setHeader("Vary", vary ? `${vary}, Accept-Encoding` : "Accept-Encoding");
  }
}

export function advertiseHeadCompression(req, res, next) {
  if (req.method !== "HEAD") return next();

  const originalWriteHead = res.writeHead;
  res.writeHead = function compressedHeadWriteHead(...args) {
    applyHeadCompressionHeaders(req, res);
    return originalWriteHead.apply(this, args);
  };

  const originalEnd = res.end;
  res.end = function compressedHeadEnd(...args) {
    applyHeadCompressionHeaders(req, res);
    return originalEnd.apply(this, args);
  };

  return next();
}
