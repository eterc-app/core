# App platform contract

The platform is three reusable layers. Apps are versioned manifests that use them; no app gets
its own starter module or top-level route.

| Layer | Owns | Cannot do |
| --- | --- | --- |
| Collections | Tables, fields, relations, policies | Contain business rules that decide whether a write is allowed |
| Widgets | Declarative UI, queries, state, events | Write business records directly |
| Capabilities | Server behavior, validation, permissions, transaction, audit | Render UI or own a page |

## Capabilities

Capabilities live in `src/modules/app_runtime/capabilities/`.

- `registry.ts` — `registerCapability`, `getCapability`, `listCapabilities`. Ids are
  `pack.operation` (for example `commerce.checkout`) and are validated at registration.
- `runner.ts` — parses input with Zod, checks the capability role gate, opens one transaction
  when `transaction: true`, executes inside a trusted write scope, validates output, enforces a
  per-principal write rate limit, and appends an audit row (`capability.run`).
- `context.ts` — `CapabilityContext` and stable error codes: `POLICY`, `VALIDATION`,
  `CONFLICT`, `NOT_FOUND`, `RATE_LIMIT`, `INTERNAL`.

Registered commerce capabilities:

| Id | Writes | Managed collections |
| --- | --- | --- |
| `commerce.checkout` | yes | `pos_sales`, `pos_sale_lines`, `pos_payments`, `pos_stock_movements` |
| `commerce.refund` | yes | `pos_returns`, `pos_payments`, `pos_sales`, `pos_stock_movements` |
| `commerce.register.open` | yes | `pos_register_sessions` |
| `commerce.register.close` | yes | `pos_register_sessions` |
| `commerce.register.cash_movement` | yes | `pos_cash_movements` |
| `commerce.register.state` | no | reads registers, sessions and payments |

Widgets call `POST /api/xhr/app_runtime/data_capability_run` with:

```json
{
  "app": "pos",
  "page": "pos-terminal",
  "capability": "commerce.checkout",
  "input": { "items": [{ "product_id": 1, "quantity": 2 }], "paid": 10 },
  "profile": {}
}
```

The response envelope is `{ status, data, message, request_id, capability, duration_ms }`.
The legacy `data_checkout`, `data_register_*`, `data_cash_movement` and `data_return` XHR methods
are compatibility adapters over the same capabilities. Do not add business writes to them.

A page may declare the capabilities it exposes:

```json
{ "settings": { "capabilities": ["commerce.checkout", "commerce.refund"] } }
```

When the list is present, the endpoint rejects any other capability for that page. Pages without
the list stay compatible with older installed packs; new packs should declare it.

## App settings

Apps carry one runtime settings object (`cms_apps.settings`):

```json
{
  "currency": "GHS",
  "locale": "en-GH",
  "timezone": "Africa/Accra",
  "country": "GH",
  "profile": {
    "commerce": {
      "products": "retail_products",
      "product": { "price": "amount", "tax": "vat" }
    }
  }
}
```

- `resolve_app_settings` (`src/modules/app_runtime/app-settings.ts`) normalizes currency, locale,
  timezone and country, and falls back to `USD` / `en-US` / `UTC`.
- Widgets receive the resolved settings through `WidgetContext`. A widget `currency` prop is an
  optional override; app settings are the default. New widgets ship with an empty currency prop.
- The POS template no longer stores `currency: "USD"` on each widget.

### Profile precedence

`resolve_commerce_profile(...sources)` merges sources in order:

1. pack defaults (`DEFAULT_COMMERCE_PROFILE`)
2. `app.settings.profile` (unwrapping a `commerce` section when present)
3. page settings (`profile` / `commerce_profile`)
4. an administrator's runtime override (`profile` or the legacy `config`)

Later sources win, and nested sections merge field by field. A profile can be supplied as an
object or a JSON string.

### Validation

`src/modules/app_runtime/profile/validator.ts` checks every mapping against live collection
metadata:

- the collection exists;
- the field exists on that collection;
- the field type is compatible (`number`, `text`, `date` or `relation`); computed aliases are
  accepted where a value is derived.

Commerce capabilities declare `validateProfile: assert_valid_commerce_profile`. The runner calls
it before writing, so a broken mapping fails with a `VALIDATION` capability error such as:

```text
Profile mapping is invalid: product.price — Product Price field 'name' is string; expected a number field.
```

