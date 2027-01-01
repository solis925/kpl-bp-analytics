const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
const DROP_REQ_HEADERS = new Set([
  "host", "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade", "content-length", "origin", "referer",
  "x-admin-key", "x-forwarded-host", "x-forwarded-proto", "eo-connecting-ip", "eo-log-uuid",
]);
const DROP_RES_HEADERS = new Set([
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade", "content-encoding", "content-length",
  "access-control-allow-origin", "access-control-allow-credentials",
  "access-control-allow-headers", "access-control-allow-methods",
  "access-control-expose-headers", "access-control-max-age",
]);

function jsonErr(status, detail) {
  return new Response(JSON.stringify({ detail }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function parseOrigin(raw) {
  const s = String(raw || "").trim().replace(/\/+$/, "");
  if (!s) return null;
  try {
    const u = new URL(s);
    if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password) return null;
    return u.origin;
  } catch {
    return null;
  }
}

function safeApiPath(pathname) {
  if (!pathname || pathname.startsWith("//") || pathname.includes("\\") || pathname.includes("\0")) return false;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return false;
  try {
    const dec = decodeURIComponent(pathname);
    if (dec.includes("\\") || dec.includes("\0") || dec.includes("//")) return false;
    return !dec.split("/").some((seg) => seg === "." || seg === "..");
  } catch {
    return false;
  }
}

export async function onRequest(context) {
  const { request, env } = context || {};
  const method = (request?.method || "GET").toUpperCase();
  if (!ALLOWED_METHODS.has(method)) return jsonErr(405, "Method not allowed");

  const procEnv = globalThis.process?.env || {};
  const upstreamOrigin = parseOrigin(env?.API_UPSTREAM ?? procEnv.API_UPSTREAM);
  if (!upstreamOrigin) return jsonErr(503, "API proxy upstream is not configured (set API_UPSTREAM).");

  const incoming = new URL(request.url);
  if (!safeApiPath(incoming.pathname)) return jsonErr(400, "Invalid API path.");

  const target = new URL(incoming.pathname + incoming.search, upstreamOrigin);
  if (target.origin !== upstreamOrigin || (target.pathname !== "/api" && !target.pathname.startsWith("/api/"))) {
    return jsonErr(400, "Blocked target path.");
  }

  const outHeaders = new Headers();
  request.headers.forEach((v, k) => {
    if (!DROP_REQ_HEADERS.has(k.toLowerCase())) outHeaders.set(k, v);
  });
  const allowedOrigin = parseOrigin(env?.API_ALLOWED_ORIGIN ?? procEnv.API_ALLOWED_ORIGIN);
  if (allowedOrigin) outHeaders.set("origin", allowedOrigin);

  const init = { method, headers: outHeaders, redirect: "manual" };
  if (method !== "GET" && method !== "HEAD" && request.body) {
    init.body = request.body;
    init.duplex = "half";
  }

  try {
    const upstreamRes = await fetch(target.toString(), init);
    const resHeaders = new Headers();
    upstreamRes.headers.forEach((v, k) => {
      const lk = k.toLowerCase();
      if (DROP_RES_HEADERS.has(lk)) return;
      if (lk === "location") {
        if (v.startsWith(upstreamOrigin + "/")) resHeaders.set("location", v.slice(upstreamOrigin.length));
        return;
      }
      resHeaders.set(k, v);
    });
    const ct = (resHeaders.get("content-type") || "").toLowerCase();
    if (ct.includes("text/event-stream")) {
      resHeaders.set("cache-control", "no-cache, no-transform");
      resHeaders.set("x-accel-buffering", "no");
    }
    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: resHeaders,
    });
  } catch {
    return jsonErr(502, "Upstream API request failed.");
  }
}

export default onRequest;
