# Self-service registration and password recovery

Status: design proposal. Nothing in this document is enabled by default.

This document explains how accounts are created today, where the auth and email
layers sit in the tech-stack model, and how to add optional self-service sign-up
and password reset without turning a private CMS into a public takeover surface.

## 1. How accounts are created today

There are three separate account populations and three separate creation paths.

| Population | Table | Created by | Can use |
| --- | --- | --- | --- |
| CMS administrator | `eterc_administrators` + `eterc_users` | First-run page, desktop dialog, `npm run admin:create`, or the CMS Administrators module | `/admin`, the CMS API |
| Portal / app end user | `cms_portal_users` | Invite token from an administrator (`create_portal_invite`) | `/portal`, composed apps |
| API key principal | `cms_api_keys` (bound to an `eterc_users` row) | Signed-in administrator on `/admin/profile` | `/api/v1` only |

First-run administrator:

- Eterc Studio copies `resources/project-modules/register` into the project,
  registers it as the default route, and patches `Login.login()` so `/admin`,
  `/login`, and `/login/login/et-admin` redirect to `/register` while
  `eterc_administrators` is empty. `/setup` is removed from routing.
- `register/Register.ts` renders a form only while the table is empty and
  re-checks the count inside the insert transaction, so two concurrent
  submissions cannot both become the first administrator.
- Passwords are bcrypt cost 11, minimum 12 characters, confirmed. The session is
  rotated and the user is signed in after creation.
- Recovery and automation stay local: `scripts/create-admin.mjs`
  (`npm run admin:create`, `--reset <username>`) and the desktop
  **Create administrator** dialog write to SQLite directly.

Additional administrators are created from the CMS by a signed-in
administrator (`/admin` → Administrators), never from a public form.

Login mechanics (`src/modules/login/Login.ts`, `Login_model.ts`,
`src/engine/config.ts`):

- Level 1 (`admin`) targets `eterc_administrators`, is reachable only through
  the secret word `et-admin`, and requires `active = 1`.
- The identifier may match username or email, case-insensitively. Unknown users
  are compared against a real stored hash (or a dummy hash) so response timing
  does not reveal whether an account exists.
- Rate limiting uses `login_attempts`: 15 failures per 15 minutes, checked both
  by identifier and by IP. Forwarded headers are only trusted when
  `ET_TRUST_PROXY=1`, so a client cannot spoof its way out of the IP bucket.
- Success rotates `et_session` before issuing the `eterctoken` bearer token.
- Password reset already exists but is disabled per level:
  `LOGIN_CONFIG.user_levels[1].enable_forgot_password = false`.

Portal mechanics (`src/modules/portal/portal-auth.ts`) are already close to what
a public sign-up needs: own session cookie, bcrypt hashes, per-email and per-IP
attempt limits, account lockout, invite tokens, password-reset tokens, and an
audit trail in `cms_audit_log`.

## 2. Where this sits in the tech stack

The desktop app selects the stack per project from the `/stack` page. The
catalog lives in `eterc-desktop-app/src/shared/stack.ts` (schema version 5) and
has 15 layers, each with provider definitions that declare fields, npm packages,
`.env` bindings, a `supported | disabled` capability, and a credential
preflight test.

Relevant layers:

- **Auth** — default `builtin` (bcrypt + `eterc_tokens`). Alternatives are
  Better Auth and external OIDC providers (Clerk, Auth0, WorkOS, Supabase).
  Per `eterc-desktop-app/AGENTS.md`, external providers **only link an existing
  active administrator by verified email**; they never create accounts. A
  sign-up feature must therefore live in the built-in auth path, not in an
  external provider.
- **Email** — default `none`, which the catalog itself describes as
  "Password-reset and flow email are disabled". Resend and SMTP are supported.
  The starter runtime currently instantiates only `SmtpEmailProvider`
  (`src/engine/active/email-provider.ts`), configured through `ET_SMTP_*`.

Selection is written to `.eterc/stack.json` with secrets stripped, and secrets
go to `.env` (`.eterc/` is gitignored). Layer switches go through the
`stack:switch-layer` IPC after a preflight test.

Consequences for this feature:

1. Password reset and verified sign-up **must fail closed when email is not
   configured**. Do not render a link that can only produce a silent failure.
2. Enabling sign-up is an **auth-layer decision** plus an **email-layer
   prerequisite**. The stack UI should explain that dependency.
3. Do not add a new auth provider for this. Extend `builtin` and keep the
   `AuthLoginProvider` interface unchanged.

## 3. Threat model

A public sign-up form on the CMS login is an account-takeover surface, because
the only CMS account table is `eterc_administrators`:

- Anyone who can reach the form can attempt to become an administrator.
- Open registration enables spam and resource exhaustion (bcrypt is deliberately
  expensive) and gives attackers valid-looking accounts for phishing.
