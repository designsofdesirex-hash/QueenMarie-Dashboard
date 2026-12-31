# Queen Marie Analytics Worker setup

This is a separate Worker named `queenmarie-analytics`. It must not replace or modify the public `queenmarie` site.

## Worker routes

- `GET /api/login` starts Google OAuth.
- `GET /api/oauth-callback` validates the OAuth state, checks the signed-in Google email against the allowlist, and creates an encrypted HttpOnly session cookie.
- `GET /api/session` reports the signed-in identity without returning tokens.
- `POST /api/logout` clears the session.
- `GET /api/report?days=7|14|30|90` returns read-only GA4 summary data. Unauthenticated callers receive HTTP 401.
- `GET /auth-error?code=...` shows a small, safe sign-in error page. This is the only public non-API route.

The OAuth callback path is `/api/oauth-callback`. Its full URI is the new Worker origin followed by this path, for example `https://queenmarie-analytics.<account-subdomain>.workers.dev/api/oauth-callback`. Use the exact hostname assigned to the new Worker. Do not use the existing public site's `queenmarie` Worker URL.

All non-API dashboard requests, including the HTML and static assets, require a valid session and otherwise redirect to `/api/login`. The report API separately returns HTTP 401 when unauthenticated. This is the dashboard's own Google OAuth gate, so it does not rely on Cloudflare Zero Trust.

## Runtime secrets and variables

Set these in the new Worker’s Cloudflare Dashboard under **Settings → Variables and Secrets**. Do not put them in this repository or in `wrangler.jsonc`.

- Plain variable `GOOGLE_CLIENT_ID` with the OAuth web client ID.
- Secret `GOOGLE_CLIENT_SECRET` with the OAuth web client secret.
- Secret `GOOGLE_REDIRECT_URI` with the exact deployed callback URI above.
- Secret `GOOGLE_ALLOWED_EMAIL` with the single Google account authorized to view the dashboard.
- Secret `SESSION_SECRET` with at least 32 random bytes, encoded as base64 or a similarly strong random string.
- Plain variable `GA4_PROPERTY_ID` with `571154033`.

The Worker requests only `openid`, `email`, and `analytics.readonly`. It never sends Google access or refresh tokens to the browser. Google’s refresh token is kept inside an AES-GCM-encrypted, Secure, HttpOnly, SameSite=Lax cookie. The cookie expires after seven days.

## OAuth client settings

Use the new Worker origin without a trailing slash under Authorized JavaScript origins if Google asks for one. Add the full Worker callback URI under Authorized redirect URIs. Google requires an exact match including scheme, host, path, and any trailing slash. This project’s callback has no trailing slash.

If the Google OAuth consent app is in Testing mode, add the allowed Google account as a test user. The account must also have access to GA4 property `571154033`.

## Local checks and limitations

No credentials are included. Cloudflare deployment, secret entry, and OAuth consent were not performed as part of local code preparation. The worker requires a `crypto.subtle`-capable Workers runtime. The dashboard assets are served by the Worker’s static assets binding and `/api/*` is handled first by `worker.js`.

## Queen Marie website reports

Confirm the production origin in the public analytics.js and the hostName filter in worker.js match the deployed site. Both currently target queenmarie.netlify.app. Confirm that the Google Tag Manager container, measurement ID and GA4_PROPERTY_ID belong to the same Queen Marie setup before publishing.

Register two event-scoped GA4 custom dimensions using the exact parameter names `site_theme` and `destination_id`. The first groups site_enter and theme_change by palette. The second groups external_link_click by destination across placements. Check these events in the intended property after consent. A missing custom report does not block the standard totals.

The private panel uses completed days through yesterday. The sample reports and their CSV export use fictional data.
