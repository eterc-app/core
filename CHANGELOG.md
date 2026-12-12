# Changelog

All notable changes to Eterc Core are recorded here.

## 0.1.1 - 2026-12-12

- Login access settings (`access.sign_up`, `access.password_reset`) in
  `data/settings/login.json`, version 2. Both default to off.
- Effective access state requires email plus an absolute `ET_PUBLIC_ORIGIN`;
  `ET_SIGNUP_ENABLED=0` / `ET_PASSWORD_RESET_ENABLED=0` can veto at runtime.
- Password reset is hardened: SHA-256 token hashes at rest, redirect-safe
  invalidation of previous links, atomic single-use consumption, per-identifier
  and per-IP throttling (`password_reset_attempts`), 30-minute links, audit
  entries, primary-key password updates, and a shared 12/200/72-byte policy.
- New `docs/auth-registration-and-recovery.md` describes the self-service
  registration design (end users via portal, CMS operators via request).
- Open-mode portal sign-up: `/signup` (Member role only), email verification
  with a confirm step, optional administrator approval, domain allowlist,
  per-email/per-IP throttling, and audit records. Disabled by default; the
  desktop Login → Access card exposes the switches.
- Request-mode sign-up: verified access requests in
  `eterc_account_requests`, approved or rejected from the Administrators page.
  Approval creates the account with an unusable random password and emails a
  24-hour single-use set-password link.
- The login and portal login screens show a Create account link only when the
  feature is effectively enabled.
- Failed sign-ins now lock for 15 attempts per 15 minutes (was 3).
- Sign-in notices and password-change notices are emailed when an email provider
  is configured. Disable with `ET_LOGIN_NOTICE=0`.
- Breached-password screening through the Pwned Passwords k-anonymity API, on by
  default and fail-open. Disable with `ET_PASSWORD_BREACH_CHECK=0`.
- Reset and sign-up token pages send `Cache-Control: no-store` and
  `Referrer-Policy: no-referrer`.
- Forwarded client IPs are trusted only with `ET_TRUST_PROXY=1`.
- `/admin/apps` opens on an app list (one row per app with page count and last
  update). Choosing an app opens its builder and records the choice in
  `?app=<slug>`; the top-bar back action returns to the list. App creation is a
  circular `+` action in the top bar, and the secondary app sidebar is gone.
  Table headers now use the standard `bg-surface-subtle` fill.
- The Page settings canvas is now a three-pane builder: a searchable widget
  palette and layer list, a device-framed 12-column canvas (desktop, tablet,
  mobile) with drag/resize and column snapping, live widget previews, duplicate
  and delete controls, and a device-aware inspector for the selected widget.

## 0.1.0 - 2026-12-11

- First public release.
- Collections, fields, records, roles, permissions, and API keys.
- Composable app runtime with collections, elements, and page canvases.
- Commerce capabilities: checkout, refunds, registers, and cash movement.
- POS, school, and helpdesk templates.
