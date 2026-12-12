# App platform guide

## Routes

| Route | Purpose |
|---|---|
| `/app` | Staff app launcher |
| `/app/[app]/[page]` | Staff app page |
| `/portal` | Portal login / launcher |
| `/portal/[app]` | Portal app |
| `/f/[token]` | Public form |
| `/site/[...path]` | Published website / dynamic collection page |
| `/print/[format]/[collection]/[key]` | Print preview |
| `/tasks` | Staff task inbox |
| `/admin/apps` | App builder |
| `/admin/forms` | Public form builder |
| `/admin/reports` | Report builder |
| `/admin/print-formats` | Print format builder |
| `/admin/website` | Website builder |
| `/admin/app-templates` | Template installer |
| `/admin/audit` | Audit and workspace export |
| `/admin/sso` | OIDC status and public share sessions |
| `/api/auth/sso/start` | Start OIDC for an SSO-protected share |
| `/api/auth/sso/callback` | OIDC callback and share session cookie |
| `/share/[token]` | Public read-only share page (token or SSO) |

`/admin/apps` starts on the app list. Choosing an app stores it in
`?app=<slug>` and opens its builder; the top-bar back action returns to the
list.

## Feature flags

All default to enabled:

- `APPS_ENABLED`
- `PORTALS_ENABLED`
- `SITE_BUILDER_ENABLED`
- `PUBLIC_FORMS_ENABLED`
- `WORKFLOWS_ENABLED`

## Extensions

Project code registers custom pages, widgets and hooks in `src/extensions/index.tsx`:

```ts
registerAppPage({ key: "welcome", name: "Welcome", component: WelcomePage });
registerAppWidget({ type: "callout", name: "Callout", render: ... });
registerHook("app.pageLoad", async (ctx) => { ... });
```

A custom page is used by creating an app page with type `custom` and setting `settings.extension` to the registered key.

## Bindings

Templates use `{{ expression }}` with a safe formula parser:

- `user.email`, `user.role`
- `portal.email`
- `params.id`
- `page.slug`
- `queries.orders.total`
- `record.field`
- `rows.0.name`
- `data.total`

Filters: `upper`, `lower`, `number`, `currency`, `date`, `json`, `default`.

Bindings resolve in widget props, widget event actions, visibility values, page
actions, and table column templates. List page settings accept a `columns`
array of strings or column objects. Query table widgets accept the same
`columns` array; each row is available as `row` and all rows as `rows`.

Column objects support `field`, `label`, `template`, `width` (`px`, `rem`,
`em`, or `%`), `align` (`left`, `center`, `right`), and `visible`.

## Page builder

`/admin/apps` → page settings opens the visual builder. The left pane adds
widgets and lists layers, the center pane is a 12-column canvas for desktop,
tablet, and mobile (the active device edits its `md`/`sm` breakpoint), and the
right pane edits the selected widget. Drag a block to move it, drag the corner
handle to resize it, and select a block to duplicate or delete it.

## App logic

`/admin/apps` → Logic stores reusable, sandboxed functions per app. Each entry
runs at page load with `input` containing `user`, `portal`, `params`, `page`,
`app`, `data`, `rows`, `record`, and `queries`.

```js
// name: totals
return {
  count: (input.rows || []).length,
  total: (input.rows || []).reduce((sum, row) => sum + Number(row.amount || 0), 0)
};
```

Use the result in any binding as `{{ logic.totals.total }}`. Logic runs in an
isolated `node:vm` context with no process, module loader, network, timers, or
code generation, and a 100 ms timeout. It is intended for trusted workspace
authors, not hostile third-party code.

## Freeform containers

The `container` widget nests other widgets with their own 12-column freeform
canvas. Add a Container in the page designer, then use its nested canvas to
drag, resize, and edit child widgets. Drag the corner handle or use the resize
buttons. Child coordinates are stored in each child's `layout` (`x`, `y`, `w`,
`h`, plus `md`/`sm` breakpoints with their own `x`, `y`, `w`, `h`).
`padding` and `gap` set the container spacing.

## Canvas pages

A `canvas` app page renders only the widgets in `settings.widgets` — no list,
detail, form or dashboard scaffold. Use it for terminals, point-of-sale screens
and any experience composed from elements.

```json
{
  "type": "canvas",
  "settings": {
    "widgets": [
      { "id": "products", "type": "collection_grid", "props": { "collection": "pos_products" }, "layout": { "x": 0, "w": 8 } },
      { "id": "cart", "type": "cart", "props": { "currency": "USD" }, "layout": { "x": 8, "w": 4 } }
    ]
  }
}
```

## Commerce and POS elements

POS is not a dedicated page. It is an app built from collections plus these
reusable elements:

| Element | Purpose |
|---|---|
| `collection_grid` | Live collection browser with search; clicking a card adds the record to the cart. |
| `cart` | Cart lines with quantity steppers, remove and clear. |
| `totals` | Subtotal, discount, tax, total, paid and change from widget state. |
| `number_input` | Numeric input bound to a state key (for discount or paid). |
| `checkout` | Payment method, amount paid and atomic checkout. |
| `register` | Register/session panel: open, close, cash in/out and live expected cash. |
| `refund` | Refund a paid sale and restock its lines. |
| `print` | Opens the configured print format for the last sale. |