The app builder **Edit app** dialog exposes currency, locale, timezone, country and a **Schema
mapping** panel with collection/field dropdowns and a **Validate** button. The button calls
`app_profile_validate`; it only validates the commerce profile when the app has a commerce
profile or a page declares a `commerce.*` capability.

## POS write safety

- The checkout widget stores one idempotency key in widget state (`sale_idempotency_key`). It is
  created once per cart, reused after a failed request, and cleared only after a confirmed sale or
  an explicit cart clear. A synchronous busy guard prevents a double-click from submitting twice.
- `pos_sales.idempotency_key` is unique. `commerce.checkout` returns the original sale with
  `replayed: true` when a key repeats. If two requests pass the pre-check together, the losing
  request catches the unique conflict and replays the winner instead of erroring.
- Register sessions use a hidden unique `open_key` field (`"open_key"` in the commerce profile).
  Opening a session sets it to the register id; closing sets it to `null`. Databases therefore
  enforce one open session per register, while closed sessions remain unconstrained.
- Pack reinstalls add missing fields (including `open_key`) to existing collections without
  removing or rewriting existing fields.

### Split payments

`commerce.checkout` accepts either the legacy single tender (`payment_method` + `paid`) or a
`payments` array:

```json
{
  "payments": [
    { "method": "cash", "amount": 2, "reference": "drawer" },
    { "method": "card", "amount": 3, "reference": "auth-123" }
  ]
}
```

- Allowed methods are `cash`, `card`, `mobile`, `credit` and `bank_transfer`.
- Non-cash tenders cannot exceed the sale total; cash covers the remainder and any cash
  overpayment becomes change.
- One `pos_payments` row is written per tender inside the checkout transaction. Cash rows store
  the **applied** amount, not the tendered amount, so the register summary does not count change as
  cash sales.
- The checkout widget renders a tender editor with add/remove rows, method, amount and reference,
  and shows the payment breakdown on the receipt.

## Packs

### POS

`commerce.checkout` snapshots line SKU, unit price, line discount, tax rate and tax amount. Receipt
prints support child sections (`{{_lines}}`, `{{_payments}}`). Reports cover daily sales, tax,
payment mix, cashier sales, register variance, top products and low stock. Stores are modelled as
`pos_stores` with `store_id` on products, registers and sales; the register panel selects a store
and checkout rejects cross-store products.

### School

`school.enrollment.create`, `school.attendance.record`, `school.grades.record`,
`school.invoice.generate` and `school.payment.record` own the managed school collections.
Attendance validates enrollment, grades validate the assessment maximum and compute a letter,
and payments allocate against the invoice balance.

### AI Chat

`ai.thread.create`, `ai.thread.rename`, `ai.thread.archive` and `ai.chat.send` own threads,
messages and runs. The `ai_chat` widget creates threads, loads messages and sends through the
capability; the provider is still server-side only.

### Action events

Widget events now support `capability` and `action` in addition to page, URL, toast, query, state
and overlay actions. `capability` calls `data_capability_run`; `action` calls the existing flow
action endpoint.

## Managed collections

Collection settings are stored in `cms_collections.settings`:

```json
{
  "managed": true,
  "managed_by": ["commerce.checkout", "commerce.refund"],
  "allow_admin_write": true
}
```

The guard is enforced in `cms-store` (`create_record`, `update_record`, `delete_record`,
`reorder_records`), so every write path is covered: app record forms, app runtime CRUD, REST/API,
Excel import, workspace restore, public forms and action flows.

Allowed writers:

1. A capability whose id appears in `managed_by` (or any capability when the list is empty).
2. The installer and workspace restore (`kind: "installer"`).
3. An administrator (`allow_admin_write`), because CMS correction is an explicit override.
4. A system flow (`kind: "system"`).

Every rejected attempt is written to `cms_audit_log` as `managed.write_rejected`. Nothing in a
generic form, API key or portal session can write a managed collection.

## Adding a capability

1. Add a definition to the relevant pack in `capabilities/packs/`.
2. Give it a Zod `input` schema, a `collections` list, `writes`, `transaction` and `audit`.
3. List it in the app pack's `managed_by` for every collection it writes.
4. Declare it on the pages that may call it.
5. Add it to the pack's `requires` list when manifest v2 lands.
6. Add a unit test with a non-admin principal: generic writes must fail, capability writes must
   succeed, and the audit row must exist.

## Local checks

```sh
npm run typecheck
npm run test:run                         # includes managed-collections and app-profile tests
npm run check:app
npm run check:apps                       # pack/profile/settings/capability validation
```