- Auto-login after sign-up turns an unverified email into a session.
- Account enumeration leaks who works at the company.
- Reset links in email are bearer secrets: they must be single-use, short-lived,
  stored hashed, and never logged.

Coolify documents the same race for its first-run registration page, which is
why this starter already self-closes the bootstrap page. Self-service sign-up
must not reopen that window.

## 4. Decision

Implement two independent, default-off capabilities. Never mix them.

### 4.1 Password reset (safe to enable, still default off)

Allowed for any login level, but only when email is configured. Harden the
existing flow rather than rewriting it.

### 4.2 Sign-up (default off, and never creates an admin)

Two modes, one switch:

- **`request`** (recommended for a private CMS): the form files an access
  request, not an account. The applicant confirms their email, then an
  administrator approves it under **Administrators** and a set-password email is
  sent. No password is collected on the public form.
- **`open`** (for public end-user products): the form creates a
  `cms_portal_users` row with the built-in **Member** role
  (`admin_access = 0`, `is_system = 0`, defined in
  `src/modules/cms/cms-schema.ts`), status `invited`, and a verification token.
  The account becomes `active` only after the emailed link sets a password
  (and, if enabled, an administrator approves). It can use `/portal`; it can
  never use `/admin`.

Neither mode can create an `eterc_administrators` row without an administrator
decision. `open` mode never targets `eterc_administrators`; `request` mode only
creates the account inside the approval action.

### 4.3 Defaults

| Setting | Default | Notes |
| --- | --- | --- |
| `access.sign_up.enabled` | `false` | No link, and the route returns 404 |
| `access.sign_up.mode` | `"open"` | `open` or `request` |
| `access.sign_up.require_verification` | `true` | Forced `true`; both modes verify |
| `access.sign_up.require_approval` | `false` | Forced `true` in `request` mode |
| `access.sign_up.allowed_domains` | `[]` | Empty means any domain |
| `access.sign_up.default_role` | `"member"` | Must be a non-system role |
| `access.password_reset.enabled` | `false` | No link, and the routes return 404 |

The runtime file is `data/settings/login.json` (gitignored, desktop-managed);
defaults live in `src/modules/login/login-settings.ts`. Bump the file to
`version: 2` and keep normalizing version-1 files, so existing projects open
unchanged and stay disabled.

Environment overrides, evaluated after the file:

- `ET_SIGNUP_ENABLED=0` — hard off, useful for incident response.
- `ET_PASSWORD_RESET_ENABLED=0` — hard off.
- `ET_PUBLIC_ORIGIN=https://example.com` — required for emailed links.

Effective state is an AND, never an OR:

```
signup_effective = file.enabled AND env != "0" AND email_configured AND public_origin
reset_effective  = file.enabled AND env != "0" AND email_configured AND public_origin
```

A missing `ET_PUBLIC_ORIGIN` disables both rather than emailing a relative link.

## 5. Configuration shape

```jsonc
{
  "version": 2,
  "access": {
    "sign_up": {
      "enabled": false,
      "mode": "open",
      "require_verification": true,
      "require_approval": false,
      "allowed_domains": [],
      "default_role": "member"
    },
    "password_reset": { "enabled": false }
  }
}
```

Normalization rules (`login-settings.ts`):

- Unknown enum values fall back to the defaults above.
- `allowed_domains` entries are lowercased, validated as `[a-z0-9.-]+`, capped
  at 32 entries.
- `default_role` is a slug validated against `eterc_roles` at read time; system
  roles, `admin_access = 1` roles, and the Admin user level are rejected.
- `open` mode forces `require_verification = true`; `request` mode forces
  `require_approval = true`.
- Secrets never enter this file. Email credentials stay in `ET_SMTP_*`.

Only a server-rendered boolean pair is exposed to the login view through
`get_public_login_settings()`:

```ts
access: { sign_up: boolean; password_reset: boolean }
```

The view receives URLs, not configuration. The controller computes
`sign_up_url` and `forgot_password_url` and omits them when disabled, so a
disabled capability has no markup to click and its route 404s.

## 6. Server implementation

### 6.1 Routes and controller

Add one module, `src/modules/signup/Signup.ts`, registered in
`src/engine/registrations.ts`. Do not reuse the desktop-injected `register`
module: that one is the first-admin bootstrap and must stay single-purpose.

| Route | Method | Behavior |
| --- | --- | --- |
| `signup/index` | GET | 404 unless effective; renders the form |
| `signup/submit` | POST | Validates, throttles, creates/tokenizes a Member account, always shows the same confirmation page |
| `signup/verify/:token` | GET | Shows a confirm step; never consumes the token (email scanners follow GET) |
| `signup/confirm` | POST | Sets the password, consumes the token once, and redirects to the portal with a status |
| `login/forgot_password/:level` | GET/POST | Existing routes, gated by effective reset |
| `login/reset_password/:token` | GET/POST | Existing routes, hardened |