The shipped POS uses the layout variants from the original terminal: `collection_grid`
with `appearance: "row"` and `scan_enter: true` (one flat product row per item; Enter adds a
single barcode match), `totals` with `details: "collapsed"` (the discount input lives behind
Details), and `checkout` with `fill: true` (total and Charge sit at the bottom of the
viewport-locked canvas). `register` supports `appearance: "rows"` for the register chooser and
`metrics: "tiles"` for the drawer summary. Every variant defaults to the previous rendering, so
existing apps are unchanged.

Every commerce element accepts a `config` JSON profile. The defaults match the
`pos_*` collections, so the shipped POS works immediately. Point the profile at
different collections and fields to build any POS:

```json
{
  "products": "shop_items",
  "product": { "name": "title", "price": "amount", "stock": "qty", "tax": "vat" },
  "sales": "orders",
  "sale": { "number": "order_no", "total": "grand_total", "cashier": "taken_by" },
  "lines": "order_lines",
  "line": { "sale": "order_id", "product": "item_id", "quantity": "qty", "price": "unit" },
  "payments": "payments",
  "payment": { "sale": "order_id", "amount": "value" }
}
```

The POS template installs three canvas pages (`POS terminal`, `Register panel`,
`Refund sale`) plus the collection pages for products, sales, registers,
sessions, cash movements, stock movements and returns. All of them render
through `/app/pos/...`; there is no separate `/pos` route. Existing projects can
run the POS template again from `/admin/app-templates`: installation is
additive, so the canvas pages and menu entries are added without touching
existing records.

## Sample POS demo

Install (or upgrade) the POS template and seed a demo catalog, an open register
session and three sample sales:

```bash
npm run seed:pos
# catalog only, no demo sales:
npm run seed:pos -- --no-sales
```

The script is idempotent — products are upserted by SKU, registers by slug, and
demo sales use fixed idempotency keys — so it is safe to run again. Then open
`/app/pos` (POS terminal), `/app/pos/reports`, or `/app/pos/refund-sale`.

## Public share access

Share links support field allowlists, expiry, revocation, rotation, per-IP and
per-share rate limits, view/session auditing, and optional OIDC access:

- `token` mode: anyone with the link.
- `sso` mode: the viewer authenticates through OIDC. Optional `sso_groups` and
  `sso_domains` limits restrict access by group claim or email domain.

Configure the provider in `/admin/sso` (issuer, client ID, client secret,
scopes, group claim, enabled). Environment variables remain a fallback:
`SSO_ISSUER`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET`, optional `SSO_SCOPES`
(default `openid email profile groups`) and `SSO_GROUP_CLAIM` (default
`groups`). Callback URL: `/api/auth/sso/callback`.

The authorization-code flow uses PKCE and a nonce. The returned ID token is
verified against the provider JWKS, including issuer, audience, expiry, issued
time, and nonce. Groups come from the ID token claim first, then userinfo.
`/api/auth/sso/logout` revokes the local session and clears the cookie.

Share pages are marked `noindex`, `noarchive`, and `no-store`, and send
`Referrer-Policy: no-referrer`. Views and denied attempts appear in
`/admin/sso` and `cms_audit_log`. Share view rows are kept for one day; audit
log rows are pruned after `ET_AUDIT_RETENTION_DAYS` (default 180) when
`/admin/audit` opens. Active SSO sessions can be revoked there.

## Datasource secrets

Datasource headers are encrypted at rest. Every create, update, or explicit
Rotate action writes a new secret version with a fingerprint in
`cms_app_datasource_secrets`; older versions are marked retired and never
returned by the API. Retired versions are pruned to
`DATASOURCE_SECRET_RETENTION` (default 20). Rotate from `/admin/apps` → Data.

To change `ET_SECRET`, move the old value to `ET_SECRET_PREVIOUS`
(comma-separated for multiple keys), deploy, then use **Reencrypt** in the
Datasources dialog. It decrypts with the current or previous keys and rewrites
every secret version with the current key.

## Remote databases

`ensure_remote_schema()` creates missing tables and indexes, then backfills
columns added after an initial install (including share `access_mode`,
`sso_groups`, `sso_domains`, and state nonce) with
`ALTER TABLE ... ADD COLUMN` on Postgres and MySQL.

## Tests

- `npm run test:run` — unit/component tests
- `npm run test:e2e` — Playwright smoke tests
- `npm run check:app` — end-to-end platform checks on a temporary SQLite database

## Setup and administrator access

Web setup is disabled by default for security. Use Eterc Studio, or create an administrator locally:

```bash
npm run admin:create -- --username admin --email admin@example.com --password "at-least-8-characters"
```

Administrator login:

```text
/login/login/et-admin
```

`/login` redirects to that route. To intentionally enable the web wizard on a trusted local machine, set `SETUP_WEB_ENABLED=true`.
