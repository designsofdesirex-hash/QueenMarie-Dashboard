const COOKIE_NAME = "__Host-queenmarie_session";
const STATE_COOKIE = "__Host-queenmarie_oauth_state";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const OAUTH_SCOPES = "openid email https://www.googleapis.com/auth/analytics.readonly";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function cookies(request) {
  return Object.fromEntries((request.headers.get("cookie") || "").split(";").map((part) => {
    const i = part.indexOf("=");
    return i < 0 ? ["", ""] : [part.slice(0, i).trim(), part.slice(i + 1).trim()];
  }).filter(([name]) => name));
}

function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function redirect(location, headers = {}) {
  const out = new Headers({ location, "cache-control": "no-store" });
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === "set-cookie" && Array.isArray(value)) value.forEach((item) => out.append("set-cookie", item));
    else out.set(name, value);
  }
  return new Response(null, { status: 302, headers: out });
}

function authError(request) {
  const messages = {
    "state-error": "The sign-in check expired or did not match. Please try again.",
    cancelled: "Google sign-in was cancelled.",
    "missing-code": "Google did not return a sign-in code.",
    "token-error": "Google sign-in could not be completed.",
    "identity-error": "Google identity could not be verified.",
    "not-allowed": "This Google account is not allowed to view the dashboard.",
    "offline-access-missing": "Google did not grant the access needed for reports. Please try again.",
  };
  const code = new URL(request.url).searchParams.get("code") || "";
  const message = messages[code] || "Sign-in could not be completed. Please try again.";
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign-in issue · Queen Marie</title><body style="font:16px system-ui;max-width:36rem;margin:12vh auto;padding:1.5rem;background:#003e30;color:white"><h1>Sign-in issue</h1><p>${message}</p><p><a style="color:#ff9138" href="/api/login">Try signing in again</a></p></body></html>`, {
    status: 400,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" },
  });
}

function configured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI && env.GOOGLE_ALLOWED_EMAIL && env.SESSION_SECRET && env.GA4_PROPERTY_ID);
}

async function keyFor(secret) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function b64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function unb64(value) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function encryptSession(session, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(secret);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(session)));
  return `${b64(iv)}.${b64(new Uint8Array(encrypted))}`;
}

async function decryptSession(value, secret) {
  try {
    const [ivPart, bodyPart] = value.split(".");
    if (!ivPart || !bodyPart) return null;
    const key = await keyFor(secret);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(ivPart) }, key, unb64(bodyPart));
    const session = JSON.parse(new TextDecoder().decode(plain));
    return session.exp > Math.floor(Date.now() / 1000) ? session : null;
  } catch {
    return null;
  }
}

async function getSession(request, env) {
  const value = cookies(request)[COOKIE_NAME];
  if (!value || !env.SESSION_SECRET || !env.GOOGLE_ALLOWED_EMAIL) return null;
  const session = await decryptSession(value, env.SESSION_SECRET);
  return session && session.email.toLowerCase() === env.GOOGLE_ALLOWED_EMAIL.toLowerCase() && session.refreshToken ? session : null;
}

function safeOrigin(request) {
  return new URL(request.url).origin;
}

async function login(request, env) {
  const state = b64(crypto.getRandomValues(new Uint8Array(32)));
  const verifier = b64(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: OAUTH_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return redirect(url.toString(), { "set-cookie": cookie(STATE_COOKIE, `${state}.${verifier}`, 600) });
}

async function oauthCallback(request, env) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  const [expected, verifier] = (cookies(request)[STATE_COOKIE] || "").split(".");
  const clearState = cookie(STATE_COOKIE, "", 0);
  if (!state || !expected || !verifier || state !== expected) return redirect("/auth-error?code=state-error", { "set-cookie": clearState });
  if (url.searchParams.has("error")) return redirect("/auth-error?code=cancelled", { "set-cookie": clearState });
  const code = url.searchParams.get("code");
  if (!code) return redirect("/auth-error?code=missing-code", { "set-cookie": clearState });

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (!tokenResponse.ok) return redirect("/auth-error?code=token-error", { "set-cookie": clearState });
  const tokens = await tokenResponse.json();
  if (!tokens.access_token) return redirect("/auth-error?code=token-error", { "set-cookie": clearState });

  const userResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  });
  if (!userResponse.ok) return redirect("/auth-error?code=identity-error", { "set-cookie": clearState });
  const user = await userResponse.json();
  if (!user.email_verified || !user.email || user.email.toLowerCase() !== env.GOOGLE_ALLOWED_EMAIL.toLowerCase()) {
    return redirect("/auth-error?code=not-allowed", { "set-cookie": clearState });
  }
  const oldSession = await getSession(request, env);
  const refreshToken = tokens.refresh_token || oldSession?.refreshToken;
  if (!refreshToken) return redirect("/auth-error?code=offline-access-missing", { "set-cookie": clearState });
  const session = await encryptSession({ email: user.email, refreshToken, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS }, env.SESSION_SECRET);
  return redirect("/#overview", { "set-cookie": [clearState, cookie(COOKIE_NAME, session, SESSION_SECONDS)] });
}

async function refreshAccessToken(session, env) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: session.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) throw new Error("Google token refresh failed");
  const tokens = await response.json();
  if (!tokens.access_token) throw new Error("Google did not return an access token");
  return tokens.access_token;
}

async function runReport(accessToken, propertyId, dimensions, metrics, days, limit = 10, eventNames) {
  const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      dateRanges: [{ startDate: `${days}daysAgo`, endDate: "yesterday" }],
      ...(dimensions.length ? { dimensions: dimensions.map((name) => ({ name })) } : {}),
      metrics: metrics.map((name) => ({ name })),
      limit,
      dimensionFilter: { andGroup: { expressions: [
        { filter: { fieldName: "hostName", stringFilter: { matchType: "EXACT", value: "queenmarie.netlify.app" } } },
        ...(eventNames ? [{ filter: { fieldName: "eventName", inListFilter: { values: eventNames } } }] : []),
      ] } },
      keepEmptyRows: false,
    }),
  });
  if (!response.ok) throw new Error("Analytics report request failed");
  return response.json();
}

function value(row, name, names) {
  const i = names.indexOf(name);
  return i < 0 ? 0 : Number(row?.metricValues?.[i]?.value || 0);
}

async function report(request, env) {
  const session = await getSession(request, env);
  if (!session) return json({ error: "unauthorized" }, 401);
  const requestedDays = Number(new URL(request.url).searchParams.get("days") || 30);
  const days = [7, 14, 30, 90].includes(requestedDays) ? requestedDays : 30;
  const metrics = ["activeUsers", "sessions", "screenPageViews", "eventCount"];
  try {
    const token = await refreshAccessToken(session, env);
    // A missing GA4 custom dimension should not disable the standard reports.
    async function breakdown(parameter, events) {
      try {
        const result = await runReport(token, env.GA4_PROPERTY_ID,
          ["eventName", "customEvent:" + parameter], ["eventCount"], days, 100, events);
        return (result.rows || []).map(row => ({
          event: row.dimensionValues[0].value, key: row.dimensionValues[1].value,
          count: value(row, "eventCount", ["eventCount"])
        }));
      } catch { return null; }
    }
    const [totalsReport, dailyReport, pagesReport, eventsReport, countriesReport, themes, destinations] = await Promise.all([
      runReport(token, env.GA4_PROPERTY_ID, [], metrics, days, 1),
      runReport(token, env.GA4_PROPERTY_ID, ["date"], metrics, days, days),
      runReport(token, env.GA4_PROPERTY_ID, ["pagePath"], ["screenPageViews"], days),
      runReport(token, env.GA4_PROPERTY_ID, ["eventName"], ["eventCount"], days),
      runReport(token, env.GA4_PROPERTY_ID, ["country"], ["activeUsers"], days),
      breakdown("site_theme", ["site_enter", "theme_change"]),
      breakdown("destination_id", ["external_link_click"]),
    ]);
    const totals = totalsReport.rows?.[0];
    const dailyNames = metrics;
    return json({
      days,
      themes, destinations,
      generatedAt: new Date().toISOString(),
      totals: Object.fromEntries(metrics.map((name) => [name, value(totals, name, metrics)])),
      daily: (dailyReport.rows || []).map((row) => ({
        date: row.dimensionValues?.[0]?.value || "",
        ...Object.fromEntries(dailyNames.map((name) => [name, value(row, name, dailyNames)])),
      })),
      topPages: (pagesReport.rows || []).map((row) => ({ path: row.dimensionValues?.[0]?.value || "", screenPageViews: value(row, "screenPageViews", ["screenPageViews"]) })),
      topEvents: (eventsReport.rows || []).map((row) => ({ name: row.dimensionValues?.[0]?.value || "", eventCount: value(row, "eventCount", ["eventCount"]) })),
      countries: (countriesReport.rows || []).map((row) => ({ name: row.dimensionValues?.[0]?.value || "", activeUsers: value(row, "activeUsers", ["activeUsers"]) })),
    });
  } catch {
    return json({ error: "analytics_unavailable" }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/auth-error" && request.method === "GET") return authError(request);
    if (url.pathname.startsWith("/api/")) {
      if (!configured(env)) return json({ error: "server_not_configured" }, 503);
      if (url.pathname === "/api/login" && request.method === "GET") return login(request, env);
      if (url.pathname === "/api/oauth-callback" && request.method === "GET") return oauthCallback(request, env);
      if (url.pathname === "/api/session" && request.method === "GET") {
        const session = await getSession(request, env);
        return json(session ? { authenticated: true, email: session.email } : { authenticated: false }, session ? 200 : 401);
      }
      if (url.pathname === "/api/logout" && request.method === "POST") {
        if (request.headers.get("origin") !== safeOrigin(request)) return json({ error: "forbidden" }, 403);
        return json({ authenticated: false }, 200, { "set-cookie": cookie(COOKIE_NAME, "", 0) });
      }
      if (url.pathname === "/api/report" && request.method === "GET") return report(request, env);
      return json({ error: "not_found" }, 404);
    }
    // Protect the dashboard document and every static asset as well as the API.
    // OAuth's callback and login endpoints are handled above before reaching here.
    const session = await getSession(request, env);
    if (!session) return redirect(new URL("/api/login", request.url).toString());
    return env.ASSETS.fetch(request);
  },
};