`Login.login()` adds `sign_up_url` only when effective, and
`forgot_password_url` only when effective (currently
`config.enable_forgot_password`). Both the form and the submit handler call the
same `is_*_effective()` helper, so hiding the link and rejecting the POST cannot
drift apart.

### 6.2 Sign-up flow (request mode)

1. Validate username (2–50, `[A-Za-z0-9_]`), email (max 190, lowercase-trim,
   `valid_email`), optional name (80), and an optional note (500).
2. Rate limit before any write (3/hour per email, 5/hour per IP).
3. Reject when an administrator or an open request already uses that email or
   username; the response stays neutral.
4. Insert into `eterc_account_requests` with status `pending_email`, then issue
   the same hashed verification token used by portal sign-up.
5. Always render "Check your email". The link opens the same confirm step, but
   request mode asks for no password: it marks the request `pending` and shows
   "Request received".
6. **Administrators → Access requests** lists verified rows with Approve and
   Reject actions. Approving re-checks the username and email, creates the
   administrator with an unusable random password, marks the request `approved`,
   and emails a 24-hour single-use set-password link. Rejecting marks the request
   `rejected` and sends no email.
7. The applicant sets their password through the normal hardened reset flow,
   which also revokes existing sessions. Token routes stay available when
   self-service reset is switched off; only the "Forgot password" request form
   is gated by that switch, so administrator invitations always work.

### 6.3 Sign-up flow (open mode, end users)

1. Same validation and throttling. The form collects only email and name.
2. Normalize the email; check the domain allowlist; reject duplicates with the
   same neutral response.
3. Create `cms_portal_users` through a dedicated function that accepts only
   `email`, `name`, `roleId = member`, `status = "invited"`,
   `emailVerified = false`. No password is collected yet, so an unverified
   address can never be pre-loaded with someone else's password.
4. Issue a verification token (see 6.5) and email the link.
5. The link opens a confirm page (`GET signup/verify/:token`) that does not
   consume the token, so an email scanner cannot activate the account.
6. The confirm POST sets the password, `email_verified_at`, and status
   `active` (or keeps `invited` when approval is required). It then redirects to
   the portal login; no session is created from the link.
7. Optional approval: a signed-in administrator activates the account from
   **Portal → Users**.

### 6.4 Password reset hardening

The current flow (`Forgot_password.ts`, `Login_model.ts`) has gaps that matter
as soon as it is reachable:

| Gap | Fix |
| --- | --- |
| `password_resets.token` stored in plaintext | Store `sha256(token)`; the raw token exists only in the email |
| Previous unused tokens stay valid | Mark all pending tokens for the identifier `used = 1` before issuing a new one |
| No rate limit on request/reset | Per-identifier and per-IP windows (`cms_portal_login_attempts` style table or a dedicated one) |
| `reset_password` updates by the first identifier column only | Select the row by primary key resolved from the token row |
| Reset accepted for inactive/locked accounts | Require `active = 1` at request; still allow recovery after lockout |
| Reset password minimum is 8, no maximum | Min 12, max 200, shared policy helper |
| `site_url()` returns a relative path when `BASE_URL = "/"` | Require `ET_PUBLIC_ORIGIN`; build links from it |
| No audit record | Write `account.reset_requested` / `account.reset_completed` to `cms_audit_log` |
| Reset page can leak the token via `Referer` | `Cache-Control: no-store` + `Referrer-Policy: no-referrer` for `/login/reset_password/*` |
| SMTP failure is silent | Log server-side; keep the neutral user response |

Also revoke `eterc_tokens` and portal sessions after a successful reset (the
`eterc` side already does), and send a "your password changed" notice without
a token.

### 6.5 Tokens

One shared helper (`src/engine/account-tokens.ts` or inside the module):

- Generate 32 random bytes, base64url. Store `sha256` hex only.
- TTL: 30 minutes for reset, 24 hours for email verification.
- Single-use, enforced atomically:
  `UPDATE ... SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at > ?`,
  then check affected rows before writing the password or activating the user.
- Bind the token to one purpose (`reset` vs `verify`) so a verification link can
  never set a password.
- Compare/consume inside a transaction with the password update.
- Constant-time comparison when comparing hashes in code.

### 6.6 Anti-abuse checklist

- CSRF is already mandatory on POSTs; keep `EtForm`/`csrf_token()` untouched.
- Throttle: sign-up 5/hour/IP and 3/hour/email; verification resend 1/5 min;
  reset 3/hour/identifier and 10/hour/IP; global SMTP cap per hour.
- Respond identically for new, existing, invalid, and rate-limited-in-the-
  background addresses. Put rate-limit feedback on the next request, not on the
  current one, so timing stays uniform.
- Reject disposable domains only if an operator opts in; a deny list is a
  product decision, not a security control.
- Optional CAPTCHA hook: one interface, disabled by default, wired to a
  provider only when its credentials exist. Never ship a placeholder site key.
- No password in logs, no token in logs, no `console.log` of request bodies.
- Never auto-login before verification, and never auto-login into `/admin`.
- Escape the "reason" field on the admin review screen; it is untrusted.
- Cap request body size and field lengths server-side, independent of the form.
- Record an IP only when a trusted proxy is configured (`ET_TRUST_PROXY=1`);
  otherwise do not trust client-supplied `x-forwarded-for`.

### 6.7 Password policy

Use one helper for registration, reset, and administrator creation:

- Minimum 12, maximum 200 (bcrypt truncates at 72 bytes; reject, do not silently
  truncate).
- No composition rules (NIST SP 800-63B); length plus a blocklist is stronger.
- Optional breach check via the Pwned Passwords k-anonymity API, **on by
  default**, fail-open on network errors, disabled with
  `ET_PASSWORD_BREACH_CHECK=0`. Only the five-character SHA-1 prefix is sent;
  apply it to sign-up, reset, administrator create/update, setup, and the portal
  password flows.
- Sign-in and password-change notices are sent when email is configured and
  `ET_LOGIN_NOTICE` is not `0`. Notices are fire-and-forget for login and
  best-effort for password changes; they never block authentication.
- Keep bcrypt cost 11 for verification compatibility, hash new passwords at 12,
  and make the cost configurable (`ET_BCRYPT_COST`, clamped 10–14).

## 7. Desktop app changes

Login customization is desktop-only (`eterc-desktop-app/src/main/services/login.ts`,
`LoginSettingsPage.tsx`):

1. Extend `LoginSettings`, `LoginSettingsPatch`, and the stored shape with the
   `access` block; normalize exactly like the core.
2. Add an **Access** card with two switches, a mode select, domain allowlist,
   and approval toggle.
3. Show a blocking warning when sign-up is on but no email layer is configured:
   the core will treat the capability as off until email exists.
4. Show the effective state, not just the file state, so nobody believes a
   toggle is live when the env override or missing SMTP disabled it.
5. Never send `default_role = admin`. Validate against non-system roles in the
   main process; the renderer never chooses a role id.
6. Keep `login.secrets.json` untouched; this feature adds no secrets.
7. The page is a CMS route: use `PageHeader`, `app-page`, Beautiful UI tokens,
   single-word button labels, and no placeholders on labelled fields.

## 8. Tests and rollout

Unit:

- Normalization: version-1 and unknown values stay disabled.
- Disabled means 404 on GET and POST, and no link in the rendered HTML.
- Effective-state AND: file on + env off, file on + no SMTP, missing origin.
- Rate limits per IP and per email, including concurrent submissions.
- Token: hashed at rest, single-use, expired, wrong purpose, replay.
- No enumeration: identical bodies for unknown/existing emails.
- Role escalation: `open` mode cannot select Admin/system roles.

E2E:

- Reset with Mailpit: request → email → set password → old sessions revoked.
- Sign-up request mode: submit → admin approves → set-password email → login.
- Open mode: submit → verify → login as Member → `/admin` denied.
- CSRF: POST without token is rejected before any insert.

Release checklist (from `AGENTS.md`):

```powershell
cd eterc-core; npm run typecheck
cd ..\eterc-desktop-app; npm run starter:check; npm run typecheck
```

Then bump `eterc.starterVersion`, update `CHANGELOG.md`, rebuild the bundled
archive (`npm run starter`), and for installed apps use
`npm run starter:publish` with `GH_TOKEN`. Update `scripts/check_styles.mjs`
so the login contract asserts the `sign_up_url`/`forgot_password_url` tokens are
conditional in `login_default.tsx`.

## 9. Phased implementation

1. **Flags and gating only** — shipped in 0.1.1.
2. **Recovery hardening** — shipped in 0.1.1.
3. **Request-mode sign-up** — shipped in 0.1.1: verified access requests,
   review under Administrators, approve → account + 24-hour set-password link.
4. **Open-mode sign-up** — shipped in 0.1.1: portal Member accounts, verification
   confirmation step, optional approval, domain allowlist, throttling.
5. **Desktop Access card + docs + starter release** — shipped in 0.1.1.

Ship phases independently. Phases 1–2 are the security baseline; phases 3–4 are
product decisions that should not block them.

## 10. Non-goals

- Public creation of `eterc_administrators` rows.
- Auto-login before verification.
- Replacing the Eterc session/token model with a third-party auth vendor.
- A generic "registration" abstraction for every future account type.
